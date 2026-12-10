import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';

const LazyNoirScene = React.lazy(() => import('./NoirScene'));

// Resolution scaling: full sharpness by default, stepped down toward 1x only
// while the frame rate stays low, and back up when there is headroom.
const MAX_DPR = 1.5;
const MIN_DPR = 1;
const DPR_STEP = 0.25;
// The monitor reads a few fps high: these act at about 45 (down) and 58 (up)
const FPS_BOUNDS = () => [48, 62];
const MONITOR_DELAY_MS = 6000; // ignore the busy first seconds of loading

// The picture seen through the glass is rendered at this fraction of the canvas.
// The page itself stays at full resolution.
const TRANSMISSION_SCALE = 0.75;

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

function SceneCanvas({
  scrollProgressRef,
  activeFragrance,
  reducedMotion,
  paused = false
}) {
  const [webglSupported, setWebglSupported] = useState(true);

  useEffect(() => {
    setWebglSupported(checkWebGL2Support());
  }, []);

  const [maxDpr, setMaxDpr] = useState(MAX_DPR);
  const [monitoring, setMonitoring] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMonitoring(true), MONITOR_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  // If stepping back up immediately causes a slowdown twice, stay at the lower
  // resolution instead of switching back and forth. (The monitor's own flip-flop limit
  // also counts every fast reading, so it would downgrade fast machines.)
  const raisedAtRef = useRef(-Infinity);
  const bouncesRef = useRef(0);

  const lowerDpr = () => {
    if (performance.now() - raisedAtRef.current < 6000) bouncesRef.current += 1;
    raisedAtRef.current = -Infinity;
    setMaxDpr((cap) =>
      Math.max(MIN_DPR, Math.min(cap, window.devicePixelRatio || 1) - DPR_STEP)
    );
  };
  const raiseDpr = () => {
    if (maxDpr >= MAX_DPR || bouncesRef.current >= 2) return;
    raisedAtRef.current = performance.now();
    setMaxDpr((cap) => Math.min(MAX_DPR, cap + DPR_STEP));
  };

  // Same element across resolution changes, so the scene is not re-rendered
  const sceneElement = useMemo(
    () => (
      <Suspense fallback={null}>
        <LazyNoirScene
          scrollProgressRef={scrollProgressRef}
          activeFragrance={activeFragrance}
          reducedMotion={reducedMotion}
        />
      </Suspense>
    ),
    [scrollProgressRef, activeFragrance, reducedMotion]
  );

  if (!webglSupported) {
    return <WebGLFallback activeFragrance={activeFragrance} />;
  }

  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Canvas
        // While the modal covers the page, draw only when something changes
        frameloop={paused ? 'demand' : 'always'}
        shadows="soft"
        dpr={[MIN_DPR, maxDpr]}
        camera={{ position: [0, 0.55, 6.5], fov: 40, near: 0.1, far: 45 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
          transmissionResolutionScale: TRANSMISSION_SCALE
        }}
      >
        {/* Not mounted while paused: demand rendering would read as 0 fps */}
        {monitoring && !paused && (
          <PerformanceMonitor
            bounds={FPS_BOUNDS}
            onDecline={lowerDpr}
            onIncline={raiseDpr}
          />
        )}
        {sceneElement}
      </Canvas>
    </div>
  );
}

// Memoised so unrelated App state (e.g. the modal) does not re-render the scene
export default React.memo(SceneCanvas);
