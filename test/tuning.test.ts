import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARS } from '../src/racing/cars.ts';
import { tuned, UPGRADES } from '../src/racing/tuning.ts';

test('tuning skaluje ulepszone parametry auta bez mutowania bazowej specyfikacji', () => {
  const base = CARS[0]!;
  const speedStep = UPGRADES.find((u) => u.id === 'speed')!.step;
  const armorStep = UPGRADES.find((u) => u.id === 'armor')!.step;

  const upgraded = tuned(base, { speed: 2, armor: 1 });

  assert.notEqual(upgraded, base);
  assert.ok(Math.abs(upgraded.speed - base.speed * (1 + 2 * speedStep)) < 1e-9);
  assert.ok(Math.abs(upgraded.armor - base.armor * (1 + armorStep)) < 1e-9);
  assert.equal(upgraded.accel, base.accel);
  assert.equal(upgraded.grip, base.grip);
  assert.equal(upgraded.tank, base.tank);
  assert.equal(upgraded.cooling, base.cooling);
});
