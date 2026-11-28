export type Accent = 0 | 1 | 2;

export type Beat = {
  label: string;
  accent: Accent;
  units: number;
};

export type RhythmEvent = {
  pulse: number;
  accent: Accent;
};

export type Preset = {
  id: string;
  name: string;
  bpm: number;
  note?: string;
  beats: Beat[];
  bpmUnit?: 'pulses' | 'subdivisions';
  /** Display grouping, measured in pulses. */
  groups?: number[];
  palmas?: RhythmEvent[];
  guide?: RhythmEvent[];
  ending?: {
    label: string;
    cuePulse: number;
    palmas: RhythmEvent[];
  };
};

export type LoopLength = 'continuous' | 1 | 2 | 4 | 8;

export type PlaybackConfig = {
  loopLength: LoopLength;
  countIn: boolean;
  ending: boolean;
};

export type RehearsalSettings = PlaybackConfig & {
  bpm: number;
  palmas: number;
  guide: number;
  showCount: boolean;
};

export type PlaybackLevels = Pick<RehearsalSettings, 'palmas' | 'guide'>;

export type PlaybackPulse = {
  phase: 'count-in' | 'loop';
  /** Index of the displayed beat, distinct from the underlying pulse. */
  beatIndex: number;
  subdivision: number;
  pulse: number;
  /** Zero during count-in, otherwise one-based within the current loop. */
  cycle: number;
  ending: boolean;
  cue: boolean;
  at: number;
};
