# v0.21.3: fair matches with 5 and 6 players
- A match can start with 5 players.
- The Mafia sleeps through the first night, so nobody dies before the first vote. The Doctor and the Detective still wake up, and the Doctor's first choice does not count against picking the same player again.
- `npm run balance` now plays the game's real rules. The old tool ignored the clue from open doors, so it made the village look weaker than it is.
