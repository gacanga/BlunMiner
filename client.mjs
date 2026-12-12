// client.mjs - BlunMiner 1.0.1: solo GPU miner for Blokun (BLUN).  Apache-2.0.
//
// A headless Blokun node (the official chain code from github.com/lumenluz/blokun, MIT, bundled in
// blokun/) that syncs through the Nostr relays and drives the GPU engine (bin/blun_gpu[.exe]).
// Every block, ours included, goes through exactly the same validation as in the official app.
//
// Usage:  node client.mjs [command] [--option value ...]
//   mine (default)   sync the chain and mine
//   words            show the 9 recovery words of the miner wallet (creates the wallet if needed)
//   address          show the current reward address
//   balance          balance of the miner wallet (from the local chain cache)
//   restore          replace the miner wallet by one restored from 9 words (asks for them)
//   list             list the NVIDIA GPUs
//   test             check every selected GPU against the CPU reference
//   bench [secs]     measure the hash rate of the selected GPUs
// Options (command line, or config.txt "key = value", or environment BLUN_<KEY>):
//   --gpus all|0,1,3      GPUs to use (nvidia-smi numbers)          --lanes N   hashes in flight per GPU (auto)
//   --wpb 1..4            warps per CUDA block (2)                  --engine-args "..." extra engine options
//   --wallet-dir DIR      wallet folder (default ./wallet)          --data-dir DIR   chain cache + status (./data)
//   --log-dir DIR         log folder (./logs)                       --config FILE    config file (./config.txt)
//   --status-file FILE    status JSON rewritten every 10 s (default <data-dir>/status.json; HiveOS: on a RAM disk)
//
// Wallet: Blokun W-OTS+ keys.  A W-OTS+ key may sign only once, so every block reward goes to a new
// address of the miner wallet (index 0, 1, 2, ...).  Restoring the 9 words in the official Blokun
// app finds every reward (scan gap 30).  Addresses that already received anything are skipped.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync, unlinkSync, renameSync, statSync, chmodSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';

const VERSION = 'BlunMiner 1.0.1';
const ROOT = dirname(fileURLToPath(import.meta.url));
const IS_WIN = process.platform === 'win32';
const ENGINE = join(ROOT, 'bin', IS_WIN ? 'blun_gpu.exe' : 'blun_gpu');

// ------------------------------------------------------------------ options
const argv = process.argv.slice(2);
let command = 'mine';
if (argv[0] && !argv[0].startsWith('-')) command = argv.shift().toLowerCase();
const cli = {};
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const eq = a.indexOf('=');
    if (eq > 0) cli[a.slice(2, eq)] = a.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) cli[a.slice(2)] = argv[++i];
    else cli[a.slice(2)] = 'true';
  } else positional.push(a);
}
function readConfig(file) {
  const out = {};
  try {
    for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.replace(/^﻿/, '').trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const k = line.slice(0, eq).trim().toLowerCase();
      const v = line.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
      if (k && v !== '') out[k] = v;
    }
  } catch { /* no config file */ }
  return out;
}
const CONFIG_FILE = resolve(ROOT, cli.config || process.env.BLUN_CONFIG || 'config.txt');
const cfg = readConfig(CONFIG_FILE);
function opt(key, def) {
  if (cli[key] !== undefined) return cli[key];
  const env = process.env['BLUN_' + key.toUpperCase().replace(/-/g, '_')];
  if (env !== undefined && env !== '') return env;
  if (cfg[key] !== undefined) return cfg[key];
  return def;
}
const dirOpt = (key, def) => { const v = opt(key, def); return isAbsolute(v) ? v : resolve(ROOT, v); };
const WALLET_DIR = dirOpt('wallet-dir', 'wallet');
const DATA_DIR = dirOpt('data-dir', 'data');
const LOG_DIR = dirOpt('log-dir', 'logs');
for (const d of [WALLET_DIR, DATA_DIR, join(DATA_DIR, 'blocks'), LOG_DIR]) mkdirSync(d, { recursive: true });
const WALLET_FILE = join(WALLET_DIR, 'wallet.json');
const STATUS_FILE = (() => { const v = opt('status-file', ''); return v ? (isAbsolute(v) ? v : resolve(ROOT, v)) : join(DATA_DIR, 'status.json'); })();
try { mkdirSync(dirname(STATUS_FILE), { recursive: true }); } catch { /* checked when writing */ }

// ------------------------------------------------------------------ log
const LOG = join(LOG_DIR, 'blunminer.log');
const quietLog = command !== 'mine';
function rotate(file, max = 20 * 1024 * 1024) {
  try { if (statSync(file).size > max) renameSync(file, file + '.1'); } catch { /* absent */ }
}
rotate(LOG);
function ts() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }
function log(...a) {
  const line = `[${ts()}] ${a.join(' ')}`;
  if (!quietLog) { try { appendFileSync(LOG, line + '\n'); } catch { /* disk */ } }
  process.stdout.write(line + '\n');
}
process.on('unhandledRejection', (e) => log('ERROR (promise)', e?.stack || e));
process.on('uncaughtException', (e) => log('ERROR', e?.stack || e));

if (process.env.BLOKUN_TEST_NET || process.env.BLOKUN_TEST_GENESIS || process.env.BLOKUN_TEST_POW) {
  log('ERROR: BLOKUN_TEST_* variables are set (test network), refusing to start');
  process.exit(2);
}

// ------------------------------------------------------------------ GPU selection / engine
function gpuEnv() {
  const env = { ...process.env, CUDA_DEVICE_ORDER: 'PCI_BUS_ID' };
  const g = String(opt('gpus', 'all')).trim().toLowerCase();
  if (g && g !== 'all' && g !== 'auto') {
    if (!/^\d+(,\d+)*$/.test(g.replace(/\s+/g, ''))) { log(`ERROR: bad gpus setting "${g}" (use all or 0,1,3)`); process.exit(2); }
    env.CUDA_VISIBLE_DEVICES = g.replace(/\s+/g, '');
  }
  return env;
}
function engineArgs() {
  const a = [];
  const lanes = String(opt('lanes', 'auto'));
  if (lanes !== 'auto' && Number(lanes) > 0) a.push('--lanes', String(Number(lanes)));
  const wpb = Number(opt('wpb', 2));
  if (wpb >= 1 && wpb <= 4) a.push('--wpb', String(wpb));
  const extra = String(opt('engine-args', '')).trim();
  if (extra) a.push(...extra.split(/\s+/));
  return a;
}
if (!existsSync(ENGINE)) { log('ERROR: engine not found:', ENGINE); process.exit(2); }
if (!IS_WIN) { try { chmodSync(ENGINE, 0o755); } catch { /* read-only */ } }

if (command === 'list' || command === 'test' || command === 'bench') {
  const args = command === 'list' ? ['--list'] : command === 'test' ? ['--test', ...engineArgs()] : ['--bench', String(Number(positional[0]) || 60), ...engineArgs()];
  const r = spawnSync(ENGINE, args, { env: command === 'list' ? { ...process.env, CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } : gpuEnv(), stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
if (!['mine', 'words', 'address', 'balance', 'restore'].includes(command)) {
  console.log(`${VERSION}\nUnknown command "${command}". Commands: mine, words, address, balance, restore, list, test, bench`);
  process.exit(2);
}

// ------------------------------------------------------------------ Blokun code
const APP = join(ROOT, 'blokun', 'src');
const schnorrSrc = readFileSync(join(APP, 'vendor', 'noble-schnorr.js'), 'utf8');
globalThis.nobleSchnorr = new Function(`${schnorrSrc}; return nobleSchnorr;`)();
const imp = (p) => import(new URL('./blokun/src/' + p, import.meta.url).href);
const { Chain } = await imp('core/chain.js');
const { KeyWallet } = await imp('core/keys.js');
const { NET, blockReward, COIN } = await imp('core/params.js');
const { encodeBlock, targetBytes, workOf } = await imp('core/block.js');
const { toHex, fromHex } = await imp('core/bytes.js');
const { addressToText } = await imp('core/address.js');

// ------------------------------------------------------------------ stores
function fileChainStore(dir) {
  const payments = new Map();
  return {
    persistent: true,
    async loadBlocks() {
      const names = readdirSync(dir).filter((n) => /^\d{9}_[0-9a-f]{64}\.bin$/.test(n)).sort();
      return names.map((n) => new Uint8Array(readFileSync(join(dir, n))));
    },
    async saveBlock(hex, bytes, height) {
      const f = join(dir, `${String(height).padStart(9, '0')}_${hex}.bin`);
      if (!existsSync(f)) writeFileSync(f, bytes);
    },
    async loadPayments() { return [...payments.values()]; },
    async savePayment(row) { payments.set(row.hex, { ...row, bytes: row.bytes.slice() }); return row; },
    async deletePayments(ids) { for (const id of ids) payments.delete(id); },
    async clear() { payments.clear(); },
  };
}
function fileKV(file) {
  let m = {};
  try { m = JSON.parse(readFileSync(file, 'utf8')); } catch { m = {}; }
  return {
    get: (k) => (k in m ? m[k] : null),
    set: (k, v) => { m[k] = v; try { writeFileSync(file + '.tmp', JSON.stringify(m)); renameSync(file + '.tmp', file); } catch { /* disk */ } },
  };
}
function fileKeyStore(file) {
  return {
    load() { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } },
    save(o) {
      writeFileSync(file + '.tmp', JSON.stringify(o), { mode: 0o600 });
      renameSync(file + '.tmp', file);
      if (!IS_WIN) { try { chmodSync(file, 0o600); } catch { /* fs without modes */ } }
    },
    clear() { try { unlinkSync(file); } catch { /* absent */ } },
  };
}
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, o) => { writeFileSync(f + '.tmp', JSON.stringify(o, null, 1)); renameSync(f + '.tmp', f); };
const fmt = (v) => (v / COIN).toLocaleString('en-US', { maximumFractionDigits: 8 });

// ------------------------------------------------------------------ chain + wallet
if (!quietLog) log(VERSION, '- network', NET.id, '- starting');
const chain = new Chain(fileChainStore(join(DATA_DIR, 'blocks')));
if (command !== 'words') {
  if (quietLog) process.stdout.write('Loading the local chain cache...\n');
  await chain.init();
}
const wallet = new KeyWallet(fileKeyStore(WALLET_FILE));

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((res) => rl.question(question, res));
  rl.close();
  return answer;
}
function banner(lines) {
  const w = Math.max(...lines.map((l) => l.length)) + 4;
  console.log('#'.repeat(w));
  for (const l of lines) console.log('# ' + l.padEnd(w - 4) + ' #');
  console.log('#'.repeat(w));
}

if (command === 'restore') {
  if (wallet.exists && cli.force !== 'true') {
    console.log(`A miner wallet already exists (${WALLET_FILE}).`);
    const yes = (await ask('Replace it? A copy is kept as wallet.json.bak-<date>. Type YES to continue: ')).trim();
    if (yes !== 'YES') { console.log('Nothing changed.'); process.exit(0); }
  }
  const phrase = (await ask('Type the 9 recovery words, separated by spaces: ')).trim().toLowerCase().split(/\s+/).join(' ');
  if (wallet.exists) copyFileSync(WALLET_FILE, WALLET_FILE + '.bak-' + ts().replace(/[: ]/g, '-'));
  try {
    await wallet.restore(phrase, chain);
  } catch (e) {
    console.log('Restore failed:', e.message || e);
    process.exit(1);
  }
  try { unlinkSync(join(DATA_DIR, 'miner_addr.json')); } catch { /* none */ }
  console.log(`Wallet restored (scanned the local chain cache up to height ${chain.height}). The miner continues after the last used address.`);
  process.exit(0);
}

if (!wallet.exists) {
  await wallet.createNew();
  log(`New miner wallet created: ${WALLET_FILE}`);
  if (!quietLog) {
    banner([
      'NEW WALLET CREATED - WRITE DOWN YOUR 9 RECOVERY WORDS NOW:',
      IS_WIN ? 'run show_words.bat' : 'run ./words.sh   (HiveOS: /hive/miners/custom/blunminer/words.sh)',
      'Without these words the mined BLUN cannot be recovered.',
    ]);
  }
}
if (!wallet.ready) { log('ERROR: this wallet is locked with a PIN; the miner needs an unlocked wallet'); process.exit(3); }

if (command === 'words') {
  banner([
    'BLOKUN MINER WALLET - 9 RECOVERY WORDS',
    'Never share them. Anyone who has them can spend your BLUN.',
  ]);
  console.log('\n   ' + wallet.phrase + '\n');
  console.log('To spend: restore these words in the official Blokun app (blokun.org),');
  console.log('then send ALL the coins in one payment to your main wallet.');
  process.exit(0);
}

// ------------------------------------------------------------------ reward address
const ADDR_FILE = join(DATA_DIR, 'miner_addr.json');
let minerAddr = null;
function usedAddresses() {
  const s = new Set();
  for (const outs of chain.allOutputs.values()) for (const o of outs) s.add(toHex(o.addr));
  for (const m of chain.mempool.values()) for (const o of m.tx.outputs) s.add(toHex(o.addr));
  return s;
}
async function setAddress(addr, why) {
  minerAddr = addr;
  const hex = toHex(addr);
  const text = await addressToText(addr);
  const index = wallet.state.keys[hex]?.index ?? null;
  writeJson(ADDR_FILE, { hex, text, index, since: ts() });
  if (!quietLog) log(`reward address ${text} (wallet index ${index}${why ? ', ' + why : ''})`);
}
async function freshAddress(why) {
  const used = usedAddresses();
  for (let i = 0; i < 1000; i++) {
    const a = await wallet.newAddress('minerar');
    if (!used.has(toHex(a))) return setAddress(a, why);
  }
  throw new Error('no unused address found in 1000 keys');
}
async function ensureAddress() {
  const saved = readJson(ADDR_FILE, null);
  if (!minerAddr && saved?.hex && wallet.isMine(saved.hex)) await setAddress(fromHex(saved.hex), 'resumed');
  if (!minerAddr) { await freshAddress('new'); return; }
  if (usedAddresses().has(toHex(minerAddr))) await freshAddress('previous one already received coins');
}

if (command === 'address') {
  await ensureAddress();
  console.log(readJson(ADDR_FILE, {}).text);
  process.exit(0);
}
if (command === 'balance') {
  const b = wallet.balance(chain);
  const foundList = readJson(join(DATA_DIR, 'found.json'), []);
  const main = foundList.filter((f) => chain.best[f.height] === f.hex).length;
  console.log(`Local chain cache: height ${chain.height}, tip ${new Date(chain.tip.header.time * 1000).toISOString()}`);
  console.log(`Spendable : ${fmt(b.spendable)} BLUN`);
  console.log(`Immature  : ${fmt(b.immature)} BLUN  (block rewards need ${NET.coinbaseMaturity} confirmations)`);
  console.log(`Blocks found by this miner: ${main} on the main chain (${foundList.length} submitted)`);
  console.log('(The cache is only up to date while the miner runs.)');
  process.exit(0);
}

// ------------------------------------------------------------------ found blocks
const FOUND_FILE = join(DATA_DIR, 'found.json');
const found = readJson(FOUND_FILE, []);
function ourStats() {
  let main = 0, value = 0;
  for (const f of found) if (chain.best[f.height] === f.hex) { main++; value += f.reward; }
  return { submitted: found.length, onMainChain: main, rewardBLUN: value / COIN };
}

// ------------------------------------------------------------------ engine
let stopping = false;
const engine = { proc: null, devices: new Map(), total: 0, restarts: 0, startedAt: 0 };
const jobs = new Map();
let jobSeq = 0, currentJob = null, mining = false, lastJobLine = null;

function startEngine() {
  const args = engineArgs();
  const env = gpuEnv();
  log(`engine: GPUs ${env.CUDA_VISIBLE_DEVICES ?? 'all'} ${args.join(' ')}`.trim());
  engine.startedAt = Date.now();
  engine.proc = spawn(ENGINE, args, { cwd: ROOT, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  createInterface({ input: engine.proc.stdout }).on('line', (line) => onEngineLine(line.trim()));
  createInterface({ input: engine.proc.stderr }).on('line', (l) => log('engine stderr:', l));
  engine.proc.on('error', (err) => log('engine error:', err.message));
  engine.proc.on('exit', (code) => {
    log('engine stopped, code', code);
    engine.proc = null; engine.total = 0;
    for (const d of engine.devices.values()) d.hs = 0;
    if (stopping) return;
    engine.restarts = Date.now() - engine.startedAt < 60_000 ? engine.restarts + 1 : 0;
    const wait = Math.min(60, 10 * (1 + engine.restarts));
    log(`restarting the engine in ${wait} s`);
    setTimeout(() => { if (!stopping) startEngine(); }, wait * 1000);
  });
  engine.proc.stdin.on('error', () => {});
  if (mining && lastJobLine) sendLine(lastJobLine);
}
function sendLine(line) { try { engine.proc?.stdin.write(line + '\n'); } catch { /* restarting */ } }

function onEngineLine(line) {
  if (!line) return;
  const sp = line.indexOf(' ');
  const kind = sp < 0 ? line : line.slice(0, sp);
  const rest = sp < 0 ? '' : line.slice(sp + 1);
  if (kind === 'RATE') {
    const [dev, hs] = rest.split(' ');
    const d = engine.devices.get(dev);
    if (d) d.hs = Number(hs) || 0;
    return;
  }
  if (kind === 'TOTAL') { engine.total = Number(rest) || 0; return; }
  if (kind === 'FOUND') { const [id, hdr, dev] = rest.split(' '); void onFound(id, hdr, dev); return; }
  if (kind === 'READY') {
    // READY <dev> <name with spaces> lanes=<n> bus=<pci> cc=<x.y> image=<...>
    const m = /^(\d+)\s+(.*?)\s+lanes=(\d+)\s+bus=(\S+)(?:\s+cc=(\S+))?(?:\s+image=(.*))?$/.exec(rest);
    if (m) {
      engine.devices.set(m[1], { dev: Number(m[1]), name: m[2], lanes: Number(m[3]), bus: m[4], cc: m[5] || '', hs: 0 });
      log(`GPU ready: #${m[1]} ${m[2]} bus ${m[4]} compute ${m[5] || '?'} lanes ${m[3]} (${(Number(m[3]) * 4 / 1024).toFixed(1)} GB) kernels ${m[6] || '?'}`);
    } else log('engine:', line);
    return;
  }
  if (kind === 'LOG') { log('engine:', rest); return; }
  log('engine:', line);
}

// ------------------------------------------------------------------ jobs
let jobTimer = null, jobPending = null;
function scheduleJob(reason, delay = 0) {
  if (jobTimer) { jobPending = jobPending || reason; return; }
  jobTimer = setTimeout(() => { jobTimer = null; const r = jobPending || reason; jobPending = null; void newJob(r); }, delay);
}
async function newJob(reason) {
  if (!mining || !engine.proc) return;
  await ensureAddress();
  const tpl = await chain.template(minerAddr, 'BlunMiner');
  const id = String(++jobSeq);
  jobs.set(id, tpl);
  for (const k of jobs.keys()) if (Number(k) < jobSeq - 8) jobs.delete(k);
  currentJob = { id, height: tpl.height, tip: chain.tipHex, at: Date.now() };
  lastJobLine = `JOB ${id} ${toHex(tpl.headerBytes)} ${toHex(targetBytes(tpl.target))}`;
  sendLine(lastJobLine);
  if (reason !== 'refresh') log(`job ${id}: height ${tpl.height}, ${tpl.txs.length} tx (${reason})`);
}

async function onFound(id, headerHex, devInfo) {
  const tpl = jobs.get(id);
  if (!tpl) { log('share for an unknown job', id); return; }
  const h = fromHex(headerHex);
  const header = { ...tpl.header, nonce: h.slice(73, 81) };
  const bytes = encodeBlock(header, tpl.txs);
  const r = await chain.addBlock(bytes);
  const line = `BLOCK FOUND height ${tpl.height} job ${id} ${devInfo || ''} -> ${r.status}${r.reason ? ' (' + r.reason + ')' : ''} ${r.hex || ''}`;
  log(line);
  try { appendFileSync(join(LOG_DIR, 'found.log'), `[${ts()}] ${line}\n`); } catch { /* disk */ }
  if (r.status === 'aceito') {
    found.push({ height: tpl.height, hex: r.hex, reward: tpl.reward + tpl.fees, addr: toHex(minerAddr), at: ts() });
    writeJson(FOUND_FILE, found);
    if (chain.best[tpl.height] === r.hex) await freshAddress('previous one won a block');
    scheduleJob('our block');
  }
}

// ------------------------------------------------------------------ nostr
const { NostrSync } = await imp('transport/nostr.js');
if (typeof globalThis.WebSocket !== 'function') {
  log('ERROR: this Node.js has no WebSocket (Node 22 or newer is needed)');
  process.exit(2);
}
const kv = fileKV(join(DATA_DIR, 'kv.json'));
let lastConnected = 0;
const sync = new NostrSync(chain, {
  store: kv,
  onStatus: (s) => { if (s.connected > 0) lastConnected = Date.now(); },
});
chain.onChange((ev) => {
  if (!mining) return;
  if ((ev.type === 'block' || ev.type === 'sync') && currentJob && chain.tipHex !== currentJob.tip) scheduleJob(`new tip ${chain.height}`);
  else if (ev.type === 'tx' && chain.mempool.has(ev.txidHex)) scheduleJob('new transaction', 3000);
});
sync.start();
log('Nostr relays:', sync.relays.join(' '));
log(`local chain: height ${chain.height}; wallet ${WALLET_FILE}`);

// ------------------------------------------------------------------ status
function netRate() {
  const n = Math.min(30, chain.height);
  if (n < 2) return 0;
  const a = chain.entryAt(chain.height - n), b = chain.tip;
  const w = b.work - a.work;                       // entry.work is cumulative
  const dt = b.header.time - a.header.time;
  return dt > 0 ? Number(w) / dt : 0;
}
const startedAt = Date.now();
function writeStatus() {
  const tip = chain.tip;
  const devices = [...engine.devices.values()].sort((x, y) => x.dev - y.dev);
  const st = {
    at: new Date().toISOString(), version: VERSION, network: NET.id, mining,
    uptime: Math.round((Date.now() - startedAt) / 1000),
    height: chain.height, tipTime: new Date(tip.header.time * 1000).toISOString(),
    relaysConnected: sync.connected,
    hs: engine.proc ? engine.total : 0,
    devices: devices.map((d) => ({ dev: d.dev, name: d.name, bus: d.bus, lanes: d.lanes, hs: engine.proc ? d.hs : 0 })),
    networkHs: Math.round(netRate()),
    difficultyWork: Number(workOf(tip.target)),
    reward: blockReward(chain.height + 1) / COIN,
    ours: ourStats(),
    address: readJson(ADDR_FILE, {}).text,
  };
  try { writeJson(STATUS_FILE, st); } catch { /* disk */ }
  return st;
}

// ------------------------------------------------------------------ main loop
function shutdown(why) {
  if (stopping) return;
  stopping = true;
  log(`stopping (${why})`);
  sendLine('QUIT');
  try { sync.stop?.(); } catch { /* ok */ }
  try { writeStatus(); } catch { /* ok */ }
  setTimeout(() => { try { engine.proc?.kill(); } catch { /* ok */ } process.exit(0); }, 3000);
}
process.on('SIGINT', () => shutdown('Ctrl+C'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGHUP', () => shutdown('SIGHUP'));

startEngine();
let lastHeight = -1, stableSince = Date.now(), lastStatusLog = 0, lastStatusWrite = 0;
let behindSince = 0, behindTip = '', ignoredReported = 0, lastWaitLog = 0;
function announcedHeight() { const h = sync.reportedHeight || 0; return h > ignoredReported ? h : 0; }
function tipAgeMs() { try { return Date.now() - chain.tip.header.time * 1000; } catch { return Infinity; } }
setInterval(() => {
  if (stopping) return;
  if (existsSync(join(DATA_DIR, 'stop.flag'))) {
    try { unlinkSync(join(DATA_DIR, 'stop.flag')); } catch { /* ok */ }
    shutdown('stop.flag');
    return;
  }
  if (chain.height !== lastHeight) { lastHeight = chain.height; stableSince = Date.now(); }
  const relaysOk = sync.connected > 0 || Date.now() - lastConnected < 120_000;
  // never mine below the height announced by the relays: a stalled download must not start a private side branch
  const ann = announcedHeight();
  const lag = ann > 0 ? ann - chain.height : 0;
  if (lag > (mining ? 3 : 1)) {
    if (!behindSince) { behindSince = Date.now(); behindTip = chain.tipHex; }
    // anyone can tag an event with a fake height: if other miners' blocks keep extending our chain
    // for 15 min while we wait, the tip is current and the announced height is bogus
    if (Date.now() - behindSince > 900_000 && chain.tipHex !== behindTip && tipAgeMs() < 1_800_000) {
      ignoredReported = sync.reportedHeight;
      behindSince = 0;
      log(`announced height ${sync.reportedHeight} not reached after 15 min while other miners' blocks keep arriving: ignored as bogus`);
    }
  } else behindSince = 0;
  const caughtUp = ann > 0 ? chain.height >= ann - 1
    : (tipAgeMs() < 3_600_000 || Date.now() - startedAt > 900_000);   // nothing announced yet: recent tip, or 15 min of waiting
  const ready = relaysOk && lastConnected > 0 && caughtUp && Date.now() - stableSince > 20_000;
  if (!mining && !ready && relaysOk && Date.now() - lastWaitLog > 60_000 && Date.now() - startedAt > 30_000) {
    lastWaitLog = Date.now();
    log(`waiting for sync: local height ${chain.height}, relays announce ${ann || '?'} (no mining until caught up)`);
  }
  if (!mining && ready && engine.proc) {
    mining = true;
    log(`chain synced: height ${chain.height} (relays announce ${ann || '?'}), ${sync.connected} relay(s) -> mining`);
    void newJob('start');
  } else if (mining && ann > 0 && lag > 3) {
    mining = false;
    sendLine('IDLE');
    log(`${ann - chain.height} block(s) behind the relays (local ${chain.height}, announced ${ann}): paused until synced`);
  } else if (mining && !relaysOk) {
    mining = false;
    sendLine('IDLE');
    log('no relay for 2 minutes: paused (no mining on an isolated chain)');
  }
  if (mining && currentJob && Date.now() - currentJob.at > 30_000) void newJob('refresh');
  if (Date.now() - lastStatusWrite > 10_000) {
    lastStatusWrite = Date.now();
    const st = writeStatus();
    if (Date.now() - lastStatusLog > 60_000) {
      lastStatusLog = Date.now();
      const per = st.devices.map((d) => `#${d.dev} ${Math.round(d.hs)}`).join(' | ');
      const share = st.networkHs > 0 ? ` (${(100 * st.hs / st.networkHs).toFixed(1)} % of the network)` : '';
      log(`height ${st.height} | relays ${st.relaysConnected} | ${Math.round(st.hs)} H/s${per ? ' [' + per + ']' : ''} | network ~${st.networkHs} H/s${share} | blocks ${st.ours.onMainChain} (${st.ours.rewardBLUN} BLUN)`);
    }
  }
}, 2000);
