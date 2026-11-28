export type Beat = { label: string; accent: 0 | 1 | 2; units: number };
export type Preset = { id: string; name: string; bpm: number; note?: string; beats: Beat[] };

function counted(count: number, accented: number[], start = 1): Beat[] {
  return Array.from({ length: count }, (_, index) => {
    const number = ((start - 1 + index) % count) + 1;
    return { label: String(number), accent: accented.includes(number) ? 2 : 0, units: 1 };
  });
}

export const presets: Preset[] = [
  { id: 'solea', name: 'Soleá', bpm: 90, beats: counted(12, [3, 6, 8, 10, 12]) },
  { id: 'alegrias', name: 'Alegrías', bpm: 130, beats: counted(12, [3, 6, 8, 10, 12]) },
  { id: 'bulerias', name: 'Bulerías', bpm: 200, beats: counted(12, [3, 6, 8, 10, 12], 12) },
  { id: 'seguiriyas', name: 'Seguiriyas', bpm: 120, note: '12 subdivisions · five uneven counts', beats: [
    { label: '1', accent: 2, units: 2 }, { label: '2', accent: 2, units: 2 },
    { label: '3', accent: 2, units: 3 }, { label: '4', accent: 2, units: 3 },
    { label: '5', accent: 2, units: 2 },
  ] },
  { id: 'tangos', name: 'Tangos', bpm: 105, beats: counted(4, [1, 3]) },
  { id: 'sevillanas', name: 'Sevillanas', bpm: 120, beats: counted(3, [1]) },
  { id: 'tanguillos', name: 'Tanguillos', bpm: 140, note: '6 subdivisions · two groups of three', beats: [
    { label: '1', accent: 2, units: 1 }, { label: '2', accent: 0, units: 1 }, { label: '3', accent: 0, units: 1 },
    { label: '4', accent: 1, units: 1 }, { label: '5', accent: 0, units: 1 }, { label: '6', accent: 0, units: 1 },
  ] },
];
