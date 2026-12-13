import test from 'node:test';
import assert from 'node:assert/strict';
import { icon, ICON_NAMES } from './icons.js';

// icon() is pure string building (the DOM style injection no-ops in Node) and
// backs every menu/game glyph — including gameplay-critical fallback: an
// unknown name must still render something, never empty/broken markup.

test('ICON_NAMES lists the gamepad fallback and has no duplicates', () => {
  assert.ok(ICON_NAMES.length > 0);
  assert.ok(ICON_NAMES.includes('gamepad'), 'fallback icon exists');
  assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length);
  for (const name of ICON_NAMES) assert.equal(typeof name, 'string');
});

test('icon(name, cls) builds 1em SVG markup carrying the glyph and class', () => {
  const svg = icon('trophy');
  assert.ok(svg.startsWith('<svg class="ico"'), svg);
  assert.ok(svg.includes('viewBox="0 0 24 24"') && svg.endsWith('</svg>'));
  assert.ok(svg.includes('<path'), 'trophy glyph paths present');
  assert.ok(icon('trophy', 'fill').includes('class="ico fill"'), 'extra class appended');
  assert.ok(icon('heart', 'gold').includes('class="ico gold"'));
});

test('an unknown icon name falls back to the gamepad glyph', () => {
  assert.equal(icon('definitely-not-an-icon'), icon('gamepad'));
  assert.equal(icon(''), icon('gamepad'));
  assert.equal(icon('nope', 'fill'), icon('gamepad', 'fill'), 'fallback still honours cls');
});
