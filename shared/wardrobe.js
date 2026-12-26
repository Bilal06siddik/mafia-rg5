// Everything a player may wear. Used by the browser (menus, drawing) and the server (validation), so an unknown item never gets in.
// A look travels as one short text: "w:head.hat.outfit.face.back.neck.hand:skin.hair.main.second.trim" (colours are palette numbers).
export const SLOTS = ['head', 'hat', 'outfit', 'face', 'back', 'neck', 'hand'];
export const ITEMS = {
  head: { hero: 'Side swept', elder: 'Grey beard', bun: 'Low bun', long: 'Long hair', hooded: 'Hood', slick: 'Slicked back', curls: 'Curls', gent: 'Moustache', sage: 'Long beard', braids: 'Braids', bob: 'Bob cut', spikes: 'Spiky', topknot: 'Topknot', ponytail: 'Ponytail', bald: 'Bald', waves: 'Long waves', keffiyeh: 'Desert wrap', veil: 'Headscarf', ninja: 'Face wrap', royalbeard: 'Royal beard', mohawk: 'Mohawk', deephood: 'Deep hood' },
  hat: { none: 'Nothing', knighthelm: 'Knight helmet', bear: 'Bear hood', witch: 'Pointed hat', nemes: 'Royal nemes', jackal: 'Jackal helmet', crown: 'Crown', tiara: 'Tiara', greathelm: 'Great helm', plaguehat: 'Wide black hat', tophat: 'Top hat', fedora: 'Fedora', deerstalker: 'Deerstalker', bonnet: 'Flower hat', starhat: 'Star hat', feathercap: 'Feather cap', horned: 'Horned helmet', kabuto: 'Kabuto', neonvisor: 'Neon headset', gogglecap: 'Goggle cap', officer: 'Officer cap', turban: 'Turban', tarboush: 'Tarboush', straw: 'Straw hat', flatcap: 'Flat cap', bandana: 'Bandana', beanie: 'Wool hat', laurel: 'Laurel wreath' },
  outfit: { knight: 'Knight', barbarian: 'Barbarian', mage: 'Mage', rogue: 'Rogue', pharaoh: 'Pharaoh', anubis_guard: 'Royal guard of Egypt', desert: 'Desert wanderer', king: 'King', paladin: 'Plate armour', plague: 'Plague coat', gentleman: 'Tailcoat', lady: 'Ball gown', trench: 'Trench coat', boss: 'Pinstripe suit', aristocrat: 'Aristocrat', archmage: 'Royal wizard', ranger: 'Forest ranger', viking: 'Viking', samurai: 'Samurai', cyber: 'Neon jacket', steampunk: 'Inventor', phantom: 'Ghostly noble', captain: 'Guard captain', traveler: 'Traveller' },
  face: { none: 'Nothing', glasses: 'Round glasses', shades: 'Dark glasses', monocle: 'Monocle', beak: 'Beaked mask', masquerade: 'Party mask', goggles: 'Goggles', bandit: 'Cloth mask', eyepatch: 'Eye patch', porcelain: 'White mask', visor: 'Neon visor', earrings: 'Gold earrings' },
  back: { none: 'Nothing', cape: 'Cape', royalcape: 'Royal cape', halfcape: 'Side cape', tattered: 'Torn cape', backpack: 'Backpack', satchel: 'Satchel', scrolls: 'Scroll case', wings: 'Clockwork wings', bow: 'Big bow' },
  neck: { none: 'Nothing', scarf: 'Scarf', bandanna: 'Neck cloth', pendant: 'Pendant', pearls: 'Pearls', ankh: 'Ankh', medal: 'Medals', bowtie: 'Bow tie', furcollar: 'Fur collar', sash: 'Sash' },
  hand: { none: 'Nothing', cane: 'Cane', staff: 'Crystal staff', lantern: 'Lantern', book: 'Old book', umbrella: 'Umbrella', crook: 'Royal crook' },
};
export const SLOT_NAMES = { head: 'Head', hat: 'Hat', outfit: 'Outfit', face: 'Face', back: 'Back', neck: 'Neck', hand: 'In hand' };
export const COLORS = {
  skin: ['#f7c8a0', '#fbd9bd', '#e8b48a', '#cf9468', '#a96f48', '#7b4a30', '#553224', '#c9d6d2'],
  hair: ['#2a2224', '#4a2f22', '#7a4a2c', '#a85a36', '#d9a75c', '#ecd8a4', '#8d8882', '#e9e6df', '#8c2f39', '#3f5f8a', '#5a7a4a', '#7a4d8a'],
  cloth: ['#b5303a', '#d9572f', '#e6a23a', '#f0cf5a', '#5e9a4a', '#2f7a5c', '#2b8a8f', '#3673b8', '#2f4a8a', '#5b4b9a', '#8a4a9a', '#c95a8a', '#8a5a3a', '#c9a878', '#efe7d6', '#9aa3a8', '#59636b', '#2b2f38', '#16171c', '#6b1f2a'],
};
export const COLOR_SLOTS = [['skin', 'Skin', 'skin'], ['hair', 'Hair', 'hair'], ['main', 'Main', 'cloth'], ['second', 'Second', 'cloth'], ['trim', 'Detail', 'cloth']];
const P = (name, head, hat, outfit, face, back, neck, hand, ...c) => ({ name, look: `w:${[head, hat, outfit, face, back, neck, hand].join('.')}:${c.join('.')}` });
/** Complete looks to start from. Names never use a role of the game. */
export const PRESETS = [
  P('Pharaoh', 'royalbeard', 'nemes', 'pharaoh', 'none', 'none', 'none', 'crook', 3, 0, 8, 7, 0),
  P('Guard of Anubis', 'bald', 'jackal', 'anubis_guard', 'none', 'none', 'none', 'none', 4, 0, 8, 0, 2),
  P('Desert Wanderer', 'keffiyeh', 'none', 'desert', 'none', 'satchel', 'none', 'none', 3, 1, 13, 14, 0),
  P('King', 'sage', 'crown', 'king', 'none', 'royalcape', 'none', 'none', 0, 7, 0, 8, 3),
  P('Plate Knight', 'hero', 'greathelm', 'paladin', 'none', 'cape', 'none', 'none', 1, 2, 8, 0, 3),
  P('Plague Healer', 'bald', 'plaguehat', 'plague', 'beak', 'none', 'none', 'lantern', 1, 0, 17, 18, 12),
  P('Gentleman', 'gent', 'tophat', 'gentleman', 'monocle', 'none', 'none', 'cane', 1, 1, 18, 19, 0),
  P('Lady', 'waves', 'bonnet', 'lady', 'none', 'none', 'pearls', 'umbrella', 1, 3, 11, 14, 19),
  P('Sleuth', 'slick', 'fedora', 'trench', 'none', 'none', 'none', 'none', 0, 1, 13, 17, 0),
  P('The Boss', 'slick', 'none', 'boss', 'shades', 'none', 'none', 'none', 2, 0, 17, 15, 0),
  P('Aristocrat', 'sage', 'none', 'aristocrat', 'glasses', 'none', 'none', 'cane', 1, 7, 5, 3, 14),
  P('Royal Wizard', 'sage', 'starhat', 'archmage', 'none', 'none', 'none', 'staff', 0, 7, 9, 8, 3),
  P('Forest Ranger', 'ponytail', 'feathercap', 'ranger', 'none', 'none', 'none', 'none', 2, 3, 5, 12, 3),
  P('Viking', 'braids', 'horned', 'viking', 'none', 'none', 'none', 'none', 1, 4, 7, 12, 0),
  P('Samurai', 'topknot', 'kabuto', 'samurai', 'none', 'none', 'none', 'none', 2, 0, 0, 18, 3),
  P('Neon Runner', 'mohawk', 'none', 'cyber', 'visor', 'none', 'none', 'none', 4, 9, 17, 16, 6),
  P('Inventor', 'curls', 'gogglecap', 'steampunk', 'none', 'wings', 'none', 'none', 1, 3, 12, 5, 0),
  P('Ghostly Noble', 'waves', 'none', 'phantom', 'porcelain', 'tattered', 'none', 'none', 7, 7, 17, 9, 14),
  P('Guard Captain', 'hero', 'officer', 'captain', 'none', 'halfcape', 'none', 'none', 2, 1, 8, 0, 0),
  P('Traveller', 'deephood', 'none', 'traveler', 'none', 'backpack', 'scarf', 'lantern', 3, 1, 12, 13, 0),
  P('Guard', 'hero', 'knighthelm', 'knight', 'none', 'cape', 'none', 'none', 0, 3, 16, 0, 12),
  P('Woodsman', 'elder', 'bear', 'barbarian', 'none', 'none', 'none', 'none', 1, 7, 12, 13, 0),
  P('Scholar', 'bun', 'witch', 'mage', 'none', 'none', 'none', 'none', 0, 2, 9, 8, 2),
  P('Wanderer', 'long', 'none', 'rogue', 'none', 'none', 'none', 'none', 1, 3, 5, 12, 13),
  P('Stranger', 'hooded', 'none', 'rogue', 'none', 'none', 'none', 'none', 0, 1, 5, 12, 4),
];
/** Up to 0.23 these five were models of their own, saved by name. Whoever still has one saved gets the same character made of pieces. */
const BEFORE = new Map([['Knight', 'Guard'], ['Barbarian', 'Woodsman'], ['Mage', 'Scholar'], ['Rogue', 'Wanderer'], ['Rogue_Hooded', 'Stranger']].map(([was, now]) => [was, PRESETS.find((p) => p.name === now).look]));
export const nameOfLook = (look) => PRESETS.find((p) => p.look === look)?.name || 'Your own look';
/** Returns the look to use when every part is known, otherwise null. It is the same text, except for the five old names. */
export function validLook(value) {
  if (typeof value !== 'string' || value.length > 160) return null;
  if (BEFORE.has(value)) return BEFORE.get(value);
  const m = /^w:([a-z_.]+):([\d.]+)$/.exec(value); if (!m) return null;
  const parts = m[1].split('.'), colors = m[2].split('.');
  if (parts.length !== SLOTS.length || colors.length !== COLOR_SLOTS.length) return null;
  if (!parts.every((id, i) => Object.hasOwn(ITEMS[SLOTS[i]], id))) return null;
  if (!colors.every((c, i) => /^(0|[1-9]\d?)$/.test(c) && Number(c) < COLORS[COLOR_SLOTS[i][2]].length)) return null;
  return value;
}
export function readLook(value) {
  value = validLook(value); if (!value) return null;
  const [, a, b] = value.split(':'), c = b.split('.').map(Number); return { ...Object.fromEntries(a.split('.').map((id, i) => [SLOTS[i], id])), ...Object.fromEntries(c.map((n, i) => [COLOR_SLOTS[i][0], n])) };
}
export const writeLook = (o) => `w:${SLOTS.map((s) => o[s]).join('.')}:${COLOR_SLOTS.map(([k]) => o[k]).join('.')}`;
/** Everybody who has not chosen gets a stable look from their name. */
export const ALL_LOOKS = PRESETS.map((p) => p.look);
export function lookFor(name = '') { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return ALL_LOOKS[h % ALL_LOOKS.length]; }
