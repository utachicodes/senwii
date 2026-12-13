import test from 'node:test';
import assert from 'node:assert/strict';
import { Trail, segmentDistance } from './trail.js';

// Trail + segmentDistance power Fruit Ninja's blade hit tests (games/fruit-ninja
// logic.js imports both) but had no direct unit coverage.

test('segmentDistance: interior foot, clamped ends, and the degenerate segment', () => {
  // Horizontal segment (−1,0)→(1,0).
  assert.ok(Math.abs(segmentDistance(0, 1, -1, 0, 1, 0) - 1) < 1e-12, 'perpendicular interior');
  assert.ok(segmentDistance(0.3, 0, -1, 0, 1, 0) < 1e-12, 'point on the segment');
  // Beyond the ends the nearest point is the endpoint, not the infinite line.
  assert.ok(Math.abs(segmentDistance(5, 0, -1, 0, 1, 0) - 4) < 1e-12, 'past the right end → endpoint');
  assert.ok(Math.abs(segmentDistance(-4, 3, -1, 0, 1, 0) - Math.hypot(3, 3)) < 1e-12, 'past the left end');
  // Diagonal: foot is the midpoint for (0,2) against (0,0)→(2,2)? projection t=0.5 → (1,1).
  assert.ok(Math.abs(segmentDistance(0, 2, 0, 0, 2, 2) - Math.SQRT2) < 1e-12);
  // Zero-length segment degrades to point distance.
  assert.ok(Math.abs(segmentDistance(5, 6, 2, 2, 2, 2) - 5) < 1e-12, 'hypot(3,4) = 5');
  assert.equal(segmentDistance(2, 2, 2, 2, 2, 2), 0);
});

test('Trail.push records a segment only when the step clears minStep', () => {
  const t = new Trail({ lifetimeMs: 1000, minStep: 0.01, speedWindowMs: 55 });
  t.push(0, 0, 0);
  assert.deepEqual(t.segments, [], 'first point has no incoming segment');
  t.push(0.005, 0, 16);
  assert.equal(t.points.length, 1, 'sub-minStep move is not recorded');
  assert.deepEqual(t.segments, []);
  t.push(0.5, 0, 32);
  assert.equal(t.points.length, 2);
  assert.deepEqual(t.segments, [{ x1: 0, y1: 0, x2: 0.5, y2: 0 }]);
  t.push(0.5, 0.5, 48);
  assert.deepEqual(t.segments, [{ x1: 0.5, y1: 0, x2: 0.5, y2: 0.5 }], 'segments reflect only the last push');
});

test('Trail prunes points older than lifetimeMs on push', () => {
  const t = new Trail({ lifetimeMs: 100, minStep: 0, speedWindowMs: 55 });
  t.push(0, 0, 0);
  t.push(0.1, 0, 50);
  t.push(0.2, 0, 120);   // t=0 point is 120ms old → pruned
  assert.ok(t.points.every((p) => p.t >= 20), `oldest kept point is ${t.points[0]?.t}`);
  assert.equal(t.points[0].t, 50);
  t.push(0.3, 0, 10_000);
  assert.deepEqual(t.points, [{ x: 0.3, y: 0, t: 10_000 }], 'a long pause empties the trail');
});

test('Trail.speed is 0 with fewer than 2 points and exact for constant motion', () => {
  const t = new Trail({ lifetimeMs: 1000, minStep: 0, speedWindowMs: 55 });
  assert.equal(t.speed(), 0);
  t.push(0, 0, 0);
  assert.equal(t.speed(), 0);
  // 1 screen-width/sec at 60fps for half a second.
  for (let i = 1; i <= 30; i += 1) t.push(i / 60, 0, (i * 1000) / 60);
  assert.ok(Math.abs(t.speed() - 1) < 1e-9, `steady 1 u/s reads ${t.speed()}`);
});

test('Trail.speed measures only the recent window — an old crawl does not dilute a fast stroke', () => {
  const t = new Trail({ lifetimeMs: 10_000, minStep: 0, speedWindowMs: 55 });
  t.push(0, 0, 0);
  t.push(0.01, 0, 1000);        // 1s of near-stillness…
  t.push(0.11, 0, 1010);        // …then 0.1 units in 10ms
  // Window (55ms before the last point) starts at the 1000ms point: 0.1/0.01 = 10 u/s.
  assert.ok(Math.abs(t.speed() - 10) < 1e-9, `windowed speed ${t.speed()}`);
});

test('Trail.speed survives duplicate timestamps (dt=0 → 0, never Infinity/NaN)', () => {
  const t = new Trail({ lifetimeMs: 1000, minStep: 0, speedWindowMs: 55 });
  t.push(0, 0, 100);
  t.push(1, 0, 100);            // same timestamp, far away
  assert.equal(t.speed(), 0);
});

test('Trail.clear empties points and segments', () => {
  const t = new Trail({ minStep: 0 });
  t.push(0, 0, 0);
  t.push(1, 1, 16);
  t.clear();
  assert.deepEqual(t.points, []);
  assert.deepEqual(t.segments, []);
  assert.equal(t.speed(), 0);
});
