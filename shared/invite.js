/** Upper case, and only the characters a room code can have. */
export const cleanCode = (text) => String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

const MARK = 'RG5-';
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** Turns { kind, room, version, sdp } into one line that survives any chat app. */
export async function packText(data) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'));
  return MARK + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
/** The reverse. Accepts line breaks and words around the text. Returns null when it is not one of ours. */
export async function unpackText(text) {
  const found = /RG5-([\w-]{40,8000})/.exec(String(text ?? '').replace(/\s+/g, '')); if (!found) return null;
  try {
    const bytes = Uint8Array.from(atob(found[1].replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)), data = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw'))));
    return ['invite', 'reply'].includes(data?.kind) && typeof data.sdp === 'string' ? data : null;
  } catch { return null; }
}

/** What the player put into the join box: { kind: 'code', code } (also from a link with ?room=), { kind: 'text', text } for an invite text, or null. */
export function readJoin(typed) {
  const text = String(typed ?? '').trim();
  if (text.replace(/\s+/g, '').includes(MARK)) return { kind: 'text', text };
  const code = /^[a-z0-9]{6}$/i.test(text) ? text : /[?&]room=([a-z0-9]{6})(?![a-z0-9])/i.exec(text)?.[1];
  return code ? { kind: 'code', code: cleanCode(code) } : null;
}

/** Host and friend need the same rules: 0.19.1 and 0.19.4 fit together, 0.19 and 0.20 do not. */
export const sameGame = (a, b) => String(a).split('.').slice(0, 2).join('.') === String(b).split('.').slice(0, 2).join('.');

/** A game in the server finder, as any stranger may have sent it: only what we show, in the form we expect, or null. */
export function cleanListing(said) {
  const count = (n, most) => (Number.isInteger(n) && n >= 0 && n <= most ? n : null), max = count(said?.max, 12), players = count(said?.players, max ?? 0), bots = count(said?.bots, players ?? 0);
  if (typeof said?.code !== 'string' || typeof said.version !== 'string' || !/^[A-Z0-9]{6}$/.test(said.code) || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(said.version) || !max || !players || bots === null) return null;
  const host = String(said.host ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 18) || 'Guest';
  return { code: said.code, host, players, bots, max, playing: said.playing === true, version: said.version };
}
