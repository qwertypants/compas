import type { Beat, Preset, RhythmEvent } from './rehearsal';

export type { Beat, Preset } from './rehearsal';

function counted(count: number, accented: number[], start = 1): Beat[] {
  return Array.from({ length: count }, (_, index) => {
    const number = ((start - 1 + index) % count) + 1;
    return { label: String(number), accent: accented.includes(number) ? 2 : 0, units: 1 };
  });
}

function pulseEvents(pulses: number[], accented: number[]): RhythmEvent[] {
  return pulses.map(pulse => ({ pulse, accent: accented.includes(pulse) ? 2 : 0 }));
}

function guideEvents(beats: Beat[]): RhythmEvent[] {
  return beats.map(({ accent }, pulse) => ({ pulse, accent }));
}

const buleriasBeats = counted(12, [12, 3, 7, 8, 10], 12);
const buleriasAlGolpeBeats = counted(6, [3, 6]);
const guajiraBeats = counted(12, [1, 4, 7, 9, 11]);
const fandangosBeats = Array.from({ length: 4 }, () => counted(3, [1])).flat();

export const presets: Preset[] = [
  { id: 'solea', name: 'Soleá', bpm: 90, beats: counted(12, [3, 6, 8, 10, 12]) },
  { id: 'alegrias', name: 'Alegrías', bpm: 130, beats: counted(12, [3, 6, 8, 10, 12]) },
  {
    id: 'bulerias', name: 'Bulerías · 12', bpm: 200, bpmUnit: 'pulses',
    note: '12 pulses · starts on 12', beats: buleriasBeats, groups: [3, 3, 2, 2, 2],
    guide: guideEvents(buleriasBeats),
    palmas: pulseEvents([1, 2, 3, 4, 5, 7, 8, 9, 10, 11], [1, 3, 7, 9]),
    ending: {
      label: 'Cierre on 10',
      cuePulse: 10,
      palmas: pulseEvents([0, 1, 2, 3, 4, 5, 6.5, 7.5, 8, 9, 10], [1, 3]),
    },
  },
  {
    id: 'bulerias-al-golpe', name: 'Bulerías al golpe · 6', bpm: 200, bpmUnit: 'pulses',
    note: '6-pulse cycle · accents on 3 and 6', beats: buleriasAlGolpeBeats, groups: [3, 3],
    guide: guideEvents(buleriasAlGolpeBeats), palmas: guideEvents(buleriasAlGolpeBeats),
  },
  {
    id: 'guajira', name: 'Guajira', bpm: 150, bpmUnit: 'subdivisions',
    note: '12 subdivisions · 3+3+2+2+2', beats: guajiraBeats, groups: [3, 3, 2, 2, 2],
    guide: guideEvents(guajiraBeats), palmas: guideEvents(guajiraBeats),
  },
  {
    id: 'fandangos-de-huelva', name: 'Fandangos de Huelva', bpm: 130, bpmUnit: 'pulses',
    note: 'Four groups of three', beats: fandangosBeats, groups: [3, 3, 3, 3],
    guide: guideEvents(fandangosBeats),
    palmas: pulseEvents([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [0, 3, 6, 9, 10]),
  },
  { id: 'seguiriyas', name: 'Seguiriyas', bpm: 120, bpmUnit: 'subdivisions', note: '12 subdivisions · five uneven counts', beats: [
    { label: '1', accent: 2, units: 2 }, { label: '2', accent: 2, units: 2 },
    { label: '3', accent: 2, units: 3 }, { label: '4', accent: 2, units: 3 },
    { label: '5', accent: 2, units: 2 },
  ] },
  { id: 'tangos', name: 'Tangos', bpm: 105, beats: counted(4, [1, 3]) },
  { id: 'sevillanas', name: 'Sevillanas', bpm: 120, beats: counted(3, [1]) },
  { id: 'tanguillos', name: 'Tanguillos', bpm: 140, bpmUnit: 'subdivisions', note: '6 subdivisions · two groups of three', beats: [
    { label: '1', accent: 2, units: 1 }, { label: '2', accent: 0, units: 1 }, { label: '3', accent: 0, units: 1 },
    { label: '4', accent: 1, units: 1 }, { label: '5', accent: 0, units: 1 }, { label: '6', accent: 0, units: 1 },
  ] },
];
