# v0.22.0: wardrobe, new houses and a livelier village

**Your look**
- The lobby has a wardrobe: 20 new ready-made characters and the 5 original ones, on a large preview you can turn.
- Or build your own from separate pieces: 22 heads, 27 hats, 24 outfits, 11 face items, 9 back items, 9 neck items and 6 things to hold.
- Skin (8), hair (12) and three clothing colours (20 each). Random mix, Reset, Cancel and Wear this.
- Your look is remembered on your computer. Everybody sees it in the lobby, at the table, in the village and while watching, and it stays after a reconnect. It is locked once a match starts and has no link to roles.
- Bots take looks nobody else is wearing.

**Movement**
- Waving, pointing, raising a hand, shrugging and saying no are new movements. They also work while you walk or sit at the table. Shrug and No are new on the emote wheel.
- Crouching bends the knees properly, standing and walking.
- Walking and running keep the same foot forward when you change speed.
- Hats and bags come off in bed. Canes and lanterns are put away when you sit, sleep, crouch or dance.

**Village**
- Ten house looks: thatched cottage, dark timber, desert, stone and timber, snowy, light timber, medieval, elegant, old rustic, dark mysterious. Walls, rooms, doors, windows and collisions are in the same places as before.
- Benches, flower beds, a cart, bushes, wood piles, signposts, barrels, fences and hanging flowers. Each house has its own item beside the door. All are low, and none stands on a path.
- The meeting table has candles, books and a wreath, all low enough to see everyone. Lanterns and candles glow at night.

**Narrator**
- New room option **Narrator calls each role**, on by default: everyone hears "Mafia, wake up", "Doctor, go back to sleep" and so on. Roles that are out are still called. Switched off, night turns stay secret as in v0.19.

**Fixed after ten AI testers played it**
- A player in the lobby no longer gets stuck when a new house appears where they stand.
- Two tabs of one browser can no longer take two seats and mix them up.
- A room no longer gets stuck with a host who is offline.
- Reloading just before dawn no longer shows who died, and nobody can look up far doors at night.
- With clues switched off, the morning shows no footprints. With night walks off, none are made.
- A shared clue from an earlier day is marked as gone. Using a lamp by day no longer counts as a clue.
- A dead player who leaves can no longer be best player. Lamps and windows from the last match no longer carry over.
- People who start watching in the morning see the footprints too.
- Switching back to your last look while the new one loads works, and the Colours tab keeps its place.
- The Detective's bed now says "Sleep without checking anyone" until a choice is made.
- The mouse stays free on the results screen, and messages no longer cover the ghost sign.
- The lobby says when there are too few players for the Medium.

**Under the hood**
- The server accepts only looks from its own list.
- Each dressed player is drawn as one object, and only the pieces in use are downloaded.
- Everything new was modelled in Blender. Sources: `tools/blender/` (`docs/ASSETS.md` explains them).

This version includes everything up to v0.21.7. Rules, roles and timers did not change.
