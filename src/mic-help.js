// What to tell a player whose microphone is not on yet. The question "may this game use the microphone?" belongs to the browser or the
// computer: the game cannot draw it, move it or answer it. It can only say where it is, and how to undo a "no". No page code here, so tests can read it.

/** Where the game runs: the desktop app or a browser, and which one. */
export function whereAmI(userAgent, app) {
  const mac = /Mac OS X|Macintosh/.test(userAgent), browser = /Firefox\//.test(userAgent) ? 'Firefox' : /Edg\//.test(userAgent) ? 'Edge' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : 'your browser';
  return { app, mac, windows: /Windows/.test(userAgent), browser, program: app ? 'Mafia RG5' : browser };
}

/** Why the microphone did not start. `state` is the browser's own record of the permission ('' if it has none), `quick` means nobody had time to answer. */
export function whyNot(error, state, quick, where) {
  if (error.name === 'NotFoundError') return 'missing'; if (error.name !== 'NotAllowedError') return 'busy';
  if (/system/i.test(error.message) || state === 'granted' || (where.app && where.mac)) return 'system';
  return state === 'prompt' && !quick ? 'unanswered' : 'blocked';
}

/**
 * What the lobby says next to the level bar of a microphone that is on. `cut`: the computer or a switch on the headset sends no sound.
 * `seconds`: how long the game has listened to this microphone without hearing anybody; `heard`: it did hear somebody.
 */
export function micNote({ muted, cut, heard, seconds }, { windows }) {
  if (cut) return { text: `No sound arrives. Look for a mute switch on your headset, ${windows ? 'or for "Mute" under this microphone in Windows Settings > System > Sound' : 'or in the sound settings of your computer'}.`, silent: true };
  if (heard) return { text: muted ? 'Your microphone works. You are muted: press M to talk.' : 'Your microphone works.' };
  return seconds < 8 ? { text: muted ? 'You are muted, so only you can test: say something, and the bar should move.' : 'Say something: the bar should move.' } : { text: 'The game hears nothing from you. Say something, or check your settings.', silent: true };
}

/** The panel for each step: { title, text, steps, go, later }. `corner` means the question shows at the top left of the window. */
export function micHelp(kind, where) {
  const { app, mac, windows, browser, program } = where, retry = { go: 'Try again', later: 'Just listen' };
  if (kind === 'ask') return { title: 'Voice chat is on', text: 'Set up your microphone now. You enter muted: nobody hears you until you press M.', go: 'Set up microphone', later: 'Just listen' };
  if (kind === 'waiting') {
    const corner = app ? !mac : browser !== 'Safari';
    return { title: 'Now press Allow', text: `${app ? mac ? 'Your Mac' : 'Windows' : browser} is asking if the game may use your microphone. ${corner ? 'Look at the top left of this window.' : 'Look for a small window on top of the game.'}${app || browser === 'Safari' ? '' : ' If nothing is there, click the microphone or settings sign next to the address.'}`, corner, later: 'Not now' };
  }
  if (kind === 'unanswered') return { title: 'Your microphone is still off', text: 'The question was closed before you pressed Allow. Try again, then press Allow.', ...retry };
  if (kind === 'silent') return { title: 'The game hears nothing', text: 'Your microphone is connected, but no voice arrives. Say something and watch the bar. If it stays empty:', system: true, pick: true, diag: true, go: 'Try again', later: 'Close', steps: [
    'Pick another microphone above, or turn on "Raw mic (no filters)".', 'Look for a mute switch on your headset or its cable.',
    ...(windows ? ['In Windows Settings > System > Sound > Input, pick your mic, turn off "Audio enhancements", and turn its volume up.', 'If Discord is open, press Win+R, run mmsys.cpl > Recording > Properties > Advanced, and uncheck "Allow applications to take exclusive control".']
      : mac ? ['In System Settings > Sound > Input, choose your microphone and turn its volume up.', `In System Settings > Privacy & Security > Microphone, turn on ${program}.`] : ['In the sound settings of your computer, choose your microphone and turn its volume up.'])] };
  if (kind === 'missing') return { title: 'No microphone found', text: 'Plug in a microphone or headset, then try again.', diag: true, ...retry };
  if (kind === 'busy') return { title: 'The microphone did not start', text: 'Another program may be using it. Close that program, or pick another microphone in Settings, then try again.', diag: true, ...retry };
  if (kind === 'insecure') return { title: 'You can only listen here', text: 'Browsers allow the microphone only on https or localhost addresses. To talk, play in the desktop app.', later: 'OK' };
  if (kind === 'system') return { title: `${mac ? 'Your Mac' : windows ? 'Windows' : 'Your computer'} blocks the microphone`, text: 'You can change that in a moment:', system: true, diag: true, ...retry, steps: mac
    ? ['Open System Settings > Privacy & Security > Microphone.', `Turn on ${program}. If it is already on, turn it off and on again.`, `If your Mac asks to quit ${program}, agree and open it again.`]
    : windows ? ['Open Windows Settings > Privacy & security > Microphone.', 'Turn on "Microphone access" and "Let desktop apps access your microphone".', 'Come back here and press Try again.'] : [`Allow the microphone for ${program} in the settings of your computer.`, 'Come back here and press Try again.'] };
  const steps = app ? ['Close the game and open it again. If it offers an update of the app, accept it.', 'Turn on the microphone again.']
    : browser === 'Safari' ? ['In the menu bar, open Safari > Settings > Websites > Microphone.', 'Set this website to Allow.', 'Come back here and press Try again.']
    : browser === 'Firefox' ? ['Click the crossed-out microphone next to the address, at the top.', 'Remove the block with the × next to "Blocked".', 'Come back here and press Try again.']
    : ['Click the sign to the left of the address, at the top.', 'Switch Microphone on, or set it to Allow.', 'Come back here and press Try again.'];
  return { title: 'The microphone is blocked', text: 'Someone pressed Block, so you are not asked again. To undo that:', diag: true, steps, ...retry };
}

/** Formats a short, copyable microphone diagnostic report so friends can pinpoint driver / Exclusive Mode / mute issues. */
export function formatMicDiag(info) {
  const { label, readyState, trackMuted, raw, sampleRate, channels, acState, level = 0, peak = 0, permission, error, devices = [] } = info || {};
  const verdict = error ? `error (${error})`
    : !label ? 'no microphone open'
    : trackMuted ? 'muted by Windows or headset hardware switch'
    : peak <= 0.00003 ? 'pure digital silence (0.00000) — likely Exclusive Mode (Discord), Windows Audio Enhancements, antivirus mic block, or hardware mute'
    : peak < 0.012 ? 'very faint signal — mic is active, turn up Windows Input volume'
    : 'signal detected';
  const lines = [
    `Status: ${verdict}`,
    `Active mic: ${label || 'none'} (${raw ? 'raw / no filters' : 'filtered'})`,
    `Track: ${readyState || 'none'} · systemMuted=${Boolean(trackMuted)} · audioCtx=${acState || 'none'}`,
    `Format: ${sampleRate ? `${sampleRate} Hz` : '?'} · ${channels ? `${channels} ch` : '?'} · permission=${permission || 'unknown'}`,
    `Level: now=${level.toFixed(5)} · peak=${peak.toFixed(5)}`,
    ...(error ? [`Last error: ${error}`] : []),
    `Input devices (${devices.length}): ${devices.length ? devices.join(' | ') : 'none listed'}`,
  ];
  return lines.join('\n');
}
