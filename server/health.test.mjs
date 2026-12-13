/**
 * GET /health — boots the real server on an ephemeral port (the same spawn
 * pattern as tests/e2e/harness.mjs) and probes it over HTTP. server.js
 * listens on load and exports nothing, so in-process unit import isn't an
 * option; HTTP=1 keeps this off the self-signed-cert path and NO_OPEN=1
 * keeps the launcher browser closed. No browser needed, so it runs in the
 * unit suite.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref(); });

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

let proc;
let base;
let log = '';

before(async () => {
  const port = await freePort();
  proc = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, HTTP: '1', PORT: String(port), NO_OPEN: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i += 1) {
    try { if ((await fetch(`${base}/api/session`)).ok) return; } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error(`server did not start:\n${log}`);
});

after(async () => {
  if (!proc) return;
  const exited = new Promise((r) => proc.once('exit', r));
  proc.kill();
  await Promise.race([exited, sleep(5000)]);
  if (proc.exitCode === null) proc.kill('SIGKILL');
});

test('GET /health → 200 { ok:true, uptime:number, rooms:0 } on a fresh server', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /application\/json/);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.uptime, 'number');
  assert.ok(Number.isFinite(body.uptime) && body.uptime >= 0, `uptime sane (${body.uptime})`);
  assert.equal(body.rooms, 0, 'no rooms on a fresh server');
});

test('uptime is non-decreasing across calls', async () => {
  // Process uptime only ever moves forward; a regression here (e.g. a
  // per-request timer) would show up as a backwards jump.
  const a = await (await fetch(`${base}/health`)).json();
  await sleep(1100);
  const b = await (await fetch(`${base}/health`)).json();
  assert.ok(b.uptime >= a.uptime, `${a.uptime} → ${b.uptime}`);
});

test('existing endpoints still respond alongside /health', async () => {
  const res = await fetch(`${base}/api/session`);
  assert.equal(res.status, 200);
  const { bootId } = await res.json();
  assert.equal(typeof bootId, 'string');
  assert.ok(bootId.length > 0);
});
