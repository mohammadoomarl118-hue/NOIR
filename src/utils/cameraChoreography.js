import * as THREE from 'three';
import { FRAGRANCES } from '../data/fragrances';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Piecewise cubic-eased keyframe sampler.
 * Every keyframe has { p, cam: [x,y,z], target: [x,y,z], rotY, rotX, bottleX, bottleY }.
 * Clamped deterministically at p=0 and p=1 (FINAL STOP at 0.97-1.00).
 */
function sampleKeyframes(keyframes, p) {
  if (p <= keyframes[0].p) return keyframes[0];
  const last = keyframes[keyframes.length - 1];
  if (p >= last.p) return last;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (p >= a.p && p <= b.p) {
      const rawT = (p - a.p) / (b.p - a.p);
      // Smooth cubic hermite easing so movements accelerate & settle gracefully
      const t = rawT * rawT * (3 - 2 * rawT);
      return {
        p,
        cam: [
          lerp(a.cam[0], b.cam[0], t),
          lerp(a.cam[1], b.cam[1], t),
          lerp(a.cam[2], b.cam[2], t)
        ],
        target: [
          lerp(a.target[0], b.target[0], t),
          lerp(a.target[1], b.target[1], t),
          lerp(a.target[2], b.target[2], t)
        ],
        rotY: lerp(a.rotY, b.rotY, t),
        rotX: lerp(a.rotX, b.rotX, t),
        bottleX: lerp(a.bottleX, b.bottleX, t),
        bottleY: lerp(a.bottleY, b.bottleY, t)
      };
    }
  }
  return last;
}

function getKeyframes(viewportMode) {
  const isMobile = viewportMode === 'mobile';
  const isTablet = viewportMode === 'tablet';

  // Horizontal offset so bottle frames cleanly opposite the editorial text on desktop/tablet
  const rightX = isMobile ? 0 : isTablet ? 0.65 : 0.95;
  const leftX = isMobile ? 0 : isTablet ? -0.55 : -0.85;
  const zBoost = isMobile ? 2.1 : isTablet ? 0.9 : 0;
  const orbitMul = isMobile ? 0.35 : isTablet ? 0.65 : 1.0;

  return [
    // =====================================================
    // PHASE 1 — CITRUS (0.00 – 0.25)
    // =====================================================
    // 0.00–0.05: Opening wide shot, bottle ~40% height, slight 3/4 above center
    {
      p: 0.0,
      cam: [0.65 * orbitMul, 0.75, 6.4 + zBoost],
      target: [rightX * 0.45, 0.22, 0],
      rotY: -0.28,
      rotX: 0.03,
      bottleX: rightX,
      bottleY: 0.1
    },
    // 0.05–0.12: Approach shot toward front-facing side
    {
      p: 0.08,
      cam: [0.35 * orbitMul, 0.52, 5.4 + zBoost],
      target: [rightX * 0.45, 0.2, 0],
      rotY: -0.08,
      rotX: 0.01,
      bottleX: rightX,
      bottleY: 0.12
    },
    // 0.12–0.20: Intimate Hero shot (~55% viewport), subtle horizontal orbit
    {
      p: 0.17,
      cam: [-0.42 * orbitMul, 0.42, 4.9 + zBoost],
      target: [rightX * 0.42, 0.18, 0],
      rotY: 0.22,
      rotX: 0.0,
      bottleX: rightX,
      bottleY: 0.14
    },
    // 0.20–0.25: Transition prep into NOX
    {
      p: 0.24,
      cam: [-0.2 * orbitMul, 0.44, 5.1 + zBoost],
      target: [0, 0.2, 0],
      rotY: 0.1,
      rotX: 0.0,
      bottleX: rightX * 0.4,
      bottleY: 0.14
    },

    // =====================================================
    // PHASE 2 — NOX (0.25 – 0.50)
    // =====================================================
    // 0.25–0.30: Transition entry — closer, dramatic 3/4 view
    {
      p: 0.28,
      cam: [0.75 * orbitMul, 0.36, 4.75 + zBoost],
      target: [leftX * 0.35, 0.2, 0],
      rotY: -0.35,
      rotX: 0.04,
      bottleX: leftX * 0.65,
      bottleY: 0.12
    },
    // 0.30–0.40: Dramatic controlled arc revealing side profile & amber rim
    {
      p: 0.37,
      cam: [1.55 * orbitMul, 0.48, 4.4 + zBoost],
      target: [leftX * 0.3, 0.22, 0],
      rotY: 0.42,
      rotX: -0.02,
      bottleX: leftX * 0.55,
      bottleY: 0.14
    },
    // 0.40–0.47: Strong off-center hero composition
    {
      p: 0.45,
      cam: [0.45 * orbitMul, 0.42, 4.8 + zBoost],
      target: [leftX * 0.35, 0.2, 0],
      rotY: 0.12,
      rotX: 0.0,
      bottleX: leftX * 0.7,
      bottleY: 0.14
    },
    // 0.47–0.50: Transition prep into ÉLLE
    {
      p: 0.5,
      cam: [0.0, 0.48, 5.3 + zBoost],
      target: [0, 0.22, 0],
      rotY: 0.0,
      rotX: 0.0,
      bottleX: 0,
      bottleY: 0.14
    },

    // =====================================================
    // PHASE 3 — ÉLLE (0.50 – 0.75)
    // =====================================================
    // 0.50–0.56: Move backward for airy breathing room
    {
      p: 0.55,
      cam: [-0.55 * orbitMul, 0.55, 5.75 + zBoost],
      target: [rightX * 0.4, 0.24, 0],
      rotY: -0.18,
      rotX: 0.02,
      bottleX: rightX * 0.85,
      bottleY: 0.14
    },
    // 0.56–0.66: Graceful shallow lateral arc from side to side
    {
      p: 0.64,
      cam: [0.6 * orbitMul, 0.46, 5.45 + zBoost],
      target: [rightX * 0.38, 0.22, 0],
      rotY: 0.24,
      rotX: -0.01,
      bottleX: rightX * 0.8,
      bottleY: 0.15
    },
    // 0.66–0.72: Soft balanced hero shot (~50% height)
    {
      p: 0.71,
      cam: [0.15 * orbitMul, 0.44, 5.35 + zBoost],
      target: [rightX * 0.35, 0.2, 0],
      rotY: 0.06,
      rotX: 0.0,
      bottleX: rightX * 0.75,
      bottleY: 0.14
    },
    // 0.72–0.75: Transition prep into OUD
    {
      p: 0.75,
      cam: [-0.15 * orbitMul, 0.46, 5.3 + zBoost],
      target: [0, 0.2, 0],
      rotY: -0.08,
      rotX: 0.0,
      bottleX: rightX * 0.3,
      bottleY: 0.14
    },

    // =====================================================
    // PHASE 4 — OUD (0.75 – 1.00)
    // =====================================================
    // 0.75–0.82: Deliberate, prestigious approach
    {
      p: 0.81,
      cam: [-0.65 * orbitMul, 0.42, 4.95 + zBoost],
      target: [0, 0.2, 0],
      rotY: -0.25,
      rotX: 0.02,
      bottleX: isMobile ? 0 : 0.25,
      bottleY: 0.14
    },
    // 0.82–0.90: Dominant final hero approach with subtle orbit
    {
      p: 0.89,
      cam: [0.32 * orbitMul, 0.38, 4.75 + zBoost],
      target: [0, 0.2, 0],
      rotY: 0.12,
      rotX: 0.01,
      bottleX: isMobile ? 0 : 0.1,
      bottleY: 0.14
    },
    // 0.90–0.97: Settling into exact final composition
    {
      p: 0.97,
      cam: [0, 0.38, 5.05 + zBoost],
      target: [0, 0.2, 0],
      rotY: 0,
      rotX: 0,
      bottleX: 0,
      bottleY: 0.14
    },
    // 0.97–1.00: FINAL STOP — 100% deterministic & still
    {
      p: 1.0,
      cam: [0, 0.38, 5.05 + zBoost],
      target: [0, 0.2, 0],
      rotY: 0,
      rotX: 0,
      bottleX: 0,
      bottleY: 0.14
    }
  ];
}

const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();

function blendThemes(p) {
  // Overlapping transition windows centered at 0.25, 0.50, 0.75
  const t01 = smoothstep(0.2, 0.3, p); // citrus -> nox
  const t12 = smoothstep(0.45, 0.55, p); // nox -> elle
  const t23 = smoothstep(0.7, 0.8, p); // elle -> oud

  const weights = {
    citrus: 1 - t01,
    nox: t01 * (1 - t12),
    elle: t12 * (1 - t23),
    oud: t23
  };

  let activeWorldId = 'citrus';
  if (p >= 0.75) activeWorldId = 'oud';
  else if (p >= 0.5) activeWorldId = 'elle';
  else if (p >= 0.25) activeWorldId = 'nox';

  // Helper to blend a hex property across the 4 worlds continuously
  const blendHex = (getter) => {
    const c = new THREE.Color(getter(FRAGRANCES[0].theme));
    tmpColorB.set(getter(FRAGRANCES[1].theme));
    c.lerp(tmpColorB, t01);
    tmpColorB.set(getter(FRAGRANCES[2].theme));
    c.lerp(tmpColorB, t12);
    tmpColorB.set(getter(FRAGRANCES[3].theme));
    c.lerp(tmpColorB, t23);
    return c;
  };

  // Lighting intensity profile per world
  const keyInt = lerp(
    lerp(lerp(6.2, 7.8, t01), 5.6, t12),
    7.2,
    t23
  );
  const rimInt = lerp(
    lerp(lerp(3.8, 8.2, t01), 4.4, t12),
    6.8,
    t23
  );
  const ambInt = lerp(
    lerp(lerp(1.45, 0.38, t01), 1.35, t12),
    0.55,
    t23
  );

  return {
    activeWorldId,
    weights,
    bgColor: blendHex((t) => t.bgHex),
    fogColor: blendHex((t) => t.fogHex),
    keyColor: blendHex((t) => t.keyColor),
    rimColor: blendHex((t) => t.rimColor),
    ambientColor: blendHex((t) => t.ambientColor),
    floorColor: blendHex((t) => t.floorColor),
    particleColor: blendHex((t) => t.particleColor),
    particleSecondary: blendHex((t) => t.particleSecondary),
    keyIntensity: keyInt,
    rimIntensity: rimInt,
    ambientIntensity: ambInt
  };
}

export function evaluateFourWorldsTimeline(rawProgress, viewportMode = 'desktop') {
  const p = clamp01(rawProgress);
  const keyframes = getKeyframes(viewportMode);
  const motion = sampleKeyframes(keyframes, p);
  const env = blendThemes(p);

  // Subtle environmental motion tapers completely to 0 at 0.97-1.00 FINAL STOP
  const ambientMotionScale = 1 - smoothstep(0.92, 0.97, p);

  return {
    progress: p,
    ...motion,
    ...env,
    ambientMotionScale
  };
}
