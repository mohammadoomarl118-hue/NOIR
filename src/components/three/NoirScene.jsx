import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import PerfumeBottle from './PerfumeBottle';
import Atmosphere from './Atmosphere';
import FragranceWorlds from './FragranceWorlds';
import LiquidAura from './LiquidAura';
import { FRAGRANCES } from '../../data/fragrances';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function rangeProgress(value, start, end) {
  return clamp01((value - start) / (end - start));
}

// Per-fragrance motion character (exponential easing rates, higher = quicker):
// ORIGINAL confident, OUD heavy & slow-warming, ÉLLE soft, CITRUS lively.
const FRAGRANCE_MOTION = {
  original: { glide: 3.6, light: 3.2 },
  oud: { glide: 2.4, light: 1.7 },
  elle: { glide: 3.0, light: 2.6 },
  citrus: { glide: 5.8, light: 5.5 }
};

export default function NoirScene({
  scrollProgressRef,
  activeFragrance,
  isShowcaseActiveRef,
  reducedMotion = false
}) {
  const { camera, scene, size } = useThree();
  const isMobile = size.width < 768;

  const bottleGroupRef = useRef();
  const sweepLightRef = useRef();
  const keyLightRef = useRef();
  const rimLightRef = useRef();
  const ambientLightRef = useRef();

  const capLiftRef = useRef(0);
  const liquidIntensityRef = useRef(0);
  const beamIntensityRef = useRef(1);
  const finalBeamRef = useRef(0);
  const worldVisibilityRef = useRef(0);

  const smoothScroll = useRef(0);
  const targetBg = useMemo(() => new THREE.Color(), []);
  const targetFog = useMemo(() => new THREE.Color(), []);
  const targetKey = useMemo(() => new THREE.Color(), []);
  const targetRim = useMemo(() => new THREE.Color(), []);
  const targetAmb = useMemo(() => new THREE.Color(), []);

  const currentFragrance =
    FRAGRANCES.find((f) => f.id === activeFragrance) || FRAGRANCES[0];
  const theme = currentFragrance.theme;

  useFrame((state, delta) => {
    const rawP = scrollProgressRef.current || 0;
    // Frame-rate independent exponential easing (same feel at 60/120/144Hz).
    // Clamp delta so a tab switch or frame hitch doesn't cause a visible snap.
    const dt = Math.min(delta, 0.1);
    const ease = (lambda) => 1 - Math.exp(-lambda * dt);
    smoothScroll.current = reducedMotion
      ? rawP
      : THREE.MathUtils.lerp(smoothScroll.current, rawP, ease(5.5));
    const p = smoothScroll.current;
    const motion = FRAGRANCE_MOTION[activeFragrance] || FRAGRANCE_MOTION.original;
    const colorAlpha = ease(motion.light); // per-fragrance light/colour transition speed
    const follow = ease(4.2); // camera glide (≈0.07 at 60fps)
    const bottleFollow = ease(motion.glide); // per-fragrance bottle "weight"

    // Smoothly transition scene background, fog, and theme lights
    targetBg.set('#f0ebe2');
    targetFog.set('#eae3d7');
    targetKey.set(theme.keyLight);
    targetRim.set(theme.rimLight);
    targetAmb.set(theme.ambientColor);

    if (scene.background) {
      scene.background.lerp(targetBg, colorAlpha);
    } else {
      scene.background = targetBg.clone();
    }
    if (scene.fog) {
      scene.fog.color.lerp(targetFog, colorAlpha);
    }

    if (keyLightRef.current) keyLightRef.current.color.lerp(targetKey, colorAlpha);
    if (rimLightRef.current) rimLightRef.current.color.lerp(targetRim, colorAlpha);
    if (ambientLightRef.current) ambientLightRef.current.color.lerp(targetAmb, colorAlpha);

    // Subtle pointer parallax
    const pointerX = reducedMotion ? 0 : state.pointer.x * 0.16;
    const pointerY = reducedMotion ? 0 : state.pointer.y * 0.09;

    // ---------------------------------------------------------
    // Camera & Bottle Choreography across the entire experience
    // ---------------------------------------------------------
    let camX = 0;
    let camY = 0.52;
    let camZ = isMobile ? 8.0 : 6.5;
    let lookY = 0.42;
    let lookX = 0;

    let bottleRotY = 0;
    let bottleRotX = 0;
    let bottleX = isMobile ? 0 : 1.05;

    // Beat 1: Emerge from darkness (0.00 -> 0.08)
    const emerge = rangeProgress(p, 0.0, 0.08);
    // Beat 2: Approach bottle (0.06 -> 0.15)
    const approach = rangeProgress(p, 0.06, 0.15);
    // Beat 3: Smooth 3D rotation (0.14 -> 0.22)
    const rotatePhase = rangeProgress(p, 0.14, 0.22);
    // Beat 4: Emerald light sweep (0.20 -> 0.28)
    const sweepPhase = rangeProgress(p, 0.2, 0.28);
    // Beat 5: Camera circles around bottle (0.26 -> 0.35)
    const orbitPhase = rangeProgress(p, 0.26, 0.35);
    // Beat 6: Liquid aura surrounds product (0.33 -> 0.41)
    const liquidPhase = rangeProgress(p, 0.33, 0.41);
    // Beat 7: Move closer to reveal NOIR logo (0.38 -> 0.43)
    const logoReveal = rangeProgress(p, 0.38, 0.43);
    // Beat 8: Golden cap rises elegantly (0.42 -> 0.47)
    const capRise = rangeProgress(p, 0.42, 0.47);
    // Beat 9: Pull back to reveal complete bottle (0.46 -> 0.50)
    const pullBack = rangeProgress(p, 0.46, 0.5);

    // Section: Four Fragrances (0.49 -> 0.78)
    const fragrancesPhase =
      rangeProgress(p, 0.48, 0.53) * (1 - rangeProgress(p, 0.76, 0.81));

    // Section: Brand Story (0.78 -> 0.90)
    const storyPhase =
      rangeProgress(p, 0.77, 0.83) * (1 - rangeProgress(p, 0.88, 0.93));

    // Section: Final Scene (0.90 -> 1.00)
    const finalPhase = rangeProgress(p, 0.89, 0.96);

    // Center bottle smoothly as choreography begins
    bottleX = THREE.MathUtils.lerp(bottleX, 0, approach);

    // Compose camera coordinates
    camZ = (isMobile ? 8.0 : 6.5) - approach * 1.3;

    // Orbit around bottle during beat 5, then return smoothly to front for logo reveal
    const orbitAngle = orbitPhase * Math.PI * 0.85 * (1 - logoReveal);
    const orbitRadius = 4.9 - logoReveal * 1.1;
    if (orbitPhase > 0 && logoReveal < 1) {
      camX = Math.sin(orbitAngle) * orbitRadius;
      // A full-radius orbit swings the camera to z ≈ -4.4, behind the slat wall
      // (z -3.41). Ease the far half of the circle into a shallower ellipse so
      // the camera stays in front of the wall (min z ≈ -2.6); the angle and
      // timing of the orbit are unchanged.
      const c = Math.cos(orbitAngle);
      const depthEase = 1 - 0.4 * THREE.MathUtils.smoothstep(-c, 0, 0.6);
      camZ = c * orbitRadius * depthEase;
    }

    // Logo close-up
    if (logoReveal > 0) {
      camZ = THREE.MathUtils.lerp(camZ, isMobile ? 4.4 : 3.6, logoReveal * (1 - pullBack));
      camY = THREE.MathUtils.lerp(camY, 0.25, logoReveal * (1 - pullBack));
    }

    // Cap rise elevates camera slightly while keeping cap inside frame
    if (capRise > 0) {
      camZ += capRise * (1 - pullBack) * 1.4;
      camY += capRise * (1 - pullBack) * 0.45;
      lookY += capRise * (1 - pullBack) * 0.35;
    }

    // Pull back to full view
    if (pullBack > 0) {
      camZ = THREE.MathUtils.lerp(camZ, isMobile ? 8.0 : 6.5, pullBack);
      camY = THREE.MathUtils.lerp(camY, 0.52, pullBack);
      camX = THREE.MathUtils.lerp(camX, 0, pullBack);
    }

    // Four Fragrances showcase framing: bottle cleanly on the right, card on the left
    // Each fragrance gets bespoke, high-end luxury commercial camera & bottle choreography
    let fragRotOffset = 0;
    let fragSweepBoost = 0;
    if (fragrancesPhase > 0.01) {
      const targetBottleX = isMobile ? 0 : 1.72;
      bottleX = THREE.MathUtils.lerp(bottleX, targetBottleX, fragrancesPhase);
      lookX = THREE.MathUtils.lerp(0, isMobile ? 0 : 0.36, fragrancesPhase);

      // Sub-ranges inside the Collection section (0.48 -> 0.80)
      const origT = rangeProgress(p, 0.48, 0.56);
      const oudT = rangeProgress(p, 0.56, 0.64);
      const elleT = rangeProgress(p, 0.64, 0.72);
      const citrusT = rangeProgress(p, 0.72, 0.80);

      let fCamX = 0;
      let fCamY = 0.5;
      let fCamZ = isMobile ? 7.8 : 6.2;
      let fLookY = 0.38;

      if (p < 0.56) {
        // NOIR ORIGINAL: authoritative 3/4 turn
        fragRotOffset = THREE.MathUtils.lerp(-0.22, 0.25, origT);
        fCamZ = isMobile ? 7.8 : 6.15 - origT * 0.35;
        fragSweepBoost = Math.sin(origT * Math.PI) * 0.45; // subtle emerald sweep
      } else if (p < 0.64) {
        // NOIR OUD: prestigious low-angle heroic glide + slow sculptural turn
        const arc = Math.sin(oudT * Math.PI);
        fCamY = THREE.MathUtils.lerp(0.5, 0.24, arc);
        fCamZ = isMobile ? 7.6 : THREE.MathUtils.lerp(6.1, 5.35, arc);
        fCamX = isMobile ? 0 : THREE.MathUtils.lerp(-0.35, 0.55, oudT);
        fLookY = 0.32;
        fragRotOffset = THREE.MathUtils.lerp(-0.42, 0.38, oudT);
        fragSweepBoost = arc * 0.75;
      } else if (p < 0.72) {
        // NOIR ÉLLE: silky champagne editorial lateral arc + poised counter-turn
        const arc = Math.sin(elleT * Math.PI);
        fCamX = isMobile ? 0 : THREE.MathUtils.lerp(0.68, -0.52, elleT);
        fCamY = 0.46 + arc * 0.1;
        fCamZ = isMobile ? 7.7 : THREE.MathUtils.lerp(5.95, 5.45, arc);
        fragRotOffset = THREE.MathUtils.lerp(0.36, -0.34, elleT);
        fragSweepBoost = arc * 0.6;
      } else {
        // NOIR CITRUS: crisp sunlit elevation + golden-emerald sweep
        const arc = Math.sin(citrusT * Math.PI);
        fCamY = THREE.MathUtils.lerp(0.38, 0.64, citrusT);
        fCamZ = isMobile ? 7.6 : THREE.MathUtils.lerp(6.0, 5.35, arc);
        fCamX = isMobile ? 0 : THREE.MathUtils.lerp(-0.3, 0.42, citrusT);
        fragRotOffset = THREE.MathUtils.lerp(-0.3, 0.42, citrusT);
        fragSweepBoost = arc * 0.8;
      }

      camX = THREE.MathUtils.lerp(camX, fCamX, fragrancesPhase);
      camY = THREE.MathUtils.lerp(camY, fCamY, fragrancesPhase);
      camZ = THREE.MathUtils.lerp(camZ, fCamZ, fragrancesPhase);
      lookY = THREE.MathUtils.lerp(lookY, fLookY, fragrancesPhase);
    }

    // Brand Story framing: bottle recedes gracefully behind editorial text
    if (storyPhase > 0.01) {
      bottleX = THREE.MathUtils.lerp(bottleX, 0, storyPhase);
      lookX = THREE.MathUtils.lerp(lookX, 0, storyPhase);
      camZ = THREE.MathUtils.lerp(camZ, isMobile ? 8.6 : 7.5, storyPhase);
      camY = THREE.MathUtils.lerp(camY, 0.68, storyPhase);
      bottleRotY += storyPhase * 0.6;
    }

    // Final Scene framing: full bottle centered with generous headroom
    if (finalPhase > 0.01) {
      bottleX = THREE.MathUtils.lerp(bottleX, 0, finalPhase);
      lookX = THREE.MathUtils.lerp(lookX, 0, finalPhase);
      camX = THREE.MathUtils.lerp(camX, 0, finalPhase);
      camY = THREE.MathUtils.lerp(camY, 0.52, finalPhase);
      camZ = THREE.MathUtils.lerp(camZ, isMobile ? 8.0 : 6.45, finalPhase);
      lookY = THREE.MathUtils.lerp(lookY, 0.42, finalPhase);
    }

    // Bottle rotation
    bottleRotY += rotatePhase * Math.PI * 0.65 * (1 - logoReveal);
    bottleRotY += fragrancesPhase * fragRotOffset;
    bottleRotX = Math.sin(p * Math.PI * 2) * 0.04;

    if (bottleGroupRef.current) {
      bottleGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        bottleGroupRef.current.rotation.y,
        bottleRotY + pointerX * 0.45,
        bottleFollow
      );
      bottleGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        bottleGroupRef.current.rotation.x,
        bottleRotX + pointerY * 0.2,
        bottleFollow
      );
      bottleGroupRef.current.position.x = THREE.MathUtils.lerp(
        bottleGroupRef.current.position.x,
        bottleX,
        bottleFollow
      );
    }

    // Update refs for child components
    capLiftRef.current = capRise * (1 - pullBack);
    liquidIntensityRef.current =
      Math.sin(liquidPhase * Math.PI) * (1 - pullBack * 0.8);
    worldVisibilityRef.current = fragrancesPhase;
    finalBeamRef.current = finalPhase;
    beamIntensityRef.current = 0.45 + emerge * 0.75;

    // Sweep light across glass in beat 4 and across OUD / ÉLLE / CITRUS
    if (sweepLightRef.current) {
      const sweepActive = Math.sin(sweepPhase * Math.PI);
      sweepLightRef.current.position.x =
        fragrancesPhase > 0.1
          ? 1.72 + Math.sin(p * 24) * 2.4
          : -3.4 + sweepPhase * 6.8;
      sweepLightRef.current.color.copy(targetKey);
      sweepLightRef.current.intensity = sweepActive * 16 + fragSweepBoost * 12;
    }

    // Lighting darkness-to-emerge + final dramatic dim
    const baseLightMul = 0.35 + emerge * 0.65;
    if (keyLightRef.current) {
      keyLightRef.current.intensity = 7.5 * baseLightMul * (1 - finalPhase * 0.45);
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = 6.0 * baseLightMul + finalPhase * 5.0;
    }
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = 0.45 * baseLightMul * (1 - finalPhase * 0.5);
    }

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, camX + pointerX, follow);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, camY + pointerY, follow);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, camZ, follow);
    camera.lookAt(lookX, lookY, 0);
  });

  return (
    <>
      <fog attach="fog" args={[theme.fogHex, 9, 24]} />

      {/* Studio Procedural Environment Map for Crisp Glass & Gold Reflections */}
      <Environment resolution={64}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#f8ebc2"
          position={[4, 3, 3]}
          scale={[3, 6, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color={theme.keyLight}
          position={[-4, 2, 2]}
          scale={[3, 6, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.6}
          color="#ffffff"
          position={[0, 6, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={4}
        />
      </Environment>

      {/* Core Lighting Rig */}
      <ambientLight ref={ambientLightRef} intensity={0.45} color={theme.ambientColor} />
      <spotLight
        ref={keyLightRef}
        position={[-3.5, 4.5, 4.2]}
        angle={0.48}
        penumbra={0.85}
        intensity={7.5}
        color={theme.keyLight}
        castShadow
        shadow-mapSize={[512, 512]}
      />
      <spotLight
        ref={rimLightRef}
        position={[3.6, 3.8, -2.6]}
        angle={0.5}
        penumbra={0.9}
        intensity={6.0}
        color={theme.rimLight}
      />
      {/* Travelling Emerald Sweep Light */}
      <pointLight
        ref={sweepLightRef}
        position={[-3.4, 0.5, 2.2]}
        intensity={0}
        distance={7}
        color="#24d196"
      />

      {/* Centerpiece NOIR Perfume Bottle */}
      <PerfumeBottle
        activeFragrance={activeFragrance}
        theme={theme}
        editionLabel={currentFragrance.name.replace('NOIR ', '')}
        capLiftRef={capLiftRef}
        bottleGroupRef={bottleGroupRef}
        reducedMotion={reducedMotion}
      />

      {/* Scroll-Triggered Liquid Effect */}
      <LiquidAura
        theme={theme}
        intensityRef={liquidIntensityRef}
        reducedMotion={reducedMotion}
      />

      {/* Distinct 3D Fragrance Environments */}
      <FragranceWorlds
        activeFragranceId={activeFragrance}
        worldVisibilityRef={worldVisibilityRef}
        reducedMotion={reducedMotion}
      />

      {/* Atmospheric Particles, Volumetric Beams, Mist & Reflective Floor */}
      <Atmosphere
        theme={theme}
        beamIntensityRef={beamIntensityRef}
        finalBeamRef={finalBeamRef}
        reducedMotion={reducedMotion}
        bottleGroupRef={bottleGroupRef}
      />
    </>
  );
}
