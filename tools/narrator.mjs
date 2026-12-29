// Generates or splits natural-voice narrator clips into public/narrator/*.mp3.
// - Split a combined recording (12 lines separated by >=0.55s pauses): node tools/narrator.mjs split <audio-file>
// - Or synthesize with Python `edge-tts`: node tools/narrator.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VOICE = 'en-US-AndrewMultilingualNeural';
const OUT = fileURLToPath(new URL('../public/narrator/', import.meta.url));
mkdirSync(OUT, { recursive: true });

export const NARRATOR_LINES = [
  ['everyone_sleep', 'Everyone, go to sleep.'],
  ['everyone_wake', 'Everyone, wake up.'],
  ['mafia_wake', 'Mafia, wake up.'],
  ['mafia_sleep', 'Mafia, go back to sleep.'],
  ['doctor_wake', 'Doctor, wake up.'],
  ['doctor_sleep', 'Doctor, go back to sleep.'],
  ['detective_wake', 'Detective, wake up.'],
  ['detective_sleep', 'Detective, go back to sleep.'],
  ['bodyguard_wake', 'Bodyguard, wake up.'],
  ['bodyguard_sleep', 'Bodyguard, go back to sleep.'],
  ['nobody_died', 'Nobody died last night.'],
  ['someone_died', 'Someone was found dead.'],
];

const NORM_FILTER = 'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_silence=0.02:start_threshold=-48dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] === 'split') {
    const src = process.argv[3];
    if (!src) { console.error('Usage: node tools/narrator.mjs split <audio-file>'); process.exit(1); }
    const { spawnSync } = await import('node:child_process');
    const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', src], { encoding: 'utf8' }).trim());
    const det = spawnSync('ffmpeg', ['-i', src, '-af', 'silencedetect=noise=-35dB:d=0.55', '-f', 'null', '-'], { encoding: 'utf8' });
    const pauses = [];
    let curStart = null;
    for (const line of (det.stderr || '').split(/\r?\n/)) {
      const s = /silence_start:\s*([0-9.]+)/.exec(line);
      if (s) curStart = Number(s[1]);
      const e = /silence_end:\s*([0-9.]+)/.exec(line);
      if (e && curStart !== null) { pauses.push([curStart, Number(e[1])]); curStart = null; }
    }
    const cuts = pauses.filter(([s, e]) => s > 0.2 && e < duration - 0.2);
    if (cuts.length !== NARRATOR_LINES.length - 1) {
      console.error(`Expected ${NARRATOR_LINES.length - 1} pauses between ${NARRATOR_LINES.length} lines, found ${cuts.length}:`, cuts);
      process.exit(1);
    }
    const bounds = [0, ...cuts.map(([s, e]) => (s + e) / 2), duration];
    for (let i = 0; i < NARRATOR_LINES.length; i++) {
      const [name] = NARRATOR_LINES[i];
      const out = join(OUT, `${name}.mp3`);
      const start = Math.max(0, bounds[i]).toFixed(3);
      const len = Math.max(0.1, bounds[i + 1] - bounds[i]).toFixed(3);
      execFileSync('ffmpeg', [
        '-v', 'error', '-y', '-i', src, '-ss', start, '-t', len,
        '-af', NORM_FILTER,
        '-ac', '1', '-ar', '24000', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '48k', out,
      ], { stdio: 'inherit' });
      const size = statSync(out).size;
      if (size < 3000) throw new Error(`${name}.mp3 is unexpectedly tiny (${size} bytes)`);
      console.log(name, `${start}s+${len}s`, size, 'bytes');
    }
    const total = readdirSync(OUT).reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
    console.log('total', total, 'bytes');
  } else {
    const tmp = mkdtempSync(join(tmpdir(), 'rg5-narrator-'));
    try {
      for (const [name, text] of NARRATOR_LINES) {
        const raw = join(tmp, `${name}.mp3`);
        const out = join(OUT, `${name}.mp3`);
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            execFileSync('python', ['-m', 'edge_tts', '--voice', VOICE, '--text', text, '--write-media', raw], { stdio: 'inherit' });
            break;
          } catch (err) {
            if (attempt === 3) throw err;
          }
        }
        execFileSync('ffmpeg', [
          '-v', 'error', '-y', '-i', raw,
          '-af', NORM_FILTER,
          '-ac', '1', '-ar', '24000', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '48k', out,
        ], { stdio: 'inherit' });
        console.log(name, statSync(out).size, 'bytes');
      }
      const total = readdirSync(OUT).reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
      console.log('total', total, 'bytes');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
}
