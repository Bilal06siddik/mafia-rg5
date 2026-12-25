// Cuts and levels the recordings listed in CREDITS.md into public/sounds/*.mp3. Needs ffmpeg.
// node tools/sounds.mjs <folder with Kenney's packs> <folder with the Freesound recordings>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
const [, , kenney, field] = process.argv, OUT = new URL('../public/sounds/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
if (!field) { console.error('node tools/sounds.mjs <kenney folder> <freesound folder>'); process.exit(1); }
const GRASS = ['Grass-Boots', [.099, .799, 1.493, 2.271, 3.052, 3.798], .42], WOOD = ['Floorboards', [1.297, 1.834, 2.472, 13.552, 14.12, 18.196], .4], STONE = ['Concrete-Corridor', [4.354, 5.55, 6.743, 7.922, 9.076, 10.255], .32];
// Single steps cut from recordings of boots. `soft` (Hz) takes the sharp edge off, so that they sound like soft soles.
const steps = (out, [file, starts, length], soft) => starts.map((from, i) => [`${out}${i}`, `${field}/Effects/Footsteps/Footsteps-${file}.ogg`, { from, length, cut: 70, pre: `afade=t=in:d=0.007,lowpass=f=${soft}`, fade: .15 }]);
const rpg = (f) => `${kenney}/rpg-audio/${f}.mp3`, hit = (f) => `${kenney}/impact-sounds/${f}.mp3`, ui = (f) => `${kenney}/interface-sounds/${f}.mp3`;
// [name, source, { from, length (seconds), rate (kbit/s), hz, fade (seconds at the end) }]
const LIST = [
  ...steps('grass', GRASS, 900), ...steps('stone', STONE, 1100), ...steps('wood', WOOD, 800), ...steps('gravel', GRASS, 2200),
  ['door_open0', rpg('doorOpen_1')], ['door_open1', rpg('doorOpen_2')], ['door_close0', rpg('doorClose_1')], ['door_close1', rpg('doorClose_4')], ['creak', `${field}/Effects/Doors/Door-Creak-Short.ogg`],
  ['shutter', hit('impactWood_medium_000')], ['knock', hit('impactWood_heavy_000')], ['tap', hit('impactWood_light_000')], ['latch', rpg('metalLatch')],
  ['punch', hit('impactPunch_heavy_000')], ['thud', hit('impactSoft_heavy_000')], ['knife', rpg('knifeSlice')], ['bell', hit('impactBell_heavy_001')],
  ['page', rpg('bookFlip1')], ['cloth0', rpg('cloth1')], ['cloth1', rpg('cloth3')], ['click', ui('click_001')], ['pluck', ui('pluck_001')], ['tick', ui('tick_001')],
  // Only the songs themselves: the rest of this recording is forest noise, which sounds like rain.
  ...[[3, 1.9], [23.4, 2], [25.6, 2.5]].map(([from, length], i) => [`bird${i}`, `${field}/Soundscape/Bed/Bed-Forest-Birds-Wind.ogg`, { from, length, rate: 48, hz: 32000, fade: .4, pre: 'highpass=f=2800,highpass=f=2800,volume=25dB,afftdn=nr=30:nf=-40,afade=t=in:d=0.2' }]),
  ['wind', `${field}/Soundscape/Bed/Bed-Wind.ogg`, { from: 19.5, length: 11, rate: 32, hz: 22050, loop: true, pre: 'lowpass=f=350,lowpass=f=350' }], // above that it hisses like rain,
  ['rain', `${field}/Soundscape/Mid/Mid-Rain-Steady-Close.ogg`, { from: 8, length: 13, rate: 56, hz: 32000, loop: true, cut: 250 }],
  ['roof', `${field}/Soundscape/Mid/Mid-Rain-Indoor-Cabin-Roof.ogg`, { from: 2, length: 12, rate: 40, hz: 24000, loop: true, cut: 100 }],
  ['thunder0', `${field}/Effects/Weather/Thunder-Mid-Crack-Rumble.ogg`, { from: .4, length: 11, rate: 40, hz: 24000, fade: 3 }],
  ['thunder1', `${field}/Effects/Weather/Thunder-Close-Strike.ogg`, { from: .55, length: 9, rate: 40, hz: 24000, fade: 4 }],
];
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28 });
/** Loops are measured as a whole, everything else by its loudest 50 ms, so that every file plays equally loud at the same volume. */
function level(args, filters, loop) {
  const b = ff([...args, '-af', filters, '-ac', '1', '-ar', '44100', '-f', 'f32le', '-']), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = loop ? x.length : Math.min(2205, x.length); let best = 0;
  for (let i = 0; i + n <= x.length; i += 441) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; best = Math.max(best, s / n); }
  return 10 * Math.log10(best);
}
for (const [name, src, o = {}] of LIST) {
  const args = [...(o.from ? ['-ss', String(o.from)] : []), ...(o.length ? ['-t', String(o.length)] : []), '-i', src], base = [`highpass=f=${o.cut || 35}`, ...(o.pre ? [o.pre] : []), ...(o.fade ? [`afade=t=out:st=${o.length - o.fade}:d=${o.fade}`] : [])].join(',');
  const gain = (o.loop ? -24 : -14) - level(args, base, o.loop);
  ff([...args, '-af', `${base},volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=0`, '-ac', '1', '-ar', String(o.hz || 44100), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', `${o.rate || 64}k`, `${OUT}${name}.mp3`]);
  console.log(name, gain.toFixed(1), 'dB', statSync(`${OUT}${name}.mp3`).size);
}
console.log('total', readdirSync(OUT).reduce((s, f) => s + statSync(OUT + f).size, 0));
