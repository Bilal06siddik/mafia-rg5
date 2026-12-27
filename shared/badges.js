// Badges for the player card, worked out from the group's records. `p`: one entry of the record book, `all`: every entry.
const dreamSum = (p) => Object.values(p.dreams || {}).reduce((a, b) => a + b, 0);
const top = (p, all, of) => of(p) > 0 && all.every((q) => of(q) <= of(p));
export const dreamPoints = dreamSum;
export function badgesOf(p, all = []) {
  if (!p) return []; const list = [], give = (icon, name, why) => list.push({ icon, name, why });
  if (top(p, all, (q) => q.won) && p.won > 1) give('👑', 'Champion', 'Most wins of the group');
  if (top(p, all, dreamSum)) give('🌙', 'King of dreams', 'Most dream points of the group');
  if (top(p, all, (q) => q.goals)) give('⚽', 'Top scorer', `${p.goals} football ${p.goals === 1 ? 'goal' : 'goals'}`);
  if (p.mafiaWon >= 3) give('🕴️', 'Godfather', `Won ${p.mafiaWon} matches as Mafia`);
  if (p.best >= 3) give('🏆', 'Star player', `Best player ${p.best} times`);
  if (p.won >= 10) give('🥇', 'Winner', `${p.won} wins`); else if (p.won >= 1) give('🎉', 'First win', 'Won a match');
  if (p.played >= 20) give('🪑', 'Regular', `${p.played} matches`);
  if (p.survived >= 5) give('🛡️', 'Survivor', `Alive at the end ${p.survived} times`);
  if (p.lost >= 5 && p.lost > p.won * 2) give('🍀', 'Out of luck', `${p.lost} losses. It will turn!`);
  if (Object.keys(p.dreams || {}).length >= 15) give('🎮', 'Dream explorer', 'Played 15 different dreams');
  return list;
}
