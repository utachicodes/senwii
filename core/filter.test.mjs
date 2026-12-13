import test from 'node:test';
import assert from 'node:assert/strict';
import { OneEuro } from './filter.js';

// OneEuro had no direct tests (it is exported via core/index.js but no module
// in the repo filters through it at time of writing). Pin its textbook
// contract: first-sample passthrough, still-input smoothing, step tracking,
// reset — and that a zero-dt sample cannot poison the state with NaN.

const DT = 1 / 60;

test('OneEuro.alpha follows 1/(1+τ/dt) and grows with cutoff and dt', () => {
  const expected = 1 / (1 + (1 / (2 * Math.PI * 1)) / DT);
  assert.ok(Math.abs(OneEuro.alpha(1, DT) - expected) < 1e-12);
  assert.ok(OneEuro.alpha(1, DT) > 0 && OneEuro.alpha(1, DT) < 1, 'a blend factor in (0, 1)');
  assert.ok(OneEuro.alpha(5, DT) > OneEuro.alpha(1, DT), 'higher cutoff → less smoothing');
  assert.ok(OneEuro.alpha(1, 1 / 30) > OneEuro.alpha(1, DT), 'longer dt → more weight on new sample');
});

test('first sample passes through; a constant input stays put', () => {
  const f = new OneEuro();
  assert.equal(f.filter(10, DT), 10, 'uninitialised filter returns the sample itself');
  for (let i = 0; i < 120; i += 1) assert.equal(f.filter(10, DT), 10);
});

test('a step is tracked monotonically and converges without overshoot past the target band', () => {
  const f = new OneEuro();
  f.filter(0, DT);
  let prev = 0;
  let last = 0;
  for (let i = 0; i < 600; i += 1) {
    last = f.filter(100, DT);
    assert.ok(last >= prev - 1e-12, 'non-decreasing toward the step');
    prev = last;
  }
  assert.ok(Math.abs(last - 100) < 0.01, `converged to ${last}`);
});

test('still-input jitter is attenuated (beta=0 fixes the cutoff: pure low-pass)', () => {
  const f = new OneEuro(1.4, 0);
  f.filter(0, DT);
  const outs = [];
  for (let i = 0; i < 180; i += 1) outs.push(f.filter(i % 2 ? 1 : -1, DT));
  const settled = outs.slice(120).map(Math.abs);
  const peak = Math.max(...settled);
  assert.ok(peak < 1, 'alternating ±1 input never reaches amplitude 1');
  assert.ok(peak < 0.2, `jitter crushed to ${peak.toFixed(3)} of raw amplitude`);
});

test('reset() makes the next sample a fresh first sample', () => {
  const f = new OneEuro();
  f.filter(0, DT);
  f.filter(100, DT);
  f.reset();
  assert.equal(f.filter(42, DT), 42);
  assert.equal(f.dx, 0);
});

test('a zero-dt sample returns the current estimate and does not poison the filter', () => {
  const f = new OneEuro();
  assert.equal(f.filter(5, DT), 5);
  assert.equal(f.filter(6, 0), 5, 'dt=0: no elapsed time → estimate unchanged, not NaN');
  const next = f.filter(6, DT);
  assert.ok(Number.isFinite(next), `filter still usable after dt=0 (got ${next})`);
  assert.ok(next > 5 && next <= 6, 'and it resumes tracking the new sample');
});
