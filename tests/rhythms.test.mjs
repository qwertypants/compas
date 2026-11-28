import assert from 'node:assert/strict';
import test from 'node:test';
import { presets } from '../src/presets.ts';

const preset = id => presets.find(item => item.id === id);
const labels = pattern => pattern.beats.map(beat => beat.label);
const attacks = events => events.map(event => event.pulse);
const accents = events => events.filter(event => event.accent === 2).map(event => event.pulse);

test('Bulerías starts on 12 with distinct guide and palmas accents', () => {
  const pattern = preset('bulerias');
  assert.deepEqual(labels(pattern), ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
  assert.deepEqual(pattern.groups, [3, 3, 2, 2, 2]);
  assert.deepEqual(attacks(pattern.guide), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(accents(pattern.guide), [0, 3, 7, 8, 10]);
  assert.deepEqual(attacks(pattern.palmas), [1, 2, 3, 4, 5, 7, 8, 9, 10, 11]);
  assert.deepEqual(accents(pattern.palmas), [1, 3, 7, 9]);
});

test('Bulerías cierre uses the offbeats after 6 and 7 and leaves 11 silent', () => {
  const { ending } = preset('bulerias');
  assert.equal(ending.cuePulse, 10);
  assert.deepEqual(attacks(ending.palmas), [0, 1, 2, 3, 4, 5, 6.5, 7.5, 8, 9, 10]);
  assert.deepEqual(accents(ending.palmas), [1, 3]);
});

test('Bulerías al golpe accents counts 3 and 6 in both tracks', () => {
  const pattern = preset('bulerias-al-golpe');
  assert.deepEqual(labels(pattern), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(pattern.groups, [3, 3]);
  assert.deepEqual(attacks(pattern.palmas), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(accents(pattern.palmas), [2, 5]);
  assert.deepEqual(pattern.guide, pattern.palmas);
});

test('Guajira accents the group starts over twelve subdivisions', () => {
  const pattern = preset('guajira');
  assert.deepEqual(labels(pattern), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
  assert.deepEqual(pattern.groups, [3, 3, 2, 2, 2]);
  assert.equal(pattern.bpmUnit, 'subdivisions');
  assert.deepEqual(attacks(pattern.palmas), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(accents(pattern.palmas), [0, 3, 6, 8, 10]);
  assert.deepEqual(pattern.guide, pattern.palmas);
});

test('Fandangos groups the local count into four bars with a final palmas variation', () => {
  const pattern = preset('fandangos-de-huelva');
  assert.deepEqual(labels(pattern), ['1', '2', '3', '1', '2', '3', '1', '2', '3', '1', '2', '3']);
  assert.deepEqual(pattern.groups, [3, 3, 3, 3]);
  assert.deepEqual(attacks(pattern.guide), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(accents(pattern.guide), [0, 3, 6, 9]);
  assert.deepEqual(attacks(pattern.palmas), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(accents(pattern.palmas), [0, 3, 6, 9, 10]);
});

test('Seguiriyas preserves five uneven counts over twelve subdivisions', () => {
  const pattern = preset('seguiriyas');
  assert.deepEqual(labels(pattern), ['1', '2', '3', '4', '5']);
  assert.deepEqual(pattern.beats.map(beat => beat.units), [2, 2, 3, 3, 2]);
  assert.equal(pattern.bpmUnit, 'subdivisions');
});
