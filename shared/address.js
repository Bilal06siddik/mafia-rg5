/**
 * Reads what a player typed or pasted to reach a friend's game: "192.168.1.20", "192.168.1.20:3001" or a whole invite link.
 * Returns { url, room } (room is '' when the text has no code), or null when it is not a usable address.
 */
export function readAddress(text) {
  const typed = String(text ?? '').trim(); if (!typed || /\s/.test(typed)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed);
  const local = /^(localhost|\d+\.\d+\.\d+\.\d+|[^/:?#]+\.local|[^/:?#.]+)(?=[:/?#]|$)/i.test(typed); // a computer on the same network, not a website
  let u; try { u = new URL(hasScheme ? typed : `${local ? 'http' : 'https'}://${typed}`); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname || u.username || u.password) return null;
  if (!hasScheme && local && !/^[^/?#]*:\d+/.test(typed)) u.port = '3001'; // the port the game uses unless it is taken
  const room = (u.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return { url: u.origin, room: room.length === 6 ? room : '' };
}
