import * as THREE from 'three';

const textureCache = new Map();

const STICKER_STYLES = {
  // OUD & ÉLLE: portrait labels (3:4) with fine hairline borders
  oud: {
    bgTop: '#17110c',
    bgBottom: '#0c0806',
    border: '#c9a86a',
    title: '#ecd9ad',
    accent: '#c9a86a',
    sub: '#a8977c',
    edition: 'OUD',
    aspect: 0.75,
    refined: true
  },
  elle: {
    bgTop: '#f5ecdc',
    bgBottom: '#e8dac3',
    border: '#b8996a',
    title: '#2b2320',
    accent: '#9a7752',
    sub: '#6b5a4c',
    edition: 'ÉLLE',
    aspect: 0.75,
    refined: true
  },
  citrus: {
    bgTop: '#f8f3e6',
    bgBottom: '#ebe2cc',
    border: '#b8943a',
    title: '#1d1b16',
    accent: '#4e6e48',
    sub: '#4c4637',
    edition: 'CITRUS'
  }
};

/**
 * Generates an opaque, high-contrast luxury paper & gold-foil sticker texture
 * tailored to each NOIR edition (OUD, ÉLLE, CITRUS).
 */
export function getLuxuryStickerTextures(fragranceId = 'oud') {
  const cacheKey = `luxury_sticker_${fragranceId}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const style = STICKER_STYLES[fragranceId] || STICKER_STYLES.oud;
  const width = Math.round(1024 * (style.aspect || 1));
  const height = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const draw = () => {
  ctx.clearRect(0, 0, width, height);

  // Rich paper/obsidian background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, style.bgTop);
  bgGrad.addColorStop(1, style.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle fine paper grain
  ctx.fillStyle = fragranceId === 'oud' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1);
  }

  // Double architectural border (finer hairlines on refined labels)
  ctx.strokeStyle = style.border;
  ctx.lineWidth = style.refined ? 4 : 10;
  ctx.strokeRect(56, 56, width - 112, height - 112);
  ctx.lineWidth = style.refined ? 1.5 : 3;
  ctx.strokeRect(80, 80, width - 160, height - 160);

  // Top crest diamond
  ctx.save();
  ctx.translate(width / 2, 190);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = style.border;
  ctx.fillRect(-14, -14, 28, 28);
  ctx.restore();

  // Typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = style.title;
  ctx.font = '600 156px "Cinzel", Georgia, serif';
  ctx.fillText('NOIR', width / 2, 410);

  // Hairline divider
  ctx.fillStyle = style.border;
  ctx.fillRect(width / 2 - 150, 520, 300, 4);

  // Edition name
  ctx.fillStyle = style.accent;
  ctx.font = '600 56px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(style.edition.split('').join(' '), width / 2, 610);

  // Subtitle & volume
  ctx.fillStyle = style.sub;
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('E X T R A I T   D E   P A R F U M', width / 2, 745);

  ctx.font = '400 26px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('100 ML · 3.4 FL. OZ.', width / 2, 830);
  };
  draw();

  const map = new THREE.CanvasTexture(canvas);
  // Redraw once the brand webfonts are available (first draw may use fallbacks)
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      draw();
      map.needsUpdate = true;
    });
  }
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  textureCache.set(cacheKey, map);
  return map;
}

/**
 * Generates an engraved champagne-gold & recessed crest label texture
 * for the front face of the NOIR flacon.
 */
export function getEngravedLabelTextures(editionLabel = 'ORIGINAL') {
  const cacheKey = `label_${editionLabel}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const width = 1024;
  const height = 1024;

  // Color + Alpha map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d');

  // Bump map for physical engraving depth
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.clearRect(0, 0, width, height);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  // Subtle architectural frame
  const drawFrame = (c, strokeStyle, lineWidth) => {
    c.strokeStyle = strokeStyle;
    c.lineWidth = lineWidth;
    c.strokeRect(180, 170, width - 360, height - 340);
    c.lineWidth = lineWidth * 0.5;
    c.strokeRect(198, 188, width - 396, height - 376);
  };

  const goldGrad = ctx.createLinearGradient(220, 200, 800, 820);
  goldGrad.addColorStop(0, '#fff7dc');
  goldGrad.addColorStop(0.45, '#f0d584');
  goldGrad.addColorStop(1, '#cfa43a');

  drawFrame(ctx, goldGrad, 4);
  drawFrame(bCtx, '#ffffff', 5);

  // Top crest diamond
  const drawDiamond = (c, fill) => {
    c.save();
    c.translate(width / 2, 260);
    c.rotate(Math.PI / 4);
    c.fillStyle = fill;
    c.fillRect(-10, -10, 20, 20);
    c.restore();
  };
  drawDiamond(ctx, goldGrad);
  drawDiamond(bCtx, '#ffffff');

  // Brand title: NOIR
  const drawText = (c, fill, isBump = false) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = fill;

    c.font = '600 132px "Cinzel", Georgia, serif';
    c.fillText('NOIR', width / 2, 435);

    // Subtle hairline divider
    c.fillRect(width / 2 - 110, 525, 220, isBump ? 3 : 2);

    // Edition name
    c.font = '400 34px "Plus Jakarta Sans", sans-serif';
    const spacedEdition = editionLabel.split('').join(' ');
    c.fillText(spacedEdition, width / 2, 585);

    // Subtitle
    c.font = '400 22px "Plus Jakarta Sans", sans-serif';
    c.globalAlpha = isBump ? 0.9 : 0.85;
    c.fillText('E X T R A I T   D E   P A R F U M', width / 2, 700);
    c.globalAlpha = 1;

    // Volume mark
    c.font = '300 20px "Cormorant Garamond", Georgia, serif';
    c.fillText('100 ML · 3.4 FL. OZ.', width / 2, 765);
  };

  drawText(ctx, goldGrad, false);
  drawText(bCtx, '#ffffff', true);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const result = { map, bumpMap };
  textureCache.set(cacheKey, result);
  return result;
}

/**
 * Generates a fine horizontal brushed metallic texture for champagne-gold cap & collar.
 */
export function getBrushedGoldTexture() {
  if (textureCache.has('brushed_gold')) {
    return textureCache.get('brushed_gold');
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const v = 120 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  textureCache.set('brushed_gold', tex);
  return tex;
}

/**
 * Generates subtle glass micro-imperfections roughness map so specular highlights
 * feel organic and physical rather than sterile CG.
 */
export function getGlassImperfectionTexture() {
  if (textureCache.has('glass_imperfection')) {
    return textureCache.get('glass_imperfection');
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 18 + Math.random() * 48;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const alpha = 0.04 + Math.random() * 0.08;
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set('glass_imperfection', tex);
  return tex;
}

/**
 * Generates a rich dark agarwood/ebony texture for NOIR OUD's environment.
 */
export function getDarkWoodTexture() {
  if (textureCache.has('dark_wood')) {
    return textureCache.get('dark_wood');
  }

  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#180c06';
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 180; i++) {
    const y = (i / 180) * height;
    const thickness = 1 + Math.random() * 4;
    const shade = 14 + Math.floor(Math.random() * 24);
    ctx.strokeStyle = `rgba(${shade + 18}, ${shade}, ${Math.max(4, shade - 8)}, 0.45)`;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 32) {
      const wave = Math.sin(x * 0.015 + i * 0.3) * 6;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  textureCache.set('dark_wood', tex);
  return tex;
}
