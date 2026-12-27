// A tiny meeting place for the host and the friends of one room code. Messages go through public Nostr relays: independent servers
// that pass short texts on to whoever listens. Any one of them is enough. They see only encrypted text under a name that cannot be
// traced back to the code, because making that name is slow on purpose and nobody can try out all codes.
import { schnorr } from '@noble/secp256k1';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.snort.social', 'wss://nostr.mom', 'wss://relay.nostr.net', 'wss://nostr.data.haus', 'wss://yabu.me'];
const KIND = 27519; // 20000-29999: relays pass these on and do not keep them
const bytes = (text) => new TextEncoder().encode(text), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const toText = (b) => btoa(String.fromCharCode(...b)), fromText = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
// Own relays, comma-separated, in case the public ones are blocked (also used for tests).
const relays = () => { try { const own = localStorage.getItem('rg5.relays'); if (own) return own.split(','); } catch { /* private mode */ } return RELAYS; };

/** Joins the meeting place of a code. `hear(message, sender)` gets what others say; the sender is a key made for this visit. Gives { say(message), close, reached() }. */
export async function meet(code, hear) {
  const secret = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('mafia-rg5 room'), iterations: 600000 }, secret, 512));
  const topic = hex(bits.slice(0, 32)), key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const me = schnorr.keygen(), pubkey = hex(me.publicKey), seen = new Set(), sockets = new Set(); let closed = false;

  async function receive(event) {
    if (event?.pubkey === pubkey || typeof event?.content !== 'string' || event.content.length > 20000 || seen.has(event.id)) return;
    seen.add(event.id); if (seen.size > 2000) seen.delete(seen.values().next().value);
    let message; try { const b = fromText(event.content); message = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return; } // not from someone with the code
    if (!closed && message && typeof message === 'object') hear(message, event.pubkey);
  }
  function connect(url, tries = 0) {
    if (closed) return; let ws; try { ws = new WebSocket(url); } catch { return; }
    sockets.add(ws); ws.onopen = () => { tries = 0; ws.send(JSON.stringify(['REQ', 'rg5', { kinds: [KIND], '#x': [topic] }])); };
    ws.onmessage = ({ data }) => { try { const [type, , event] = JSON.parse(data); if (type === 'EVENT') receive(event); } catch { /* not for us */ } };
    ws.onclose = () => { sockets.delete(ws); if (!closed) setTimeout(() => connect(url, tries + 1), Math.min(60000, 2000 * 2 ** tries)); };
  }
  relays().forEach((url) => connect(url));
  return {
    async say(message) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes(JSON.stringify(message))));
      const event = { pubkey, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [['x', topic]], content: toText(new Uint8Array([...iv, ...sealed])) };
      const id = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))));
      const packet = JSON.stringify(['EVENT', { ...event, id: hex(id), sig: hex(await schnorr.signAsync(id, me.secretKey)) }]);
      for (const ws of sockets) if (ws.readyState === 1) ws.send(packet);
    },
    reached: () => [...sockets].filter((ws) => ws.readyState === 1).length,
    close() { closed = true; for (const ws of sockets) ws.close(); }
  };
}
