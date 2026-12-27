import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project, RISE, shade, TILT, toCss, toNumber, unproject } from '../src/racing/iso.ts';

test('rzut izometryczny i kolory odwracają się bez straty punktu na ziemi', () => {
  const mapped = project(120, -45, 0);
  const back = unproject(mapped.x, mapped.y);
  assert.ok(Math.abs(back.x - 120) < 1e-9);
  assert.ok(Math.abs(back.y - -45) < 1e-9);

  const lifted = project(120, -45, 10);
  assert.ok(Math.abs(lifted.x - mapped.x) < 1e-9);
  assert.ok(Math.abs(lifted.y - (mapped.y - 10 * RISE)) < 1e-9);
  assert.equal(TILT, 0.6);

  assert.equal(toNumber('#1a2b3c'), 0x1a2b3c);
  assert.equal(toCss(0x00ab12), '#00ab12');
  assert.equal(shade(0x804020, 2), 0xff8040);
  assert.equal(shade(0x804020, 0), 0x000000);
});
