// The deck on the first screen of the site: real cards of the app with foil that catches the light.
// Every card has two pictures: the art, and a mask that says where the gold is.
import * as THREE from './vendor/three.module.min.js';

const CARD_W = 1, CARD_H = 1.7, CORNER = 0.055, THICK = 0.014;
const FAN_RADIUS = 4.2, FAN_STEP = 0.125, FRONT = 1.1;

const damp = (from, to, speed, dt) => to + (from - to) * Math.exp(-speed * dt);

function rounded(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

function sideGeometry() {
  const g = new THREE.ShapeGeometry(rounded(CARD_W, CARD_H, CORNER), 8);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CARD_W + 0.5, p.getY(i) / CARD_H + 0.5);
  return g;
}

/** Ink stays matt, gold shines: the mask decides which is which. */
function foil(map, mask) {
  const m = new THREE.MeshStandardMaterial({ map, metalnessMap: mask, metalness: 1, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      '#include <metalnessmap_fragment>\n  metalnessFactor = smoothstep(0.22, 0.75, metalnessFactor);\n  roughnessFactor = mix(0.9, 0.25, metalnessFactor);'
    ).replace(
      // Ink reflects next to nothing, or black lacquer turns brown under a warm light.
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\n  material.specularColor = mix(vec3(0.008), diffuseColor.rgb * 1.3, metalnessFactor);\n  material.specularF90 = mix(0.05, 1.0, metalnessFactor);'
    );
  };
  return m;
}

/** What the gold reflects: a dark room with silk and a few candles. */
function candlelight(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0a1d1f);
  const light = (color, power, size, x, y, z) => {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(size, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    ball.position.set(x, y, z);
    room.add(ball);
  };
  light(0xffc98a, 26, 0.9, -4, 3.2, 5);
  light(0xffb469, 22, 0.7, 4.6, 2.2, 4);
  light(0xffd9a6, 12, 1.4, 0.5, 6, 3);
  light(0x2f8f94, 3, 3.2, -6, -3, 4);
  light(0x1c5f74, 3, 3.0, 6, -4, 3);
  const maker = new THREE.PMREMGenerator(renderer);
  const texture = maker.fromScene(room, 0.03).texture;
  maker.dispose();
  return texture;
}

function glowSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,240,205,1)');
  r.addColorStop(0.25, 'rgba(255,214,140,0.7)');
  r.addColorStop(1, 'rgba(232,163,90,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * canvas covers the whole first screen, stage is the element the cards should stand in.
 * onPick() is called when a card is touched. Throws when there is no WebGL: the page then shows flat pictures.
 */
export async function mountScene({ canvas, stage, backs, onPick, still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const loader = new THREE.TextureLoader();
  const load = async (url, colour) => {
    const t = await loader.loadAsync(url);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };

  const scene = new THREE.Scene();
  scene.environment = candlelight(renderer);
  scene.environmentIntensity = 1.55;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x35585a, 1.9));
  const candle = new THREE.PointLight(0xffcf94, 26, 0, 2);
  candle.position.set(-1.4, 1.8, 3.4);
  scene.add(candle);

  const [backMap, backMask] = await Promise.all([load(backs.art, true), load(backs.mask, false)]);
  const side = sideGeometry();
  const rim = new THREE.ExtrudeGeometry(rounded(CARD_W, CARD_H, CORNER), { depth: THICK, bevelEnabled: false, curveSegments: 6 });
  rim.translate(0, 0, -THICK / 2);
  const rimMaterial = new THREE.MeshStandardMaterial({ color: 0x9a7335, metalness: 0.9, roughness: 0.4 });
  const plainFace = new THREE.MeshStandardMaterial({ color: 0x081516, roughness: 0.9 });

  const fan = new THREE.Group();
  scene.add(fan);
  let cards = [], chosen = null, hovered = null, wide = 4.4, grown = 1;

  function build(count) {
    cards.forEach((c) => { fan.remove(c.body); c.back.material.dispose(); });
    cards = [];
    for (let i = 0; i < count; i++) {
      const k = i - (count - 1) / 2, a = k * FAN_STEP;
      const body = new THREE.Group();
      const back = new THREE.Mesh(side, foil(backMap, backMask));
      back.position.z = THICK / 2 + 0.001;
      const face = new THREE.Mesh(side, plainFace);
      face.rotation.y = Math.PI;
      face.position.z = -THICK / 2 - 0.001;
      body.add(back, face, new THREE.Mesh(rim, rimMaterial));
      const home = { x: Math.sin(a) * FAN_RADIUS, y: Math.cos(a) * FAN_RADIUS - FAN_RADIUS + 0.08, z: i * 0.035, rz: -a };
      body.position.set(home.x * 0.2, -2.2, home.z);
      body.rotation.z = home.rz * 0.2;
      fan.add(body);
      cards.push({ body, back, face, home, k, shade: 1, wait: still ? 0 : 0.09 * i, flip: 0 });
    }
    wide = 2 * Math.sin(((count - 1) / 2) * FAN_STEP) * FAN_RADIUS + CARD_W + 0.75;
  }

  // Dust in the candlelight, and a burst of it when a card turns over.
  const DUST = 70, BURST = 90, total = DUST + BURST;
  const at = new Float32Array(total * 3), go = new Float32Array(total * 3), life = new Float32Array(total);
  const tint = new Float32Array(total * 3);
  for (let i = 0; i < DUST; i++) {
    at[i * 3] = (Math.random() - 0.5) * 9; at[i * 3 + 1] = (Math.random() - 0.5) * 5; at[i * 3 + 2] = (Math.random() - 0.5) * 3 + 0.5;
    go[i * 3] = (Math.random() - 0.5) * 0.05; go[i * 3 + 1] = 0.04 + Math.random() * 0.07;
    life[i] = Math.random() * 6;
  }
  for (let i = DUST; i < total; i++) at[i * 3 + 1] = -50;
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.BufferAttribute(at, 3));
  dust.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const dustMesh = new THREE.Points(dust, new THREE.PointsMaterial({
    size: 0.05, map: glowSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  dustMesh.frustumCulled = false;
  scene.add(dustMesh);

  function burst(x, y, z) {
    for (let i = DUST; i < total; i++) {
      const edge = Math.random() * Math.PI * 2, speed = 0.5 + Math.random() * 1.5;
      at[i * 3] = x + Math.cos(edge) * 0.45 * grown; at[i * 3 + 1] = y + Math.sin(edge) * 0.75 * grown; at[i * 3 + 2] = z;
      go[i * 3] = Math.cos(edge) * speed; go[i * 3 + 1] = Math.sin(edge) * speed + 0.25; go[i * 3 + 2] = (Math.random() - 0.3) * 0.9;
      life[i] = 1.1 + Math.random() * 0.9;
    }
  }

  function moveDust(dt, now) {
    for (let i = 0; i < total; i++) {
      const j = i * 3;
      let b;
      if (i < DUST) {
        at[j] += go[j] * dt; at[j + 1] += go[j + 1] * dt;
        if (at[j + 1] > 2.8) at[j + 1] = -2.8;
        b = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now * 1.3 + life[i] * 4));
      } else {
        life[i] -= dt;
        const slow = Math.exp(-1.9 * dt);
        go[j] *= slow; go[j + 1] = go[j + 1] * slow - 0.12 * dt; go[j + 2] *= slow;
        at[j] += go[j] * dt; at[j + 1] += go[j + 1] * dt; at[j + 2] += go[j + 2] * dt;
        b = Math.max(0, Math.min(1, life[i]));
      }
      tint[j] = b; tint[j + 1] = b * 0.86; tint[j + 2] = b * 0.62;
    }
    dust.attributes.position.needsUpdate = true;
    dust.attributes.color.needsUpdate = true;
  }

  const pointer = { x: 0, y: 0, tx: 0, ty: 0, ndc: new THREE.Vector2(9, 9), fine: matchMedia('(pointer: fine)').matches };
  const ray = new THREE.Raycaster();
  function follow(e) {
    const r = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    pointer.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointer.tx = THREE.MathUtils.clamp((e.clientX - s.left - s.width / 2) / (r.width / 2), -1, 1);
    pointer.ty = THREE.MathUtils.clamp((e.clientY - s.top - s.height / 2) / (r.height / 2), -1, 1);
  }
  function under() {
    if (chosen) return null;
    ray.setFromCamera(pointer.ndc, camera);
    const hit = ray.intersectObjects(cards.map((c) => c.back), false)[0];
    return hit ? cards.find((c) => c.back === hit.object) : null;
  }
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') follow(e); }, { passive: true });
  canvas.addEventListener('click', (e) => {
    follow(e);
    const card = under();
    if (card) onPick(cards.indexOf(card));
  });

  let width = 0, height = 0;
  function fit() {
    const box = canvas.parentElement.getBoundingClientRect(), s = stage.getBoundingClientRect();
    if (!box.width || !s.width) return;
    width = box.width; height = box.height;
    const need = s.width < 560 ? 5 : 7;
    if (cards.length !== need && !chosen) build(need);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // How much of the world one pixel shows, so that the fan fits the stage both ways.
    const perPixel = Math.max(2.35 / s.height, wide / s.width);
    const far = (perPixel * height) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.position.set(0, 0, far);
    // The card that is picked fills the stage, whatever the size of the fan.
    grown = (Math.min(0.9 * s.height, 1.45 * s.width) * perPixel * ((far - FRONT) / far)) / CARD_H;
    const cx = s.left - box.left + s.width / 2, cy = s.top - box.top + s.height / 2;
    camera.setViewOffset(width, height, width / 2 - cx, height / 2 - cy, width, height);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(canvas.parentElement);
  new ResizeObserver(fit).observe(stage);
  fit();

  function pose(card, dt, now) {
    if (card.wait > 0) { card.wait -= dt; return; }
    const b = card.body, h = card.home, speed = still ? 60 : 5.2;
    let x = h.x, y = h.y, z = h.z, rx = 0, ry = 0, rz = h.rz, size = 1, shade = 1;
    if (chosen === card) {
      card.flip = still ? 1 : Math.min(1, card.flip + dt / 1.05);
      const f = card.flip < 0.5 ? 4 * card.flip ** 3 : 1 - (-2 * card.flip + 2) ** 3 / 2;
      const sway = still ? 0 : Math.sin(now * 0.9) * 0.13;
      x = 0; y = 0; z = FRONT + Math.sin(f * Math.PI) * 0.6; rz = 0; size = grown;
      rx = pointer.y * 0.22 + (still ? 0 : Math.cos(now * 0.7) * 0.04);
      b.rotation.y = f * Math.PI + (pointer.fine ? pointer.x * 0.42 : 0) + sway;
      if (card.flip > 0.62 && !card.lit) { card.lit = true; if (!still) burst(0, 0, FRONT + 0.1); }
    } else {
      if (chosen) { y -= 0.42; z -= 0.9; x *= 1.08; shade = 0.34; }
      else if (hovered === card) { x += Math.sin(-h.rz) * 0.2; y += Math.cos(h.rz) * 0.2; z += 0.12; }
      if (!still) { y += Math.sin(now * 0.8 + card.k * 0.7) * 0.022; rz += Math.sin(now * 0.6 + card.k) * 0.006; }
      card.flip = 0; card.lit = false;
      b.rotation.y = damp(b.rotation.y, ry, speed, dt);
    }
    b.position.x = damp(b.position.x, x, speed, dt);
    b.position.y = damp(b.position.y, y, speed, dt);
    b.position.z = damp(b.position.z, z, speed, dt);
    b.rotation.x = damp(b.rotation.x, rx, speed, dt);
    b.rotation.z = damp(b.rotation.z, rz, speed, dt);
    b.scale.setScalar(damp(b.scale.x, size, speed, dt));
    card.shade = damp(card.shade, shade, speed, dt);
    card.back.material.color.setScalar(card.shade);
    card.back.material.envMapIntensity = card.shade;
  }

  let last = 0, running = false, seen = true;
  function frame(ms) {
    if (!running) return;
    const now = ms / 1000, dt = Math.min(0.05, last ? now - last : 0.016);
    last = now;
    pointer.x = damp(pointer.x, pointer.tx, 4, dt);
    pointer.y = damp(pointer.y, pointer.ty, 4, dt);
    if (pointer.fine) {
      const card = under();
      if (card !== hovered) { hovered = card; canvas.style.cursor = card ? 'pointer' : ''; }
    }
    fan.rotation.y = pointer.x * 0.16;
    fan.rotation.x = pointer.y * 0.09;
    candle.position.x = -1.4 + pointer.x * 2.6 + (still ? 0 : Math.sin(now * 0.7) * 0.5);
    candle.position.y = 1.8 - pointer.y * 1.4;
    candle.intensity = still ? 26 : 26 + Math.sin(now * 9.1) * 1.2 + Math.sin(now * 5.3) * 1.6;
    cards.forEach((c) => pose(c, dt, now));
    if (!still) moveDust(dt, now);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  function wake() {
    const should = seen && !document.hidden;
    if (should && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    if (!should) running = false;
  }
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  wake();

  const faces = new Map();
  const faceOf = (art, mask) => {
    if (!faces.has(art)) faces.set(art, Promise.all([load(art, true), load(mask, false)]).then(([m, k]) => foil(m, k)));
    return faces.get(art);
  };

  return {
    /** The next face is asked for in advance, so that a touched card turns at once. */
    prepare: (art, mask) => { faceOf(art, mask).catch(() => faces.delete(art)); },
    async show(index, art, mask) {
      const card = cards[index] ?? cards[(cards.length - 1) / 2];
      card.face.material = await faceOf(art, mask);
      chosen = card;
      hovered = null;
      canvas.style.cursor = '';
    },
    reset() { chosen = null; fit(); },
    get middle() { return (cards.length - 1) / 2; }
  };
}
