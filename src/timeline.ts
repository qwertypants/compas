import type { Accent, PlaybackConfig, PlaybackPulse, Preset, RhythmEvent } from './rehearsal.ts';

type Hit = { offset: number; accent: Accent };
type TimelinePulse = Omit<PlaybackPulse, 'at'> & {
  palmas: Hit[];
  guide: Hit[];
};

function groupHits(events: RhythmEvent[]): Map<number, Hit[]> {
  const groups = new Map<number, Hit[]>();
  for (const { pulse, accent } of events) {
    const index = Math.floor(pulse);
    const hits = groups.get(index) ?? [];
    hits.push({ offset: pulse - index, accent });
    groups.set(index, hits);
  }
  return groups;
}

export function createTimeline(preset: Preset, config: PlaybackConfig) {
  const beats = preset.beats.flatMap((beat, beatIndex) =>
    Array.from({ length: beat.units }, (_, subdivision) => ({
      beatIndex,
      subdivision,
      hit: { offset: 0, accent: subdivision === 0 ? beat.accent : 0 as const },
    }))
  );
  const palmas = preset.palmas && groupHits(preset.palmas);
  const guide = preset.guide && groupHits(preset.guide);
  const ending = config.ending && preset.ending;
  const endingPalmas = ending && groupHits(ending.palmas);
  const countInPulses = config.countIn ? beats.length : 0;

  return (index: number): TimelinePulse => {
    const pulse = index % beats.length;
    const beat = beats[pulse];
    const guideHits = guide ? guide.get(pulse) ?? [] : [beat.hit];
    const countIn = index < countInPulses;
    const elapsedCycles = Math.floor((index - countInPulses) / beats.length);
    const cycle = countIn ? 0
      : config.loopLength === 'continuous' ? elapsedCycles + 1
      : elapsedCycles % config.loopLength + 1;
    const finalCycle = Boolean(ending && cycle === config.loopLength);
    const cue = Boolean(finalCycle && ending && pulse === ending.cuePulse);

    return {
      phase: countIn ? 'count-in' : 'loop',
      beatIndex: beat.beatIndex,
      subdivision: beat.subdivision,
      pulse,
      cycle,
      ending: finalCycle,
      cue,
      guide: cue ? [{ offset: 0, accent: 2 }, ...guideHits.filter(hit => hit.offset !== 0)] : guideHits,
      palmas: countIn ? guideHits
        : finalCycle && endingPalmas ? endingPalmas.get(pulse) ?? []
        : palmas ? palmas.get(pulse) ?? [] : [beat.hit],
    };
  };
}
