import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createParticleMaterial,
  createVolumetricBeamMaterial
} from '../../shaders/luxuryShaders';

// Gallery geometry levels (world units)
export const FLOOR_Y = -2.4;
const PLINTH_TOP = -1.1; // just below the bottle's base

function createWoodSlatTexture() {
  const width = 512;
  const height = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  const slatCount = 12;
  const pitch = width / slatCount;
  const gap = Math.round(pitch * 0.16);
  const slatW = pitch - gap;
  const rand = seededRandom(7);

  // Soft recessed shadow between slats (warm brown, not black)
  ctx.fillStyle = '#3b2414';
  ctx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, width, height);

  for (let i = 0; i < slatCount; i++) {
    const x = i * pitch;
    const tone = (rand() - 0.5) * 22; // each slat cut from a slightly different board

    // Honey-oak slat with gently rounded edges
    const rgb = (r, g, b) =>
      `rgb(${Math.round(r + tone)}, ${Math.round(g + tone * 0.7)}, ${Math.round(b + tone * 0.4)})`;
    const grad = ctx.createLinearGradient(x, 0, x + slatW, 0);
    grad.addColorStop(0, rgb(132, 84, 44));
    grad.addColorStop(0.14, rgb(178, 120, 66));
    grad.addColorStop(0.5, rgb(186, 128, 72));
    grad.addColorStop(0.86, rgb(172, 114, 62));
    grad.addColorStop(1, rgb(124, 78, 40));
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, slatW, height);

    // Fine, slightly wavy grain lines along the board
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 1, 0, slatW - 2, height);
    ctx.clip();
    for (let g = 0; g < 9; g++) {
      const gx = x + 2 + rand() * (slatW - 4);
      const amp = 0.6 + rand() * 1.6;
      const freq = 0.004 + rand() * 0.01;
      const phase = rand() * 6.28;
      ctx.strokeStyle = rand() > 0.45 ? `rgba(92, 52, 22, ${0.1 + rand() * 0.12})` : `rgba(226, 172, 112, ${0.08 + rand() * 0.1})`;
      ctx.lineWidth = 0.6 + rand() * 1.1;
      ctx.beginPath();
      for (let y = 0; y <= height; y += 16) {
        const px = gx + Math.sin(y * freq + phase) * amp;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }
    // A few soft lighter/darker patches so the boards don't read as printed
    for (let k = 0; k < 3; k++) {
      const py = rand() * height;
      const ph = 80 + rand() * 220;
      const pg = ctx.createLinearGradient(0, py, 0, py + ph);
      const a = 0.05 + rand() * 0.05;
      const c = rand() > 0.5 ? '255, 214, 160' : '70, 38, 14';
      pg.addColorStop(0, `rgba(${c}, 0)`);
      pg.addColorStop(0.5, `rgba(${c}, ${a})`);
      pg.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = pg;
      ctx.fillRect(x, py, slatW, ph);
    }
    ctx.restore();

    // Bump: raised slat with rounded shoulders
    const bg = bCtx.createLinearGradient(x, 0, x + slatW, 0);
    bg.addColorStop(0, '#606060');
    bg.addColorStop(0.15, '#dcdcdc');
    bg.addColorStop(0.85, '#dcdcdc');
    bg.addColorStop(1, '#606060');
    bCtx.fillStyle = bg;
    bCtx.fillRect(x, 0, slatW, height);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.repeat.set(12, 1); // ~144 closely spaced slats across the full back wall

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(12, 1);

  return { map, bumpMap };
}

// ---- Room decor, laid out after the reference: two short floating shelves
// per side in the upper third, a few objects on them, and low leafy plant
// groups at the lower corners. The wall centre stays clear for the bottle
// (which moves within x 0..1.72). ----
const SHELF_Z = -3.41 + 0.14; // slat wall face + half shelf depth
const SHELF_T = 0.085;

// [centre x, top y, width] for each shelf, matching the reference proportions
const SHELVES = [
  [-4.11, 2.3, 2.1],
  [-3.85, 1.05, 1.65],
  [4.15, 2.3, 2.0],
  [4.25, 1.05, 1.85]
];

// Small deterministic RNG so every plant is varied but stable between renders
function seededRandom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Leaf outlines (width along the blade, t = 0 base .. 1 tip)
const LEAF_SHAPES = {
  ovate: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.75), // rubber / fiddle-leaf
  lance: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 1.1) // peace lily / aglaonema
};

// One leaf blade, built along +Z (width on X, up on Y): slightly asymmetric
// outline, V-shaped midrib near the base, edges curling down toward the tip,
// a gentle twist and an arched droop. Vertex colours carry the shading.
function leafGeometry(rand, { len, wid, shape, droop, cup, curl, twist, color }) {
  const SU = 9;
  const SV = 6;
  const asym = 1 + (rand() - 0.5) * 0.18;
  const outline = LEAF_SHAPES[shape];
  const pos = [];
  const col = [];
  const uv = [];
  const idx = [];
  const c = new THREE.Color();
  for (let u = 0; u <= SU; u++) {
    const t = u / SU;
    const w = wid * outline(t);
    const a = twist * t;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let v = 0; v <= SV; v++) {
      const s = (v / SV) * 2 - 1;
      const ws = s < 0 ? w * asym : w / asym;
      const x0 = s * ws;
      const yc = Math.abs(s) * ws * cup * (1 - t * 0.6) - s * s * ws * curl * t;
      const yArc = t * len * 0.16 - t * t * len * droop;
      pos.push(x0 * ca - yc * sa, x0 * sa + yc * ca + yArc, t * len);
      // lighter midrib, darker margins, slight mottling
      c.copy(color).offsetHSL(
        (rand() - 0.5) * 0.006,
        0,
        (1 - Math.abs(s)) * 0.035 - Math.abs(s) ** 3 * 0.03 + t * 0.02 + (rand() - 0.5) * 0.018
      );
      col.push(c.r, c.g, c.b);
      uv.push(v / SV, t);
    }
  }
  for (let u = 0; u < SU; u++) {
    for (let v = 0; v < SV; v++) {
      const i0 = u * (SV + 1) + v;
      const i1 = i0 + SV + 1;
      idx.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Whole plant (stems + leaves) merged into one mesh. Tall plants grow one or
// two woody stems with leaves alternating up them; low plants are bushy
// rosettes of leaves on curved stalks rising from the soil.
function buildFoliage(seed, leafCount, height, soilY, tall) {
  const rand = seededRandom(seed);
  const parts = [];
  const shape = tall ? 'ovate' : rand() > 0.5 ? 'lance' : 'ovate';
  const hue = 0.24 + rand() * 0.05;
  const leafColor = (age) =>
    new THREE.Color().setHSL(
      hue + (rand() - 0.5) * 0.03,
      0.4 + (rand() - 0.5) * 0.16,
      0.15 + rand() * 0.05 + age * 0.06 // young leaves a little lighter
    );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const one = new THREE.Vector3(1, 1, 1);

  const addStem = (curve, radius, color) => {
    const g = new THREE.TubeGeometry(curve, 8, radius, 5, false);
    const n = g.attributes.position.count;
    const cs = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) color.toArray(cs, k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
    parts.push(g);
  };
  const addLeaf = (at, yaw, pitch, roll, params) => {
    const g = leafGeometry(rand, params);
    e.set(-pitch, yaw, roll);
    g.applyMatrix4(m.compose(at, q.setFromEuler(e), one));
    parts.push(g);
  };
  const petioleColor = new THREE.Color().setHSL(hue + 0.02, 0.35, 0.22);

  if (tall) {
    const trunkColor = new THREE.Color('#5b4632');
    const trunks = rand() > 0.4 ? 2 : 1;
    for (let k = 0; k < trunks; k++) {
      const lean = rand() * Math.PI * 2;
      const lx = Math.sin(lean) * (0.05 + k * 0.05);
      const lz = Math.cos(lean) * (0.05 + k * 0.05);
      const top = soilY + height * (1.2 - k * 0.3);
      const trunk = new THREE.CatmullRomCurve3([
        new THREE.Vector3((rand() - 0.5) * 0.05, soilY - 0.02, (rand() - 0.5) * 0.05),
        new THREE.Vector3(lx * 0.3, soilY + (top - soilY) * 0.35, lz * 0.3),
        new THREE.Vector3(lx * 0.8 + (rand() - 0.5) * 0.03, soilY + (top - soilY) * 0.7, lz * 0.8),
        new THREE.Vector3(lx, top, lz)
      ]);
      addStem(trunk, 0.014 - k * 0.003, trunkColor);
      const n = Math.round((leafCount * 2.2) / trunks);
      for (let i = 0; i < n; i++) {
        const tt = 0.22 + 0.78 * (i / Math.max(1, n - 1));
        const p = trunk.getPoint(tt);
        const yaw = i * 2.4 + k * 1.3 + (rand() - 0.5) * 0.7;
        const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        const end = p.clone().addScaledVector(dir, 0.045).add(new THREE.Vector3(0, 0.03, 0));
        addStem(
          new THREE.QuadraticBezierCurve3(p, p.clone().addScaledVector(dir, 0.03), end),
          0.005,
          petioleColor
        );
        const size = 0.7 + (1 - tt) * 0.45 + rand() * 0.15; // larger, older leaves lower down
        const len = 0.3 * size;
        addLeaf(end, yaw, 0.15 + tt * 0.75 + (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.6, {
          len,
          wid: len * (0.44 + rand() * 0.1),
          shape,
          droop: 0.25 + rand() * 0.3,
          cup: 0.2 + rand() * 0.15,
          curl: 0.1 + rand() * 0.15,
          twist: (rand() - 0.5) * 0.5,
          color: leafColor(tt)
        });
      }
    }
  } else {
    const count = Math.round(leafCount * 2.1);
    for (let i = 0; i < count; i++) {
      const yaw = i * 2.39996 + (rand() - 0.5) * 0.8; // golden-angle spiral, jittered
      const outer = rand();
      const h = soilY + height * (0.3 + 0.7 * (1 - outer * 0.55)) * (0.75 + rand() * 0.35);
      const reach = 0.03 + outer * 0.14;
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const tip = dir.clone().multiplyScalar(reach).setY(h);
      const base = new THREE.Vector3((rand() - 0.5) * 0.05, soilY - 0.01, (rand() - 0.5) * 0.05);
      addStem(
        new THREE.QuadraticBezierCurve3(
          base,
          new THREE.Vector3(base.x + dir.x * reach * 0.25, (base.y + h) * 0.5 + 0.06, base.z + dir.z * reach * 0.25),
          tip
        ),
        0.005 + rand() * 0.003,
        petioleColor
      );
      const len = (shape === 'lance' ? 0.3 : 0.24) * (0.7 + rand() * 0.55);
      addLeaf(tip, yaw, 1.15 - outer * 0.85 + (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.7, {
        len,
        wid: len * (shape === 'lance' ? 0.27 + rand() * 0.06 : 0.42 + rand() * 0.1),
        shape,
        droop: 0.2 + outer * 0.35 + rand() * 0.15,
        cup: 0.15 + rand() * 0.2,
        curl: 0.08 + rand() * 0.16,
        twist: (rand() - 0.5) * 0.7,
        color: leafColor(1 - outer)
      });
    }
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

// Planter: rounded belly, slight taper and a rolled rim
const POT_PROFILE = [
  [0, 0], [0.12, 0], [0.135, 0.008], [0.15, 0.04], [0.178, 0.15], [0.194, 0.255],
  [0.2, 0.284], [0.211, 0.29], [0.212, 0.313], [0.201, 0.318], [0.191, 0.302], [0.186, 0.27]
].map(([x, y]) => new THREE.Vector2(x, y));
const SOIL_Y = 0.29;

// Slightly uneven soil mound so it doesn't read as a flat disc
function soilGeometry(seed) {
  const rand = seededRandom(seed + 11);
  const g = new THREE.SphereGeometry(0.19, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0.001) p.setY(i, y * 0.13 + (rand() - 0.5) * 0.006);
    else p.setY(i, 0);
  }
  g.computeVertexNormals();
  return g;
}

// A potted leafy plant: planter, soil, stems and natural leaves
function LeafyPlant({ position, scale = 1, potMat, soilMat, leafMat, leaves = 7, height = 0.55 }) {
  const seed = Math.round(position[0] * 131 + position[2] * 17 + leaves * 7);
  const tall = height >= 0.7;
  const foliage = useMemo(() => buildFoliage(seed, leaves, height, SOIL_Y, tall), [seed, leaves, height, tall]);
  const soil = useMemo(() => soilGeometry(seed), [seed]);
  return (
    <group position={position} scale={scale}>
      <mesh material={potMat} castShadow receiveShadow>
        <latheGeometry args={[POT_PROFILE, 28]} />
      </mesh>
      <mesh position={[0, SOIL_Y - 0.016, 0]} geometry={soil} material={soilMat} receiveShadow />
      <mesh geometry={foliage} material={leafMat} castShadow />
    </group>
  );
}

// Lathe profiles for the shelf ceramics
const BUD_VASE = [
  [0, 0], [0.05, 0], [0.062, 0.03], [0.068, 0.11], [0.05, 0.2], [0.026, 0.26], [0.024, 0.3],
  [0.032, 0.31], [0.022, 0.31]
].map(([x, y]) => new THREE.Vector2(x, y));
const ROUND_VASE = [
  [0, 0], [0.05, 0], [0.095, 0.05], [0.11, 0.11], [0.09, 0.18], [0.05, 0.22], [0.046, 0.24],
  [0.054, 0.25], [0.04, 0.25]
].map(([x, y]) => new THREE.Vector2(x, y));

function RoomDecor() {
  const mats = useMemo(
    () => ({
      // Light warm oak, close to the slat wall's tone
      oak: new THREE.MeshStandardMaterial({ color: '#d4a674', emissive: '#7a4a22', emissiveIntensity: 0.4, roughness: 0.62 }),
      leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }),
      soil: new THREE.MeshStandardMaterial({ color: '#2b2018', roughness: 1 }),
      terracotta: new THREE.MeshStandardMaterial({ color: '#b26a45', roughness: 0.88 }),
      stoneware: new THREE.MeshStandardMaterial({ color: '#e6e0d5', roughness: 0.72 }),
      ceramic: new THREE.MeshStandardMaterial({ color: '#ece6dc', roughness: 0.48 }),
      sand: new THREE.MeshStandardMaterial({ color: '#c9b293', roughness: 0.6 }),
      book: new THREE.MeshStandardMaterial({ color: '#ddd2bf', roughness: 0.85 }),
      bookTaupe: new THREE.MeshStandardMaterial({ color: '#9c8670', roughness: 0.85 }),
      bookDark: new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.8 }),
      brass: new THREE.MeshStandardMaterial({ color: '#b8945a', roughness: 0.32, metalness: 0.75 })
    }),
    []
  );
  const plant = { soilMat: mats.soil, leafMat: mats.leaf };
  const top = (i) => SHELVES[i][1];
  const book = (key, x, y, w, h, m) => (
    <mesh key={key} position={[x, y, SHELF_Z]} material={m} castShadow>
      <boxGeometry args={[w, h, 0.2]} />
    </mesh>
  );

  return (
    <group>
      {/* Floating oak shelves: slim with softened edges */}
      {SHELVES.map(([x, y, w], i) => (
        <RoundedBox
          key={i}
          args={[w, SHELF_T, 0.28]}
          radius={0.012}
          smoothness={2}
          position={[x, y - SHELF_T / 2, SHELF_Z]}
          material={mats.oak}
          castShadow
          receiveShadow
        />
      ))}

      {/* Left upper: a few upright books, one round vase */}
      {[[-4.98, 0.34, 0.06, mats.book], [-4.915, 0.31, 0.055, mats.bookTaupe], [-4.855, 0.33, 0.05, mats.book], [-4.8, 0.28, 0.05, mats.bookDark]].map(
        ([x, h, w, m], i) => book(i, x, top(0) + h / 2, w, h, m)
      )}
      <mesh position={[-3.55, top(0), SHELF_Z]} material={mats.ceramic} castShadow>
        <latheGeometry args={[ROUND_VASE, 24]} />
      </mesh>

      {/* Left lower: bud vase, short book stack with a small brass bowl */}
      <mesh position={[-4.4, top(1), SHELF_Z]} material={mats.sand} castShadow>
        <latheGeometry args={[BUD_VASE, 20]} />
      </mesh>
      {[0, 1, 2].map((i) => book(i, -3.45, top(1) + 0.022 + i * 0.044, 0.44 - i * 0.04, 0.044, [mats.bookDark, mats.book, mats.bookTaupe][i]))}
      <mesh position={[-3.45, top(1) + 0.152, SHELF_Z]} scale={[1, 0.45, 1]} material={mats.brass} castShadow>
        <sphereGeometry args={[0.07, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>

      {/* Right upper: two ceramics */}
      <mesh position={[3.65, top(2), SHELF_Z]} material={mats.ceramic} castShadow>
        <latheGeometry args={[BUD_VASE, 20]} />
      </mesh>
      <mesh position={[4.7, top(2), SHELF_Z]} material={mats.sand} castShadow>
        <latheGeometry args={[ROUND_VASE, 24]} />
      </mesh>

      {/* Right lower: book stack, one small vase */}
      {[0, 1].map((i) => book(i, 3.8, top(3) + 0.022 + i * 0.044, 0.42 - i * 0.05, 0.044, i ? mats.book : mats.bookDark))}
      <mesh position={[4.85, top(3), SHELF_Z]} scale={0.8} material={mats.ceramic} castShadow>
        <latheGeometry args={[ROUND_VASE, 24]} />
      </mesh>

      {/* Low leafy plant groups at the lower left and lower right */}
      <LeafyPlant position={[-5.5, FLOOR_Y, -2.85]} scale={1.5} leaves={9} height={0.7} potMat={mats.stoneware} {...plant} />
      <LeafyPlant position={[-4.5, FLOOR_Y, -2.6]} scale={1.15} leaves={8} potMat={mats.terracotta} {...plant} />
      <LeafyPlant position={[-3.75, FLOOR_Y, -2.75]} scale={0.85} leaves={6} height={0.45} potMat={mats.terracotta} {...plant} />
      <LeafyPlant position={[3.75, FLOOR_Y, -2.75]} scale={0.85} leaves={6} height={0.45} potMat={mats.terracotta} {...plant} />
      <LeafyPlant position={[4.5, FLOOR_Y, -2.6]} scale={1.1} leaves={8} potMat={mats.terracotta} {...plant} />
      <LeafyPlant position={[5.5, FLOOR_Y, -2.85]} scale={1.45} leaves={9} height={0.7} potMat={mats.stoneware} {...plant} />
    </group>
  );
}

export default function Atmosphere({
  theme,
  beamIntensityRef,
  finalBeamRef,
  reducedMotion = false,
  bottleGroupRef
}) {
  const particleMat = useMemo(() => createParticleMaterial(), []);
  const emeraldBeamMat = useMemo(
    () => createVolumetricBeamMaterial(theme.keyLight, 0.16),
    []
  );
  const goldBeamMat = useMemo(
    () => createVolumetricBeamMaterial(theme.rimLight, 0.2),
    []
  );
  const finalSpotBeamMat = useMemo(
    () => createVolumetricBeamMaterial('#e8c97a', 0.26),
    []
  );

  const particlesRef = useRef();
  const mistRef = useRef();
  const woodSlat = useMemo(() => createWoodSlatTexture(), []);

  // Optimized particle buffer (220 particles)
  const particleGeo = useMemo(() => {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const mixes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const radius = 1.6 + Math.random() * 6.5;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.35) * 6.0;
      positions[i * 3 + 2] = Math.sin(angle) * radius - 1.0;

      scales[i] = 0.6 + Math.random() * 2.2;
      phases[i] = Math.random() * Math.PI * 2;
      mixes[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aMix', new THREE.BufferAttribute(mixes, 1));
    return geo;
  }, []);

  const targetPrimary = useMemo(() => new THREE.Color(), []);
  const targetSecondary = useMemo(() => new THREE.Color(), []);
  const targetBeam = useMemo(() => new THREE.Color(), []);
  const targetGold = useMemo(() => new THREE.Color(), []);
  const targetWall = useMemo(() => new THREE.Color(), []);
  const targetStone = useMemo(() => new THREE.Color(), []);
  const plinthRef = useRef();
  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme.stoneHex,
        roughness: 0.82,
        metalness: 0,
        envMapIntensity: 0.55
      }),
    []
  );
  const woodTrimMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#9c6b3f',
        emissive: '#4a2e16',
        emissiveIntensity: 0.25,
        roughness: 0.65,
        metalness: 0.04
      }),
    []
  );

  // Gallery architecture: matte plaster back wall with soft diagonal window
  // light, a stone floor, and a stone plinth the bottle stands on.
  const WALL_W = 22;
  const WALL_H = 12;
  const WALL_Y = FLOOR_Y - 0.2 + WALL_H / 2;
  // Enclosed room: back wall at BACK_Z, side walls at ±WALL_W/2, front wall
  // behind the furthest camera position (z ≈ 8.6)
  const BACK_Z = -3.46;
  const FRONT_Z = 10;
  const ROOM_D = FRONT_Z - BACK_Z;
  const ROOM_MID_Z = (FRONT_Z + BACK_Z) / 2;
  // Side walls reuse the slat wood; the repeat is scaled to their shorter
  // width (ROOM_D) so the slats keep the same spacing as the back wall.
  const sideWoodMat = useMemo(() => {
    const scaled = (tex) => {
      const t = tex.clone();
      t.repeat.set(tex.repeat.x * (ROOM_D / WALL_W), tex.repeat.y);
      t.needsUpdate = true;
      return t;
    };
    const map = scaled(woodSlat.map);
    return new THREE.MeshStandardMaterial({
      map,
      bumpMap: scaled(woodSlat.bumpMap),
      bumpScale: 0.025,
      color: '#e8d6c3',
      emissive: '#8c582b',
      emissiveMap: map,
      emissiveIntensity: 0.52,
      roughness: 0.78,
      metalness: 0.04
    });
  }, [woodSlat, ROOM_D]);
  // Shared off-white plaster for all four walls (same settings as the back wall)
  const plasterMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f2ede4',
        emissive: '#f2ede4',
        emissiveIntensity: 0.28,
        roughness: 0.92,
        metalness: 0
      }),
    []
  );
  const FLOOR_LOCAL = 0.2; // floor height measured from the wall's bottom edge
  const wallMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        // Opaque on purpose: three.js draws transmissive glass before the
        // transparent queue, and the GLB glass doesn't write depth, so a
        // transparent wall would be painted over the bottles afterwards.
        uniforms: {
          uBg: { value: new THREE.Color(theme.bgHex) },
          uColor: { value: new THREE.Color(theme.wallHex) },
          uWarm: { value: new THREE.Color(theme.rimLight) },
          uCool: { value: new THREE.Color(theme.keyLight) },
          uFloor: { value: FLOOR_LOCAL / WALL_H }
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uBg;
          uniform vec3 uColor;
          uniform vec3 uWarm;
          uniform vec3 uCool;
          uniform float uFloor;
          varying vec2 vUv;

          void main() {
            vec2 p = vec2((vUv.x - 0.5) * ${WALL_W.toFixed(1)}, vUv.y * ${WALL_H.toFixed(1)});
            float y = vUv.y;

            // Matte plaster base with a very fine, static grain
            float grain = fract(sin(dot(floor(vUv * 900.0), vec2(12.9898, 78.233))) * 43758.5453);
            vec3 col = uColor * (0.97 + grain * 0.06);

            // Soft diagonal window light falling across the wall from upper right
            float s = dot(p, normalize(vec2(-0.78, 0.62)));
            float shafts = exp(-pow((s - 1.2) / 0.9, 2.0)) + 0.7 * exp(-pow((s + 1.6) / 0.6, 2.0));
            float shaftMask = smoothstep(-2.0, 3.5, p.x) * smoothstep(${FLOOR_LOCAL.toFixed(2)}, 4.0, p.y);
            col += uWarm * uColor * 0.55 * shafts * shaftMask;

            // Quiet ambient tint from the fragrance key colour, low on the left
            col += uCool * 0.025 * exp(-dot(p - vec2(-5.0, 3.0), p - vec2(-5.0, 3.0)) * 0.06);

            // Darker toward the ceiling, soft contact shadow at the floor line
            col *= mix(0.6, 1.0, 1.0 - smoothstep(0.35, 1.0, y));
            col *= mix(0.5, 1.0, smoothstep(uFloor, uFloor + 0.08, y));

            // Dissolve side and top edges into the scene background colour
            float alpha = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x))
                        * (1.0 - smoothstep(0.85, 1.0, y));
            gl_FragColor = vec4(mix(uBg, col, alpha), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      }),
    []
  );

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime;

    particleMat.uniforms.uTime.value = t;
    targetPrimary.set(theme.particleColor);
    targetSecondary.set(theme.particleSecondary);
    particleMat.uniforms.uColorPrimary.value.lerp(targetPrimary, 0.05);
    particleMat.uniforms.uColorSecondary.value.lerp(targetSecondary, 0.05);

    const beamBoost = beamIntensityRef ? beamIntensityRef.current : 1;
    const finalBoost = finalBeamRef ? finalBeamRef.current : 0;

    emeraldBeamMat.uniforms.uTime.value = t;
    targetBeam.set(theme.keyLight);
    emeraldBeamMat.uniforms.uColor.value.lerp(targetBeam, 0.05);
    emeraldBeamMat.uniforms.uOpacity.value = 0.06 * beamBoost * (1 - finalBoost * 0.7);

    goldBeamMat.uniforms.uTime.value = t;
    targetGold.set(theme.rimLight);
    goldBeamMat.uniforms.uColor.value.lerp(targetGold, 0.05);
    goldBeamMat.uniforms.uOpacity.value = 0.05 * beamBoost * (1 - finalBoost * 0.6);

    finalSpotBeamMat.uniforms.uTime.value = t;
    finalSpotBeamMat.uniforms.uOpacity.value = 0.34 * finalBoost;

    if (particlesRef.current && !reducedMotion) {
      particlesRef.current.rotation.y = t * 0.025;
    }

    // Wall and plinth materials ease between each fragrance's exhibition space
    targetWall.set(theme.bgHex);
    wallMat.uniforms.uBg.value.lerp(targetWall, 0.04);
    targetWall.set(theme.wallHex);
    wallMat.uniforms.uColor.value.lerp(targetWall, 0.04);
    wallMat.uniforms.uWarm.value.lerp(targetGold, 0.04);
    wallMat.uniforms.uCool.value.lerp(targetBeam, 0.04);
    targetStone.set(theme.stoneHex);
    stoneMat.color.lerp(targetStone, 0.04);

    // Plinth stays under the bottle as it moves across the frame
    if (plinthRef.current && bottleGroupRef?.current) {
      plinthRef.current.position.x = bottleGroupRef.current.position.x;
    }
  });

  return (
    <group>
      {/* Stone plinth: the bottle stands on its top face */}
      <group ref={plinthRef}>
        <mesh
          position={[0, (PLINTH_TOP - 0.06 + FLOOR_Y) / 2, 0]}
          material={stoneMat}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1.45, PLINTH_TOP - 0.06 - FLOOR_Y, 1.45]} />
        </mesh>
        <mesh position={[0, PLINTH_TOP - 0.03, 0]} material={stoneMat} castShadow receiveShadow>
          <boxGeometry args={[1.7, 0.06, 1.7]} />
        </mesh>
        {/* Slim warm wooden inlay collar beneath plinth cap */}
        <mesh position={[0, PLINTH_TOP - 0.075, 0]} material={woodTrimMat} castShadow receiveShadow>
          <boxGeometry args={[1.52, 0.03, 1.52]} />
        </mesh>
      </group>

      {/* Emerald Key Volumetric Light Cone */}
      <mesh
        position={[-1.9, 2.8, -1.2]}
        rotation={[0.15, 0, -0.38]}
        material={emeraldBeamMat}
      >
        <coneGeometry args={[2.5, 9.5, 24, 1, true]} />
      </mesh>

      {/* Champagne Rim Volumetric Light Cone */}
      <mesh
        position={[2.2, 3.0, -1.5]}
        rotation={[0.1, 0, 0.42]}
        material={goldBeamMat}
      >
        <coneGeometry args={[2.1, 9.0, 24, 1, true]} />
      </mesh>

      {/* Final Scene Narrow Golden Beam */}
      <mesh
        position={[0, 3.3, 0.15]}
        rotation={[0, 0, 0]}
        material={finalSpotBeamMat}
      >
        <coneGeometry args={[1.35, 8.8, 28, 1, true]} />
      </mesh>

      {/* Clean Soft Warm Off-White Surrounding Back Wall */}
      <mesh position={[0, WALL_Y, BACK_Z]} material={plasterMat} receiveShadow>
        <planeGeometry args={[WALL_W, WALL_H]} />
      </mesh>

      {/* Left, right and front walls completing the room (meet the back wall
          exactly at its edges; each faces into the room) */}
      <mesh
        position={[-WALL_W / 2, WALL_Y, ROOM_MID_Z]}
        rotation={[0, Math.PI / 2, 0]}
        material={sideWoodMat}
        receiveShadow
      >
        <planeGeometry args={[ROOM_D, WALL_H]} />
      </mesh>
      <mesh
        position={[WALL_W / 2, WALL_Y, ROOM_MID_Z]}
        rotation={[0, -Math.PI / 2, 0]}
        material={sideWoodMat}
        receiveShadow
      >
        <planeGeometry args={[ROOM_D, WALL_H]} />
      </mesh>
      {/* Front wall uses the same wood slats as the back wall, so the orbit
          (which looks back toward the room front) stays in the wood showroom */}
      <mesh position={[0, WALL_Y, FRONT_Z]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[WALL_W, WALL_H]} />
        <meshStandardMaterial
          map={woodSlat.map}
          bumpMap={woodSlat.bumpMap}
          bumpScale={0.025}
          color="#e8d6c3"
          emissive="#8c582b"
          emissiveMap={woodSlat.map}
          emissiveIntensity={0.52}
          roughness={0.78}
          metalness={0.04}
        />
      </mesh>

      {/* Full-width vertical wood slat back wall (meets the side walls at ±WALL_W/2) */}
      <mesh ref={mistRef} position={[0, WALL_Y, -3.41]} receiveShadow>
        <planeGeometry args={[WALL_W, WALL_H]} />
        <meshStandardMaterial
          map={woodSlat.map}
          bumpMap={woodSlat.bumpMap}
          bumpScale={0.025}
          color="#e8d6c3"
          emissive="#8c582b"
          emissiveMap={woodSlat.map}
          emissiveIntensity={0.52}
          roughness={0.78}
          metalness={0.04}
        />
      </mesh>

      {/* White baseboard along the slat wall (reuses the off-white wall material) */}
      <mesh position={[0, FLOOR_Y + 0.1, -3.38]} material={plasterMat} receiveShadow>
        <boxGeometry args={[WALL_W, 0.2, 0.06]} />
      </mesh>
      <RoomDecor />

      {/* Same white baseboard continued along the side and front walls */}
      <mesh position={[-WALL_W / 2 + 0.03, FLOOR_Y + 0.1, ROOM_MID_Z]} material={plasterMat} receiveShadow>
        <boxGeometry args={[0.06, 0.2, ROOM_D]} />
      </mesh>
      <mesh position={[WALL_W / 2 - 0.03, FLOOR_Y + 0.1, ROOM_MID_Z]} material={plasterMat} receiveShadow>
        <boxGeometry args={[0.06, 0.2, ROOM_D]} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.1, FRONT_Z - 0.03]} material={plasterMat} receiveShadow>
        <boxGeometry args={[WALL_W, 0.2, 0.06]} />
      </mesh>

      {/* Warm Off-White Gallery Stone Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <circleGeometry args={[16, 48]} />
        <MeshReflectorMaterial
          blur={[240, 60]}
          resolution={256}
          mixBlur={0.9}
          mixStrength={0.35}
          roughness={0.72}
          depthScale={0.55}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#e3dcd0"
          metalness={0.22}
          mirror={0.32}
        />
      </mesh>
    </group>
  );
}
