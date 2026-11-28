import './style.css';
import { CompasPlayer } from './audio';
import { presets } from './presets';
import type { PlaybackPulse, Preset } from './rehearsal';
import { loadSettings, loopLengths, saveSettings } from './settings';

const settings = loadSettings(presets);
let preset: Preset = presets.find(item => item.id === settings.preset) ?? presets[0];
let setup = settings.byPreset[preset.id];
let transport: 'idle' | 'starting' | 'playing' = 'idle';
let startRequest = 0;
let currentPulse: PlaybackPulse | undefined;

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `<main class="app-shell">
  <header class="masthead">
    <div class="brand">COMPÁS<span class="brand-dot">.</span></div>
    <span class="eyebrow">FLAMENCO PRACTICE</span>
  </header>
  <section class="practice" aria-label="Rhythm practice">
    <div class="heading">
      <label class="section-label" for="palo">CHOOSE YOUR RHYTHM</label>
      <div class="select-wrap">
        <select id="palo">${presets.map(item => `<option value="${item.id}">${item.name}</option>`).join('')}</select>
        <span aria-hidden="true">⌄</span>
      </div>
      <p class="pattern-caption" id="pattern-caption"></p>
    </div>
    <div class="wheel" role="img" aria-describedby="pattern-caption">
      <div class="inner-ring"></div>
      <div class="wheel-markers" aria-hidden="true"></div>
      <div class="wheel-center" aria-hidden="true">
        <span class="center-label"></span>
        <strong></strong>
        <span class="center-sub"></span>
      </div>
    </div>
    <div class="transport">
      <button id="play" class="play-button" type="button">
        <span id="play-symbol" aria-hidden="true"></span><span id="play-label"></span>
      </button>
      <p id="progress" class="playback-progress" hidden></p>
      <div id="message" role="status"></div>
    </div>
    <div class="controls">
      <div class="tempo-header">
        <label for="tempo">TEMPO <span id="tempo-unit"></span></label>
        <output id="bpm" for="tempo"></output>
      </div>
      <div class="tempo-row">
        <button id="minus" aria-label="Decrease tempo" type="button">−</button>
        <input id="tempo" type="range" min="40" max="260">
        <button id="plus" aria-label="Increase tempo" type="button">+</button>
      </div>
      <div class="sound-row">
        <span>SOUND</span>
        <div class="sound-options" role="group" aria-label="Solo a sound">
          <button id="palmas" type="button" aria-label="Palmas only">Palmas</button>
          <button id="click" type="button" aria-label="Click only">Click</button>
        </div>
      </div>
      <details class="rehearsal" id="rehearsal">
        <summary>Rehearsal <span id="rehearsal-summary"></span></summary>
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
  <footer>Find your rhythm. Keep your compás.</footer>
</main>`;

const palo = app.querySelector<HTMLSelectElement>('#palo')!;
const patternCaption = app.querySelector<HTMLElement>('#pattern-caption')!;
const wheel = app.querySelector<HTMLElement>('.wheel')!;
const wheelMarkers = app.querySelector<HTMLElement>('.wheel-markers')!;
const centerLabel = app.querySelector<HTMLElement>('.center-label')!;
const centerCount = app.querySelector<HTMLElement>('.wheel-center strong')!;
const centerSub = app.querySelector<HTMLElement>('.center-sub')!;
const play = app.querySelector<HTMLButtonElement>('#play')!;
const playSymbol = app.querySelector<HTMLElement>('#play-symbol')!;
const playLabel = app.querySelector<HTMLElement>('#play-label')!;
const progress = app.querySelector<HTMLElement>('#progress')!;
const message = app.querySelector<HTMLElement>('#message')!;
const tempo = app.querySelector<HTMLInputElement>('#tempo')!;
const tempoUnit = app.querySelector<HTMLElement>('#tempo-unit')!;
const bpm = app.querySelector<HTMLOutputElement>('#bpm')!;
const palmas = app.querySelector<HTMLButtonElement>('#palmas')!;
const click = app.querySelector<HTMLButtonElement>('#click')!;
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

const player = new CompasPlayer((pulse: PlaybackPulse) => {
  if (transport === 'idle') return;
  currentPulse = pulse;
  if (setup.showCount) renderCount();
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
  markers = preset.beats.map(beat => {
    const marker = document.createElement('div');
    marker.classList.add('marker');
    if (beat.accent) marker.classList.add('accent');
    if (groupByPulse[offset] !== groupByPulse[offset - 1]) marker.classList.add('group-start');
    marker.style.setProperty('--angle', `${offset / total * 360}deg`);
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
    ? '· SUBDIVISIONS PER MINUTE'
    : '· PULSES PER MINUTE';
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
  wheel.hidden = !setup.showCount;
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
  playLabel.textContent = transport === 'idle' ? 'Play compás' : transport === 'starting' ? 'Cancel start' : 'Stop';
}

function stopPlayback(): void {
  ++startRequest;
  player.stop();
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
showCount.onchange = () => {
  setup.showCount = showCount.checked;
  saveSettings(settings);
  renderCount();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && transport !== 'idle') stopPlayback();
});
renderPreset();
renderTransport();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
