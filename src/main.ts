import './style.css';
import { CompasPlayer } from './audio';
import { presets } from './presets';
import type { PlaybackPulse, Preset } from './rehearsal';
import { loadSettings, loopLengths, saveSettings } from './settings';
import type { mountSoundhole } from './soundhole';
import {
  bodyProfile, bridgeDepth, bridgeWidth, millimetre, neckEndWidth, neckEndY,
  nutWidth, saddleY, rosetteOuterRadius,
} from './guitar-reference';

const settings = loadSettings(presets);
let preset: Preset = presets.find(item => item.id === settings.preset) ?? presets[0];
let setup = settings.byPreset[preset.id];
let transport: 'idle' | 'starting' | 'playing' = 'idle';
let startRequest = 0;
let currentPulse: PlaybackPulse | undefined;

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
        <p class="pattern-caption" id="pattern-caption"></p>
      </div>
    </header>
    <div class="wheel" role="img" aria-describedby="pattern-caption">
      <div class="guitar-fallback" aria-hidden="true">
        <span class="fallback-top"></span><span class="fallback-neck"></span><span class="fallback-bridge"></span>
      </div>
      <div class="markers" aria-hidden="true"></div>
      <div class="wheel-center" aria-hidden="true">
        <span class="center-label"></span><strong></strong><span class="center-sub"></span>
      </div>
    </div>
    <div class="transport">
      <button id="play" class="play-button" type="button" aria-label="Play compás">
        <span id="play-symbol" class="play-icon" aria-hidden="true"></span>
      </button>
      <div class="transport-status">
        <p id="progress" class="playback-progress" hidden></p>
        <p id="message" role="status"></p>
      </div>
    </div>
    <section class="controls" aria-label="Practice controls">
      <div class="tempo-row">
        <div class="tempo-readout">
          <output id="bpm" for="tempo"></output>
          <label for="tempo"><span class="visually-hidden">Tempo </span><span id="tempo-unit"></span></label>
        </div>
        <button id="minus" aria-label="Decrease tempo" type="button">−</button>
        <input id="tempo" type="range" min="40" max="260">
        <button id="plus" aria-label="Increase tempo" type="button">+</button>
      </div>
      <div class="secondary-controls">
        <div class="sound-options" role="group" aria-label="Solo a sound">
          <button id="palmas" type="button" aria-label="Palmas only">Palmas</button>
          <button id="click" type="button" aria-label="Click only">Click</button>
        </div>
        <details class="rehearsal" id="rehearsal">
          <summary><span class="rehearsal-caption">Options <span id="rehearsal-summary"></span></span></summary>
          <div class="rehearsal-controls">
            <div class="rehearsal-row">
              <label for="loop-length">Loop length</label>
              <select id="loop-length"></select>
            </div>
            <label class="rehearsal-row toggle-row" for="count-in">
              Count-in <input id="count-in" type="checkbox">
            </label>
            <label class="rehearsal-row toggle-row" id="ending-row" for="ending" hidden>
              <span id="ending-label"></span> <input id="ending" type="checkbox">
            </label>
            <p class="rehearsal-hint" id="ending-hint" hidden>Choose a loop length to add a cierre.</p>
            <label class="rehearsal-row toggle-row" for="show-count">
              Show count <input id="show-count" type="checkbox">
            </label>
            <fieldset class="mix">
              <legend>Mix</legend>
              <div class="mix-row">
                <label for="palmas-level">Palmas level</label>
                <input id="palmas-level" type="range" min="0" max="100">
                <span id="palmas-value" aria-hidden="true"></span>
              </div>
              <div class="mix-row">
                <label for="guide-level">Guide click level</label>
                <input id="guide-level" type="range" min="0" max="100">
                <span id="guide-value" aria-hidden="true"></span>
              </div>
            </fieldset>
          </div>
        </details>
      </div>
    </section>
  </main>`;

const palo = app.querySelector<HTMLSelectElement>('#palo')!;
const patternCaption = app.querySelector<HTMLElement>('#pattern-caption')!;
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
  'rosette-radius': rosetteOuterRadius * millimetre,
};
for (const [property, ratio] of Object.entries(model)) {
  guitar.style.setProperty(`--${property}`, String(ratio));
}
const outline = bodyProfile.concat(bodyProfile.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
const polygon = outline.map(([x, y]) =>
  `${50 + 50 * x / referenceHalfWidth}% ${100 * (referenceTop - y) / referenceHeight}%`);
guitar.style.setProperty('--body-outline', `polygon(${polygon.join(',')})`);
const wheelMarkers = app.querySelector<HTMLElement>('.markers')!;
const centerLabel = app.querySelector<HTMLElement>('.center-label')!;
const centerCount = app.querySelector<HTMLElement>('.wheel-center strong')!;
const centerSub = app.querySelector<HTMLElement>('.center-sub')!;
const play = app.querySelector<HTMLButtonElement>('#play')!;
const playSymbol = app.querySelector<HTMLElement>('#play-symbol')!;
const progress = app.querySelector<HTMLElement>('#progress')!;
const message = app.querySelector<HTMLElement>('#message')!;
const tempo = app.querySelector<HTMLInputElement>('#tempo')!;
const tempoUnit = app.querySelector<HTMLElement>('#tempo-unit')!;
const bpm = app.querySelector<HTMLOutputElement>('#bpm')!;
const palmas = app.querySelector<HTMLButtonElement>('#palmas')!;
const click = app.querySelector<HTMLButtonElement>('#click')!;
const rehearsal = app.querySelector<HTMLDetailsElement>('#rehearsal')!;
const rehearsalSummary = app.querySelector<HTMLElement>('#rehearsal-summary')!;
const loopLength = app.querySelector<HTMLSelectElement>('#loop-length')!;
const countIn = app.querySelector<HTMLInputElement>('#count-in')!;
const ending = app.querySelector<HTMLInputElement>('#ending')!;
const endingRow = app.querySelector<HTMLElement>('#ending-row')!;
const endingLabel = app.querySelector<HTMLElement>('#ending-label')!;
const endingHint = app.querySelector<HTMLElement>('#ending-hint')!;
const showCount = app.querySelector<HTMLInputElement>('#show-count')!;
const palmasLevel = app.querySelector<HTMLInputElement>('#palmas-level')!;
const palmasValue = app.querySelector<HTMLElement>('#palmas-value')!;
const guideLevel = app.querySelector<HTMLInputElement>('#guide-level')!;
const guideValue = app.querySelector<HTMLElement>('#guide-value')!;

let soundhole: ReturnType<typeof mountSoundhole>;
let beatAngles: number[] = [];

const player = new CompasPlayer((pulse: PlaybackPulse) => {
  if (transport === 'idle') return;
  currentPulse = pulse;
  if (!setup.showCount) return;
  renderCount();
  const beat = preset.beats[pulse.beatIndex];
  soundhole?.pulse(beatAngles[pulse.beatIndex], pulse.subdivision ? 0 : beat.accent);
}, (error: Error) => {
  if (transport !== 'idle') message.textContent = error.message;
});

const cycleLabel = (count: number): string => preset.id === 'bulerias'
  ? `${count} ${count === 1 ? 'compás' : 'compases'}`
  : `${count} ${count === 1 ? 'cycle' : 'cycles'}`;

let markers: HTMLElement[] = [];
let groupByPulse: number[] = [];

function renderPreset(): void {
  palo.value = preset.id;
  palo.classList.toggle('long-name', preset.name.length >= 14);
  const total = preset.beats.reduce((sum, beat) => sum + beat.units, 0);
  const accents = preset.beats.filter(beat => beat.accent).length;
  const groups = preset.groups;
  patternCaption.textContent = preset.note ?? `${total} count cycle · ${accents} accents`;
  groupByPulse = groups?.flatMap((length, index) => Array<number>(length).fill(index + 1)) ?? [];

  let offset = 0;
  beatAngles = [];
  markers = preset.beats.map(beat => {
    const marker = document.createElement('div');
    marker.classList.add('marker');
    if (beat.accent) marker.classList.add('accent');
    if (groupByPulse[offset] !== groupByPulse[offset - 1]) marker.classList.add('group-start');
    const angle = offset / total * 2 * Math.PI;
    beatAngles.push(angle);
    marker.style.setProperty('--x', `${50 + 45 * Math.sin(angle)}%`);
    marker.style.setProperty('--y', `${50 - 45 * Math.cos(angle)}%`);
    offset += beat.units;
    const label = document.createElement('span');
    label.textContent = beat.label;
    if (beat.accent) label.append(document.createElement('i'));
    marker.append(label);
    return marker;
  });
  wheelMarkers.replaceChildren(...markers);

  loopLength.replaceChildren(...loopLengths.map(length => {
    const label = length === 'continuous' ? 'Continuous' : cycleLabel(length);
    return new Option(label, String(length));
  }));
  endingLabel.textContent = preset.ending?.label ?? '';
  tempoUnit.textContent = preset.bpmUnit === 'subdivisions' || preset.beats.some(beat => beat.units > 1)
    ? 'Subdivisions/min'
    : 'Pulses/min';
  renderTempo();
  renderMix();
  renderRehearsal();
  renderCount();
}

function renderTempo(): void {
  tempo.value = String(setup.bpm);
  bpm.value = tempo.value;
}

function renderMix(): void {
  const palmasOnly = setup.palmas > 0 && setup.guide === 0;
  const clickOnly = setup.palmas === 0 && setup.guide > 0;
  palmas.classList.toggle('chosen', palmasOnly);
  click.classList.toggle('chosen', clickOnly);
  palmas.setAttribute('aria-pressed', String(palmasOnly));
  click.setAttribute('aria-pressed', String(clickOnly));
  palmasLevel.value = String(Math.round(setup.palmas * 100));
  guideLevel.value = String(Math.round(setup.guide * 100));
  palmasValue.textContent = `${palmasLevel.value}%`;
  guideValue.textContent = `${guideLevel.value}%`;
  palmasLevel.setAttribute('aria-valuetext', palmasValue.textContent);
  guideLevel.setAttribute('aria-valuetext', guideValue.textContent);
}

function renderRehearsal(): void {
  const finiteLoop = setup.loopLength !== 'continuous';
  const hasEnding = Boolean(preset.ending);
  loopLength.value = String(setup.loopLength);
  countIn.checked = setup.countIn;
  endingRow.hidden = !hasEnding;
  ending.disabled = !finiteLoop;
  endingHint.hidden = !hasEnding || finiteLoop;
  ending.checked = setup.ending && finiteLoop;
  showCount.checked = setup.showCount;

  const summary = [];
  if (setup.loopLength !== 'continuous') summary.push(cycleLabel(setup.loopLength));
  if (setup.countIn) summary.push('Count-in');
  if (ending.checked && hasEnding) summary.push('Cierre');
  rehearsalSummary.textContent = summary.join(' · ');
}

function renderCount(): void {
  wheel.classList.toggle('count-hidden', !setup.showCount);
  wheel.setAttribute('aria-hidden', String(!setup.showCount));
  const pulse = currentPulse;
  if (!setup.showCount) {
    progress.hidden = true;
    return;
  }

  const active = pulse?.beatIndex ?? -1;
  const count = preset.beats[Math.max(active, 0)].label;
  markers.forEach((marker, index) => marker.classList.toggle('active', index === active));
  const phase = pulse?.phase === 'count-in' ? 'Count-in' : 'Count';
  const group = pulse && groupByPulse[pulse.pulse];
  const detail = group ? `Group ${group} of ${preset.groups?.length}`
    : pulse?.subdivision ? 'Subdivision' : preset.name;
  centerLabel.textContent = pulse ? phase : 'Ready';
  centerCount.textContent = count;
  centerSub.textContent = detail;

  const cycle = pulse && pulse.phase === 'loop' && setup.loopLength !== 'continuous'
    ? `${preset.id === 'bulerias' ? 'Compás' : 'Cycle'} ${pulse.cycle} of ${setup.loopLength}`
    : '';
  const endingText = pulse?.ending ? (pulse.cue ? preset.ending?.label : 'Ending') : '';
  const status = [cycle, endingText].filter(Boolean).join(' · ');
  progress.textContent = status;
  progress.hidden = !status;
  if (pulse) {
    wheel.setAttribute('aria-label', `${phase} ${count}. ${detail}.${status ? ` ${status}.` : ''}`);
  } else {
    const accents = Array.from(new Set(preset.beats.filter(beat => beat.accent).map(beat => beat.label)));
    const accentDescription = accents.length ? ` Accents on ${accents.join(', ')}.` : '';
    wheel.setAttribute('aria-label', `${preset.name}. Ready on count ${count}.${accentDescription}`);
  }
}

function renderTransport(): void {
  playSymbol.className = transport === 'idle' ? 'play-icon' : 'stop-icon';
  play.setAttribute('aria-label', transport === 'idle' ? 'Play compás' : transport === 'starting' ? 'Cancel start' : 'Stop');
}

function stopPlayback(): void {
  ++startRequest;
  player.stop();
  soundhole?.reset();
  transport = 'idle';
  currentPulse = undefined;
  message.textContent = '';
  renderTransport();
  renderCount();
}

play.onclick = async () => {
  if (transport !== 'idle') {
    stopPlayback();
    return;
  }
  const request = ++startRequest;
  transport = 'starting';
  message.textContent = '';
  renderTransport();
  try {
    await player.start(preset, {
      loopLength: setup.loopLength,
      countIn: setup.countIn,
      ending: Boolean(preset.ending) && setup.loopLength !== 'continuous' && setup.ending,
    }, () => setup.bpm, () => setup);
    if (request !== startRequest) return;
    transport = 'playing';
    renderTransport();
  } catch (error) {
    if (request !== startRequest) return;
    stopPlayback();
    message.textContent = error instanceof Error ? error.message : 'Audio could not start. Tap Play to retry.';
  }
};

palo.onchange = () => {
  const next = presets.find(item => item.id === palo.value);
  if (!next) return;
  stopPlayback();
  preset = next;
  settings.preset = preset.id;
  setup = settings.byPreset[preset.id];
  saveSettings(settings);
  renderPreset();
};

function setBpm(value: number): void {
  setup.bpm = Math.min(260, Math.max(40, value));
  saveSettings(settings);
  renderTempo();
}

function setMix(palmasAmount: number, guideAmount: number): void {
  setup.palmas = palmasAmount;
  setup.guide = guideAmount;
  message.textContent = '';
  player.setLevels(setup);
  saveSettings(settings);
  renderMix();
}

function setLoopOptions(): void {
  if (transport !== 'idle') stopPlayback();
  setup.loopLength = loopLengths.find(length => String(length) === loopLength.value) ?? 'continuous';
  setup.countIn = countIn.checked;
  if (!ending.disabled) setup.ending = ending.checked;
  saveSettings(settings);
  renderRehearsal();
}

tempo.oninput = () => setBpm(tempo.valueAsNumber);
app.querySelector<HTMLButtonElement>('#minus')!.onclick = () => setBpm(setup.bpm - 1);
app.querySelector<HTMLButtonElement>('#plus')!.onclick = () => setBpm(setup.bpm + 1);
palmas.onclick = () => setMix(1, 0);
click.onclick = () => setMix(0, 1);
palmasLevel.oninput = () => setMix(palmasLevel.valueAsNumber / 100, setup.guide);
guideLevel.oninput = () => setMix(setup.palmas, guideLevel.valueAsNumber / 100);
loopLength.onchange = countIn.onchange = ending.onchange = setLoopOptions;
rehearsal.addEventListener('toggle', () => {
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
  window.scrollTo({ top: rehearsal.open ? document.documentElement.scrollHeight : 0, behavior });
});
showCount.onchange = () => {
  setup.showCount = showCount.checked;
  if (!setup.showCount) soundhole?.reset();
  saveSettings(settings);
  renderCount();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && transport !== 'idle') stopPlayback();
});
renderPreset();
renderTransport();
void import('./soundhole').then(({ mountSoundhole }) => {
  soundhole = mountSoundhole({ guitar, art, wheel });
}).catch(() => {
  // The CSS instrument remains visible if the optional renderer cannot load.
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
