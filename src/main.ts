import './style.css';
import { CompasPlayer, type Sound } from './audio';
import { presets } from './presets';

const app = document.querySelector<HTMLDivElement>('#app')!;
const stored = (() => { try { return JSON.parse(localStorage.getItem('compas-settings') || '{}'); } catch { return {}; } })();
let preset = presets.find(item => item.id === stored.preset) ?? presets[0];
let bpm = typeof stored.bpm === 'number' && stored.bpm >= 40 && stored.bpm <= 260 ? stored.bpm : preset.bpm;
let sound: Sound = stored.sound === 'click' ? 'click' : 'palmas';
let playing = false;
let active = -1;
let currentSubdivision = 0;
let starting = false;
let startRequest = 0;

function save(): void { localStorage.setItem('compas-settings', JSON.stringify({ preset: preset.id, bpm, sound })); }
function render(): void {
  const total = preset.beats.reduce((sum, beat) => sum + beat.units, 0);
  let offset = 0;
  const markers = preset.beats.map((beat, index) => {
    const angle = (offset / total) * 360;
    offset += beat.units;
    return `<div class="marker ${beat.accent ? 'accent' : ''} ${active === index ? 'active' : ''}" style="--angle:${angle}deg" aria-hidden="true"><span>${beat.label}${beat.accent ? '<i></i>' : ''}</span></div>`;
  }).join('');
  app.innerHTML = `<main class="app-shell">
    <header class="masthead"><div class="brand">COMPÁS<span class="brand-dot">.</span></div><span class="eyebrow">FLAMENCO PRACTICE</span></header>
    <section class="practice" aria-label="Rhythm practice">
      <div class="heading"><span class="section-label">CHOOSE YOUR RHYTHM</span><div class="select-wrap"><select id="palo" aria-label="Choose palo">${presets.map(item => `<option value="${item.id}" ${item.id === preset.id ? 'selected' : ''}>${item.name}</option>`).join('')}</select><span aria-hidden="true">⌄</span></div><p class="pattern-caption">${preset.note ?? `${total} count cycle · ${preset.beats.filter(beat => beat.accent).length} accents`}</p></div>
      <div class="wheel" role="img" aria-label="${preset.name}, ${total} subdivisions. Accents on ${preset.beats.filter(beat => beat.accent).map(beat => beat.label).join(', ')}. ${playing ? `Current count ${preset.beats[Math.max(active, 0)].label}` : 'Ready to play'}."><div class="inner-ring"></div>${markers}<div class="wheel-center"><span class="center-label">${playing ? 'COUNT' : 'READY'}</span><strong>${playing && active >= 0 ? preset.beats[active].label : preset.beats[0].label}</strong><span class="center-sub">${playing && currentSubdivision ? 'subdivision' : preset.name}</span></div></div>
      <div class="transport"><button id="play" class="play-button" type="button" ${starting ? 'disabled' : ''}>${playing ? '<span class="stop-icon"></span> Stop' : '<span class="play-icon"></span> Play compás'}</button><div id="message" role="status" aria-live="polite"></div></div>
      <div class="controls"><div class="tempo-header"><label for="tempo">TEMPO <span>${preset.note ? '· SUBDIVISIONS' : ''}</span></label><output id="bpm" for="tempo">${bpm} <small>BPM</small></output></div><div class="tempo-row"><button id="minus" aria-label="Decrease tempo" type="button">−</button><input id="tempo" type="range" min="40" max="260" value="${bpm}" aria-label="Tempo in beats per minute"><button id="plus" aria-label="Increase tempo" type="button">+</button></div><div class="sound-row"><span>SOUND</span><div class="sound-options" role="group" aria-label="Sound"><button id="palmas" class="${sound === 'palmas' ? 'chosen' : ''}" aria-pressed="${sound === 'palmas'}" type="button">Palmas</button><button id="click" class="${sound === 'click' ? 'chosen' : ''}" aria-pressed="${sound === 'click'}" type="button">Click</button></div></div></div>
    </section><footer>Find your rhythm. Keep your compás.</footer></main>`;
  document.querySelector<HTMLSelectElement>('#palo')!.onchange = event => { startRequest++; player.stop(); playing = false; starting = false; active = -1; preset = presets.find(item => item.id === (event.target as HTMLSelectElement).value)!; bpm = preset.bpm; save(); render(); };
  document.querySelector<HTMLButtonElement>('#play')!.onclick = async () => {
    if (playing) { player.stop(); playing = false; active = -1; render(); return; }
    if (starting) return;
    starting = true;
    const request = ++startRequest;
    const button = document.querySelector<HTMLButtonElement>('#play')!;
    button.disabled = true;
    try { await player.start(preset, () => bpm, () => sound); if (request !== startRequest) return; starting = false; playing = true; active = -1; render(); }
    catch (error) { player.stop(); button.disabled = false; document.querySelector('#message')!.textContent = error instanceof Error ? error.message : 'Audio could not start. Tap Play to retry.'; }
    finally { if (request === startRequest) starting = false; }
  };
  const setBpm = (value: number) => { bpm = Math.min(260, Math.max(40, value)); save(); document.querySelector<HTMLInputElement>('#tempo')!.value = String(bpm); document.querySelector('#bpm')!.innerHTML = `${bpm} <small>BPM</small>`; };
  document.querySelector<HTMLInputElement>('#tempo')!.oninput = event => setBpm(Number((event.target as HTMLInputElement).value));
  document.querySelector<HTMLButtonElement>('#minus')!.onclick = () => setBpm(bpm - 1);
  document.querySelector<HTMLButtonElement>('#plus')!.onclick = () => setBpm(bpm + 1);
  for (const choice of ['palmas', 'click'] as const) document.querySelector<HTMLButtonElement>(`#${choice}`)!.onclick = () => { sound = choice; save(); document.querySelectorAll('.sound-options button').forEach(button => { const selected = button.id === choice; button.classList.toggle('chosen', selected); button.setAttribute('aria-pressed', String(selected)); }); };
}

const player = new CompasPlayer(pulse => {
  active = pulse.beatIndex;
  currentSubdivision = pulse.subdivision;
  document.querySelectorAll('.marker').forEach((marker, index) => marker.classList.toggle('active', index === active));
  document.querySelector('.wheel-center strong')!.textContent = preset.beats[active].label;
  document.querySelector('.center-label')!.textContent = 'COUNT';
  document.querySelector('.center-sub')!.textContent = currentSubdivision ? 'subdivision' : preset.name;
  document.querySelector('.wheel')!.setAttribute('aria-label', `${preset.name}. Current count ${preset.beats[active].label}${currentSubdivision ? ', subdivision' : ''}.`);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && (playing || starting)) { startRequest++; player.stop(); playing = false; starting = false; active = -1; render(); } });
render();
if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
