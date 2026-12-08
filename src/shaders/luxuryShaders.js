import * as THREE from 'three';

/**
 * Custom GLSL shader for subtle volumetric light beams (god-rays)
 * without expensive post-processing passes.
 */
export function createVolumetricBeamMaterial(color = '#1fa87a', opacity = 0.18) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPosition;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPosition;

      void main() {
        vec3 viewDir = normalize(vViewPosition);
        float fresnel = pow(abs(dot(vNormal, viewDir)), 1.6);
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.88 + 0.12 * sin(uTime * 0.9 + vUv.x * 12.0);
        float alpha = fresnel * verticalFade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/**
 * Custom GLSL shader for the cinematic undulating liquid aura
 * that surrounds the bottle during scroll choreography.
 */
export function createLiquidAuraMaterial(
  colorA = '#0f6b4e',
  colorB = '#e8c97a'
) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 pos = position;

        float wave1 = sin(pos.x * 2.8 + uTime * 2.2) * 0.08;
        float wave2 = cos(pos.z * 3.2 - uTime * 1.7) * 0.08;
        float wave3 = sin((pos.x + pos.z) * 4.5 + uTime * 3.0) * 0.04;
        pos += normal * (wave1 + wave2 + wave3) * (0.4 + uIntensity * 0.8);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - facing, 2.2);
        float ribbon = 0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * 2.5 + vUv.y * 6.0);
        vec3 col = mix(uColorA, uColorB, fresnel * 0.75 + ribbon * 0.25);
        // Fade to zero at the tube's silhouette so the ribbon reads as a soft
        // glow from every angle instead of a hard bright outline (the old alpha
        // peaked exactly at the silhouette, where the surface then ends).
        float soft = smoothstep(0.0, 0.65, facing);
        float alpha = clamp((0.22 + fresnel * 0.6) * soft * uIntensity, 0.0, 0.6);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/**
 * Lightweight circular bokeh particle shader for atmospheric dust & embers.
 */
export function createParticleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      uColorPrimary: { value: new THREE.Color('#d4af37') },
      uColorSecondary: { value: new THREE.Color('#1fa87a') }
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      attribute float aMix;

      uniform float uTime;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vMix;

      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.35 + aPhase) * 0.28;
        pos.x += cos(uTime * 0.25 + aPhase * 1.3) * 0.18;
        pos.z += sin(uTime * 0.22 + aPhase * 0.7) * 0.18;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aScale * uPixelRatio * (160.0 / max(-mvPosition.z, 1.0));

        float pulse = 0.55 + 0.45 * sin(uTime * 0.9 + aPhase * 2.0);
        vAlpha = pulse * smoothstep(14.0, 2.0, -mvPosition.z);
        vMix = aMix;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;

      varying float vAlpha;
      varying float vMix;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float glow = pow(1.0 - dist * 2.0, 2.2);
        vec3 col = mix(uColorPrimary, uColorSecondary, vMix);
        gl_FragColor = vec4(col, glow * vAlpha * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}
