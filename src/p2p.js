// Peer-to-peer play for the desktop app. The host's app runs the game server (host.worker.js); each friend gets a direct WebRTC
// channel to that app, and the channel carries exactly what a WebSocket to a server would. So the game itself does not know the difference.
// WebRTC needs one exchange before two computers can talk: the host's invite text goes to the friend, the friend's reply goes back.
// Either people carry those two texts themselves, or a room code does it for them through public relays (see "Room codes").
import { WebSocket as WebSocketTransport } from 'engine.io-client';
import { meet } from './relay.js';
import { RTC } from '../shared/ice.js';
import { cleanCode, packText, sameGame, unpackText } from '../shared/invite.js';
import { getBookId, readSavedBooks, saveRecordBook } from './records.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until this computer's addresses are in the description, so that one text holds everything. */
async function described(pc) {
  if (pc.iceGatheringState !== 'complete') await Promise.race([new Promise((r) => pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r())), wait(4000)]);
  return pc.localDescription.sdp;
}
function channelOf(pc) {
  const channel = pc.createDataChannel('game', { negotiated: true, id: 1 }), opened = new Promise((ok, no) => { channel.addEventListener('open', () => ok(channel)); channel.addEventListener('close', () => no(new Error('closed'))); });
  opened.catch(() => {}); channel.addEventListener('close', () => pc.close()); return { channel, opened };
}

/** Host: one invite for one friend. Gives { text, accept(reply), opened, cancel }. */
export async function createInvite(room) {
  const pc = new RTCPeerConnection(RTC), { channel, opened } = channelOf(pc);
  await pc.setLocalDescription(await pc.createOffer());
  const text = await packText({ kind: 'invite', room, version: __VERSION__, sdp: await described(pc) });
  return { text, opened, cancel: () => { channel.close(); pc.close(); }, async accept(reply) { const r = await unpackText(reply); if (r?.kind !== 'reply') throw new Error('not a reply'); await pc.setRemoteDescription({ type: 'answer', sdp: r.sdp }); } };
}
/** Friend: answers an invite. Gives { text, opened, cancel }, where the text has to reach the host. */
export async function answerInvite(invite) {
  if (!sameGame(invite.version, __VERSION__)) throw new Error(`Your friend plays version ${invite.version} and you have ${__VERSION__}. Restart the game on both computers to update.`, { cause: 'version' });
  const pc = new RTCPeerConnection(RTC), { channel, opened } = channelOf(pc);
  await pc.setRemoteDescription({ type: 'offer', sdp: invite.sdp }); await pc.setLocalDescription(await pc.createAnswer());
  return { text: await packText({ kind: 'reply', sdp: await described(pc) }), opened, cancel: () => { channel.close(); pc.close(); } };
}

/** The game server inside this app. connect() gives a new connection to it, shaped like a data channel. */
export function startHost() {
  const worker = new Worker(new URL('./host.worker.js', import.meta.url), { type: 'module' }); worker.onerror = (e) => console.warn(`the game server stopped: ${e.message}`);
  worker.onmessage = ({ data }) => { if (data?.type === 'saveRecordBook' && data.bookId && data.data) saveRecordBook(data.bookId, data.data); };
  worker.postMessage({ type: 'initRecords', bookId: getBookId(), books: readSavedBooks() });
  return { connect() {
    const { port1, port2 } = new MessageChannel(), pipe = new EventTarget(); let open = true; worker.postMessage(null, [port2]);
    const end = () => { if (open) { open = false; pipe.dispatchEvent(new Event('close')); } };
    port1.onmessage = ({ data }) => { if (data === null) { end(); port1.close(); } else pipe.onmessage?.({ data }); };
    pipe.send = (text) => { if (open) port1.postMessage(text); }; pipe.close = () => { if (open) port1.postMessage(null); end(); }; return pipe;
  } };
}
/** Host: joins a friend's channel to the game server, message by message. */
export function bridge(channel, pipe) {
  channel.onmessage = ({ data }) => { if (typeof data === 'string') pipe.send(data); };
  pipe.onmessage = ({ data }) => { if (channel.readyState === 'open') channel.send(data); };
  pipe.addEventListener('close', () => channel.close()); channel.addEventListener('close', () => pipe.close());
}

/** A Socket.IO transport whose "WebSocket" is the channel that `dial(signal)` returns: to a friend's computer, or to the game server in this app. */
export const channelTransport = (dial) => class extends WebSocketTransport {
  createSocket() {
    const stop = new AbortController(); let channel = null;
    const socket = { send: (data) => channel?.send(data), close: () => { stop.abort(); channel?.close(); } };
    dial(stop.signal).then((c) => {
      if (stop.signal.aborted) return c.close(); channel = c;
      c.onmessage = (e) => socket.onmessage?.(e); c.addEventListener('close', () => socket.onclose?.({ code: 1006 })); socket.onopen?.();
    }, (e) => { if (!stop.signal.aborted) socket.onerror?.(e); });
    return socket;
  }
};

// ---- Room codes ----------------------------------------------------------------------------------------------------------
// The same invite and reply, carried by the relays (relay.js) instead of by people: the friend says hello until the host answers.

/** Host: hands the channel of everyone who knows the code to letIn(). Returns a function that stops it; friends already connected stay. */
export async function hostByCode(code, letIn) {
  const waiting = new Map();
  const place = await meet(cleanCode(code), async ({ type, from, text }) => {
    if (typeof from !== 'string') return; const had = waiting.get(from);
    if (type === 'reply') return had?.invite.then((i) => i.accept(text)).catch(() => {}); // a repeated reply changes nothing
    if (type !== 'hello' || (!had && waiting.size >= 24)) return;
    if (!had) {
      const invite = createInvite(code), forget = () => { if (waiting.delete(from)) invite.then((i) => i.cancel(), () => {}); }, late = setTimeout(forget, 60000);
      waiting.set(from, { invite }); invite.then((i) => i.opened).then((channel) => { clearTimeout(late); waiting.delete(from); letIn(channel); }, forget);
    }
    const { text: mine } = await waiting.get(from).invite; place.say({ type: 'invite', to: from, text: mine });
  });
  return () => place.close();
}

/** Friend: finds the host of a room code and returns the open channel. */
export async function dialByCode(code, signal) {
  const from = crypto.randomUUID(); let answer = null, timer, place, done = false;
  try {
    return await new Promise((ok, no) => {
      signal.addEventListener('abort', () => no(new Error('stopped')));
      meet(cleanCode(code), async ({ type, to, text }) => {
        if (type !== 'invite' || to !== from) return;
        try { answer ??= unpackText(text).then(answerInvite); const mine = await answer; place.say({ type: 'reply', from, text: mine.text }); ok(await mine.opened); } catch (e) { no(e); }
      }).then((p) => { place = p; if (done) return p.close(); const hello = () => { if (!answer) p.say({ type: 'hello', from }); }; timer = setInterval(hello, 1500); hello(); }, no);
    });
  } catch (e) { answer?.then((a) => a.cancel(), () => {}); throw e; } finally { done = true; clearInterval(timer); place?.close(); }
}
