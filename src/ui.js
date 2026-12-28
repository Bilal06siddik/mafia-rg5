// Panels that sit on top of the 3D view: journal, results, tutorial, character picker, comfort settings.
// Everything shown here comes from what the server sent to this player. Nothing is guessed or hidden client-side.
import { drawLetters } from './fun.js';
import { badges, closeRecords, openCard, recordOf, recordsOpen } from './records.js';
import { modelFor, pictureOf } from './avatar.js';
import { ALL_LOOKS, nameOfLook, validLook } from '../shared/wardrobe.js';
import { closetOpen, openCloset, closeCloset } from './closet.js';
export { closeCloset };
import { volume, setVolume } from './audio.js';
import { mafiaFor } from '../server/rules.js';
import { POINTS_GUIDE } from '../server/points.js';
import { isGhost } from '../shared/ghosts.js';
import { boardOpen, closeBoard, dreamResults } from './dreamboard.js';
import { closeReplay, openReplay, replayOpen } from './replay.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const store = { get(k, d) { try { return localStorage.getItem('rg5.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rg5.' + k, String(v)); } catch { /* private mode */ } } };
const NAME = { MAFIA: 'Mafia', DOCTOR: 'Doctor', DETECTIVE: 'Detective', BODYGUARD: 'Bodyguard', JESTER: 'Jester', CIVILIAN: 'Civilian' };
export const ROLE_COLOR = { MAFIA: '#e2483d', DOCTOR: '#35b56a', DETECTIVE: '#4a8df0', BODYGUARD: '#e39a2d', JESTER: '#b565e0', CIVILIAN: '#8fa3c9' };
export const ROLE_ICON = { MAFIA: '🔪', DOCTOR: '💊', DETECTIVE: '🔍', BODYGUARD: '🛡️', JESTER: '🃏', CIVILIAN: '🏠' };
/** The microphone sign next to a name. src/voice.js keeps it up to date; a click stops or starts hearing that player. */
const voiceMark = (p) => { const b = el('button', 'mic'); b.type = 'button'; b.dataset.voice = p.id; return b; };
export const roleName = (r) => NAME[r] || '';

// ---- Role guide --------------------------------------------------------------------------------
export function roleGuide(role, s = {}) {
  const walk = s.infiltration !== false, trails = walk && s.footprints;
  return {
    MAFIA: { goal: 'Equal or outnumber everyone else.', night: walk ? 'Names float over the houses. Press a player\'s number and follow the marker. Leave your house, enter your victim\'s house and press E at the bed. Then walk home and get into bed.' : 'Pick a victim from the list.', tips: ['If Mafia members pick different players, one of the picks is chosen at random.', walk ? (trails ? 'Running leaves glowing trails for the Detective. Walking and crouching leave none.' : 'Sleepers can hear you. Walk or crouch to stay quiet.') : 'You see your teammate\'s pick as soon as it is made.', 'If nobody picks in time, nobody dies.'] },
    DOCTOR: { goal: 'Get every Mafia member voted out.', night: walk ? 'Walk to a player\'s front porch and press E to protect them, then return to bed—or stay in bed to protect yourself.' : 'Choose one player to protect. You may choose yourself.', tips: ['If the Mafia attacks that player, nobody dies.', s.doctorRepeat === false ? 'In this room you cannot protect the same player two nights in a row.' : 'You may protect the same player again.', trails ? 'Running leaves trails for the Detective. Walk instead.' : 'You are not told whether you saved someone.'] },
    DETECTIVE: { goal: 'Get every Mafia member voted out.', night: walk ? `You wake last. Choose one player to learn at once whether they are Mafia. You may then step outside ${trails ? 'to see glowing 3D trails from everyone who ran tonight' : 'and look around'}. Return to bed (E) when done.` : 'Choose one player. You learn at once whether they are Mafia.', tips: trails ? ['Only you see the result. It is kept in your journal.', s.jester && 'The Jester shows up as "not Mafia".', 'All trails glow the same color—you see where people ran, not who they are.', 'Walking and crouching leave no trails, and anyone can claim to be the Detective at the table.', 'The names over the houses show whose door a trail leads to.'].filter(Boolean) : ['Only you see the result. It is kept in your journal.', s.jester && 'The Jester shows up as "not Mafia".', 'Claiming your role makes you a target.'].filter(Boolean) },
    BODYGUARD: { goal: 'Get every Mafia member voted out.', night: walk ? 'Walk to another player\'s front porch and press E to guard them, then return to bed.' : 'Choose another player to guard. You cannot guard yourself.', tips: ['Your guard blocks the attack and you both survive.', 'You are not told whether you saved someone.'] },
    JESTER: { goal: 'Get yourself voted out at the table. You win alone.', night: 'You have no night ability. Sleep and listen to your neighbors.', tips: ['Being killed at night does not count.', 'Look suspicious, or counter-claim Detective to draw votes.'] },
    CIVILIAN: { goal: 'Get every Mafia member voted out.', night: 'You have no night ability. Listen for doors and footsteps at your left and right neighbors\' houses.', tips: [s.evidence !== false && 'Compare what you heard from adjacent houses with the rest of the table.', s.evidence !== false && 'In the morning, press R near open doors and beds.', 'Compare what people say with who voted for whom.'].filter(Boolean) },
  }[role];
}
function guideBlock(role, s, compact) {
  const g = roleGuide(role, s), b = el('div', 'guide'); if (!g) return b; b.style.setProperty('--role', ROLE_COLOR[role]);
  if (!compact) b.append(el('h4', '', NAME[role]));
  for (const [k, v] of [['Goal', g.goal], ['Night', g.night]]) { const p = el('p'); p.append(el('b', '', k), document.createTextNode(v)); b.append(p); }
  if (!compact) { const u = el('ul'); g.tips.forEach((t) => u.append(el('li', '', t))); b.append(u); if (s.roleReveal !== false) { const p = el('p'); p.append(el('b', '', 'Points'), document.createTextNode(POINTS_GUIDE[role])); b.append(p); } } return b;
}
export function fillRoleCard(role, s) { $('#privateRoleCard').style.setProperty('--role', ROLE_COLOR[role] || '#8fa3c9'); const t = $('#privateRoleGuide'); t.innerHTML = ''; t.append(guideBlock(role, s, true)); }

// ---- Journal -----------------------------------------------------------------------------------
let hooks = {}, tab = 'evidence', records = [], history = [], view = { room: null, state: null, selfId: null, role: null }, unread = 0;
let chatMessages = [], chatUnread = 0;
export const journalOpen = () => document.body.classList.contains('show-notes');
export const chatOpen = () => !$('#chatPanel')?.classList.contains('hidden');
export const panelOpen = () => closetOpen() || replayOpen() || boardOpen() || journalOpen() || chatOpen() || ['#tutorialPanel', '#resultsPanel', '#settingsPanel', '#seatAsk', '#ghostPanel', '#micPanel', '#recordsPanel'].some((id) => !$(id).classList.contains('hidden'));
export function toggleJournal(on = !journalOpen()) { document.body.classList.toggle('show-notes', on); if (on) { unread = 0; badge(); draw(); } else records.forEach((r) => { r.seen = true; }); return on; }
/** Esc closes what is on top first. Returns false when nothing was open. */
export function closeTop() {
  if (closetOpen()) { closeCloset(); return true; } if (replayOpen()) { closeReplay(); hooks.closed?.(); return true; } if (boardOpen()) { closeBoard(); return true; } if (recordsOpen()) { closeRecords(); return true; }
  const open = (id) => !$(id).classList.contains('hidden');
  if (chatOpen()) { toggleChat(false); hooks.closed?.(); } else if (open('#ghostPanel')) { $('#ghostPanel').classList.add('hidden'); hooks.closed?.(); } else if (open('#settingsPanel')) closeSettings(); else if (open('#tutorialPanel')) endTutorial(); else if (open('#resultsPanel')) { hideResults(); hooks.closed?.(); } else if (journalOpen()) { toggleJournal(false); hooks.closed?.(); } else return false;
  return true;
}
function badge() { const b = $('#notesBadge'); b.textContent = unread; b.classList.toggle('hidden', !unread); }
export function addEvidence(rec) {
  const i = records.findIndex((r) => r.id === rec.id);
  if (i >= 0) records[i] = { ...rec, seen: records[i].seen }; else { records.unshift({ ...rec, seen: Boolean(rec.restored) }); records.sort((a, b) => b.at - a.at); if (!journalOpen() && !rec.restored) { unread++; badge(); } }
  if (journalOpen()) draw();
}
export function expireEvidence() { for (const r of records) if (r.source !== 'result') r.available = false; if (journalOpen()) draw(); }
/** What the Detective already learned about a player: { round, result }, or undefined. */
export const checkOf = (id) => records.find((r) => r.kind === 'INVESTIGATION' && r.targetId === id);
export function clearJournal() { records = []; history = []; unread = 0; badge(); draw(); }
export function setHistory(h) { history = h || []; if (journalOpen()) draw(); }
export function setView(v) { Object.assign(view, v); if (closetOpen() && view.room?.game?.phase !== 'LOBBY') closeCloset(); if (journalOpen() && ['players', 'role', 'letter'].includes(tab)) draw(); syncChatState(); }
function chatBadge() { for (const id of ['#chatBadge', '#lobbyChatBadge']) { const b = $(id); if (!b) continue; b.textContent = chatUnread; b.classList.toggle('hidden', !chatUnread); } }
function chatAllowed() {
  const ph = view.state?.phase || 'LOBBY';
  if (isGhost(view.state, view.selfId)) return [true, 'Only the other ghosts read this…'];
  if (!['LOBBY', 'MORNING', 'DISCUSSION', 'VOTING', 'ROUND_COMPLETE', 'RESULTS'].includes(ph)) return [false, 'Chat is closed at night.'];
  const me = view.room?.players?.find((p) => p.id === view.selfId);
  if (!['LOBBY', 'RESULTS'].includes(ph) && (me?.spectator || me?.alive === false)) return [false, 'You can chat when the match is over.'];
  return [true, 'Message the room…'];
}
function syncChatState() {
  const inp = $('#chatInput'), btn = $('#chatSend'); if (!inp || !btn) return;
  const title = isGhost(view.state, view.selfId) ? '👻 Ghost chat' : 'Table chat'; if ($('#chatTitle').textContent !== title) $('#chatTitle').textContent = title;
  const [ok, hint] = chatAllowed(); inp.disabled = !ok; btn.disabled = !ok; inp.placeholder = hint;
}
function drawChat() {
  const box = $('#chatMessages'); if (!box) return; box.innerHTML = '';
  if (!chatMessages.length) { box.append(el('p', 'j-empty', 'No messages yet. Press T anytime in the lobby or at the table to chat.')); return; }
  for (const m of chatMessages) {
    const row = el('div', 'chat-msg' + (m.fromId === view.selfId ? ' me' : '') + (m.ghost ? ' ghost' : ''));
    row.append(el('b', '', (m.ghost ? '👻 ' : '') + m.from), el('time', '', new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), el('span', '', m.text));
    box.append(row);
  }
  box.scrollTop = box.scrollHeight;
}
export function toggleChat(on = !chatOpen()) {
  const p = $('#chatPanel'); if (!p) return false;
  p.classList.toggle('hidden', !on);
  if (on) { chatUnread = 0; chatBadge(); syncChatState(); drawChat(); if (document.pointerLockElement) document.exitPointerLock(); setTimeout(() => { const i = $('#chatInput'); if (i && !i.disabled) i.focus(); }, 0); }
  return on;
}
export function addChatMessage(msg) {
  if (!msg?.text) return;
  if (chatMessages.some((m) => m.id === msg.id)) return;
  chatMessages.push(msg); if (chatMessages.length > 60) chatMessages.shift();
  if (!chatOpen() && msg.fromId !== view.selfId) { chatUnread++; chatBadge(); }
  if (chatOpen()) drawChat();
}
export function setChatHistory(list) { chatMessages = Array.isArray(list) ? list.slice(-60) : []; chatUnread = 0; chatBadge(); if (chatOpen()) drawChat(); }
export function clearChat() { chatMessages = []; chatUnread = 0; chatBadge(); if (chatOpen()) drawChat(); }
const KIND = { DOOR: 'Door', SOUND: 'Sound', INFILTRATION: 'Disturbed room', WINDOW: 'Window', LAMP: 'Lamp', INVESTIGATION: 'Investigation' };
function draw() {
  const body = $('#journalBody'); if (!body || tab === 'letter' && document.activeElement?.classList.contains('letter-box')) return; body.innerHTML = ''; // never wipe a letter somebody is writing
  document.querySelectorAll('#journalTabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
  ({ evidence: drawEvidence, votes: drawVotes, players: drawPlayers, role: drawRole, letter: (b) => drawLetters(b, { state: view.state, selfId: view.selfId, history }) })[tab](body);
}
function drawEvidence(body) {
  if (!records.length) { body.append(el('p', 'j-empty', view.state?.settings?.evidence === false ? 'Clues are switched off in this room.' : 'Nothing yet. Doors you hear at night appear here. In the morning, press R near doors and beds.')); return; }
  let round = null; const canShare = ['MORNING', 'DISCUSSION', 'VOTING'].includes(view.state?.phase) && view.state.players?.find((p) => p.id === view.selfId)?.alive;
  for (const r of records) {
    if (r.round !== round) { round = r.round; body.append(el('div', 'j-round', `Night ${round}`)); }
    const row = el('div', 'j-item' + (r.available === false ? ' old' : '') + (r.seen ? '' : ' new')), top = el('div', 'j-top');
    top.append(el('b', '', KIND[r.kind] || 'Observation'), el('span', '', r.place || ''), el('time', '', new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))); row.append(top, el('p', '', r.clue));
    const tags = el('div', 'j-tags'); const tag = (t, c = '') => tags.append(el('span', c, t));
    if (!r.seen) tag('New', 'hot'); tag(r.sharedBy ? `Shared by ${r.sharedBy}` : r.source === 'heard' ? 'You heard this' : r.source === 'result' ? 'Your result' : 'You inspected this'); tag(r.shared ? 'Everyone knows' : 'Only you');
    if (!['heard', 'result'].includes(r.source)) tag(r.available === false ? 'Gone now' : 'Still there');
    if (canShare && !r.shared && ['heard', 'inspected'].includes(r.source)) { const b = el('button', 'j-share', 'Share with everyone'); b.onclick = () => hooks.share(r.id); tags.append(b); }
    row.append(tags); body.append(row);
  }
}
function drawVotes(body) {
  if (!history.length) { body.append(el('p', 'j-empty', 'No night has ended yet. Deaths, meetings and votes are listed here after they happen.')); return; }
  for (const h of [...history].reverse()) {
    body.append(el('div', 'j-round', `Round ${h.round}`)); const row = el('div', 'j-item');
    row.append(el('p', '', h.night.died ? `${h.night.died} was found dead at dawn.` : 'Nobody died that night.'));
    if (h.meeting) row.append(el('p', 'dim', `Meeting ${h.meeting.number}: ${h.meeting.present.length} at the table, ${h.meeting.seconds} s of discussion.${h.meeting.absent.length ? ` Disconnected: ${h.meeting.absent.join(', ')}.` : ''}`));
    const v = h.vote; if (!v) { row.append(el('p', 'dim', 'No vote yet.')); body.append(row); continue; }
    row.append(el('p', 'res', v.out ? `${v.out} was voted out.` : v.tie ? 'The vote was a tie. Nobody was voted out.' : 'Nobody was voted out.'));
    const t = el('table', 'j-votes'); for (const x of v.votes) { const tr = el('tr'); tr.append(el('td', '', x.voter), el('td', 'arrow', '→'), el('td', x.target ? '' : 'dim', x.target || 'skipped')); t.append(tr); }
    for (const n of v.missing) { const tr = el('tr'); tr.append(el('td', '', n), el('td', 'arrow', '→'), el('td', 'dim', v.disconnected.includes(n) ? 'disconnected' : 'did not vote')); t.append(tr); } row.append(t);
    if (v.secret) row.append(el('p', 'dim', 'The votes were secret.'));
    if (v.totals.length) row.append(el('p', 'dim', `Totals: ${v.totals.map((x) => `${x.name} ${x.n}`).join(', ')}${v.skipped ? `, skipped ${v.skipped}` : ''}`)); body.append(row);
  }
}
export function statusOf(p, state) {
  if (p.spectator) return ['Spectating', 'spec']; if (state?.phase !== 'LOBBY' && p.alive === false) return [p.connected === false ? 'Eliminated, offline' : 'Eliminated', 'out'];
  if (p.connected === false) return ['Reconnecting…', 'away']; return [state?.phase === 'LOBBY' ? 'In the lobby' : 'Alive', 'ok'];
}
function drawPlayers(body) {
  for (const p of view.room?.players || []) { const [t, c] = statusOf(p, view.state), row = el('div', 'j-player ' + c); row.append(portrait(p), el('b', '', p.name + (p.id === view.selfId ? ' (you)' : '')), el('span', '', [p.isBot && 'bot', p.id === view.room.hostId && 'host'].filter(Boolean).join(', ')), el('em', '', t)); body.append(row); }
  for (const n of view.room?.left || []) { const row = el('div', 'j-player out'); row.append(el('i', 'face'), el('b', '', n), el('span'), el('em', '', 'Left the game')); body.append(row); }
}
function drawRole(body) {
  const s = view.state?.settings || {}; if (view.role) { body.append(el('div', 'j-round', 'Your role'), guideBlock(view.role, s)); }
  body.append(el('div', 'j-round', 'All roles in this room')); const list = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', ...(s.rolePreset === 'expanded' && (view.room?.players?.length || 0) + (view.room?.left?.length || 0) >= 8 ? ['BODYGUARD'] : []), ...(s.jester ? ['JESTER'] : [])]; for (const r of list) if (r !== view.role) body.append(guideBlock(r, s));
}

// ---- Characters --------------------------------------------------------------------------------
const faces = new Map(); let chosen = validLook(store.get('character', '')) || '';
export const myCharacter = () => chosen || null;
export const characterOf = (p) => validLook(p.character) || modelFor(p.name);
function paint(node, look, ...view) { const src = faces.get(look + view); if (src) node.style.backgroundImage = `url(${src})`; else pictureOf(look, ...view).then((url) => { faces.set(look + view, url); node.textContent = ''; node.style.backgroundImage = `url(${url})`; }).catch(() => {}); return Boolean(src); }
export function portrait(p) { const i = el('i', 'face'); i.textContent = (p.name || 'G')[0].toUpperCase(); if (paint(i, characterOf(p), 'badge', 96, 96)) i.textContent = ''; return i; }
export function wear(look) { chosen = look; store.set('character', look); drawPicker(); hooks.character(look); }
function drawPicker() {
  const box = $('#characterPicker'), me = view.room?.players.find((p) => p.id === view.selfId), look = chosen || characterOf(me || { name: 'Guest' });
  const crownKey = `${look}|${me?.mvp ? 1 : 0}|${me?.wearingCrown ? 1 : 0}`;
  if (box.dataset.look === crownKey) return; box.dataset.look = crownKey; box.innerHTML = '';
  const pic = el('i', 'look-pic'), side = el('div', 'look-side'), change = el('button', 'primary-btn', 'Change look'), any = el('button', 'secondary-btn', 'Surprise me'); change.type = any.type = 'button'; change.id = 'changeLookBtn'; paint(pic, look, 'body', 200, 260);
  change.onclick = () => openCloset(look, wear); any.onclick = () => { const left = ALL_LOOKS.filter((x) => x !== look); wear(left[Math.floor(Math.random() * left.length)]); };
  side.append(el('strong', '', nameOfLook(look)), el('p', '', 'Everyone sees the look you choose. It never says anything about your role.'), change, any);
  if (me?.mvp) {
    const crown = el('button', 'secondary-btn crown-toggle' + (me.wearingCrown ? ' on' : ''), me.wearingCrown ? '👑 MVP Crown: On' : '👑 MVP Crown: Off');
    crown.type = 'button'; crown.setAttribute('aria-pressed', String(Boolean(me.wearingCrown)));
    crown.onclick = () => hooks.crown?.(!me.wearingCrown);
    side.append(crown);
  }
  box.append(pic, side);
}

// ---- Rule presets ------------------------------------------------------------------------------
export const RULE_PRESETS = {
  classic: { label: 'Classic', about: 'The normal game.', rolePreset: 'expanded', mafiaCount: 0, jester: false, doctorRepeat: false, infiltration: true, evidence: true, footprints: false, weather: true, callRoles: true, roleReveal: true, lastWords: true, nightSeconds: 45, returnSeconds: 50, gatherSeconds: 40, discussionSeconds: 90, votingSeconds: 30 },
  speed: { label: 'Speed', about: 'The normal game with shorter times.', rolePreset: 'expanded', mafiaCount: 0, jester: false, doctorRepeat: false, infiltration: true, evidence: true, footprints: false, weather: true, callRoles: true, roleReveal: true, lastWords: true, nightSeconds: 30, returnSeconds: 30, gatherSeconds: 25, discussionSeconds: 45, votingSeconds: 20 },
  chaos: { label: 'Chaos', about: 'With a Jester, glowing trails, and a Doctor who can repeat.', rolePreset: 'expanded', mafiaCount: 0, jester: true, doctorRepeat: true, infiltration: true, evidence: true, footprints: true, weather: true, callRoles: true, roleReveal: true, lastWords: true, nightSeconds: 45, returnSeconds: 50, gatherSeconds: 40, discussionSeconds: 90, votingSeconds: 30 },
  paranoia: { label: 'Paranoia', about: 'With a Jester. Night turns and roles stay secret.', rolePreset: 'expanded', mafiaCount: 0, jester: true, doctorRepeat: false, infiltration: true, evidence: true, footprints: false, weather: true, callRoles: false, roleReveal: false, lastWords: true, nightSeconds: 45, returnSeconds: 50, gatherSeconds: 40, discussionSeconds: 90, votingSeconds: 30 },
};
export function matchPreset(s = {}) {
  for (const [key, p] of Object.entries(RULE_PRESETS)) {
    const ok = Object.entries(p).every(([k, v]) => ['label', 'about'].includes(k) || Boolean(s[k]) === Boolean(v) && (typeof v === 'boolean' || s[k] === v));
    if (ok) return key;
  }
  return null;
}

// ---- Lobby -------------------------------------------------------------------------------------
export function drawLobby(room, selfId) {
  drawPicker();
  const list = $('#lobbyPlayers'); list.innerHTML = ''; const humans = room.players.filter((p) => !p.isBot);
  for (const p of room.players) {
    const row = el('div', 'lobby-player' + (p.connected === false ? ' disconnected' : '') + (p.ready || p.isBot || p.id === room.hostId ? ' ready' : ''));
    row.append(portrait(p), el('span', '', (p.mvp ? '👑 ' : '') + p.name + (p.id === selfId ? ' (you)' : '')));
    const rec = !p.isBot && recordOf(p.name); if (rec) { const best = badges(p.name)[0]; if (best) { const b = el('em', 'top-badge', best.icon); b.title = `${best.name}: ${best.why}`; row.append(b); } if (rec.played) row.children[1].append(el('small', 'wins', `${rec.won} W · ${rec.lost} L`)); }
    if (!p.isBot) { row.classList.add('has-card'); row.title = `Show ${p.name}'s card`; row.onclick = () => openCard(p.name, characterOf(p)); }
    const tags = el('div', 'tags'); if (p.mvp) tags.append(el('small', 'mvp', 'MVP')); if (p.id === room.hostId) tags.append(el('small', 'host', 'Host')); if (p.isBot) tags.append(el('small', 'bot', 'Bot')); else tags.append(el('small', '', p.connected === false ? 'Reconnecting' : p.id === room.hostId ? '' : p.ready ? 'Ready' : 'Not ready')); if (p.voice) row.append(voiceMark(p)); row.append(tags); list.append(row);
  }
  const s = room.game?.settings || {}, sum = $('#lobbySummary'); sum.innerHTML = ''; const waiting = humans.filter((p) => p.id !== room.hostId && !p.ready && p.connected !== false).length, n = room.players.length, min = room.minPlayers || 5, size = Math.max(n, min);
  const maf = mafiaFor(size, s.mafiaCount), bg = s.rolePreset === 'expanded' && size >= 8 ? 1 : 0, jes = s.jester ? 1 : 0, civ = Math.max(0, size - maf - 2 - bg - jes);
  const presetKey = matchPreset(s);
  const badge = $('#rulesPresetBadge'); if (badge) badge.textContent = presetKey ? RULE_PRESETS[presetKey].label : 'Custom';
  document.querySelectorAll('#rulesPresets button').forEach((b) => { const on = b.dataset.preset === presetKey; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const fpRow = $('#footprintsRuleRow'); if (fpRow) fpRow.classList.toggle('dim-rule', s.infiltration === false); $('#settingFootprints').disabled = s.infiltration === false;
  $('#rulesPresetNote').textContent = presetKey ? RULE_PRESETS[presetKey].about : 'Your own mix of rules.';
  const bd = $('#rulesBreakdown');
  if (bd) {
    bd.innerHTML = '';
    const line = el('div', 'rb-roles');
    for (const [icon, label, cls] of [['🔪', `${maf} Mafia`, 'maf'], ['💊', '1 Doctor', 'town'], ['🔍', '1 Detective', 'town'], ...(bg ? [['🛡️', '1 Bodyguard', 'town']] : []), ...(jes ? [['🃏', '1 Jester', 'solo']] : []), ...(civ ? [['🏠', `${civ} ${civ === 1 ? 'Civilian' : 'Civilians'}`, 'civ']] : [])]) {
      line.append(el('span', `rb-pill ${cls}`, `${icon} ${label}`));
    }
    bd.append(line);
    const harsh = n >= 5 && mafiaFor(n, s.mafiaCount) * 2 >= n - 1;
    const tight = !harsh && maf >= 2 && size <= 10;
    const note = harsh ? 'Careful: losing one villager wins it for the Mafia.' : tight ? `Tough for the village (${maf} Mafia in ${size} players). Try 1 Mafia.` : `Balanced for ${size} players.`;
    bd.append(el('small', harsh ? 'warn' : tight ? 'caution' : 'ok', note));
  }
  // Only what differs from the normal game, so that everybody sees at a glance what is special here.
  const chips = [
    [`Night ${s.nightSeconds}s · Talk ${s.discussionSeconds}s · Vote ${s.votingSeconds}s`, 'dim'],
    s.rolePreset !== 'expanded' && ['No Bodyguard', ''],
    s.doctorRepeat && ['Doctor can repeat', ''],
    !s.infiltration && ['No night walks', ''],
    s.infiltration && s.footprints && ['Glowing trails', ''],
    !s.evidence && ['No clues', ''],
    !s.callRoles && ['Secret night turns', ''],
    s.weather === false && ['Always clear weather', ''],
    !s.voice && ['No voice chat', ''],
    s.secretVotes && ['Secret votes', ''],
    s.lastWords === false && ['No last words', ''],
    s.letters && ['Last letters', ''],
    !s.roleReveal && ['Roles stay secret', ''],
    s.tomatoes === false && ['No tomatoes', ''],
  ];
  chips.filter(Boolean).forEach(([text, cls]) => sum.append(el('span', cls, text)));
  $('#readyNote').textContent = n < min ? `${min - n} more ${min - n === 1 ? 'player' : 'players'} needed` : waiting ? `Waiting for ${waiting} to be ready` : 'Ready to start';
  const me = room.players.find((p) => p.id === selfId), btn = $('#readyBtn'); btn.classList.toggle('hidden', room.hostId === selfId || room.game?.phase !== 'LOBBY'); btn.textContent = me?.ready ? 'Ready ✓' : 'Ready'; btn.classList.toggle('on', Boolean(me?.ready)); btn.classList.toggle('primary-btn', !me?.ready); btn.classList.toggle('secondary-btn', Boolean(me?.ready));
}

// ---- At the table ------------------------------------------------------------------------------
/** Who is still in the game, while the village talks and votes. Only public facts: never a role. */
export function drawRoster(room, state, selfId) {
  const box = $('#roster'), on = Boolean(room) && ['DISCUSSION', 'VOTING', 'ROUND_COMPLETE'].includes(state?.phase); box.classList.toggle('hidden', !on); if (!on) return;
  const alive = new Map((state.players || []).map((p) => [p.id, p.alive])), list = room.players.filter((p) => !p.spectator && alive.has(p.id)), living = list.filter((p) => alive.get(p.id)).length;
  box.innerHTML = ''; box.append(el('strong', '', `${living} alive`));
  for (const p of [...list].sort((a, b) => alive.get(b.id) - alive.get(a.id))) { const row = el('div', alive.get(p.id) ? '' : 'out'); row.append(portrait(p), el('span', '', p.name + (p.id === selfId ? ' (you)' : ''))); if (p.voice && alive.get(p.id)) row.append(voiceMark(p)); if (!alive.get(p.id)) row.append(el('em', '', 'out')); else if (p.connected === false) row.append(el('em', '', 'away')); else if (state.readyToVote?.includes(p.id)) row.append(el('em', '', 'ready')); box.append(row); }
}
/** The verdict: the face of everyone who got votes, most votes first, and beside it the faces of who gave them. */
let verdict = null;
export function drawVoteOutcome(v, players = [], selfId = null) {
  const box = $('#voteOutcome'); if (v === verdict) return; verdict = v; box.innerHTML = ''; box.classList.toggle('hidden', !v); if (!v) return;
  box.append(el('strong', '', v.out ? `${v.out} was voted out` : v.tie ? 'A tie. Nobody leaves.' : 'Nobody was voted out'));
  const who = (cls, name) => { const p = players.find((x) => x.name === name), w = el('div', cls + (p && p.id === selfId ? ' me' : '')); w.append(portrait(p || { name }), el('b', '', name + (p && p.id === selfId ? ' (you)' : ''))); return w; };
  const line = (head, voters, cls = '') => { if (!voters.length && !(v.secret && cls !== 'none')) return; const row = el('div', `vo-row ${cls}`), by = el('div', 'vo-by'); for (const n of voters) by.append(who('vo-chip', n)); row.append(head, by); box.append(row); };
  if (v.secret) box.append(el('p', 'vo-secret', '🤫 Votes are secret in this room. You only see how many.'));
  for (const t of v.totals) { const head = who('vo-who', t.name); head.append(el('i', '', `${t.n} ${t.n === 1 ? 'vote' : 'votes'}`)); line(head, v.votes.filter((x) => x.target === t.name).map((x) => x.voter), t.name === v.out ? 'top' : ''); }
  line(el('div', 'vo-who', 'Skipped'), v.votes.filter((x) => !x.target).map((x) => x.voter), 'none'); line(el('div', 'vo-who', 'Did not vote'), v.missing || [], 'none');
}

// ---- Results -----------------------------------------------------------------------------------
let resultTimer = 0;
export function hideResults() { clearTimeout(resultTimer); $('#resultsPanel').classList.add('hidden'); }
/** The points of one player. A click anywhere on the row opens the list of what earned them. */
function addPoints(tr, p) {
  const td = el('td', 'pts'), b = el('button', '', String(p.points)), why = el('tr', 'why hidden'), box = el('td'), ul = el('ul'); b.type = 'button'; b.title = 'Why?'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', `${p.name}: ${p.points} points. Show why`);
  for (const l of p.earned) { const li = el('li', '', l.text + (l.times > 1 ? ` (${l.times} times)` : '')); li.append(el('b', '', `+${l.points}`)); ul.append(li); } if (!p.earned.length) ul.append(el('li', '', 'Nothing earned this time'));
  box.colSpan = 5; box.append(ul); why.append(box); td.append(b); tr.append(td); tr.after(why); tr.classList.add('open-why');
  tr.onclick = () => { const open = !why.classList.toggle('hidden'); b.setAttribute('aria-expanded', String(open)); if (open) why.scrollIntoView({ block: 'nearest' }); };
}
/** Drawn again when the last points of a dream arrive after the match. */
export function drawMatchDreams(list, selfId) { const box = dreamResults(list, selfId); $('.r-dreams-slot')?.replaceChildren(...(box ? [box] : [])); }
export function showResults(r, { selfId, isHost, delay = 2600 }) {
  const card = $('#resultsBody'); card.innerHTML = ''; const title = { TOWN: 'The Village Wins', MAFIA: 'The Mafia Wins', JESTER: 'The Jester Wins' }[r.winner], me = r.players.find((p) => p.id === selfId);
  const head = el('div', 'r-head ' + r.winner); head.append(el('h2', '', title), el('p', '', r.winner === 'JESTER' ? `${r.jester} tricked the village into voting them out.` : r.winner === 'MAFIA' ? 'They were never outnumbered again.' : 'Every Mafia member is gone.')); if (me?.role) head.append(el('strong', me.won ? 'won' : 'lost', me.won ? 'You won' : 'You lost')); card.append(head);
  const best = r.players.filter((p) => r.best?.includes(p.id)), ranked = r.roleReveal ? [...r.players].sort((a, b) => b.points - a.points) : r.players;
  if (best.length) { const b = el('div', 'r-best'), who = el('div'); best.forEach((p) => b.append(portrait(p))); who.append(el('small', '', best.length > 1 ? '🏆 Best players' : '🏆 Best player'), el('strong', '', best.map((p) => p.name + (p.id === selfId ? ' (you)' : '')).join(' and ')), el('span', '', best.length > 1 ? `${best[0].points} points each` : `${NAME[best[0].role]}, ${best[0].points} ${best[0].points === 1 ? 'point' : 'points'}`)); b.append(who); card.append(b); }
  if (r.replay?.length) { const b = el('button', 'primary-btn r-replay', '🌙 Watch the night replay'); b.type = 'button'; b.onclick = () => openReplay(r); card.append(b); }
  const m = Math.floor(r.seconds / 60), stats = el('dl', 'r-stats'), stat = (k, v) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', String(v))); stats.append(d); };
  stat('Match length', `${m}:${String(r.seconds % 60).padStart(2, '0')}`); stat('Rounds', r.rounds); stat('Night kills', r.kills.length); stat('Votes cast', r.votes); stat('Votes skipped', r.skips); if (r.roleReveal) { stat('Doctor saves', r.doctorSaves); if (r.players.some((p) => p.role === 'BODYGUARD')) stat('Bodyguard saves', r.guardSaves); stat('Investigations', r.investigations.length); } card.append(stats);
  if (r.bets?.length) { const b = el('div', 'r-bets'), top = r.bets[0].right; b.append(el('h3', '', '👻 Ghost bets')); for (const x of r.bets) b.append(el('p', top && x.right === top ? 'top' : '', `${top && x.right === top ? '🏆 ' : ''}${x.name}: ${x.right} of ${x.total} right`)); card.append(b); }
  const t = el('table', 'r-table'); for (const p of ranked) { const tr = el('tr', p.id === selfId ? 'me' : ''), a = el('td'); a.append(portrait(p)); tr.append(a, el('td', '', p.name + (p.bot ? ' (bot)' : ''))); if (r.roleReveal || p.role) { const c = el('td', 'role', p.role ? NAME[p.role] : ''); c.style.color = ROLE_COLOR[p.role] || ''; tr.append(c); } tr.append(el('td', 'dim', p.fate)); t.append(tr); if (r.roleReveal) addPoints(tr, p); } if (r.roleReveal) { const h = el('tr', 'cap'); h.append(el('td'), el('td', '', 'Player'), el('td', '', 'Role'), el('td', '', 'Fate'), el('td', 'pts', 'Points')); t.prepend(h); } card.append(t);
  if (r.awards?.length) { const box = el('div', 'r-awards'); for (const a of r.awards) { const d = el('div'), who = a.ids.map((id) => r.players.find((p) => p.id === id)).filter(Boolean), t = el('div'); who.forEach((p) => d.append(portrait(p))); t.append(el('b', '', `${a.icon} ${a.title}`), el('strong', '', who.map((p) => p.name + (p.id === selfId ? ' (you)' : '')).join(' and ')), el('span', '', a.text)); d.append(t); box.append(d); } card.append(el('h3', 'r-awards-title', 'Silly awards'), box); }
  const dreams = el('div', 'r-dreams-slot'); card.append(dreams); drawMatchDreams(r.dreams, selfId);
  if (!r.roleReveal) card.append(el('p', 'dim', 'The host turned role reveal off, so roles stay secret. Points and the night replay would give them away, so they are hidden too.'));
  if (r.story?.length) { const d = el('details', 'r-story'); d.append(el('summary', '', 'What really happened')); for (const s of r.story) d.append(el('p', '', s.kind === 'night' ? `Night ${s.round}: ${s.target ? (s.killed ? `the Mafia killed ${s.killed}.` : `the Mafia attacked ${s.target}, saved by the ${s.savedBy.map((x) => NAME[x]).join(' and the ')}.`) : 'the Mafia did not attack.'}` : s.kind === 'vote' ? `Vote ${s.round}: ${s.out ? `${s.out} was voted out.` : s.tie ? 'a tie.' : 'nobody was voted out.'}` : `${s.name} left the game.`)); for (const i of r.investigations) d.append(el('p', '', `Night ${i.round}: the Detective checked ${i.target} (${i.result === 'MAFIA' ? 'Mafia' : 'not Mafia'}).`)); card.append(d); }
  $('#resultsLobbyBtn').classList.toggle('hidden', !isHost); $('#resultsWait').classList.toggle('hidden', isHost); clearTimeout(resultTimer);
  resultTimer = setTimeout(() => { $('#resultsPanel').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }, delay);
}

// ---- Tutorial ----------------------------------------------------------------------------------
const STEPS = [
  ['Find the Mafia', 'Someone at the table is Mafia. The village wins by voting them out. The Mafia wins when they are no longer outnumbered. To talk, press M: everyone enters muted. Voice chat goes silent for you when you sleep.'],
  ['Moving around', 'WASD to walk, mouse to look, Shift to run, Space to jump (onto the table, chairs, beds, benches, barrels or the well), C to crouch. E uses whatever you look at. Press H at any time to see all the keys.'],
  ['Go home to sleep', 'In the evening, follow the marker to the house with your name on it. Tap E to open the door. Hold E to open it slowly and quietly. Then press E at your bed.'],
  ['The night', 'One role wakes at a time, in secret. If it is not you, your eyes are closed, but you can still hear doors and footsteps, and which side they come from. Press Space to dream: pick a mini-game with A and D and play for a high score.'],
  ['The morning', 'Walk to the table and sit down with E. On the way, press R near open doors and beds to find clues. Your journal is on N, where you can also share a clue with everyone.'],
  ['The vote', 'Discuss. When everyone presses Enter, the vote starts early. Then pick a name and confirm it, or skip. A confirmed vote cannot be changed. A tie means nobody goes. After the vote, everyone sees who voted for whom.'],
  ['If you die', 'You become a ghost. Fly around, talk with the other ghosts, and press G to bet on who the Mafia is. The living cannot see or hear you.'],
  ['Points', 'Playing your role well earns points: a vote for the Mafia, a save, a find, a kill. They are counted in secret, and the best player is named when the match ends. Your journal (N) lists what each role earns points for.'],
];
let step = 0;
export function tutorial(force) { if (!force && store.get('tutorial', '') === 'done') return; step = 0; drawStep(); $('#tutorialPanel').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }
export function endTutorial() { if ($('#tutorialPanel').classList.contains('hidden')) return; store.set('tutorial', 'done'); $('#tutorialPanel').classList.add('hidden'); hooks.closed?.(); }
function drawStep() { $('#tutCount').textContent = `${step + 1} of ${STEPS.length}`; $('#tutTitle').textContent = STEPS[step][0]; $('#tutText').textContent = STEPS[step][1]; $('#tutBack').disabled = !step; $('#tutNext').textContent = step === STEPS.length - 1 ? 'Play' : 'Next'; }

// ---- Settings ----------------------------------------------------------------------------------
export const comfort = { fov: Number(store.get('fov', 70)) || 70, reduce: store.get('reduce', matchMedia?.('(prefers-reduced-motion: reduce)').matches ? '1' : '0') === '1', subs: store.get('subs', 'normal') };
function applyComfort() { document.body.classList.toggle('reduce-motion', comfort.reduce); document.body.dataset.subs = comfort.subs; }

// Each slider shows its value, so a setting can be told to a friend or put back.
const readout = (i) => { const o = i.nextElementSibling; if (o) o.textContent = i.id === 'fovRange' ? `${i.value}°` : i.id === 'sensitivity' ? Number(i.value).toFixed(1) : `${i.value}%`; };
export function openSettings() { document.querySelectorAll('#settingsPanel input[type=range]').forEach(readout); $('#settingsPanel').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }
function closeSettings() { $('#settingsPanel').classList.add('hidden'); hooks.closed?.(); }

export function initUi(h) {
  hooks = h; applyComfort(); drawPicker(); draw();
  $('#journalTabs').addEventListener('click', (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; draw(); } }); $('#journalClose').onclick = () => { toggleJournal(false); hooks.closed?.(); };
  $('#chatClose')?.addEventListener('click', () => { toggleChat(false); hooks.closed?.(); });
  $('#chatForm')?.addEventListener('submit', (e) => { e.preventDefault(); const inp = $('#chatInput'), text = inp?.value.trim(); if (!text || inp.disabled) return; hooks.chat?.(text); inp.value = ''; });
  $('#chatInput')?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); toggleChat(false); hooks.closed?.(); } });
  $('#resultsLobbyBtn').onclick = () => { hideResults(); hooks.toLobby(); }; $('#resultsClose').onclick = () => { hideResults(); hooks.closed?.(); };
  $('#tutNext').onclick = () => { if (step === STEPS.length - 1) endTutorial(); else { step++; drawStep(); } }; $('#tutBack').onclick = () => { step--; drawStep(); }; $('#tutSkip').onclick = endTutorial;
  document.querySelectorAll('.howto').forEach((b) => b.addEventListener('click', () => tutorial(true)));
  document.querySelectorAll('.open-settings').forEach((b) => b.addEventListener('click', openSettings)); $('#settingsClose').onclick = closeSettings;
  document.querySelectorAll('#settingsPanel input[type=range]').forEach((i) => { i.after(el('output')); i.addEventListener('input', () => readout(i)); });
  $('#rulesTabs').addEventListener('click', (e) => { const page = e.target.dataset.page; if (page) for (const b of e.currentTarget.children) { const on = b.dataset.page === page; b.setAttribute('aria-selected', String(on)); $(`#rules-${b.dataset.page}`).classList.toggle('hidden', !on); } });
  $('#readyBtn').onclick = () => hooks.ready();
  for (const k of Object.keys(volume)) { const i = $(`#vol-${k}`); i.value = Math.round(volume[k] * 100); i.addEventListener('input', () => setVolume(k, i.value / 100)); }
  const fov = $('#fovRange'); fov.value = comfort.fov; fov.addEventListener('input', () => { comfort.fov = Number(fov.value); store.set('fov', fov.value); });
  const red = $('#reduceToggle'); red.checked = comfort.reduce; red.addEventListener('change', () => { comfort.reduce = red.checked; store.set('reduce', red.checked ? 1 : 0); applyComfort(); });
  const sub = $('#subsSelect'); sub.value = comfort.subs; sub.addEventListener('change', () => { comfort.subs = sub.value; store.set('subs', sub.value); applyComfort(); });
  for (const [id, key] of [['graphicsQuality', 'gfx'], ['shadowsToggle', 'shadows']]) { const e = $('#' + id), v = store.get(key, null); if (v !== null) { if (e.type === 'checkbox') e.checked = v === '1'; else e.value = v; } e.addEventListener('change', () => store.set(key, e.type === 'checkbox' ? (e.checked ? 1 : 0) : e.value)); }
}

// A player whose link died comes back with a new one: two others confirm it is really them. Asks wait in line, one at a time.
const asks = [];
function nextAsk() {
  const bar = $('#seatAsk'), ask = asks[0]; bar.innerHTML = ''; bar.classList.toggle('hidden', !ask); if (!ask) { hooks.closed?.(); return; }
  bar.append(el('p', '', `Someone says they are ${ask.name}, back on a new link. Give them their seat and role back?${ask.need > 1 ? ' Two players must say yes.' : ''}`));
  for (const [t, ok, c] of [["Yes, it's them", true, 'primary-btn'], ['No', false, 'secondary-btn']]) { const b = el('button', c, t); b.type = 'button'; b.onclick = () => { ask.answer(ok); closeSeat(ask.id); }; bar.append(b); }
  if (document.pointerLockElement) document.exitPointerLock();
}
export function askSeat({ id, name, need }, answer) { if (asks.some((a) => a.id === id)) return; asks.push({ id, name, need, answer }); if (asks.length === 1) nextAsk(); }
export function closeSeat(id) { const i = asks.findIndex((a) => a.id === id); if (i < 0) return; asks.splice(i, 1); if (i === 0) nextAsk(); }
export function clearSeats() { if (!asks.length) return; asks.length = 0; nextAsk(); }
