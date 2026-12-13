import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TAU, clamp, dot, scale, sub, length, cross, angleDelta,
} from './orientation.js';

// Direct coverage for the vector helpers + angle wrap that every other core
// module builds on (pointer/calibration/tilt import them, but nothing pinned
// their own contracts).

const v = (x, y, z) => ({ x, y, z });

test('clamp pins to both bounds and passes interior values through', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(42, 0, 10), 10);
  assert.equal(clamp(0, 0, 10), 0, 'lower bound itself is kept');
  assert.equal(clamp(10, 0, 10), 10, 'upper bound itself is kept');
  assert.equal(clamp(-2.5, -5, -1), -2.5, 'works on negative ranges');
  assert.equal(TAU, Math.PI * 2);
});

test('dot/scale/sub/length are the textbook vector ops', () => {
  assert.equal(dot(v(1, 2, 3), v(4, -5, 6)), 4 - 10 + 18);
  assert.equal(dot(v(1, 0, 0), v(0, 1, 0)), 0, 'orthogonal axes dot to zero');
  assert.deepEqual(scale(v(1, -2, 3), -2), v(-2, 4, -6));
  assert.deepEqual(scale(v(1, 2, 3), 0), v(0, 0, 0));
  assert.deepEqual(sub(v(5, 3, 1), v(1, 2, 3)), v(4, 1, -2));
  assert.ok(Math.abs(length(v(3, 4, 0)) - 5) < 1e-12);
  assert.ok(Math.abs(length(v(1, 2, 2)) - 3) < 1e-12);
  assert.equal(length(v(0, 0, 0)), 0);
  // Scale invariance: length(c·a) = |c|·length(a), sign included.
  assert.ok(Math.abs(length(scale(v(3, 4, 0), -2)) - 10) < 1e-12);
});

test('cross is right-handed, anticommutative, and orthogonal to its inputs', () => {
  assert.deepEqual(cross(v(1, 0, 0), v(0, 1, 0)), v(0, 0, 1), 'x̂ × ŷ = ẑ');
  assert.deepEqual(cross(v(0, 1, 0), v(1, 0, 0)), v(0, 0, -1));
  const a = v(2, 3, 4);
  const b = v(5, 6, 7);
  assert.deepEqual(cross(a, b), v(-3, 6, -3));
  assert.deepEqual(cross(b, a), scale(cross(a, b), -1), 'b × a = −(a × b)');
  const c = cross(a, b);
  assert.ok(Math.abs(dot(c, a)) < 1e-12 && Math.abs(dot(c, b)) < 1e-12, 'result ⊥ both inputs');
  assert.deepEqual(cross(a, a), v(0, 0, 0), 'parallel vectors cross to zero');
  // Lagrange identity: |a × b|² = |a|²|b|² − (a·b)².
  assert.ok(Math.abs(length(c) ** 2 - (length(a) ** 2 * length(b) ** 2 - dot(a, b) ** 2)) < 1e-9);
});

test('angleDelta wraps to (−180, 180] — the +180 edge stays positive', () => {
  assert.equal(angleDelta(30, 10), 20);
  assert.equal(angleDelta(10, 30), -20);
  assert.equal(angleDelta(0, 0), 0);
  assert.equal(angleDelta(190, 0), -170, 'past +180 wraps negative');
  assert.equal(angleDelta(-190, 0), 170);
  assert.equal(angleDelta(180, 0), 180, 'exact +180 is kept (closed end)');
  assert.equal(angleDelta(-180, 0), 180, 'exact −180 maps to +180 (open end)');
  assert.equal(angleDelta(0, 180), 180);
  assert.equal(angleDelta(540, 0), 180, '540° ≡ 180°');
  assert.equal(angleDelta(-540, 0), 180);
  assert.equal(angleDelta(720 + 45, 0), 45, 'whole turns cancel');
  // Antisymmetry away from the seam.
  assert.equal(angleDelta(170, -170), -20);
  assert.equal(angleDelta(-170, 170), 20);
});
