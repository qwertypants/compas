import './style.css';
import { CompasPlayer, type Sound } from './audio';
import { presets } from './presets';
import type { mountSoundhole } from './soundhole';
import {
  bodyProfile, bridgeDepth, bridgeWidth, millimetre, neckEndWidth, neckEndY,
  nutWidth, saddleY, rosetteOuterRadius,
} from './guitar-reference';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="guitar" aria-label="Compás flamenco practice">
    <div class="guitar-art" aria-hidden="true"></div>
    <header class="practice-header">
      <h1>Compás</h1>
      <div class="rhythm-control">
        <div class="select-wrap">
          <select id="palo" aria-label="Flamenco rhythm">${presets.map(item => `<option value="${item.id}">${item.name}</option>`).join('')}</select>
        </div>
        <p class="pattern-caption"></p>
      </div>
    </header>
    <div class="wheel" role="img">
      <div class="guitar-fallback" aria-hidden="true">
        <span class="fallback-top"></span><span class="fallback-neck"></span><span class="fallback-bridge"></span>
      </div>
      <div class="markers" aria-hidden="true"></div>
      <div class="wheel-center" aria-hidden="true">
        <span class="center-label"></span><strong></strong><span class="center-sub"></span>
      </div>
    </div>
    <div class="transport">
      <button id="play" class="play-button" type="button">
        <span class="play-icon" aria-hidden="true"></span><span class="play-label">Play compás</span>
      </button>
      <p id="message" role="status"></p>
    </div>
    <section class="controls" aria-label="Practice controls">
      <div class="tempo-header">
        <label for="tempo">Tempo <span class="tempo-unit">· subdivisions</span></label>
        <output id="bpm" for="tempo"></output>
      </div>
      <div class="tempo-row">
        <button id="minus" aria-label="Decrease tempo" type="button">−</button>
        <input id="tempo" type="range" min="40" max="260" aria-label="Tempo in beats per minute">
        <button id="plus" aria-label="Increase tempo" type="button">+</button>
      </div>
      <div class="sound-row">
        <span>Sound</span>
        <div class="sound-options" role="group" aria-label="Sound">
          <button id="palmas" type="button">Palmas</button>
          <button id="click" type="button">Click</button>
        </div>
      </div>
    </section>
  </main>`;

const guitar = app.querySelector<HTMLElement>('.guitar')!;
const art = app.querySelector<HTMLDivElement>('.guitar-art')!;
const wheel = app.querySelector<HTMLDivElement>('.wheel')!;
const referenceHalfWidth = Math.max(...bodyProfile.map(([x]) => x));
const referenceTop = bodyProfile[0][1];
const referenceHeight = referenceTop - bodyProfile[bodyProfile.length - 1][1];
const referenceRatio = (distance: number) => distance * millimetre / 2;
const model = {
  'body-width': referenceRatio(2 * referenceHalfWidth),
  'body-height': referenceRatio(referenceHeight),
  'body-top': referenceRatio(referenceTop),
  'neck-width': referenceRatio(neckEndWidth),
  'nut-width-ratio': nutWidth / neckEndWidth,
  'neck-tip': referenceRatio(neckEndY),
  'bridge-width': referenceRatio(bridgeWidth),
  'bridge-height': referenceRatio(bridgeDepth),
  'bridge-top': referenceRatio(-saddleY - 6),
  'bridge-clearance': referenceRatio(-saddleY - 6 + bridgeDepth) - 0.5,
  'rosette-radius': rosetteOuterRadius * millimetre,
};
for (const [property, ratio] of Object.entries(model)) {
  guitar.style.setProperty(`--${property}`, String(ratio));
}
const outline = bodyProfile.concat(bodyProfile.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
const polygon = outline.map(([x, y]) =>
  `${50 + 50 * x / referenceHalfWidth}% ${100 * (referenceTop - y) / referenceHeight}%`);
guitar.style.setProperty('--body-outline', `polygon(${polygon.join(',')})`);

const markers = app.querySelector<HTMLDivElement>('.markers')!;
const count = app.querySelector<HTMLElement>('.wheel-center strong')!;
const countLabel = app.querySelector<HTMLElement>('.center-label')!;
const countSub = app.querySelector<HTMLElement>('.center-sub')!;
const caption = app.querySelector<HTMLElement>('.pattern-caption')!;
const tempoUnit = app.querySelector<HTMLElement>('.tempo-unit')!;
const palo = app.querySelector<HTMLSelectElement>('#palo')!;
const tempo = app.querySelector<HTMLInputElement>('#tempo')!;
const output = app.querySelector<HTMLOutputElement>('#bpm')!;
const play = app.querySelector<HTMLButtonElement>('#play')!;
const playIcon = play.querySelector<HTMLElement>('.play-icon')!;
const playLabel = play.querySelector<HTMLElement>('.play-label')!;
const message = app.querySelector<HTMLElement>('#message')!;
const soundButtons = Array.from(app.querySelectorAll<HTMLButtonElement>('.sound-options button'));

const stored = (() => {
  try { return JSON.parse(localStorage.getItem('compas-settings') || '{}') ?? {}; }
  catch { return {}; }
})();
let preset = presets.find(item => item.id === stored.preset) ?? presets[0];
let bpm = typeof stored.bpm === 'number' && stored.bpm >= 40 && stored.bpm <= 260 ? stored.bpm : preset.bpm;
let sound: Sound = stored.sound === 'click' ? 'click' : 'palmas';
let playing = false;
let starting = false;
let startRequest = 0;
let beatAngles: number[] = [];
let markerNodes: HTMLDivElement[] = [];
let activeMarker: HTMLDivElement | undefined;
let wheelDescription = '';
let soundhole: ReturnType<typeof mountSoundhole>;

function save(): void {
  localStorage.setItem('compas-settings', JSON.stringify({ preset: preset.id, bpm, sound }));
}

function showTempo(): void {
  tempo.value = String(bpm);
  output.innerHTML = `${bpm} <small>BPM</small>`;
}

function showSound(): void {
  for (const button of soundButtons) button.setAttribute('aria-pressed', String(button.id === sound));
}

function showCount(index: number, subdivision = 0): void {
  activeMarker?.classList.remove('active');
  activeMarker = markerNodes[index];
  activeMarker?.classList.add('active');

  const beat = preset.beats[Math.max(0, index)];
  count.textContent = beat.label;
  countLabel.textContent = playing ? 'Count' : 'Ready';
  countSub.textContent = subdivision ? 'subdivision' : preset.name;
  const state = playing ? `Current count ${beat.label}${subdivision ? ', subdivision' : ''}` : 'Ready to play';
  wheel.setAttribute('aria-label', `${wheelDescription}. ${state}.`);
}

function showPreset(): void {
  const total = preset.beats.reduce((sum, beat) => sum + beat.units, 0);
  const accents = preset.beats.filter(beat => beat.accent);
  wheelDescription = `${preset.name}, ${total} subdivisions. Accents on ${accents.map(beat => beat.label).join(', ')}`;
  palo.value = preset.id;
  caption.textContent = preset.note ?? `${total} count cycle · ${accents.length} accents`;
  tempoUnit.hidden = !preset.note;

  let offset = 0;
  beatAngles = preset.beats.map(beat => {
    const angle = (offset / total) * 2 * Math.PI;
    offset += beat.units;
    return angle;
  });
  markers.innerHTML = preset.beats.map((beat, index) => {
    const angle = beatAngles[index];
    const x = 50 + 45 * Math.sin(angle);
    const y = 50 - 45 * Math.cos(angle);
    return `<div class="marker ${beat.accent ? 'accent' : ''}" style="--x:${x}%;--y:${y}%"><span>${beat.label}${beat.accent ? '<i></i>' : ''}</span></div>`;
  }).join('');
  markerNodes = Array.from(markers.querySelectorAll<HTMLDivElement>('.marker'));
  showCount(-1);
  showTempo();
}

function showTransport(): void {
  play.setAttribute('aria-disabled', String(starting));
  playIcon.className = playing ? 'stop-icon' : 'play-icon';
  playLabel.textContent = playing ? 'Stop' : 'Play compás';
}

function stopPlayback(): void {
  startRequest++;
  player.stop();
  soundhole?.reset();
  playing = false;
  starting = false;
  showTransport();
  showCount(-1);
}

const player = new CompasPlayer(({ beatIndex, subdivision }) => {
  const beat = preset.beats[beatIndex];
  showCount(beatIndex, subdivision);
  soundhole?.pulse(beatAngles[beatIndex], subdivision ? 0 : beat.accent);
});

palo.addEventListener('change', () => {
  stopPlayback();
  preset = presets.find(item => item.id === palo.value)!;
  bpm = preset.bpm;
  message.textContent = '';
  save();
  showPreset();
});

play.addEventListener('click', async () => {
  if (playing) {
    stopPlayback();
    return;
  }
  if (starting) return;

  starting = true;
  message.textContent = '';
  showTransport();
  const request = ++startRequest;
  try {
    await player.start(preset, () => bpm, () => sound);
    if (request !== startRequest) return;
    playing = true;
    showCount(-1);
  } catch (error) {
    if (request !== startRequest) return;
    player.stop();
    message.textContent = error instanceof Error ? error.message : 'Audio could not start. Tap Play to retry.';
  } finally {
    if (request === startRequest) {
      starting = false;
      showTransport();
    }
  }
});

function setTempo(value: number): void {
  bpm = Math.min(260, Math.max(40, value));
  save();
  showTempo();
}

tempo.addEventListener('input', () => setTempo(tempo.valueAsNumber));
app.querySelector('#minus')!.addEventListener('click', () => setTempo(bpm - 1));
app.querySelector('#plus')!.addEventListener('click', () => setTempo(bpm + 1));
for (const button of soundButtons) button.addEventListener('click', () => {
  sound = button.id === 'click' ? 'click' : 'palmas';
  save();
  showSound();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (playing || starting)) stopPlayback();
});

showPreset();
showSound();
showTransport();
void import('./soundhole').then(({ mountSoundhole }) => {
  soundhole = mountSoundhole({ guitar, art, wheel });
}).catch(() => {
  // The CSS instrument remains visible if the optional renderer cannot load.
});

if ('serviceWorker' in navigator) window.addEventListener('load', () => {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
});
