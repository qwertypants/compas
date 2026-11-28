import type { LoopLength, Preset, RehearsalSettings } from './rehearsal';

const storageKey = 'compas-settings';

type Settings = {
  preset: string;
  byPreset: Record<string, RehearsalSettings>;
};

type PresetDefaults = Pick<Preset, 'id' | 'bpm'>;

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function parse(raw: string | null) {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    return record(value);
  } catch {
    return undefined;
  }
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}

function readPresetSettings(defaults: PresetDefaults, raw?: Record<string, unknown>): RehearsalSettings {
  const { bpm, palmas, guide, showCount, countIn, loopLength, ending } = raw ?? {};
  return {
    bpm: validNumber(bpm, 40, 260) ? Math.round(bpm) : defaults.bpm,
    palmas: validNumber(palmas, 0, 1) ? palmas : 1,
    guide: validNumber(guide, 0, 1) ? guide : 0,
    showCount: showCount !== false,
    countIn: countIn === true,
    loopLength: loopLength === 1 || loopLength === 2 || loopLength === 4 || loopLength === 8 ? loopLength : 'continuous',
    ending: ending === true,
  };
}

export const loopLengths: LoopLength[] = ['continuous', 1, 2, 4, 8];

export function restoreSettings(raw: string | null, presets: readonly PresetDefaults[]): Settings {
  const stored = parse(raw);
  const active = presets.find(item => item.id === stored?.preset);
  const selected = active?.id ?? presets[0].id;
  const savedPresets = record(stored?.byPreset);
  const byPreset = Object.fromEntries(presets.map(item => {
    const legacy = !savedPresets && item === active ? {
      bpm: stored?.bpm,
      palmas: stored?.sound === 'click' ? 0 : 1,
      guide: stored?.sound === 'click' ? 1 : 0,
    } : undefined;
    return [item.id, readPresetSettings(item, record(savedPresets?.[item.id]) ?? legacy)];
  }));
  return { preset: selected, byPreset };
}

export function loadSettings(presets: readonly PresetDefaults[]): Settings {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    // Practice still works when storage is unavailable.
  }
  return restoreSettings(raw, presets);
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    // Keep the current settings for this page session.
  }
}
