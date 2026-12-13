import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Calibration, measureNoise, buildFrame, forwardOf, anglesIn,
} from './calibration.js';
import { bodyAxes, dot, length } from './orientation.js';

// The pure math under Calibration (noise floor, frame construction, in-frame
// angles) had no direct tests — only the heavy Pointer harness exercised the
// class indirectly. These pin the contracts in calibration.js:122-158.

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('measureNoise: peak deviation of y/z axes over the still-window, in degrees', () => {
  const flat = bodyAxes(0, 0, 0);
  assert.equal(measureNoise([], flat), 0, 'empty buffer → no noise');
  assert.equal(measureNoise([{ y: flat.y, z: flat.z }], flat), 0, 'identical pose → 0');

  // Rolled 30° about world north: both y and z move 30° from the flat pose.
  const rolled = bodyAxes(0, 0, 30);
  assert.ok(near(measureNoise([{ y: rolled.y, z: rolled.z }], flat), 30, 1e-6));

  // The WORST sample wins, not the mean or the last.
  const small = bodyAxes(0, 0, 4);
  const buf = [
    { y: flat.y, z: flat.z },
    { y: small.y, z: small.z },
    { y: rolled.y, z: rolled.z },
  ];
  assert.ok(near(measureNoise(buf, flat), 30, 1e-6), 'peak, not average');
});

test('buildFrame: flat grip points with the top edge (axis y), frame is orthonormal', () => {
  const axes = bodyAxes(0, 0, 0);
  const frame = buildFrame(axes);
  assert.equal(frame.axis, 'y');
  assert.deepEqual(frame.f, axes.y, 'forward is the top-edge axis itself');
  assert.equal(frame.yaw0, 0);
  assert.equal(frame.pitch0, 0);
  // f, u, r mutually orthogonal unit vectors (Gram–Schmidt + cross).
  for (const a of [frame.f, frame.u, frame.r]) assert.ok(near(length(a), 1), 'unit');
  assert.ok(near(dot(frame.f, frame.u), 0) && near(dot(frame.f, frame.r), 0) && near(dot(frame.u, frame.r), 0));
  assert.ok(frame.u.z > 0.99, 'frame up ≈ world up for a flat phone');
});

test('buildFrame: upright remote grip points with the phone back (axis z)', () => {
  // β=80°: top edge (y) is near-vertical, back (−z) is near-horizontal.
  const axes = bodyAxes(0, 80, 0);
  const frame = buildFrame(axes);
  assert.equal(frame.axis, 'z');
  assert.deepEqual(frame.f, { x: axes.z.x * -1, y: axes.z.y * -1, z: axes.z.z * -1 }, 'f = −z');
  assert.ok(Math.abs(frame.f.z) < 0.2, 'chosen forward is the horizontal beam');
});

test('buildFrame returns null when no beam is usable (both candidates vertical)', () => {
  // Degenerate guard: Gram–Schmidt against world-up collapses.
  const vertical = { x: 0, y: 0, z: 1 };
  const axes = { x: { x: 1, y: 0, z: 0 }, y: vertical, z: vertical };
  assert.equal(buildFrame(axes), null);
});

test('forwardOf picks the frame axis from the live sample', () => {
  const flat = bodyAxes(0, 0, 0);
  const flatFrame = buildFrame(flat);
  assert.deepEqual(forwardOf(flatFrame, flat), flat.y);

  const upright = bodyAxes(0, 80, 0);
  const upFrame = buildFrame(upright);
  assert.deepEqual(forwardOf(upFrame, upright),
    { x: upright.z.x * -1, y: upright.z.y * -1, z: upright.z.z * -1 });
});

test('anglesIn: the calibration pose reads exactly (0, 0); offsets re-zero it', () => {
  const flat = bodyAxes(0, 0, 0);
  const frame = buildFrame(flat);
  const at0 = anglesIn(frame, forwardOf(frame, flat));
  assert.ok(near(at0.yaw, 0) && near(at0.pitch, 0), `identity pose (${at0.yaw}, ${at0.pitch})`);

  // Yaw about world up (alpha) reads negative-yaw in the frame (phone turned
  // left = target right), pitch (beta) reads positive — pinned numerically.
  const yawed = anglesIn(frame, forwardOf(frame, bodyAxes(20, 0, 0)));
  assert.ok(near(yawed.yaw, -20, 1e-6), `alpha+20 → yaw ${yawed.yaw.toFixed(3)}`);
  assert.ok(near(yawed.pitch, 0, 1e-6));
  const pitched = anglesIn(frame, forwardOf(frame, bodyAxes(0, 20, 0)));
  assert.ok(near(pitched.pitch, 20, 1e-6), `beta+20 → pitch ${pitched.pitch.toFixed(3)}`);
  assert.ok(near(pitched.yaw, 0, 1e-6));

  const shifted = { ...frame, yaw0: 5, pitch0: 3 };
  const off = anglesIn(shifted, forwardOf(shifted, flat));
  assert.ok(near(off.yaw, -5) && near(off.pitch, -3), 'yaw0/pitch0 are subtracted');
});

test('anglesIn in an upright-grip frame: the neutral pose still reads (0, 0)', () => {
  const upright = bodyAxes(0, 80, 0);
  const frame = buildFrame(upright);
  const at0 = anglesIn(frame, forwardOf(frame, upright));
  assert.ok(Math.abs(at0.yaw) < 1e-9 && Math.abs(at0.pitch) < 1e-9);
  // Swinging ±15° of alpha moves yaw roughly ±15° (not the gimbal-dead ~0°
  // the naive top-edge reading would give) — the whole point of the frame.
  const left = anglesIn(frame, forwardOf(frame, bodyAxes(15, 80, 0)));
  const right = anglesIn(frame, forwardOf(frame, bodyAxes(-15, 80, 0)));
  assert.ok(left.yaw < -14 && right.yaw > 14, `upright yaw live: ${left.yaw.toFixed(1)} / ${right.yaw.toFixed(1)}`);
});

test('Calibration.restore/skip/recentre adopt frames without a live flow', () => {
  const frame = buildFrame(bodyAxes(0, 0, 0));
  const restored = new Calibration();
  assert.deepEqual(restored.restore({ frame, result: { degPerScreenX: 18 } }), { degPerScreenX: 18 });
  assert.equal(restored.done, true);
  assert.equal(restored.step, 'done');
  assert.equal(new Calibration().restore(null), null, 'no saved frame → null');
  assert.equal(new Calibration().restore({}), null);

  const skipped = new Calibration();
  assert.ok(skipped.skip({ alpha: 0, beta: 0, gamma: 0 }), 'skip adopts a frame from the sample');
  assert.equal(skipped.done, true);

  const centred = new Calibration();
  assert.equal(centred.recentre({ alpha: 0, beta: 0, gamma: 0 }), true);
  assert.ok(centred.frame, 'recentre built a frame');
});
