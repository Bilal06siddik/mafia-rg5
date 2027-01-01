# v0.27.10: quiet night 1 fix, frame count option & refund, and test fixes

**Quiet night 1 & Doctor balance**
- On a quiet first night (e.g. 5 players), the **Detective** now sleeps alongside the Mafia and gets no check.
- Doctor self-protection on a quiet first night no longer spends their 1-per-match charge (button shows `Myself (free tonight)`).

**Mafia framing polish**
- Added a **Frames per match** rule (`1` or `2`, default **`2`**) under **Rules → Roles** (dimmed when framing is off).
- If the Mafia kills the player they framed that night, the frame charge is refunded automatically and teammates are notified so another player can be framed.
- With 2 Mafia, framing now checks **every** teammate's kill pick, not only the framer's.
- Added a **`Press Tab to use the mouse`** hint inside the frame box while walking at night.

**Fixes**
- Fixed `tools/balance.mjs` crashing on `timer.unref()`.
- Fixed `recordBooks` being emitted before `RESULTS` (eliminating the `points` leak flagged by integration test B).
- Flushed look/dream/goal record saves immediately instead of waiting 3 seconds so abrupt Windows shutdowns never drop recent changes (fixes integration test 43).
