import React, { Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';

const LazyNoirScene = React.lazy(() => import('./NoirScene'));

function checkWebGL2Support() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

function WebGLFallback({ activeFragrance }) {
  return (
    <div className="fixed inset-0 z-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_35%,#0a3629_0%,#030504_72%)]">
      <div className="relative flex flex-col items-center text-center px-6">
        <div className="w-40 h-56 rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-b from-[#071f17] via-[#040a08] to-[#020303] shadow-[0_0_80px_rgba(31,168,122,0.25)] flex flex-col items-center justify-center">
          <div className="w-16 h-10 -mt-14 mb-8 rounded-t-md bg-gradient-to-r from-[#b88c28] via-[#f3e2b3] to-[#b88c28] shadow-lg" />
          <span className="font-monument text-xl tracking-[0.28em] text-[#D4AF37]">
            NOIR
          </span>
          <span className="mt-2 text-[9px] tracking-[0.3em] text-[#F5F0E6]/60 uppercase">
            {activeFragrance}
          </span>
        </div>
        <p className="mt-6 text-xs tracking-[0.2em] uppercase text-[#F5F0E6]/50">
          Interactive 3D experience requires WebGL2
        </p>
      </div>
    </div>
  );
}

export default function SceneCanvas({
  scrollProgressRef,
  activeFragrance,
  reducedMotion
}) {
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    setWebglSupported(checkWebGL2Support());
  }, []);

  if (!webglSupported) {
    return <WebGLFallback activeFragrance={activeFragrance} />;
  }

  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.55, 6.5], fov: 40, near: 0.1, far: 45 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1
        }}
      >
        <Suspense fallback={null}>
          <LazyNoirScene
            scrollProgressRef={scrollProgressRef}
            activeFragrance={activeFragrance}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
