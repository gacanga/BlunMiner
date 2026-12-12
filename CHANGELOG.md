# Changelog

## 1.0.1 (2026-12-12)
- Sync fix: the miner no longer starts after a fixed delay (height unchanged for 20 s, or 90 s). It waits until
  its chain reaches the height announced by the relays, and pauses when it falls more than 3 blocks behind.
  With 1.0.0 a stalled download at start could make the miner extend an old block at low difficulty and stay
  on a private side branch (huge "% of the network", height below the explorer).
  If nothing has been announced yet, it mines when the local tip is less than 1 h old, or after 15 min.
  An announced height that is never reached while other miners' blocks keep arriving for 15 min is ignored.
- Blokun chain code updated to lumenluz/blokun commit a8c50dc (only `src/transport/nostr.js` changes):
  second official relay `wss://relay2.blokun.org`, and the live re-subscription asks for the last 20 minutes
  instead of 3 hours (the 3 h window exhausted the relays' read quota; sync could stall around height 211-212).
- GPU engine (`blun_gpu`, `blun_gpu.exe`) and Node.js runtime unchanged from 1.0.0 (same SHA-256).

## 1.0.0 (2026-12-11)
- First release.
