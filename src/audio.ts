import type { Preset } from './presets';

export type Sound = 'palmas' | 'click';
export type Pulse = { beatIndex: number; subdivision: number; at: number };

export class CompasPlayer {
  private context: AudioContext | null = null;
  private clap: AudioBuffer | null = null;
  private timer: number | null = null;
  private scheduled: AudioScheduledSourceNode[] = [];
  private nextAt = 0;
  private beatIndex = 0;
  private subdivision = 0;
  private pulseQueue: Pulse[] = [];
  private frame = 0;
  private running = false;
  private generation = 0;

  constructor(private onPulse: (pulse: Pulse) => void) {}

  async start(preset: Preset, bpm: () => number, sound: () => Sound): Promise<void> {
    this.stop();
    const generation = this.generation;
    this.context ??= new AudioContext();
    await this.context.resume();
    if (generation !== this.generation) return;
    if (!this.clap) {
      const response = await fetch('/clap.wav');
      if (!response.ok) throw new Error('Palmas sound could not load.');
      this.clap = await this.context.decodeAudioData(await response.arrayBuffer());
    }
    if (generation !== this.generation) return;
    this.running = true;
    this.nextAt = this.context.currentTime + 0.05;
    this.beatIndex = 0;
    this.subdivision = 0;
    const schedule = () => {
      if (!this.running || !this.context) return;
      while (this.nextAt < this.context.currentTime + 0.12) {
        const beat = preset.beats[this.beatIndex];
        const accent = this.subdivision === 0 ? beat.accent : 0;
        this.playSound(this.nextAt, accent, sound());
        this.pulseQueue.push({ beatIndex: this.beatIndex, subdivision: this.subdivision, at: this.nextAt });
        this.nextAt += 60 / bpm();
        this.subdivision += 1;
        if (this.subdivision >= beat.units) {
          this.subdivision = 0;
          this.beatIndex = (this.beatIndex + 1) % preset.beats.length;
        }
      }
    };
    const draw = () => {
      if (!this.running || !this.context) return;
      while (this.pulseQueue.length && this.pulseQueue[0].at <= this.context.currentTime) {
        this.onPulse(this.pulseQueue.shift()!);
      }
      this.frame = requestAnimationFrame(draw);
    };
    schedule();
    this.timer = window.setInterval(schedule, 25);
    draw();
  }

  stop(): void {
    this.generation += 1;
    this.running = false;
    if (this.timer !== null) clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.timer = null;
    this.pulseQueue = [];
    for (const node of this.scheduled) { try { node.stop(); } catch { /* already stopped */ } }
    this.scheduled = [];
  }

  private playSound(at: number, accent: number, sound: Sound): void {
    const context = this.context!;
    const gain = context.createGain();
    gain.gain.value = accent === 2 ? 0.95 : accent === 1 ? 0.68 : 0.38;
    gain.connect(context.destination);
    let node: AudioScheduledSourceNode;
    if (sound === 'palmas' && this.clap) {
      const source = context.createBufferSource();
      source.buffer = this.clap;
      source.connect(gain);
      source.start(at);
      node = source;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = accent ? 1040 : 700;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.38 : 0.17, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      oscillator.connect(gain);
      oscillator.start(at);
      oscillator.stop(at + 0.06);
      node = oscillator;
    }
    this.scheduled.push(node);
    node.onended = () => { this.scheduled = this.scheduled.filter(item => item !== node); };
  }
}
