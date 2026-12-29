# v0.27.8: fairer role dealing, synced group records, and mic diagnostics

**Fairer roles across rooms**
- Replaced the Civilian-only streak tracker with a per-role history (last 8 matches) saved on each player's device, so role fairness follows players across rooms and host changes in the desktop app.
- Uses a two-stage cooldown tuned for 6-player matches (with or without Jester): 3x+ Mafia or Detective streaks are strongly suppressed while 2x repeats stay plausible so players cannot metagame-clear last match's Mafia.

**Persistent group records**
- Desktop-hosted rooms now save and load group records persistently on disk (`localStorage`) using per-host books, and automatically sync books between players when joining a room or finishing a match without double-counting.

**Microphone troubleshooting**
- Added a **Raw mic (no filters)** option (plus an automatic one-time fallback on pure digital silence) to rescue Windows headset/Realtek drivers that conflict with Chromium's echo cancellation and noise suppression.
- Added a live, copyable **Troubleshooting details** box inside the microphone help dialog showing active device, system mute state, audio format, live/peak levels, and detected input devices.
