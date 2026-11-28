import assert from 'node:assert/strict';
import test from 'node:test';
import { CompasPlayer } from '../src/audio.ts';
import { createTimeline } from '../src/timeline.ts';

const bulerias = {
  id: 'bulerias',
  name: 'Bulerías',
  bpm: 200,
  beats: Array.from({ length: 12 }, (_, index) => ({
    label: String(index || 12), accent: 0, units: 1,
  })),
  palmas: [{ pulse: 1, accent: 2 }, { pulse: 10, accent: 0 }],
  guide: [{ pulse: 0, accent: 2 }, { pulse: 11, accent: 0 }],
  ending: {
    label: 'Cierre on 10',
    cuePulse: 10,
    palmas: [0, 1, 2, 3, 4, 5, 6.5, 7.5, 8, 9, 10].map(pulse => ({
      pulse, accent: pulse === 1 || pulse === 3 ? 2 : 0,
    })),
  },
};

test('a count-in runs once and the closing palmas play only in the final compás', () => {
  const timeline = createTimeline(bulerias, { countIn: true, loopLength: 4, ending: true });
  assert.equal(timeline(0).phase, 'count-in');
  assert.equal(timeline(0).cycle, 0);
  assert.deepEqual(timeline(0).palmas, [{ offset: 0, accent: 2 }]);
  assert.deepEqual(timeline(1).palmas, []);
  assert.equal(timeline(12).cycle, 1);
  assert.equal(timeline(12).phase, 'loop');
  assert.deepEqual(timeline(12).palmas, []);
  assert.deepEqual(timeline(13).palmas, [{ offset: 0, accent: 2 }]);

  const finalStart = 48;
  assert.equal(timeline(finalStart - 1).ending, false);
  assert.equal(timeline(finalStart).cycle, 4);
  assert.equal(timeline(finalStart).ending, true);
  assert.deepEqual(timeline(finalStart + 6).palmas, [{ offset: 0.5, accent: 0 }]);
  assert.deepEqual(timeline(finalStart + 7).palmas, [{ offset: 0.5, accent: 0 }]);
  assert.equal(timeline(finalStart + 10).cue, true);
  assert.deepEqual(timeline(finalStart + 10).guide, [{ offset: 0, accent: 2 }]);
  assert.deepEqual(timeline(finalStart + 11).palmas, []);
  assert.deepEqual(timeline(finalStart + 11).guide, [{ offset: 0, accent: 0 }]);
  assert.equal(timeline(finalStart + 12).cycle, 1);
  assert.equal(timeline(finalStart + 12).ending, false);
  assert.equal(timeline(finalStart + 12).pulse, 0);
  assert.equal(timeline(finalStart + 12).phase, 'loop');
  assert.equal(timeline(106).cue, true);
  assert.equal(createTimeline(bulerias, {
    countIn: false, loopLength: 'continuous', ending: true,
  })(10).cue, false);
});

test('legacy Seguiriyas advances uneven beats and sounds every subdivision', () => {
  const timeline = createTimeline({
    id: 'seguiriyas',
    name: 'Seguiriyas',
    bpm: 120,
    beats: [2, 2, 3, 3, 2].map((units, index) => ({ label: String(index + 1), units, accent: 2 })),
  }, { countIn: false, loopLength: 'continuous', ending: false });

  const result = Array.from({ length: 13 }, (_, index) => {
    const pulse = timeline(index);
    assert.deepEqual(pulse.palmas, pulse.guide);
    return [pulse.beatIndex + 1, pulse.subdivision, pulse.guide[0].accent];
  });
  assert.deepEqual(result, [
    [1, 0, 2], [1, 1, 0], [2, 0, 2], [2, 1, 0],
    [3, 0, 2], [3, 1, 0], [3, 2, 0], [4, 0, 2],
    [4, 1, 0], [4, 2, 0], [5, 0, 2], [5, 1, 0], [1, 0, 2],
  ]);
  assert.equal(timeline(12).cycle, 2);
});

function mockAudio(t, fetch) {
  let now = 0;
  let timerSequence = 0;
  const timers = new Map();
  const frames = new Map();
  const sources = [];
  const mixers = [];

  function setGlobal(key, value) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    });
  }

  function schedule(queue, callback) {
    timerSequence += 1;
    queue.set(timerSequence, callback);
    return timerSequence;
  }

  function source(kind) {
    const node = {
      kind,
      stops: [],
      frequency: {},
      connect(gain) { this.gain = gain; },
      disconnect() {},
      start(at) { this.at = at; this.createdAt = now; sources.push(this); },
      stop(at) { this.stops.push(at ?? now); },
    };
    return node;
  }

  const destination = {};
  setGlobal('AudioContext', class {
    destination = destination;
    get currentTime() { return now; }
    async resume() {}
    async decodeAudioData() { return {}; }
    createGain() {
      const gainNode = {
        gain: {
          value: 1,
          setTargetAtTime(value) { this.value = value; },
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect(node) {
          this.output = node;
          if (node === destination) mixers.push(this);
        },
        disconnect() {},
      };
      return gainNode;
    }
    createOscillator() { return source('guide'); }
    createBufferSource() { return source('palmas'); }
  });
  setGlobal('window', { setInterval: callback => schedule(timers, callback) });
  setGlobal('clearInterval', id => timers.delete(id));
  setGlobal('requestAnimationFrame', callback => schedule(frames, callback));
  setGlobal('cancelAnimationFrame', id => frames.delete(id));
  setGlobal('fetch', fetch);

  return {
    mixers,
    sources,
    activeTimers: () => timers.size,
    tick(at) {
      now = at;
      for (const timer of timers.values()) timer();
      const draw = Array.from(frames.values());
      frames.clear();
      for (const frame of draw) frame();
    },
  };
}

const ok = () => Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
const guideOnly = { palmas: 0, guide: 1 };
const palmasOnly = { palmas: 1, guide: 0 };
const normal = { loopLength: 'continuous', countIn: false, ending: false };
const flush = () => new Promise(resolve => setImmediate(resolve));
const time = value => Number(value.toFixed(3));

test('the slow ending schedules syncopations inside the audio horizon and leaves 11 silent', async t => {
  const audio = mockAudio(t, ok);
  const pulses = [];
  const player = new CompasPlayer(pulse => pulses.push(pulse));
  await player.start(bulerias, { loopLength: 1, countIn: false, ending: true }, () => 60, () => palmasOnly);
  for (let tick = 1; tick <= 225; tick += 1) audio.tick(tick / 20);

  const claps = audio.sources.filter(source => source.kind === 'palmas');
  assert.deepEqual(claps.map(source => time(source.at)), [
    0.05, 1.05, 2.05, 3.05, 4.05, 5.05, 6.55, 7.55, 8.05, 9.05, 10.05,
  ]);
  assert.ok(claps.every(source => source.at - source.createdAt <= 0.121));
  assert.equal(pulses.length, 12);
  assert.equal(pulses.filter(pulse => pulse.cue).length, 1);
  assert.equal(audio.sources.find(source => time(source.at) === 10.05).frequency.value, 1320);
  player.stop();
});

test('click playback starts without fetching a clap and survives a failed live unmute', async t => {
  let requests = 0;
  const audio = mockAudio(t, async () => {
    requests += 1;
    return { ok: false };
  });
  const pulses = [];
  const errors = [];
  const player = new CompasPlayer(pulse => pulses.push(pulse), error => errors.push(error.message));
  await player.start(bulerias, normal, () => 60, () => guideOnly);
  assert.equal(requests, 0);
  assert.equal(audio.sources[0].kind, 'guide');

  player.setLevels({ palmas: 0.8, guide: 0.4 });
  player.setLevels({ palmas: 0.7, guide: 0.3 });
  await flush();
  assert.equal(requests, 1);
  assert.deepEqual(errors, ['Palmas sound could not load.']);
  assert.equal(audio.mixers[0].gain.value, 0.3);
  audio.tick(0.1);
  assert.equal(pulses.length, 1);
  player.stop();
});

test('live mixer levels silence the guide and route the count-in through palmas', async t => {
  const audio = mockAudio(t, ok);
  const player = new CompasPlayer(() => {});
  await player.start(bulerias, { ...normal, countIn: true }, () => 60, () => ({ palmas: 0.5, guide: 1 }));
  const [guide, palmas, countInPalmas] = audio.mixers;
  const [click, clap] = audio.sources;
  assert.equal(click.gain.output, guide);
  assert.equal(clap.gain.output, countInPalmas);
  assert.equal(countInPalmas.gain.value, 0);

  player.setLevels({ palmas: 0.6, guide: 0 });
  assert.equal(guide.gain.value, 0);
  assert.equal(palmas.gain.value, 0.6);
  assert.equal(countInPalmas.gain.value, 0.6);
  player.stop();
});

test('live tempo changes preserve pulse order and a late timer never bursts missed notes', async t => {
  const audio = mockAudio(t, ok);
  const pulses = [];
  const steadyPreset = { ...bulerias, guide: undefined };
  let bpm = 60;
  const player = new CompasPlayer(pulse => pulses.push(pulse));
  await player.start(steadyPreset, normal, () => bpm, () => guideOnly);
  audio.tick(0.05);
  bpm = 120;
  audio.tick(0.95);
  audio.tick(1.05);
  audio.tick(1.45);
  audio.tick(1.55);
  assert.deepEqual(pulses.map(pulse => pulse.pulse), [0, 1, 2]);
  assert.deepEqual(audio.sources.map(source => time(source.at)), [0.05, 1.05, 1.55]);

  audio.tick(9.51);
  assert.equal(audio.sources.length, 4);
  assert.equal(time(audio.sources[3].at), 9.55);
  audio.tick(9.55);
  assert.deepEqual(pulses.map(pulse => pulse.pulse), [0, 1, 2, 6]);
  player.stop();
});

test('stopping a pending sample start cannot revive it or cancel the next run', async t => {
  let finish;
  const fetch = () => new Promise(resolve => { finish = resolve; });
  const audio = mockAudio(t, fetch);
  const pulses = [];
  const player = new CompasPlayer(pulse => pulses.push(pulse));
  const pending = player.start(bulerias, normal, () => 60, () => palmasOnly);
  await flush();
  player.stop();
  await player.start(bulerias, normal, () => 60, () => guideOnly);
  finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
  await pending;
  assert.equal(audio.activeTimers(), 1);
  audio.tick(0.1);
  assert.equal(pulses.length, 1);

  player.stop();
  assert.equal(audio.activeTimers(), 0);
  assert.deepEqual(audio.sources[0].stops.map(time), [0.11, 0.1]);
  audio.tick(1);
  assert.equal(pulses.length, 1);
});
