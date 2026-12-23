// Runs the Cloudflare version of the server locally (the real Workers runtime and wrangler.jsonc), for the integration tests.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const port = process.env.PORT || '3001', state = mkdtempSync(join(tmpdir(), 'mafia-cf-'));
const vars = ['NODE_ENV', 'TEST_ROLES', 'TEST_GRACE', 'TEST_PAUSE', 'MIN_PLAYERS', 'QA_NO_SPEEDCHECK'].filter((k) => process.env[k]).flatMap((k) => ['--var', `${k}:${process.env[k]}`]);
const child = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', port, '--inspector-port', '0', '--persist-to', state, '--show-interactive-dev-session=false', ...vars], { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log += d; if (/Uncaught|bot error/.test(String(d))) process.stderr.write(d); });
const stop = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already stopped */ } };
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, stop);
child.on('exit', () => { rmSync(state, { recursive: true, force: true }); process.exit(); });
const until = Date.now() + 40000;
while (!(await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok, () => false))) { if (Date.now() > until) { process.stderr.write(log); stop(); break; } await new Promise((r) => setTimeout(r, 150)); }
console.log('ready');
