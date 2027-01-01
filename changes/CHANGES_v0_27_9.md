# v0.27.9: Mafia balance overhaul, Detective night walk, close-range sounds, and optional framing

**Streamlined journal & close-range bed sounds**
- Removed the **Evidence** tab, the `Clues` rule, the `R` inspect keybind, and all auto-written night sound/door/window/lamp clues. Doors left open at dawn remain physically visible in the village.
- Kept **Votes**, **Players**, **Roles**, and **Letter** tabs in the Journal (`N`). Detective investigation results now appear under **Roles** (`Your investigations`) as well as on the target list.
- Bed sounds now play only when an active night role (Mafia, Doctor, Detective, or Bodyguard) is right outside your house (`7.5 m` max) as a fun spooky gimmick, without revealing locations in a log.

**Detective walks at night**
- With **Night walks** on, the Detective now walks to a player's front porch (`E` to investigate) with house markers and number keys, matching the Doctor and Bodyguard.

**Doctor & Mafia balance**
- **Doctor self-protect** is now capped at once per match (button shows `Myself (1 left, stay in bed)` and disables to `Myself (used)` after use).
- Added an optional **Mafia can frame** rule under **Roles** (off by default). Twice per match (max once per night, picked remotely during the Mafia turn), the Mafia can frame a living non-target player so they read as `MAFIA` to the Detective for that night only.
