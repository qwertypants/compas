import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreSettings } from '../src/settings.ts';

const presets = [
  { id: 'solea', bpm: 90 },
  { id: 'bulerias', bpm: 200 },
];

test('restores a legacy click setup and gives other palos their own defaults', () => {
  const settings = restoreSettings('{"preset":"bulerias","bpm":182,"sound":"click"}', presets);
  assert.equal(settings.preset, 'bulerias');
  assert.deepEqual(settings.byPreset.bulerias, {
    bpm: 182,
    palmas: 0,
    guide: 1,
    showCount: true,
    countIn: false,
    loopLength: 'continuous',
    ending: false,
  });
  assert.equal(settings.byPreset.solea.bpm, 90);
  assert.equal(settings.byPreset.solea.palmas, 1);
  assert.equal(settings.byPreset.solea.guide, 0);
});

test('round-trips a rehearsal setup and a different saved tempo for another palo', () => {
  const stored = {
    preset: 'bulerias',
    byPreset: {
      bulerias: { bpm: 170, palmas: 0.6, guide: 0, showCount: false, countIn: true, loopLength: 4, ending: true },
      solea: { bpm: 100, palmas: 0, guide: 0.2, showCount: true, countIn: false, loopLength: 2, ending: false },
    },
  };
  assert.deepEqual(restoreSettings(JSON.stringify(stored), presets), stored);
});

test('uses safe defaults for damaged storage and skips removed preset IDs', () => {
  const fallback = restoreSettings(null, presets);
  for (const value of ['{', 'null', '[]', '4', '"settings"']) {
    assert.deepEqual(restoreSettings(value, presets), fallback);
  }
  assert.deepEqual(
    restoreSettings('{"preset":"removed","byPreset":{"solea":{"bpm":261,"palmas":-1,"guide":"loud","showCount":null,"countIn":1,"loopLength":3,"ending":"yes"},"removed":{}}}', presets),
    fallback,
  );
});
