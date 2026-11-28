import {
  CircleGeometry, Color, DoubleSide, LatheGeometry, Mesh, MeshBasicMaterial,
  OrthographicCamera, Path, PlaneGeometry, Scene, ShaderMaterial, Shape, ShapeGeometry,
  Vector2, WebGLRenderer, type BufferGeometry,
} from 'three';
import {
  cavityFragment, darkWoodFragment, soundboardFragment, stringsFragment, surfaceVertex,
} from './soundhole-shaders';

import {
  bodyProfile, bridgeDepth, bridgeWidth, millimetre as mm, neckEndWidth, neckEndY,
  nutStringSpread, nutWidth, nutY, opening, rosetteInnerRadius, rosetteOuterRadius,
  saddleStringSpread, saddleY, scaleLength,
} from './guitar-reference';
const segments = 160;

interface GuitarLayout {
  guitar: HTMLElement;
  art: HTMLDivElement;
  wheel: HTMLDivElement;
}

function bodyOutline(inset: number): Shape {
  const shape = new Shape();
  const centreY = (bodyProfile[0][1] + bodyProfile[bodyProfile.length - 1][1]) / 2;
  const profile = bodyProfile.map(([x, y]) => new Vector2(
    x * (1 - inset / 181.5) * mm,
    (y + (centreY - y) * inset / 242.5) * mm,
  ));
  const outline = profile.concat(profile.slice(1, -1).reverse().map(({ x, y }) => new Vector2(-x, y)));
  const size = outline.length;
  // Limit each tangent so the curve cannot overshoot the measured bouts or waist.
  function slope(previous: number, current: number, next: number): number {
    const inStep = current - previous;
    const outStep = next - current;
    return inStep * outStep > 0 ? Math.sign(outStep) * Math.min(Math.abs(inStep), Math.abs(outStep)) : 0;
  }
  const tangents = outline.map(({ x, y }, i) => {
    const previous = outline[(i - 1 + size) % size];
    const next = outline[(i + 1) % size];
    return new Vector2(slope(previous.x, x, next.x), slope(previous.y, y, next.y)).multiplyScalar(1 / 3);
  });
  shape.moveTo(outline[0].x, outline[0].y);
  outline.forEach((point, i) => {
    const j = (i + 1) % size;
    const next = outline[j];
    shape.bezierCurveTo(
      point.x + tangents[i].x, point.y + tangents[i].y,
      next.x - tangents[j].x, next.y - tangents[j].y,
      next.x, next.y,
    );
  });
  const hole = new Path();
  hole.absarc(0, 0, opening, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

function roundedSlab(width: number, top: number, bottom: number, radius: number): ShapeGeometry {
  const side = width / 2;
  const shape = new Shape();
  shape.moveTo(-side + radius, bottom);
  shape.lineTo(side - radius, bottom);
  shape.quadraticCurveTo(side, bottom, side, bottom + radius);
  shape.lineTo(side, top - radius);
  shape.quadraticCurveTo(side, top, side - radius, top);
  shape.lineTo(-side + radius, top);
  shape.quadraticCurveTo(-side, top, -side, top - radius);
  shape.lineTo(-side, bottom + radius);
  shape.quadraticCurveTo(-side, bottom, -side + radius, bottom);
  return new ShapeGeometry(shape);
}

export function mountSoundhole({ guitar, art, wheel }: GuitarLayout) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: true, antialias: true, powerPreference: 'low-power',
  });
  if (!context) return;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  canvas.hidden = true;
  art.append(canvas);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  camera.position.z = 2;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const progress = { value: 1 };
  const stringEnds = { value: new Vector2(saddleY * mm, nutY * mm) };
  const stringSpacing = { value: new Vector2(saddleStringSpread, nutStringSpread).multiplyScalar(mm / 5) };
  const rosetteRadii = { value: new Vector2(rosetteInnerRadius, rosetteOuterRadius).multiplyScalar(mm) };
  const beatDirection = { value: new Vector2(0, 1) };
  const accent = { value: 0 };
  const vibration = { value: 0 };
  const soundboard = new ShaderMaterial({
    vertexShader: surfaceVertex, fragmentShader: soundboardFragment,
    uniforms: { progress, stringEnds, stringSpacing, beatDirection, accent, rosetteRadii },
  });
  const cavity = new ShaderMaterial({
    vertexShader: surfaceVertex, fragmentShader: cavityFragment, side: DoubleSide,
  });
  const strings = new ShaderMaterial({
    vertexShader: surfaceVertex, fragmentShader: stringsFragment,
    uniforms: { progress, stringEnds, stringSpacing, vibration },
    transparent: true, depthWrite: false,
  });
  const side = new MeshBasicMaterial({ color: '#4d2a1a' });
  const binding = new MeshBasicMaterial({ color: '#c89259' });
  const edge = new MeshBasicMaterial({ color: '#57301d' });
  const fret = new MeshBasicMaterial({ color: '#a28e78' });
  const tie = new MeshBasicMaterial({ color: '#cda46d' });
  function darkWood(color: string, grainAxis: number) {
    return new ShaderMaterial({
      vertexShader: surfaceVertex, fragmentShader: darkWoodFragment,
      uniforms: { woodColor: { value: new Color(color) }, grainAxis: { value: grainAxis } },
    });
  }
  const neckWood = darkWood('#3a241c', 0);
  const bridgeWood = darkWood('#59382a', 1);

  const rim = new Mesh(new LatheGeometry([
    new Vector2(0.529, -0.15),
    new Vector2(0.536, -0.042),
    new Vector2(0.540, -0.015),
    new Vector2(0.548, -0.004),
    new Vector2(opening, 0),
  ], segments), cavity);
  rim.rotation.x = Math.PI / 2;
  const back = new Mesh(new CircleGeometry(0.53, segments), cavity);
  back.position.z = -0.15;
  scene.add(rim, back);

  function place(geometry: BufferGeometry, material: MeshBasicMaterial | ShaderMaterial, z: number, y = 0, x = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
  }

  place(new ShapeGeometry(bodyOutline(0), segments / 2), side, -0.035);
  place(new ShapeGeometry(bodyOutline(1.2), segments / 2), edge, -0.025);
  place(new ShapeGeometry(bodyOutline(2.2), segments / 2), binding, -0.013);
  place(new ShapeGeometry(bodyOutline(3.2), segments / 2), soundboard, 0);

  function neckWidthAt(y: number) {
    return nutWidth + (neckEndWidth - nutWidth) * (nutY - y) / (nutY - neckEndY);
  }

  const fingerboard = new Shape();
  const halfTip = neckEndWidth * mm / 2;
  const halfNut = nutWidth * mm / 2;
  const tip = neckEndY * mm;
  fingerboard.moveTo(-halfNut, nutY * mm);
  fingerboard.lineTo(-halfTip, tip + 0.20);
  fingerboard.quadraticCurveTo(0, tip - 0.16, halfTip, tip + 0.20);
  fingerboard.lineTo(halfNut, nutY * mm);
  fingerboard.closePath();
  place(new ShapeGeometry(fingerboard), neckWood, 0.045);

  for (let n = 1; n <= 19; n++) {
    const y = nutY - scaleLength * (1 - 2 ** (-n / 12));
    place(new PlaneGeometry(neckWidthAt(y) * mm, 1.6 * mm), fret, 0.052, y * mm);
  }

  const bridgeTop = (saddleY + 6) * mm;
  const bridgeBottom = bridgeTop - bridgeDepth * mm;
  place(roundedSlab(bridgeWidth * mm, bridgeTop, bridgeBottom, 4 * mm), bridgeWood, 0.035);
  place(roundedSlab(83 * mm, bridgeTop - 2 * mm, bridgeBottom + 3 * mm, 2 * mm), neckWood, 0.047);
  place(new PlaneGeometry(80 * mm, 2.5 * mm), tie, 0.057, saddleY * mm);
  for (let i = 0; i < 6; i++) {
    place(new CircleGeometry(1.2 * mm, 16), tie, 0.059,
      (saddleY - 11) * mm, (i - 2.5) * stringSpacing.value.x);
  }

  const stringLength = scaleLength * mm;
  place(new PlaneGeometry(0.95, stringLength), strings, 0.065, saddleY * mm + stringLength / 2);

  const duration = 180;
  let started = 0;
  let frame = 0;
  let failed = false;
  let lastLayout = '';

  function draw(): void {
    if (failed || context!.isContextLost()) return;
    renderer.render(scene, camera);
    if (!failed) {
      canvas.hidden = false;
      art.classList.add('ready');
    }
  }

  function reset(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    if (progress.value === 1) return;
    progress.value = 1;
    draw();
  }

  function animate(now: number): void {
    progress.value = Math.min(1, Math.max(0, (now - started) / duration));
    draw();
    frame = progress.value < 1 && !failed ? requestAnimationFrame(animate) : 0;
  }

  function resize(): void {
    const bounds = guitar.getBoundingClientRect();
    const dial = wheel.getBoundingClientRect();
    if (failed || !bounds.width || !bounds.height || !dial.width) return;

    const unit = dial.width / 2;
    const cx = dial.left + unit - bounds.left;
    const cy = dial.top + unit;
    const y = (clientY: number) => (cy - clientY) / unit;
    const ratio = Math.min(window.devicePixelRatio, 2);
    const layoutKey = [
      bounds.width, bounds.height, unit, cx, cy - bounds.top,
      ratio,
    ].join('/');
    if (lastLayout === layoutKey) return;
    lastLayout = layoutKey;

    camera.left = -cx / unit;
    camera.right = (bounds.width - cx) / unit;
    camera.top = y(bounds.top);
    camera.bottom = y(bounds.bottom);
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(bounds.width, bounds.height, ratio);

    draw();
  }

  const observer = new ResizeObserver(resize);
  renderer.debug.onShaderError = (gl, program) => {
    failed = true;
    canvas.hidden = true;
    art.classList.remove('ready');
    observer.disconnect();
    console.error('Guitar shader could not render.', gl.getProgramInfoLog(program));
  };
  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden = true;
    art.classList.remove('ready');
    reset();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lastLayout = '';
    resize();
  });
  reduced.addEventListener('change', reset);
  for (const element of [guitar, wheel]) observer.observe(element);
  resize();

  return {
    pulse(angle: number, weight: number): void {
      if (failed || context.isContextLost() || reduced.matches) return;

      beatDirection.value.set(Math.sin(angle), Math.cos(angle));
      accent.value = weight === 2 ? 1 : weight === 1 ? 0.57 : 0;
      vibration.value = 0.007 + 0.0035 * weight;
      started = performance.now();
      if (!frame) frame = requestAnimationFrame(animate);
    },
    reset,
  };
}
