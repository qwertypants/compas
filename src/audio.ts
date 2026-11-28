import { createTimeline } from './timeline.ts';
import type {
  Accent,
  PlaybackConfig,
  PlaybackLevels,
  PlaybackPulse,
  Preset,
} from './rehearsal.ts';

type ScheduledHit =
  | { sound: 'click'; at: number; accent: Accent; cue: boolean }
  | { sound: 'palmas'; at: number; accent: Accent; countIn: boolean };

type PlaybackRun = {
  guide: GainNode;
  palmas: GainNode;
  countInPalmas: GainNode;
  sources: Set<AudioScheduledSourceNode>;
  timer: number;
  frame: number;
  clapRequest?: Promise<void>;
};

export class CompasPlayer {
  private context: AudioContext | null = null;
  private clap: AudioBuffer | null = null;
  private clapRequest: Promise<void> | null = null;
  private run: PlaybackRun | null = null;
  private generation = 0;
  private onPulse: (pulse: PlaybackPulse) => void;
  private onPalmasError?: (error: Error) => void;

  constructor(onPulse: (pulse: PlaybackPulse) => void, onPalmasError?: (error: Error) => void) {
    this.onPulse = onPulse;
    this.onPalmasError = onPalmasError;
  }

  async start(
    preset: Preset,
    config: PlaybackConfig,
    bpm: () => number,
    levels: () => PlaybackLevels,
  ): Promise<void> {
    this.stop();
    const generation = this.generation;
    const context = this.context ??= new AudioContext();
    await context.resume();
    if (generation !== this.generation) return;
    if (levels().palmas > 0) {
      try {
        await this.loadClap(context);
      } catch (error) {
        if (generation === this.generation) throw error;
        return;
      }
    }
    if (generation !== this.generation) return;

    const guide = context.createGain();
    const palmas = context.createGain();
    const countInPalmas = context.createGain();
    guide.connect(context.destination);
    palmas.connect(context.destination);
    countInPalmas.connect(context.destination);
    const run: PlaybackRun = {
      guide, palmas, countInPalmas, sources: new Set(), timer: 0, frame: 0,
    };
    this.run = run;
    const initialLevels = levels();
    guide.gain.value = initialLevels.guide;
    palmas.gain.value = initialLevels.palmas;
    countInPalmas.gain.value = initialLevels.guide === 0 ? initialLevels.palmas : 0;

    const timeline = createTimeline(preset, config);
    const queue: PlaybackPulse[] = [];
    let hits: ScheduledHit[] = [];
    let index = 0;
    let nextAt = context.currentTime + 0.05;

    const queuePulse = (pulseIndex: number, at: number, step: number, drawPulse: boolean) => {
      const { guide: clicks, palmas: claps, ...pulse } = timeline(pulseIndex);
      for (const { offset, accent } of clicks) {
        hits.push({ sound: 'click', at: at + offset * step, accent, cue: pulse.cue && offset === 0 });
      }
      for (const { offset, accent } of claps) {
        hits.push({ sound: 'palmas', at: at + offset * step, accent, countIn: pulse.phase === 'count-in' });
      }
      if (drawPulse) queue.push({ ...pulse, at });
    };

    const schedule = () => {
      const now = context.currentTime;
      const horizon = now + 0.12;
      const step = 60 / bpm();
      if (nextAt < now) {
        // Keep the phrase in time after a late timer without playing missed hits.
        const missed = Math.ceil((now - nextAt) / step);
        index += missed;
        nextAt += missed * step;
        // The most recent skipped count can still have an upcoming offbeat.
        queuePulse(index - 1, nextAt - step, step, false);
      }
      while (nextAt < horizon) {
        queuePulse(index, nextAt, step, true);
        index += 1;
        nextAt += step;
      }

      hits = hits.filter(hit => {
        if (hit.at < now) return false;
        if (hit.at >= horizon) return true;
        if (hit.sound === 'click') {
          this.playClick(context, run, hit.at, hit.accent, hit.cue);
        } else if (this.clap) {
          const bus = hit.countIn ? run.countInPalmas : run.palmas;
          this.playClap(context, run, bus, this.clap, hit.at, hit.accent);
        }
        return false;
      });
    };

    const draw = () => {
      let latest: PlaybackPulse | undefined;
      while (queue[0]?.at <= context.currentTime) latest = queue.shift();
      if (latest) this.onPulse(latest);
      if (this.run === run) run.frame = requestAnimationFrame(draw);
    };

    schedule();
    run.timer = window.setInterval(schedule, 25);
    run.frame = requestAnimationFrame(draw);
  }

  setLevels(levels: PlaybackLevels): void {
    const run = this.run;
    const context = this.context;
    if (!run || !context) return;
    const now = context.currentTime;
    run.guide.gain.setTargetAtTime(levels.guide, now, 0.005);
    run.palmas.gain.setTargetAtTime(levels.palmas, now, 0.005);
    run.countInPalmas.gain.setTargetAtTime(levels.guide === 0 ? levels.palmas : 0, now, 0.005);
    if (levels.palmas > 0 && !this.clap) {
      const request = this.loadClap(context);
      if (run.clapRequest !== request) {
        run.clapRequest = request;
        void request.catch(error => {
          if (this.run === run && error instanceof Error) this.onPalmasError?.(error);
        });
      }
    }
  }

  stop(): void {
    this.generation += 1;
    const run = this.run;
    this.run = null;
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.guide.disconnect();
    run.palmas.disconnect();
    run.countInPalmas.disconnect();
    for (const source of run.sources) source.stop();
    run.sources.clear();
  }

  private loadClap(context: AudioContext): Promise<void> {
    if (this.clap) return Promise.resolve();
    this.clapRequest ??= fetch(`${import.meta.env?.BASE_URL ?? '/'}clap.wav`)
      .then(response => {
        if (!response.ok) throw new Error('Palmas sound could not load.');
        return response.arrayBuffer();
      })
      .then(buffer => context.decodeAudioData(buffer))
      .then(buffer => { this.clap = buffer; })
      .catch(() => { throw new Error('Palmas sound could not load.'); })
      .finally(() => { this.clapRequest = null; });
    return this.clapRequest;
  }

  private playClap(
    context: AudioContext,
    run: PlaybackRun,
    bus: GainNode,
    buffer: AudioBuffer,
    at: number,
    accent: Accent,
  ): void {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = accent === 2 ? 0.72 : accent === 1 ? 0.52 : 0.29;
    this.trackSource(run, source, gain, bus);
    source.start(at);
  }

  private playClick(
    context: AudioContext,
    run: PlaybackRun,
    at: number,
    accent: Accent,
    cue: boolean,
  ): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const duration = cue ? 0.09 : 0.06;
    oscillator.frequency.value = cue ? 1320 : accent ? 1040 : 700;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(cue ? 0.27 : accent ? 0.24 : 0.11, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration - 0.005);
    this.trackSource(run, oscillator, gain, run.guide);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }

  private trackSource(
    run: PlaybackRun,
    source: AudioScheduledSourceNode,
    gain: GainNode,
    bus: GainNode,
  ): void {
    source.connect(gain);
    gain.connect(bus);
    run.sources.add(source);
    source.onended = () => {
      run.sources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }
}
