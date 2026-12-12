import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getLuxuryStickerTextures } from '../../utils/proceduralTextures';

const DRACO_PATH = '/draco/';

const MODEL_MAP = {
  original: '/models/noir-original.glb',
  oud: '/models/noir-oud.glb',
  elle: '/models/noir-elle.glb',
  citrus: '/models/noir-citrus-moderate.glb'
};

// Idle float character per fragrance (kept deliberately subtle)
const FLOAT_STYLE = {
  original: { speed: 0.9, amp: 0.032, sway: 0 },
  oud: { speed: 0.6, amp: 0.026, sway: 0 },
  elle: { speed: 0.8, amp: 0.04, sway: 0.012 },
  citrus: { speed: 1.5, amp: 0.034, sway: 0.006 }
};

// Only the opening bottle is fetched up front; the others load one at a time
// once it is on screen (see PerfumeBottle below). The Draco decoder is fetched
// alongside it; on its own it is only requested after the model has downloaded.
useGLTF.preload(MODEL_MAP.original, DRACO_PATH, true, (loader) =>
  // Deferred: drei attaches the decoder to the loader right after this callback
  queueMicrotask(() => loader.dracoLoader?.preload())
);

/**
 * Computes bounding box strictly from actual Mesh nodes so stray Blender
 * Empty objects never skew scale or centering.
 */
// Boxes are measured in the space of the scene's parent (the model's own
// group), NOT world space. Using matrixWorld directly baked the animated
// bottle-group position/rotation at load time into the centering and sticker
// placement, so each model and its label ended up offset by a different amount.
function toParentSpace(scene) {
  scene.updateMatrixWorld(true);
  return scene.parent
    ? new THREE.Matrix4().copy(scene.parent.matrixWorld).invert()
    : new THREE.Matrix4();
}

// Vertex-precise bounds. Transforming a mesh's own bounding box through a
// rotated parent (as in the OUD export) inflates it badly, which made OUD
// render undersized and float ~0.5 units above its base. Runs once per load.
function meshBoxIn(node, invParent) {
  const m = new THREE.Matrix4().multiplyMatrices(invParent, node.matrixWorld);
  const pos = node.geometry.attributes.position;
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  for (let i = 0; i < pos.count; i++) {
    box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  }
  return box;
}

function computeMeshBox(scene) {
  const inv = toParentSpace(scene);
  const box = new THREE.Box3();
  scene.traverse((node) => {
    if (node.isMesh && node.geometry) box.union(meshBoxIn(node, inv));
  });
  return box;
}

/**
 * NOIR ORIGINAL sticker ("logo noir" mesh). As exported it dips slightly into
 * the glass (it coincides with the glass front at its centre and sits ~0.01
 * inside it near its edges), causing z-fighting. Shift it straight forward by
 * the smallest amount that clears the glass everywhere; its shape, width,
 * height, rotation and x/y position are left exactly as exported.
 */
function seatOriginalSticker(scene) {
  let label = null;
  let glass = null;
  scene.traverse((n) => {
    if (!n.isMesh) return;
    if (n.material.name === 'logo noir') label = n;
    else if (n.material.name === 'material') glass = n;
  });
  if (!label || !glass || label.userData.seated) return;

  const inv = toParentSpace(scene);
  const lm = new THREE.Matrix4().multiplyMatrices(inv, label.matrixWorld);
  const gm = new THREE.Matrix4().multiplyMatrices(inv, glass.matrixWorld);
  const lBox = meshBoxIn(label, inv);

  // Front glass vertices across the sticker's area
  const front = [];
  const v = new THREE.Vector3();
  const gp = glass.geometry.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    v.fromBufferAttribute(gp, i).applyMatrix4(gm);
    if (v.z > 0 && v.y >= lBox.min.y && v.y <= lBox.max.y && v.x >= lBox.min.x && v.x <= lBox.max.x) {
      front.push(v.x, v.z);
    }
  }

  // Largest amount the glass sits in front of the sticker at matching x
  const lp = label.geometry.attributes.position;
  let need = 0;
  for (let i = 0; i < lp.count; i++) {
    v.fromBufferAttribute(lp, i).applyMatrix4(lm);
    for (let j = 0; j < front.length; j += 2) {
      if (Math.abs(front[j] - v.x) < 0.03) need = Math.max(need, front[j + 1] - v.z);
    }
  }
  const dz = need + 0.006;

  // Convert the forward shift into the space the sticker's position lives in
  const pmInv = new THREE.Matrix4().multiplyMatrices(inv, label.parent.matrixWorld).invert();
  const p0 = new THREE.Vector3().applyMatrix4(pmInv);
  const p1 = new THREE.Vector3(0, 0, dz).applyMatrix4(pmInv);
  label.position.add(p1.sub(p0));
  label.userData.seated = true;
  applyOriginalLabelImage(label, lm);

  // Opaque with alpha cut-out: drawn before the transparent glass, so it can
  // never sort behind it or flicker
  label.material.transparent = false;
  label.material.depthWrite = true;
  label.material.alphaTest = 0.5;
  label.material.needsUpdate = true;
}

const ORIGINAL_LABEL_URL = '/textures/noir-original-label.webp';
const ELLE_LABEL_URL = '/textures/noir-elle-label.webp';

// Already trimmed and fitted to 768x1024 (source art: design/noir-elle-label.png)
let cachedElleTex = null;
function getElleLabelTexture() {
  if (cachedElleTex) return cachedElleTex;
  const tex = new THREE.TextureLoader().load(ELLE_LABEL_URL);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedElleTex = tex;
  return tex;
}

/**
 * Puts the NOIR ORIGINAL label artwork on the existing curved sticker mesh.
 * UVs are rebuilt by arc length along the bottle's front curve (not flat x),
 * so the artwork wraps without stretching toward the edges. The artwork keeps
 * its own aspect ratio and is centred inside the sticker area at full height;
 * any leftover side strips are transparent (cut out by alphaTest), so nothing
 * extends past the existing sticker boundaries.
 */
function applyOriginalLabelImage(label, lm) {
  const geo = label.geometry.clone(); // never modify the cached GLB geometry
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(lm);
    pts.push([v.x, v.y, v.z]);
  }
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const midY = (minY + maxY) / 2;
  const rows = [pts.filter((p) => p[1] < midY), pts.filter((p) => p[1] >= midY)];

  // The exported strip is very slightly sheared; use the span common to its
  // top and bottom edges so the artwork stays upright and inside the area
  const xL = Math.max(...rows.map((r) => Math.min(...r.map((p) => p[0]))));
  const xR = Math.min(...rows.map((r) => Math.max(...r.map((p) => p[0]))));

  // Arc length along the front curve as a function of x
  const prof = (rows[0].length >= rows[1].length ? rows[0] : rows[1])
    .map((p) => [p[0], p[2]])
    .sort((a, b) => a[0] - b[0]);
  const arc = (x) => {
    let len = 0;
    for (let i = 1; i < prof.length; i++) {
      const [x0, z0] = prof[i - 1];
      const [x1, z1] = prof[i];
      if (x1 <= x0) continue;
      if (x <= x0) break;
      const t = Math.min(1, (x - x0) / (x1 - x0));
      len += Math.hypot((x1 - x0) * t, (z1 - z0) * t);
    }
    return len;
  };
  const sL = arc(xL);
  const arcW = arc(xR) - sL;
  const h = maxY - minY;

  const uvs = new Float32Array(pos.count * 2);
  pts.forEach((p, i) => {
    uvs[i * 2] = (arc(p[0]) - sL) / arcW;
    uvs[i * 2 + 1] = (p[1] - minY) / h;
  });
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  label.geometry = geo;

  const img = new Image();
  img.onload = () => {
    // Canvas matches the sticker's true (unrolled) proportions
    const H = 1024;
    const W = Math.round((H * arcW) / h);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const imgAspect = img.naturalWidth / img.naturalHeight;
    let dw = H * imgAspect;
    let dh = H;
    if (dw > W) {
      dw = W;
      dh = W / imgAspect;
    }
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    label.material.map = tex;
    label.material.color.set('#ffffff');
    // Paper label rather than metal; a slight self-lit print keeps it legible
    label.material.metalness = Math.min(label.material.metalness, 0.05);
    label.material.emissive.set('#ffffff');
    label.material.emissiveMap = tex;
    label.material.emissiveIntensity = 0.22;
    label.material.needsUpdate = true;
  };
  img.src = ORIGINAL_LABEL_URL;
}

// Material corrections for issues present in the exported GLBs.
// Perfume liquid per fragrance: GLB material name to match, and the tint the
// light picks up as it passes through (from each fragrance's liquidColor).
const LIQUIDS = {
  // absorb: absorption distance as a multiple of the liquid's depth (higher = paler)
  original: { name: 'material_2', tint: '#2f9a6c', absorb: 2.4 }, // exported opaque mint
  oud: { name: 'perfume', tint: '#c0702a', absorb: 2.2 }, // exported saturated red
  elle: { name: 'woman_inner', tint: '#e0b49a', absorb: 1.5 }, // exported mirror metal
  citrus: { name: 'glassinner', tint: '#e6c650', absorb: 3.5 } // exported frosted grey
};

// Clear, refractive liquid: colour comes from absorption with depth (attenuation)
// rather than a milky surface colour; a light clearcoat gives inner reflections.
function makeLiquid(src, { tint, absorb }) {
  const t = new THREE.Color(tint);
  const mat = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: new THREE.Color('#ffffff').lerp(t, 0.5),
    metalness: 0,
    roughness: 0.04,
    transmission: 0.82, // a little body scattering so the tint reads against dark walls
    thickness: 0.6,
    ior: 1.36,
    attenuationColor: t,
    specularIntensity: 0.7,
    clearcoat: 0.5,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1,
    side: src.side
  });
  mat.userData.liquid = true;
  mat.userData.absorb = absorb;
  return mat;
}

function fixMaterial(m, fragranceId) {
  const liquid = LIQUIDS[fragranceId];
  if (liquid && m.name.toLowerCase().includes(liquid.name)) return makeLiquid(m, liquid);
  const mat = m.clone();
  if (mat.transmission > 0.5) {
    // Glass. glTF's default metalness (1) plus black base colours (OUD, CITRUS)
    // and IOR 1 (OUD) render the bottle as dark, opaque or mirror-like.
    mat.metalness = Math.min(mat.metalness, 0.05);
    // Keep the intended smoky glass, but lift near-black tints so it reads as glass
    if (mat.color.r + mat.color.g + mat.color.b < 0.45) mat.color.setRGB(0.4, 0.4, 0.4);
    if (!mat.ior || mat.ior < 1.05) mat.ior = 1.5;
    if (mat.specularIntensity === 0) mat.specularIntensity = 0.6; // ORIGINAL had reflections disabled
    mat.opacity = THREE.MathUtils.clamp(mat.opacity, 0.3, 0.6);
    mat.envMapIntensity = 0.9;
  } else if (mat.metalness > 0.7 && mat.transparent && mat.opacity < 1) {
    // ÉLLE's translucent inner liquid is exported as a mirror metal
    mat.metalness = 0.05;
    mat.roughness = Math.max(mat.roughness, 0.12);
  } else if (mat.metalness > 0.7) {
    // Caps/collars: keep polished, but not perfect-mirror chrome
    mat.roughness = Math.max(mat.roughness, 0.16);
  }
  return mat;
}

// Free vertex data nothing reads (extra UV sets, tangents without a normal
// map) before it is uploaded to the GPU. UV channel 0 is always kept.
function trimUnusedAttributes(root) {
  const users = new Map();
  root.traverse((n) => {
    if (!n.isMesh) return;
    users.set(n.geometry, [...(users.get(n.geometry) || []), ...[].concat(n.material)]);
  });
  users.forEach((mats, geo) => {
    const channels = new Set(
      mats.flatMap((m) => Object.values(m).filter((v) => v?.isTexture).map((t) => t.channel))
    );
    Object.keys(geo.attributes).forEach((name) => {
      const uv = name.match(/^(?:uv|texcoord_)(\d)$/);
      if (uv && uv[1] !== '0' && !channels.has(Number(uv[1]))) geo.deleteAttribute(name);
    });
    if (!mats.some((m) => m.normalMap || m.clearcoatNormalMap || m.anisotropy > 0)) {
      geo.deleteAttribute('tangent');
    }
  });
}

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError?.(); // let the fallback shape be shown for this bottle
  }
  render() {
    if (this.state.hasError) {
      return (
        <mesh>
          <boxGeometry args={[0.9, 1.8, 0.5]} />
          <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.25} />
        </mesh>
      );
    }
    return this.props.children;
  }
}

function ModelInstance({ fragranceId, capLiftRef, reducedMotion, onPlaced }) {
  const modelPath = MODEL_MAP[fragranceId] || MODEL_MAP.original;
  const { scene: gltfScene } = useGLTF(modelPath, DRACO_PATH);

  const innerRef = useRef();
  const capNodeRef = useRef(null);
  const capBaseYRef = useRef(null);
  const [stickerSpec, setStickerSpec] = useState(null);

  const stickerMap = useMemo(() => {
    if (fragranceId === 'elle') return getElleLabelTexture();
    return fragranceId !== 'original' ? getLuxuryStickerTextures(fragranceId) : null;
  }, [fragranceId]);

  // Label geometry: flat plane, or wrapped around ÉLLE's elliptical front
  const stickerGeo = useMemo(() => {
    if (!stickerSpec) return null;
    const [w, h] = stickerSpec.size;
    const wrap = stickerSpec.wrap;
    const bend = stickerSpec.bend || 0;
    const geo = new THREE.PlaneGeometry(w, h, wrap || bend ? 32 : 1, 1);
    if (bend) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, -bend * p.getX(i) ** 2);
      geo.computeVertexNormals();
    } else if (wrap) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(i, wrap.rz * Math.sqrt(Math.max(0, 1 - (x / wrap.rx) ** 2)) + 0.004);
      }
      geo.computeVertexNormals();
    }
    return geo;
  }, [stickerSpec]);

  const clonedScene = useMemo(() => {
    const clone = gltfScene.clone(true);
    clone.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;

      if (Array.isArray(node.material)) {
        node.material = node.material.map((m) => fixMaterial(m, fragranceId));
      } else if (node.material) {
        node.material = fixMaterial(node.material, fragranceId);
        // Draw the liquid before the surrounding glass so the glass layers over it
        if (node.material.userData.liquid) node.renderOrder = -1;
      }
    });
    trimUnusedAttributes(clone);
    return clone;
  }, [gltfScene, fragranceId]);

  useEffect(() => {
    if (!clonedScene) return;

    clonedScene.scale.setScalar(1);
    clonedScene.position.set(0, 0, 0);

    const box = computeMeshBox(clonedScene);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());

    const scale = size.y > 0 ? 2.4 / size.y : 1;
    clonedScene.scale.setScalar(scale);
    clonedScene.position.set(-centre.x * scale, -centre.y * scale, -centre.z * scale);
    clonedScene.updateMatrixWorld(true);

    // Liquid depth: absorb over each liquid's real thickness so all four tint alike
    clonedScene.traverse((node) => {
      if (!node.isMesh || !node.material?.userData?.liquid) return;
      node.geometry.computeBoundingBox();
      const s = node.geometry.boundingBox.getSize(new THREE.Vector3());
      let k = 1;
      for (let o = node; o && o !== clonedScene.parent; o = o.parent) {
        k *= Math.max(o.scale.x, o.scale.y, o.scale.z);
      }
      const depth = Math.min(s.x, s.y, s.z);
      node.material.thickness = depth * 0.8;
      node.material.attenuationDistance = depth * k * node.material.userData.absorb;
    });

    // Compute normalized front-face sticker placement for OUD, ÉLLE, and CITRUS
    if (fragranceId !== 'original') {
      // Same bounds as re-reading every vertex: the box above, scaled and centred
      const normBox = box.clone();
      normBox.min.sub(centre).multiplyScalar(scale);
      normBox.max.sub(centre).multiplyScalar(scale);
      const normSize = normBox.getSize(new THREE.Vector3());
      let targetMesh = null;

      clonedScene.traverse((node) => {
        if (!node.isMesh) return;
        const n = node.name.toLowerCase();
        if (fragranceId === 'citrus' && n.includes('screenshot')) {
          targetMesh = node;
          node.visible = false; // Replace blank screenshot mesh with crisp NOIR CITRUS sticker
        } else if (fragranceId === 'oud' && n.includes('object_2')) {
          targetMesh = node;
          node.visible = false; // Replace blank material.001 label with NOIR OUD sticker
        }
      });

      const inv = toParentSpace(clonedScene);
      // Front glass body each label is seated on (ÉLLE and OUD)
      const bodyName = { elle: 'Woman_Bottle_Woman_Bottle_0', oud: 'Object_10001' }[fragranceId];
      const body = bodyName ? clonedScene.getObjectByName(bodyName) : null;

      if (body) {
        if (fragranceId === 'elle') {
          // The model's placeholder text sits where the NOIR label goes; hide it
          // as the blank OUD/CITRUS label meshes are hidden.
          clonedScene.traverse((node) => {
            if (node.isMesh && node.name.startsWith('Woman_Font')) node.visible = false;
          });
        }
        const bBox = meshBoxIn(body, inv);
        const bSize = bBox.getSize(new THREE.Vector3());
        const c = bBox.getCenter(new THREE.Vector3());
        // Portrait 3:4 label, centred on the body, proportional to its width
        const h = Math.min((bSize.x * (fragranceId === 'oud' ? 0.56 : 0.5)) / 0.75, bSize.y * 0.5);
        const w = h * 0.75;
        const cy = c.y - bSize.y * (fragranceId === 'elle' ? 0.08 : 0.04);

        // Measure the real glass surface across the label's height
        const m = new THREE.Matrix4().multiplyMatrices(inv, body.matrixWorld);
        const pos = body.geometry.attributes.position;
        const v = new THREE.Vector3();
        let rx = 0;
        let zFront = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          if (Math.abs(v.y - cy) > h / 2) continue;
          rx = Math.max(rx, Math.abs(v.x - c.x));
          zFront = Math.max(zFront, v.z);
        }

        setStickerSpec(
          fragranceId === 'elle'
            ? // Rounded ÉLLE glass: wrap the label around the front curve
              { pos: [c.x, cy, c.z], size: [w, h], wrap: { rx, rz: zFront - c.z } }
            : // Flat OUD front face: flush, straight plane
              { pos: [c.x, cy, zFront + 0.004], size: [w, h] }
        );
      } else if (targetMesh && targetMesh.geometry) {
        const normBoxZ = normBox.max.z;
        const mBox = meshBoxIn(targetMesh, inv);
        const mSize = mBox.getSize(new THREE.Vector3());
        const mCenter = mBox.getCenter(new THREE.Vector3());
        const w = Math.max(0.55, Math.min(mSize.x, 0.95));
        const h = Math.max(0.55, Math.min(mSize.y, 0.95));
        let z = Math.max(mBox.max.z, normBoxZ) + 0.006;
        let bend = 0;
        // CITRUS glass is rounded: sample its front at the label's centre and
        // side edges, and bend the label to that curve so it sits on the glass
        const glass = clonedScene.getObjectByName('Bottle_Glass_0');
        if (glass?.geometry) {
          const gm = new THREE.Matrix4().multiplyMatrices(inv, glass.matrixWorld);
          const gp = glass.geometry.attributes.position;
          const v = new THREE.Vector3();
          const tol = w * 0.08;
          let zc = -Infinity;
          let ze = -Infinity;
          for (let i = 0; i < gp.count; i++) {
            v.fromBufferAttribute(gp, i).applyMatrix4(gm);
            if (Math.abs(v.y - mCenter.y) > h / 2) continue;
            const dx = Math.abs(v.x - mCenter.x);
            if (dx < tol) zc = Math.max(zc, v.z);
            else if (Math.abs(dx - w / 2) < tol) ze = Math.max(ze, v.z);
          }
          if (Number.isFinite(zc) && Number.isFinite(ze) && zc - ze > 0.004) {
            z = zc + 0.006;
            bend = (zc - ze) / (w / 2) ** 2;
          }
        }
        setStickerSpec({ pos: [mCenter.x, mCenter.y, z], size: [w, h], bend });
      } else {
        // Fallback: sticker centered on front glass face
        setStickerSpec({
          pos: [0, -0.14, normBox.max.z + 0.014],
          size: [Math.min(0.72, normSize.x * 0.56), Math.min(0.84, normSize.y * 0.36)]
        });
      }
    } else {
      setStickerSpec(null);
      seatOriginalSticker(clonedScene);
    }

    let cap = null;
    clonedScene.traverse((node) => {
      if (cap) return;
      const n = node.name.toLowerCase();
      if (
        n === 'top cover_3' ||
        n.includes('top cover') ||
        n.includes('kapak') ||
        n.includes('cap') ||
        n.includes('lid')
      ) {
        cap = node;
      }
    });

    if (cap) {
      capNodeRef.current = cap;
      capBaseYRef.current = cap.position.y;
    }
    onPlaced?.();
  }, [clonedScene, fragranceId]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (innerRef.current && !reducedMotion) {
      // Per-fragrance idle float: frequency, amplitude, gentle sway
      const f = FLOAT_STYLE[fragranceId] || FLOAT_STYLE.original;
      innerRef.current.position.y = Math.sin(t * f.speed) * f.amp;
      innerRef.current.rotation.z = Math.sin(t * f.speed * 0.5) * f.sway;
    }

    if (capNodeRef.current && capBaseYRef.current !== null) {
      const targetLift = capLiftRef ? capLiftRef.current : 0;
      const scale = clonedScene.scale.x;
      const localLift = (targetLift * 0.92) / (scale || 1);

      capNodeRef.current.position.y = THREE.MathUtils.lerp(
        capNodeRef.current.position.y,
        capBaseYRef.current + localLift,
        1 - Math.exp(-6 * Math.min(delta, 0.1))
      );
      capNodeRef.current.rotation.y = THREE.MathUtils.lerp(
        capNodeRef.current.rotation.y,
        targetLift * 0.35,
        1 - Math.exp(-4.8 * Math.min(delta, 0.1))
      );
    }
  });

  return (
    <group ref={innerRef}>
      <primitive object={clonedScene} />
      {stickerSpec && stickerMap && (
        <mesh position={stickerSpec.pos} geometry={stickerGeo}>
          <meshStandardMaterial
            map={stickerMap}
            alphaTest={fragranceId === 'elle' ? 0.5 : 0}
            roughness={0.42}
            metalness={0.05}
            envMapIntensity={0.9}
            emissive="#ffffff"
            emissiveMap={stickerMap}
            emissiveIntensity={0.16}
          />
        </mesh>
      )}
    </group>
  );
}

// One bottle's group. Once its model is placed it is "warmed up" while still
// hidden (shaders compiled, geometry and textures sent to the GPU), so the first
// switch to it does not freeze the page.
function ModelSlot({ fragranceId, visible, onReady, onWarmed, capLiftRef, reducedMotion }) {
  const { gl, scene, camera } = useThree();
  const groupRef = useRef();
  const warmPendingRef = useRef(false);
  const [placed, setPlaced] = useState(false);

  const handlePlaced = () => {
    setPlaced(true);
    onReady(fragranceId);
  };

  useEffect(() => {
    if (!placed) return undefined;
    let cancelled = false;
    // Next frame, so the label mesh has mounted too
    const raf = requestAnimationFrame(async () => {
      try {
        await gl.compileAsync(groupRef.current, camera, scene);
      } catch {
        // Compiling early is only an optimisation
      }
      if (!cancelled) warmPendingRef.current = true;
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [placed, gl, scene, camera]);

  // One off-screen-in-effect draw: it runs before the normal render of the same
  // frame, which paints over it, so nothing is ever seen.
  useFrame(() => {
    if (!warmPendingRef.current) return;
    warmPendingRef.current = false;
    const group = groupRef.current;
    if (!group.visible) {
      const shown = group.parent.children.filter((c) => c !== group && c.visible);
      const culled = [];
      group.traverse((n) => {
        if (n.isMesh && n.frustumCulled) {
          n.frustumCulled = false;
          culled.push(n);
        }
      });
      shown.forEach((c) => (c.visible = false));
      group.visible = true;
      gl.render(scene, camera);
      group.visible = false;
      shown.forEach((c) => (c.visible = true));
      culled.forEach((n) => (n.frustumCulled = true));
    }
    onWarmed(fragranceId);
  });

  return (
    <group ref={groupRef} visible={visible}>
      <ModelErrorBoundary onError={() => onReady(fragranceId)}>
        <Suspense fallback={null}>
          <ModelInstance
            fragranceId={fragranceId}
            capLiftRef={capLiftRef}
            reducedMotion={reducedMotion}
            onPlaced={handlePlaced}
          />
        </Suspense>
      </ModelErrorBoundary>
    </group>
  );
}

export default function PerfumeBottle({
  activeFragrance = 'original',
  capLiftRef,
  bottleGroupRef,
  reducedMotion = false
}) {
  const [requested, setRequested] = useState(['original']);
  const [ready, setReady] = useState([]);
  const [warmed, setWarmed] = useState([]);
  const shownRef = useRef(activeFragrance);

  const addTo = (setter) => (id) =>
    setter((list) => (list.includes(id) ? list : [...list, id]));
  const handleReady = addTo(setReady);
  const handleWarmed = addTo(setWarmed);

  // A fragrance the visitor selects is loaded straight away
  useEffect(() => {
    addTo(setRequested)(activeFragrance);
  }, [activeFragrance]);

  // The rest load one by one, each after the previous is warmed and the browser is idle
  useEffect(() => {
    if (!requested.every((id) => warmed.includes(id))) return undefined;
    const next = Object.keys(MODEL_MAP).find((id) => !requested.includes(id));
    if (!next) return undefined;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(() => addTo(setRequested)(next), { timeout: 2000 });
    return () => cancel(handle);
  }, [requested, warmed]);

  // Keep the previous bottle on screen until the selected one is ready
  if (ready.includes(activeFragrance)) shownRef.current = activeFragrance;

  return (
    <group ref={bottleGroupRef} position={[0, 0.15, 0]}>
      {requested.map((fragId) => (
        <ModelSlot
          key={fragId}
          fragranceId={fragId}
          visible={fragId === shownRef.current}
          onReady={handleReady}
          onWarmed={handleWarmed}
          capLiftRef={capLiftRef}
          reducedMotion={reducedMotion}
        />
      ))}
    </group>
  );
}
