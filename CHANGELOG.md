# Changelog

## 1.0.2 (2026-12-13)
- First-sync fix: with 1.0.1 a new install could stay stuck for good (height stuck at 130, 216...) while the
  relays announced the real height. Three causes in the Blokun sync code (`src/transport/nostr.js`):
  - blocks were downloaded by height starting at the local tip. A long side branch mined by isolated 1.0.0
    miners and published on the relays (heights 18-216, more work than the real chain up to height 365) pulled
    the local tip up, so the real chain's blocks below it were never requested;
  - a block received before its parent and dropped by the 256-orphan cap was remembered as "seen" and ignored
    forever when a relay sent it again;
  - 32 heights per request could hit the relays' 500-event limit (every block is republished many times).
  Fix: a height cursor walks every height from the start independently of the local tip (16 heights per
  request, at most 64 above the highest valid block held), blocks are applied lowest height first, dropped
  orphans are accepted again, and after one minute without a new block the cursor goes back 256 heights.
  Tested from an empty chain: synced to the real tip (542) in about 60 s; Blokun tests pass.
- The patched file ships in `blokun-patch/src/transport/nostr.js` (Blokun a8c50dc + this fix).
- Miners already on a side branch move back to the real chain by themselves after the update.
- GPU engine (`blun_gpu`, `blun_gpu.exe`) and Node.js runtime unchanged (same SHA-256 as 1.0.0 and 1.0.1).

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
