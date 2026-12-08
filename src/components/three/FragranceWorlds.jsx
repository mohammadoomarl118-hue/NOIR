import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOOR_Y } from './Atmosphere';

/**
 * Clean, high-end luxury studio floor glow & subtle backdrop per fragrance.
 * Zero wire/torus/orb clutter beside the perfume bottles.
 */
export default function FragranceWorlds({
  activeFragranceId,
  worldVisibilityRef
}) {
  const groupRef = useRef();
  const floorGlowMatRef = useRef();

  const glowColor = useMemo(() => new THREE.Color('#1fa87a'), []);
  const targetColor = useMemo(() => new THREE.Color(), []);

  const targetHex =
    activeFragranceId === 'oud'
      ? '#d98a36'
      : activeFragranceId === 'elle'
        ? '#e8c4b8'
        : activeFragranceId === 'citrus'
          ? '#d4af37'
          : '#1fa87a';

  useFrame((_, delta) => {
    const vis = worldVisibilityRef ? worldVisibilityRef.current : 0;
    if (groupRef.current) {
      groupRef.current.visible = vis > 0.02;
    }
    if (floorGlowMatRef.current) {
      glowColor.lerp(targetColor.set(targetHex), 1 - Math.exp(-5 * Math.min(delta, 0.1)));
      floorGlowMatRef.current.color.copy(glowColor);
      floorGlowMatRef.current.opacity = 0.14 * vis;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Soft, understated studio spotlight pool beneath the bottle */}
      <mesh position={[1.72, FLOOR_Y + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.65, 48]} />
        <meshBasicMaterial
          ref={floorGlowMatRef}
          color="#1fa87a"
          transparent
          opacity={0.14}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
