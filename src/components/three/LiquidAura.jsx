import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { createLiquidAuraMaterial } from '../../shaders/luxuryShaders';

/**
 * Custom GLSL liquid wave ribbon that surrounds the NOIR bottle
 * during the scroll choreography.
 */
export default function LiquidAura({ theme, intensityRef, reducedMotion = false }) {
  const meshRef = useRef();
  const mat = useMemo(
    () => createLiquidAuraMaterial(theme.keyLight, theme.rimLight),
    []
  );

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const intensity = intensityRef ? intensityRef.current : 0;

    mat.uniforms.uTime.value = t;
    mat.uniforms.uIntensity.value = intensity;
    mat.uniforms.uColorA.value.set(theme.keyLight);
    mat.uniforms.uColorB.value.set(theme.rimLight);

    if (meshRef.current) {
      meshRef.current.visible = intensity > 0.015;
      if (!reducedMotion) {
        meshRef.current.rotation.y = t * 0.45;
        meshRef.current.rotation.x = Math.sin(t * 0.5) * 0.22 + 0.35;
      }
    }
  });

  return (
    <mesh ref={meshRef} position={[0, 0.1, 0]} material={mat}>
      <torusGeometry args={[1.42, 0.14, 24, 72]} />
    </mesh>
  );
}
