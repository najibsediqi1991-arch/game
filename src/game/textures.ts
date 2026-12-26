import * as THREE from 'three';

export interface TextureLibrary {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormalMap: THREE.CanvasTexture;
  highwayMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  garageFloorMap: THREE.CanvasTexture;
  garageFloorRoughness: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  waterSprayMap: THREE.CanvasTexture;
  skidMarkMap: THREE.CanvasTexture;
  headlightConeMap: THREE.CanvasTexture;
  neonGlowMap: THREE.CanvasTexture;
  lightPoolMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carFlakeNormalMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireNormalMap: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  skyMaps: Record<'night_neon' | 'night_rain' | 'sunset' | 'daylight', THREE.CanvasTexture>;
  buildingFacades: { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture }[];
  buildingNormalMap: THREE.CanvasTexture;
  storefrontMap: THREE.CanvasTexture;
  storefrontEmissive: THREE.CanvasTexture;
  crosswalkMap: THREE.CanvasTexture;
  gasSignMap: THREE.CanvasTexture;
  billboardMaps: THREE.CanvasTexture[];
  startBannerMap: THREE.CanvasTexture;
  glassCrackMap: THREE.CanvasTexture;
  damageScratchMap: THREE.CanvasTexture;
  runwayMap: THREE.CanvasTexture;
  circuitCurbMap: THREE.CanvasTexture;
  desertSandMap: THREE.CanvasTexture;
  grassTerrainMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  industrialConcreteMap: THREE.CanvasTexture;
  leafCanopyMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  grassBladeMap: THREE.CanvasTexture;
  gravelMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a true tangent-space RGB normal map.
 * Used for asphalt aggregate, tire tread grooves, and recessed skyscraper mullions.
 */
function heightToNormalCanvas(src: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d')!;
  const srcData = sCtx.getImageData(0, 0, w, h).data;
  const [nCanvas, nCtx] = makeCanvas(w, h);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return nCanvas;
}

export function createTextureLibrary(maxAniso: number): TextureLibrary {
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // 1. HD 1024px Asphalt City Road (albedo + roughness + bump)
  const [aCanvas, aCtx] = makeCanvas(1024, 1024);
  aCtx.fillStyle = '#1f232b';
  aCtx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const shade = 24 + Math.floor(Math.random() * 28);
    aCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Realistic longitudinal tire polishing tracks
  const trackGradL = aCtx.createLinearGradient(170, 0, 310, 0);
  trackGradL.addColorStop(0, 'rgba(6,8,12,0)');
  trackGradL.addColorStop(0.5, 'rgba(6,8,12,0.38)');
  trackGradL.addColorStop(1, 'rgba(6,8,12,0)');
  aCtx.fillStyle = trackGradL;
  aCtx.fillRect(170, 0, 140, 1024);
  const trackGradR = aCtx.createLinearGradient(714, 0, 854, 0);
  trackGradR.addColorStop(0, 'rgba(6,8,12,0)');
  trackGradR.addColorStop(0.5, 'rgba(6,8,12,0.38)');
  trackGradR.addColorStop(1, 'rgba(6,8,12,0)');
  aCtx.fillStyle = trackGradR;
  aCtx.fillRect(714, 0, 140, 1024);
  // Subtle dark tar crack seams
  aCtx.strokeStyle = 'rgba(8,9,12,0.58)';
  aCtx.lineWidth = 2;
  for (let s = 0; s < 5; s++) {
    let sy = Math.random() * 1024;
    aCtx.beginPath();
    aCtx.moveTo(0, sy);
    for (let sx = 64; sx <= 1024; sx += 64) {
      sy += (Math.random() - 0.5) * 28;
      aCtx.lineTo(sx, sy);
    }
    aCtx.stroke();
  }
  // Weathered darker asphalt repair patches (subtle real-street variation)
  for (let p = 0; p < 3; p++) {
    const px = 90 + Math.random() * 720;
    const py = Math.random() * 880;
    const pw = 64 + Math.random() * 110;
    const ph = 42 + Math.random() * 90;
    aCtx.fillStyle = 'rgba(18,21,26,0.34)';
    aCtx.fillRect(px, py, pw, ph);
    aCtx.strokeStyle = 'rgba(8,9,11,0.55)';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(px, py, pw, ph);
  }
  // Cast-iron curb-side storm drain grates tucked right next to outer shoulders
  for (const dy of [190, 710]) {
    for (const dx of [38, 954]) {
      aCtx.fillStyle = '#12151b';
      aCtx.fillRect(dx, dy, 32, 64);
      aCtx.fillStyle = '#363d48';
      aCtx.fillRect(dx + 2, dy + 2, 28, 60);
      aCtx.fillStyle = '#0c0e12';
      for (let slot = 8; slot < 58; slot += 8) {
        aCtx.fillRect(dx + 5, dy + slot, 22, 4);
      }
    }
  }
  // Outer crisp white shoulder lines
  aCtx.fillStyle = 'rgba(224, 230, 240, 0.78)';
  aCtx.fillRect(30, 0, 12, 1024);
  aCtx.fillRect(982, 0, 12, 1024);
  // Subtle concrete curb bevel edges (replacing loud bright orange curb stripe)
  aCtx.fillStyle = 'rgba(105, 112, 124, 0.58)';
  aCtx.fillRect(0, 0, 14, 1024);
  aCtx.fillRect(1010, 0, 14, 1024);
  // Double amber center line (realistic slightly worn reflectivity)
  aCtx.fillStyle = 'rgba(224, 154, 42, 0.85)';
  aCtx.fillRect(496, 0, 10, 1024);
  aCtx.fillRect(518, 0, 10, 1024);
  // Crisp dashed lane separators
  aCtx.fillStyle = 'rgba(225, 232, 242, 0.66)';
  for (let y = 0; y < 1024; y += 128) {
    aCtx.fillRect(252, y + 16, 10, 68);
    aCtx.fillRect(762, y + 16, 10, 68);
  }
  const asphaltMap = track(configureTex(aCanvas, true, maxAniso, 1, 1));

  // HD Asphalt roughness (sharp mirror puddles appear black = crisp wet sky/neon reflections)
  const [rCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 512, 512);
  // Tire-polished wheel tracks are subtly smoother than coarse aggregate
  for (const tx of [128, 384]) {
    const tg = rCtx.createLinearGradient(tx - 46, 0, tx + 46, 0);
    tg.addColorStop(0, 'rgba(200,200,200,0)');
    tg.addColorStop(0.5, 'rgba(85,85,85,0.52)');
    tg.addColorStop(1, 'rgba(200,200,200,0)');
    rCtx.fillStyle = tg;
    rCtx.fillRect(tx - 46, 0, 92, 512);
  }
  for (let i = 0; i < 110; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const pr = 18 + Math.random() * 68;
    const g = rCtx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, 'rgba(8,8,8,0.88)');
    g.addColorStop(0.55, 'rgba(28,28,28,0.52)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.arc(px, py, pr, 0, Math.PI * 2);
    rCtx.fill();
  }
  const asphaltRoughness = track(configureTex(rCanvas, false, maxAniso, 1, 1));

  // HD Asphalt bump + true tangent-space normal map (aggregate + cracks + grooves)
  const [bCanvas, bCtx] = makeCanvas(512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 36000; i++) {
    const v = 56 + Math.floor(Math.random() * 144);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Subtle recessed cracks so headlights glint across asphalt breaks
  bCtx.strokeStyle = 'rgb(18,18,18)';
  bCtx.lineWidth = 2.2;
  for (let s = 0; s < 6; s++) {
    let sy = Math.random() * 512;
    bCtx.beginPath();
    bCtx.moveTo(0, sy);
    for (let sx = 32; sx <= 512; sx += 32) {
      sy += (Math.random() - 0.5) * 20;
      bCtx.lineTo(sx, sy);
    }
    bCtx.stroke();
  }
  // Subtle longitudinal tire wear depression
  bCtx.fillStyle = 'rgba(40,40,40,0.28)';
  bCtx.fillRect(102, 0, 52, 512);
  bCtx.fillRect(358, 0, 52, 512);
  const asphaltBump = track(configureTex(bCanvas, false, maxAniso, 1, 1));
  const asphaltNormalMap = track(configureTex(heightToNormalCanvas(bCanvas, 2.35), false, maxAniso, 1, 1));

  // 2. HD 1024px Highway multi-lane texture
  const [hCanvas, hCtx] = makeCanvas(1024, 1024);
  hCtx.fillStyle = '#181c24';
  hCtx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 36000; i++) {
    const shade = 20 + Math.floor(Math.random() * 24);
    hCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    hCtx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  hCtx.fillStyle = 'rgba(255, 107, 26, 0.92)';
  hCtx.fillRect(20, 0, 14, 1024);
  hCtx.fillRect(990, 0, 14, 1024);
  // Subtle cat-eye reflectors along lane dashes
  for (let lane = 1; lane < 4; lane++) {
    const lx = lane * 256;
    for (let y = 0; y < 1024; y += 128) {
      hCtx.fillStyle = 'rgba(248, 250, 255, 0.8)';
      hCtx.fillRect(lx - 5, y + 14, 10, 68);
      hCtx.fillStyle = '#ffb366';
      hCtx.fillRect(lx - 4, y + 96, 8, 8);
    }
  }
  const highwayMap = track(configureTex(hCanvas, true, maxAniso, 1, 1));

  // 3. Sidewalk concrete tiles
  const [sCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#2d3139';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.strokeStyle = 'rgba(0,0,0,0.35)';
  sCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    sCtx.beginPath();
    sCtx.moveTo(i, 0);
    sCtx.lineTo(i, 256);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(0, i);
    sCtx.lineTo(256, i);
    sCtx.stroke();
  }
  for (let i = 0; i < 3000; i++) {
    const v = 38 + Math.floor(Math.random() * 24);
    sCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sidewalkMap = track(configureTex(sCanvas, true, maxAniso, 6, 6));

  // 4. Garage Showcase Polished Floor
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#12151c';
  gCtx.fillRect(0, 0, 512, 512);
  gCtx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  gCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  for (let i = 0; i < 5000; i++) {
    const v = 16 + Math.floor(Math.random() * 14);
    gCtx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.5)`;
    gCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const garageFloorMap = track(configureTex(gCanvas, true, maxAniso, 5, 5));

  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#404040';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 30; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const pr = 14 + Math.random() * 44;
    const grad = grCtx.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(0, 'rgba(15,15,15,0.65)');
    grad.addColorStop(1, 'rgba(90,90,90,0)');
    grCtx.fillStyle = grad;
    grCtx.beginPath();
    grCtx.arc(px, py, pr, 0, Math.PI * 2);
    grCtx.fill();
  }
  const garageFloorRoughness = track(configureTex(grCanvas, false, maxAniso, 5, 5));

  // 5. Contact shadow soft radial quad
  const [csCanvas, csCtx] = makeCanvas(256, 256);
  const csGrad = csCtx.createRadialGradient(128, 128, 18, 128, 128, 122);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.88)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.52)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(configureTex(csCanvas, true, maxAniso, 1, 1, false));

  // 6. Smoke puff sprite
  const [smCanvas, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  smGrad.addColorStop(0, 'rgba(235, 240, 246, 0.85)');
  smGrad.addColorStop(0.45, 'rgba(185, 194, 206, 0.42)');
  smGrad.addColorStop(1, 'rgba(140, 150, 165, 0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const smokeSprite = track(configureTex(smCanvas, true, maxAniso, 1, 1, false));

  // 7. Spark sprite
  const [spCanvas, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255, 250, 220, 1)');
  spGrad.addColorStop(0.4, 'rgba(255, 130, 35, 0.9)');
  spGrad.addColorStop(1, 'rgba(255, 70, 0, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = track(configureTex(spCanvas, true, maxAniso, 1, 1, false));

  // 8. Neon underglow soft rectangle
  const [ngCanvas, ngCtx] = makeCanvas(256, 256);
  ngCtx.clearRect(0, 0, 256, 256);
  const ngGrad = ngCtx.createRadialGradient(128, 128, 14, 128, 128, 120);
  ngGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  ngGrad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  ngGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ngCtx.fillStyle = ngGrad;
  ngCtx.fillRect(0, 0, 256, 256);
  const neonGlowMap = track(configureTex(ngCanvas, true, maxAniso, 1, 1, false));

  // 8b. Street light additive pool glow
  const [lpCanvas, lpCtx] = makeCanvas(256, 256);
  const lpGrad = lpCtx.createRadialGradient(128, 128, 6, 128, 128, 126);
  lpGrad.addColorStop(0, 'rgba(255, 224, 175, 0.58)');
  lpGrad.addColorStop(0.42, 'rgba(255, 195, 125, 0.22)');
  lpGrad.addColorStop(1, 'rgba(255, 165, 80, 0)');
  lpCtx.fillStyle = lpGrad;
  lpCtx.fillRect(0, 0, 256, 256);
  const lightPoolMap = track(configureTex(lpCanvas, true, maxAniso, 1, 1, false));

  // 8c. Procedural diagonal carbon-fiber weave texture
  const [cfCanvas, cfCtx] = makeCanvas(128, 128);
  cfCtx.fillStyle = '#0f1217';
  cfCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      const g = cfCtx.createLinearGradient(x, y, x + 8, y + 8);
      if (even) {
        g.addColorStop(0, '#2a303a');
        g.addColorStop(0.5, '#191d24');
        g.addColorStop(1, '#0c0f14');
      } else {
        g.addColorStop(0, '#181c22');
        g.addColorStop(0.5, '#313844');
        g.addColorStop(1, '#12151a');
      }
      cfCtx.fillStyle = g;
      cfCtx.fillRect(x, y, 8, 8);
    }
  }
  const carbonMap = track(configureTex(cfCanvas, true, maxAniso, 6, 6));

  // 8c-2. Automotive Metallic Paint Micro-Flake Normal Map (close-up sparkle under sun/neon!)
  const [flCanvas, flCtx] = makeCanvas(256, 256);
  flCtx.fillStyle = 'rgb(128,128,255)';
  flCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const nx = 112 + Math.floor(Math.random() * 32);
    const ny = 112 + Math.floor(Math.random() * 32);
    flCtx.fillStyle = `rgb(${nx},${ny},252)`;
    flCtx.fillRect(x, y, 1, 1);
  }
  const carFlakeNormalMap = track(configureTex(flCanvas, false, maxAniso, 14, 14));

  // 8c-3. Tire Tread Albedo + Tangent-Space Normal Map (realistic radial performance grooves)
  const [ttCanvas, ttCtx] = makeCanvas(256, 256);
  const [thCanvas, thCtx] = makeCanvas(256, 256);
  ttCtx.fillStyle = '#181a1f';
  ttCtx.fillRect(0, 0, 256, 256);
  thCtx.fillStyle = '#c8c8c8';
  thCtx.fillRect(0, 0, 256, 256);
  // Circumferential rain channels
  for (const gx of [60, 128, 196]) {
    ttCtx.fillStyle = '#0b0c10';
    ttCtx.fillRect(gx - 8, 0, 16, 256);
    thCtx.fillStyle = '#202020';
    thCtx.fillRect(gx - 8, 0, 16, 256);
  }
  // Angled shoulder sipes
  ttCtx.strokeStyle = '#0a0b0f';
  ttCtx.lineWidth = 6;
  thCtx.strokeStyle = '#262626';
  thCtx.lineWidth = 6;
  for (let y = 0; y < 256; y += 24) {
    ttCtx.beginPath();
    ttCtx.moveTo(0, y);
    ttCtx.lineTo(52, y + 12);
    ttCtx.moveTo(256, y);
    ttCtx.lineTo(204, y + 12);
    ttCtx.stroke();
    thCtx.beginPath();
    thCtx.moveTo(0, y);
    thCtx.lineTo(52, y + 12);
    thCtx.moveTo(256, y);
    thCtx.lineTo(204, y + 12);
    thCtx.stroke();
  }
  const tireTreadMap = track(configureTex(ttCanvas, true, maxAniso, 1, 5));
  const tireNormalMap = track(configureTex(heightToNormalCanvas(thCanvas, 2.8), false, maxAniso, 1, 5));

  // 8c-4. Cross-drilled Brushed Steel Brake Rotor Map
  const [brCanvas, brCtx] = makeCanvas(256, 256);
  const brGrad = brCtx.createRadialGradient(128, 128, 28, 128, 128, 124);
  brGrad.addColorStop(0, '#1f2329');
  brGrad.addColorStop(0.36, '#303640');
  brGrad.addColorStop(0.4, '#8f98a6');
  brGrad.addColorStop(0.75, '#b6beca');
  brGrad.addColorStop(0.95, '#6a7280');
  brGrad.addColorStop(1, '#262b33');
  brCtx.fillStyle = brGrad;
  brCtx.fillRect(0, 0, 256, 256);
  // Subtle concentric turning marks
  brCtx.strokeStyle = 'rgba(40,46,56,0.28)';
  brCtx.lineWidth = 1.5;
  for (let rr = 56; rr < 118; rr += 6) {
    brCtx.beginPath();
    brCtx.arc(128, 128, rr, 0, Math.PI * 2);
    brCtx.stroke();
  }
  // Cross-drilled ventilation holes
  brCtx.fillStyle = '#12151a';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let h = 0; h < 3; h++) {
      const hr = 68 + h * 18;
      const ha = a + h * 0.11;
      brCtx.beginPath();
      brCtx.arc(128 + Math.cos(ha) * hr, 128 + Math.sin(ha) * hr, 3.6, 0, Math.PI * 2);
      brCtx.fill();
    }
  }
  const brakeRotorMap = track(configureTex(brCanvas, true, maxAniso, 1, 1, false));

  // 8c-5. Misty wet-road tire water spray plume
  const [wsCanvas, wsCtx] = makeCanvas(128, 128);
  const wsGrad = wsCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  wsGrad.addColorStop(0, 'rgba(218, 238, 255, 0.72)');
  wsGrad.addColorStop(0.45, 'rgba(165, 206, 240, 0.34)');
  wsGrad.addColorStop(1, 'rgba(120, 170, 215, 0)');
  wsCtx.fillStyle = wsGrad;
  wsCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    const rx = 28 + Math.random() * 72;
    const ry = 28 + Math.random() * 72;
    wsCtx.fillStyle = `rgba(240,248,255,${0.25 + Math.random() * 0.4})`;
    wsCtx.beginPath();
    wsCtx.arc(rx, ry, 1.5 + Math.random() * 2.2, 0, Math.PI * 2);
    wsCtx.fill();
  }
  const waterSprayMap = track(configureTex(wsCanvas, true, maxAniso, 1, 1, false));

  // 8c-6. Tire Skid Mark smear decal (dual dark rubber tracks)
  const [skCanvas, skCtx] = makeCanvas(128, 128);
  skCtx.clearRect(0, 0, 128, 128);
  const skL = skCtx.createLinearGradient(0, 0, 0, 128);
  skL.addColorStop(0, 'rgba(6,7,9,0)');
  skL.addColorStop(0.18, 'rgba(6,7,9,0.72)');
  skL.addColorStop(0.82, 'rgba(6,7,9,0.72)');
  skL.addColorStop(1, 'rgba(6,7,9,0)');
  skCtx.fillStyle = skL;
  skCtx.fillRect(10, 0, 26, 128);
  skCtx.fillRect(92, 0, 26, 128);
  const skidMarkMap = track(configureTex(skCanvas, true, maxAniso, 1, 1, false));

  // 8c-7. Feathered Volumetric Headlight Cone gradient
  const [hcCanvas, hcCtx] = makeCanvas(128, 256);
  const hcGrad = hcCtx.createLinearGradient(0, 0, 0, 256);
  hcGrad.addColorStop(0, 'rgba(245, 250, 255, 0.55)');
  hcGrad.addColorStop(0.35, 'rgba(218, 238, 255, 0.22)');
  hcGrad.addColorStop(0.85, 'rgba(180, 215, 255, 0.04)');
  hcGrad.addColorStop(1, 'rgba(180, 215, 255, 0)');
  hcCtx.fillStyle = hcGrad;
  hcCtx.fillRect(0, 0, 128, 256);
  const headlightConeMap = track(configureTex(hcCanvas, true, maxAniso, 1, 1, false));

  // The cloned road textures share their source canvas with the library.
  // Blend photographed aggregate beneath the existing lane markings.
  const roadPhoto=(name:string,targets:THREE.CanvasTexture[],opacity:number)=>{
    const image=new Image();
    image.onload=()=>{
      for(const t of targets){
        const c=t.image as HTMLCanvasElement;
        const ctx=c.getContext('2d')!;
        ctx.save();ctx.globalAlpha=opacity;
        for(let i=0;i<3;i++)for(let j=0;j<3;j++)ctx.drawImage(image,i*c.width/3,j*c.height/3,c.width/3+1,c.height/3+1);
        ctx.restore();t.needsUpdate=true;
      }
    };
    image.src='/media/'+name+'.jpg';
  };
  roadPhoto('diff',[asphaltMap,highwayMap],.49);
  roadPhoto('nor_gl',[asphaltNormalMap],.94);
  roadPhoto('rough',[asphaltRoughness],.58);

  // 8d. HD Sky Dome gradient maps (with stars, horizon scattering glow, sun/moon disc & layered clouds)
  const makeSky = (
    stops: [number, string][],
    stars: boolean,
    clouds: string | null,
    horizonGlow: string | null,
  ) => {
    const [sc, sctx] = makeCanvas(1024, 512);
    const grad = sctx.createLinearGradient(0, 0, 0, 512);
    for (const [stop, color] of stops) grad.addColorStop(stop, color);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 1024, 512);
    if (horizonGlow) {
      const hg = sctx.createRadialGradient(512, 260, 20, 512, 260, 460);
      hg.addColorStop(0, horizonGlow);
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = hg;
      sctx.fillRect(0, 0, 1024, 512);
    }
    if (stars) {
      for (let i = 0; i < 650; i++) {
        const sx = Math.random() * 1024;
        const sy = Math.random() * 235;
        const sr = Math.random() < 0.88 ? 1 : 1.8;
        sctx.fillStyle = `rgba(225,240,255,${0.3 + Math.random() * 0.7})`;
        sctx.fillRect(sx, sy, sr, sr);
      }
    }
    if (clouds) {
      for (let i = 0; i < 42; i++) {
        const cx = Math.random() * 1024;
        const cy = 110 + Math.random() * 135;
        const rw = 55 + Math.random() * 115;
        const rh = 14 + Math.random() * 22;
        const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
        cg.addColorStop(0, clouds);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        sctx.save();
        sctx.translate(cx, cy);
        sctx.scale(1, rh / rw);
        sctx.fillStyle = cg;
        sctx.beginPath();
        sctx.arc(0, 0, rw, 0, Math.PI * 2);
        sctx.fill();
        sctx.restore();
      }
    }
    return track(configureTex(sc, true, maxAniso, 1, 1, false));
  };

  const skyMaps = {
    night_neon: makeSky(
      [
        [0, '#040710'],
        [0.42, '#0a1328'],
        [0.54, '#182442'],
        [0.62, '#090d16'],
        [1, '#04060b'],
      ],
      true,
      null,
      'rgba(255, 107, 26, 0.22)',
    ),
    night_rain: makeSky(
      [
        [0, '#03060c'],
        [0.45, '#091220'],
        [0.56, '#132036'],
        [0.65, '#070b12'],
        [1, '#04060a'],
      ],
      false,
      'rgba(45, 70, 108, 0.25)',
      'rgba(56, 189, 248, 0.16)',
    ),
    sunset: makeSky(
      [
        [0, '#18142e'],
        [0.3, '#4c2647'],
        [0.46, '#c4523b'],
        [0.53, '#ff9c4e'],
        [0.62, '#281822'],
        [1, '#0e0a12'],
      ],
      false,
      'rgba(255, 168, 108, 0.34)',
      'rgba(255, 148, 66, 0.45)',
    ),
    daylight: makeSky(
      [
        [0, '#1e5ba8'],
        [0.38, '#5ea4e4'],
        [0.52, '#c8e4fb'],
        [0.62, '#86a9c6'],
        [1, '#4c6173'],
      ],
      false,
      'rgba(255, 255, 255, 0.42)',
      'rgba(255, 246, 224, 0.35)',
    ),
  };

  // 9. HD Skyscraper Facades (512x1024 crisp glass curtain walls + interiors)
  const buildingFacades: { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture }[] = [];
  const [bnHeightCanvas, bnHeightCtx] = makeCanvas(512, 512);
  bnHeightCtx.fillStyle = '#f0f0f0';
  bnHeightCtx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 8; c++) {
      // Recessed glass window panes relative to proud steel mullions
      bnHeightCtx.fillStyle = '#484848';
      bnHeightCtx.fillRect(c * 64 + 6, r * 32 + 6, 52, 22);
    }
  }
  const buildingNormalMap = track(configureTex(heightToNormalCanvas(bnHeightCanvas, 2.2), false, maxAniso, 1, 2));

  const paletteSets = [
    // Modern dark steel & glass curtain wall
    { wall: '#171c26', mullion: '#0c1017', lit: ['#ffd89e', '#b8dcff', '#ffc285', '#e8f1ff'], cols: 8, rows: 22, masonry: false },
    // Cool silver-blue corporate tower
    { wall: '#202938', mullion: '#111824', lit: ['#cde7ff', '#fff0d4', '#eef5ff', '#9be0ff'], cols: 10, rows: 22, masonry: false },
    // Warm sandstone / limestone neoclassical block
    { wall: '#786e60', mullion: '#544b40', lit: ['#ffe3ad', '#ffd28c', '#fff2d8', '#ffd9a3'], cols: 6, rows: 14, masonry: true },
    // Brushed champagne-aluminum contemporary office
    { wall: '#555452', mullion: '#343536', lit: ['#fff0d2', '#d7e8fa', '#ffe0ad', '#f0f5fa'], cols: 8, rows: 20, masonry: false },
    // Red-brick residential townhouse block
    { wall: '#5e3830', mullion: '#3d241f', lit: ['#ffe3a8', '#ffd086', '#fff2d4', '#ffce8a'], cols: 6, rows: 12, masonry: true },
  ];
  for (let p = 0; p < paletteSets.length; p++) {
    const pal = paletteSets[p];
    const [fCanvas, fCtx] = makeCanvas(512, 1024);
    const [eCanvas, eCtx] = makeCanvas(512, 1024);
    fCtx.fillStyle = pal.wall;
    fCtx.fillRect(0, 0, 512, 1024);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 1024);

    if (pal.masonry) {
      // Subtle stone / brick grain noise for natural architectural character
      for (let i = 0; i < 9500; i++) {
        const bx = Math.random() * 512;
        const by = Math.random() * 1024;
        const delta = Math.random() > 0.5 ? 12 : -12;
        fCtx.fillStyle = delta > 0 ? 'rgba(255,245,230,0.06)' : 'rgba(20,16,12,0.09)';
        fCtx.fillRect(bx, by, 6 + Math.random() * 8, 3 + Math.random() * 3);
      }
    }

    const cols = pal.cols;
    const rows = pal.rows;
    const cw = 512 / cols;
    const ch = 1024 / rows;

    for (let r = 0; r < rows; r++) {
      fCtx.fillStyle = pal.mullion;
      fCtx.fillRect(0, r * ch, 512, 10);
      fCtx.fillStyle = 'rgba(255,255,255,0.055)';
      fCtx.fillRect(0, r * ch + 10, 512, 2);
      for (let c = 0; c < cols; c++) {
        const wx = c * cw + 6;
        const wy = r * ch + 13;
        const ww = cw - 12;
        const wh = ch - 18;
        const wg = fCtx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#364a68');
        wg.addColorStop(0.55, '#1d2738');
        wg.addColorStop(1, '#101622');
        fCtx.fillStyle = wg;
        fCtx.fillRect(wx, wy, ww, wh);
        const litRoll = Math.random();
        if (litRoll > 0.42) {
          const col = pal.lit[Math.floor(Math.random() * pal.lit.length)];
          const alpha = 0.42 + Math.random() * 0.58;
          fCtx.fillStyle = col;
          fCtx.globalAlpha = alpha * 0.62;
          fCtx.fillRect(wx, wy, ww, wh);
          fCtx.globalAlpha = alpha * 0.34;
          fCtx.fillStyle = '#ffffff';
          fCtx.fillRect(wx, wy, ww, wh * 0.25);
          fCtx.globalAlpha = 1;

          eCtx.fillStyle = col;
          eCtx.globalAlpha = alpha;
          eCtx.fillRect(wx, wy, ww, wh);
          eCtx.fillStyle = '#000000';
          eCtx.globalAlpha = 0.22;
          eCtx.fillRect(wx, wy + wh * 0.65, ww, wh * 0.35);
          eCtx.globalAlpha = 1;
        }
      }
    }
    // Subtle architectural parapet glow strip only on glass towers
    if (!pal.masonry) {
      eCtx.fillStyle = p === 1 ? '#bcdfff' : p === 3 ? '#ffe8c2' : '#ffd59a';
      eCtx.fillRect(0, 0, 512, 10);
    }

    buildingFacades.push({
      map: track(configureTex(fCanvas, true, maxAniso, 1, 1)),
      emissive: track(configureTex(eCanvas, true, maxAniso, 1, 1)),
    });
  }

  // 9b. Illuminated Street-Level Storefront Podium Texture (modern retail/cafe/garage fronts)
  const [sfCanvas, sfCtx] = makeCanvas(512, 128);
  const [sfeCanvas, sfeCtx] = makeCanvas(512, 128);
  sfCtx.fillStyle = '#12151c';
  sfCtx.fillRect(0, 0, 512, 128);
  sfeCtx.fillStyle = '#000000';
  sfeCtx.fillRect(0, 0, 512, 128);
  const shopColors = ['#ff8542', '#38bdf8', '#fde68a', '#f472b6'];
  for (let i = 0; i < 4; i++) {
    const sx = i * 128 + 10;
    const sw = 108;
    const sg = sfCtx.createLinearGradient(sx, 36, sx, 122);
    sg.addColorStop(0, '#fff3dc');
    sg.addColorStop(0.65, '#c4d8ed');
    sg.addColorStop(1, '#2d3748');
    sfCtx.fillStyle = sg;
    sfCtx.fillRect(sx, 36, sw, 82);
    // Glowing shop neon fascia band
    sfCtx.fillStyle = shopColors[i];
    sfCtx.fillRect(sx - 4, 14, sw + 8, 12);
    sfeCtx.fillStyle = shopColors[i];
    sfeCtx.fillRect(sx - 4, 14, sw + 8, 12);
    sfeCtx.fillStyle = i % 2 === 0 ? '#ffd8a8' : '#bce6ff';
    sfeCtx.globalAlpha = 0.72;
    sfeCtx.fillRect(sx, 38, sw, 78);
    sfeCtx.globalAlpha = 1;
    // Vertical glass divider
    sfCtx.fillStyle = '#151922';
    sfCtx.fillRect(sx + sw / 2 - 2, 36, 4, 82);
    sfeCtx.fillStyle = '#000000';
    sfeCtx.fillRect(sx + sw / 2 - 2, 36, 4, 82);
  }
  const storefrontMap = track(configureTex(sfCanvas, true, maxAniso, 1, 1));
  const storefrontEmissive = track(configureTex(sfeCanvas, true, maxAniso, 1, 1));

  // 9c. Crisp Pedestrian Crosswalk Zebra Stripes
  const [cwCanvas, cwCtx] = makeCanvas(256, 128);
  cwCtx.clearRect(0, 0, 256, 128);
  cwCtx.fillStyle = 'rgba(242, 246, 252, 0.86)';
  for (let x = 14; x < 244; x += 34) {
    cwCtx.fillRect(x, 10, 18, 108);
  }
  const crosswalkMap = track(configureTex(cwCanvas, true, maxAniso, 1, 1, false));

  // 10. Gas station canopy neon sign
  const [gsCanvas, gsCtx] = makeCanvas(512, 128);
  gsCtx.fillStyle = '#0e1116';
  gsCtx.fillRect(0, 0, 512, 128);
  gsCtx.fillStyle = '#ff6b1a';
  gsCtx.fillRect(0, 96, 512, 18);
  gsCtx.fillStyle = '#f8fafc';
  gsCtx.font = '800 54px "Oxanium", sans-serif';
  gsCtx.textAlign = 'center';
  gsCtx.textBaseline = 'middle';
  gsCtx.fillText('APEX FUEL', 256, 52);
  const gasSignMap = track(configureTex(gsCanvas, true, maxAniso, 1, 1, false));

  // 11. City Billboards
  const billboardTexts = [
    { top: 'STREET RACING X', sub: 'DOWNTOWN CIRCUIT', accent: '#ff6b1a' },
    { top: 'TURBO LAB', sub: 'NIGHT TUNING SERIES', accent: '#06b6d4' },
    { top: 'HARBOR RUN', sub: 'HIGHWAY EXPRESS', accent: '#f59e0b' },
  ];
  const billboardMaps = billboardTexts.map((bb) => {
    const [bc, bctx] = makeCanvas(512, 256);
    const grad = bctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#0a0d13');
    grad.addColorStop(1, '#1a2130');
    bctx.fillStyle = grad;
    bctx.fillRect(0, 0, 512, 256);
    bctx.fillStyle = bb.accent;
    bctx.fillRect(0, 0, 512, 14);
    bctx.fillRect(0, 242, 512, 14);
    bctx.fillStyle = '#ffffff';
    bctx.font = '800 46px "Oxanium", sans-serif';
    bctx.textAlign = 'center';
    bctx.fillText(bb.top, 256, 120);
    bctx.fillStyle = bb.accent;
    bctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    bctx.fillText(bb.sub, 256, 174);
    return track(configureTex(bc, true, maxAniso, 1, 1, false));
  });

  // 12. Start/Finish banner
  const [stCanvas, stCtx] = makeCanvas(512, 128);
  stCtx.fillStyle = '#0b0d12';
  stCtx.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 32) {
    for (let y = 0; y < 32; y += 16) {
      stCtx.fillStyle = (x / 32 + y / 16) % 2 === 0 ? '#ffffff' : '#0b0d12';
      stCtx.fillRect(x, y, 32, 16);
      stCtx.fillRect(x, y + 96, 32, 16);
    }
  }
  stCtx.fillStyle = '#ff6b1a';
  stCtx.font = '800 42px "Oxanium", sans-serif';
  stCtx.textAlign = 'center';
  stCtx.textBaseline = 'middle';
  stCtx.fillText('STREET RACING X', 256, 64);
  const startBannerMap = track(configureTex(stCanvas, true, maxAniso, 1, 1, false));

  // 13. Spiderweb shattered glass crack texture (transparent alpha)
  const [gcCanvas, gcCtx] = makeCanvas(512, 512);
  gcCtx.clearRect(0, 0, 512, 512);
  const drawSpiderweb = (ox: number, oy: number, radius: number, rays: number) => {
    gcCtx.save();
    gcCtx.translate(ox, oy);
    gcCtx.strokeStyle = 'rgba(230, 245, 255, 0.92)';
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const len = radius * (0.55 + Math.random() * 0.55);
      gcCtx.lineWidth = i % 3 === 0 ? 2.4 : 1.3;
      gcCtx.beginPath();
      gcCtx.moveTo(0, 0);
      let px = 0;
      let py = 0;
      for (let s = 1; s <= 4; s++) {
        const d = (len * s) / 4;
        const j = (Math.random() - 0.5) * 18;
        px = Math.cos(a) * d - Math.sin(a) * j;
        py = Math.sin(a) * d + Math.cos(a) * j;
        gcCtx.lineTo(px, py);
      }
      gcCtx.stroke();
    }
    for (let ring = 1; ring <= 4; ring++) {
      const rr = (radius * ring) / 4.4;
      gcCtx.lineWidth = 1.1;
      gcCtx.strokeStyle = `rgba(215, 238, 255, ${0.85 - ring * 0.14})`;
      gcCtx.beginPath();
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const rj = rr * (0.86 + Math.random() * 0.28);
        const x = Math.cos(a) * rj;
        const y = Math.sin(a) * rj;
        if (i === 0) gcCtx.moveTo(x, y);
        else gcCtx.lineTo(x, y);
      }
      gcCtx.stroke();
    }
    const core = gcCtx.createRadialGradient(0, 0, 2, 0, 0, 28);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(1, 'rgba(200,230,255,0)');
    gcCtx.fillStyle = core;
    gcCtx.beginPath();
    gcCtx.arc(0, 0, 28, 0, Math.PI * 2);
    gcCtx.fill();
    gcCtx.restore();
  };
  drawSpiderweb(190, 240, 175, 16);
  drawSpiderweb(350, 200, 120, 12);
  const glassCrackMap = track(configureTex(gcCanvas, true, maxAniso, 1, 1, false));

  // 14. Vehicle paint scratches & metal scuff texture (transparent alpha)
  const [dsCanvas, dsCtx] = makeCanvas(512, 512);
  dsCtx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 65; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    const len = 35 + Math.random() * 145;
    const ang = (Math.random() - 0.5) * 0.45;
    dsCtx.strokeStyle =
      Math.random() > 0.35
        ? `rgba(210, 218, 228, ${0.42 + Math.random() * 0.45})`
        : `rgba(22, 24, 28, ${0.55 + Math.random() * 0.35})`;
    dsCtx.lineWidth = 1 + Math.random() * 2.4;
    dsCtx.beginPath();
    dsCtx.moveTo(sx, sy);
    dsCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    dsCtx.stroke();
  }
  const damageScratchMap = track(configureTex(dsCanvas, true, maxAniso, 2, 2));

  // 15. Airport Runway tarmac texture
  const [rwCanvas, rwCtx] = makeCanvas(512, 1024);
  rwCtx.fillStyle = '#20242c';
  rwCtx.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 22000; i++) {
    const v = 26 + Math.floor(Math.random() * 24);
    rwCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rwCtx.fillRect(Math.random() * 512, Math.random() * 1024, 2, 2);
  }
  // Rubber skid marks
  for (let i = 0; i < 16; i++) {
    rwCtx.fillStyle = 'rgba(10,12,15,0.28)';
    rwCtx.fillRect(180 + Math.random() * 150, Math.random() * 900, 6 + Math.random() * 8, 90 + Math.random() * 180);
  }
  // Side white stripes
  rwCtx.fillStyle = 'rgba(242,246,252,0.88)';
  rwCtx.fillRect(18, 0, 12, 1024);
  rwCtx.fillRect(482, 0, 12, 1024);
  // Dashed centerline
  for (let y = 24; y < 1024; y += 128) {
    rwCtx.fillRect(246, y, 20, 74);
  }
  // Piano keys threshold blocks
  for (let k = 0; k < 4; k++) {
    rwCtx.fillRect(58 + k * 34, 48, 18, 92);
    rwCtx.fillRect(326 + k * 34, 48, 18, 92);
  }
  const runwayMap = track(configureTex(rwCanvas, true, maxAniso, 1, 3));

  // 16. Race circuit red/white rumble curb
  const [ccCanvas, ccCtx] = makeCanvas(256, 256);
  for (let y = 0; y < 256; y += 64) {
    ccCtx.fillStyle = (y / 64) % 2 === 0 ? '#dc2626' : '#f1f5f9';
    ccCtx.fillRect(0, y, 256, 64);
  }
  const circuitCurbMap = track(configureTex(ccCanvas, true, maxAniso, 1, 14));

  // 17. Desert sand & ripples
  const [sdCanvas, sdCtx] = makeCanvas(512, 512);
  sdCtx.fillStyle = '#b98957';
  sdCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 14) {
    sdCtx.fillStyle = 'rgba(148, 98, 52, 0.24)';
    sdCtx.fillRect(0, y, 512, 5);
  }
  for (let i = 0; i < 16000; i++) {
    const r = 158 + Math.floor(Math.random() * 55);
    sdCtx.fillStyle = `rgb(${r},${Math.floor(r * 0.72)},${Math.floor(r * 0.44)})`;
    sdCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const desertSandMap = track(configureTex(sdCanvas, true, maxAniso, 10, 10));

  // 18. Alpine grass terrain
  const [gtCanvas, gtCtx] = makeCanvas(512, 512);
  gtCtx.fillStyle = '#2d472e';
  gtCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 20000; i++) {
    const g = 55 + Math.floor(Math.random() * 44);
    gtCtx.fillStyle = `rgb(${Math.floor(g * 0.58)},${g},${Math.floor(g * 0.52)})`;
    gtCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const grassTerrainMap = track(configureTex(gtCanvas, true, maxAniso, 12, 12));

  // 19. Stratified mountain / desert canyon rock
  const [rkCanvas, rkCtx] = makeCanvas(512, 512);
  rkCtx.fillStyle = '#4c4f56';
  rkCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 18) {
    const v = 56 + Math.floor(Math.random() * 38);
    rkCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rkCtx.fillRect(0, y, 512, 14);
  }
  for (let i = 0; i < 12000; i++) {
    const v = 42 + Math.floor(Math.random() * 56);
    rkCtx.fillStyle = `rgb(${v},${v},${v + 4})`;
    rkCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const rockMap = track(configureTex(rkCanvas, true, maxAniso, 3, 3));

  // 20. Industrial weathered concrete slab
  const [icCanvas, icCtx] = makeCanvas(512, 512);
  icCtx.fillStyle = '#383d44';
  icCtx.fillRect(0, 0, 512, 512);
  icCtx.strokeStyle = 'rgba(12,14,18,0.45)';
  icCtx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    icCtx.beginPath();
    icCtx.moveTo(i, 0);
    icCtx.lineTo(i, 512);
    icCtx.stroke();
    icCtx.beginPath();
    icCtx.moveTo(0, i);
    icCtx.lineTo(512, i);
    icCtx.stroke();
  }
  for (let i = 0; i < 12000; i++) {
    const v = 46 + Math.floor(Math.random() * 28);
    icCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    icCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const industrialConcreteMap = track(configureTex(icCanvas, true, maxAniso, 8, 8));

  // 21. Organic alpha-cutout leafy canopy cluster sprite for broadleaf trees
  const [lcCanvas, lcCtx] = makeCanvas(256, 256);
  lcCtx.clearRect(0, 0, 256, 256);
  const leafColors = ['#2e5332', '#3c6b3a', '#497d42', '#264629', '#5a8a44', '#6d9448'];
  for (let i = 0; i < 190; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.65) * 96;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const lw = 11 + Math.random() * 14;
    const lh = 7 + Math.random() * 9;
    lcCtx.save();
    lcCtx.translate(lx, ly);
    lcCtx.rotate(Math.random() * Math.PI);
    lcCtx.fillStyle = leafColors[Math.floor(Math.random() * leafColors.length)];
    lcCtx.beginPath();
    lcCtx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    lcCtx.fill();
    lcCtx.restore();
  }
  const leafCanopyMap = track(configureTex(lcCanvas, true, maxAniso, 1, 1, false));

  // 22. Rough vertical tree bark texture
  const [bkCanvas, bkCtx] = makeCanvas(128, 256);
  bkCtx.fillStyle = '#3b2e24';
  bkCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const bx = Math.random() * 128;
    const by = Math.random() * 256;
    const v = 30 + Math.floor(Math.random() * 34);
    bkCtx.fillStyle = `rgb(${v + 18},${v + 10},${v})`;
    bkCtx.fillRect(bx, by, 2 + Math.random() * 3, 18 + Math.random() * 44);
  }
  const barkMap = track(configureTex(bkCanvas, true, maxAniso, 2, 2));

  // 23. Crossed 3D grass tuft blades sprite (alpha transparent tips)
  const [gbCanvas, gbCtx] = makeCanvas(128, 128);
  gbCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    const baseX = 16 + Math.random() * 96;
    const tipX = baseX + (Math.random() - 0.5) * 44;
    const h = 54 + Math.random() * 68;
    const w = 4 + Math.random() * 4;
    const gGrad = gbCtx.createLinearGradient(baseX, 128, tipX, 128 - h);
    gGrad.addColorStop(0, '#20361d');
    gGrad.addColorStop(0.55, '#3b6630');
    gGrad.addColorStop(1, Math.random() > 0.25 ? '#6d9444' : '#8a9c4a');
    gbCtx.fillStyle = gGrad;
    gbCtx.beginPath();
    gbCtx.moveTo(baseX - w * 0.5, 128);
    gbCtx.quadraticCurveTo(baseX + (tipX - baseX) * 0.35, 128 - h * 0.55, tipX, 128 - h);
    gbCtx.quadraticCurveTo(baseX + (tipX - baseX) * 0.35 + w * 0.4, 128 - h * 0.55, baseX + w * 0.5, 128);
    gbCtx.closePath();
    gbCtx.fill();
  }
  const grassBladeMap = track(configureTex(gbCanvas, true, maxAniso, 1, 1, false));

  // 24. Natural gravel / dirt road shoulder texture
  const [gvCanvas, gvCtx] = makeCanvas(256, 256);
  gvCtx.fillStyle = '#5c564d';
  gvCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 56 + Math.floor(Math.random() * 68);
    gvCtx.fillStyle = `rgb(${v + 12},${v + 6},${v})`;
    gvCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const gravelMap = track(configureTex(gvCanvas, true, maxAniso, 8, 8));

  return {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    asphaltNormalMap,
    highwayMap,
    sidewalkMap,
    garageFloorMap,
    garageFloorRoughness,
    contactShadowMap,
    smokeSprite,
    sparkSprite,
    waterSprayMap,
    skidMarkMap,
    headlightConeMap,
    neonGlowMap,
    lightPoolMap,
    carbonMap,
    carFlakeNormalMap,
    tireTreadMap,
    tireNormalMap,
    brakeRotorMap,
    skyMaps,
    buildingFacades,
    buildingNormalMap,
    storefrontMap,
    storefrontEmissive,
    crosswalkMap,
    gasSignMap,
    billboardMaps,
    startBannerMap,
    glassCrackMap,
    damageScratchMap,
    runwayMap,
    circuitCurbMap,
    desertSandMap,
    grassTerrainMap,
    rockMap,
    industrialConcreteMap,
    leafCanopyMap,
    barkMap,
    grassBladeMap,
    gravelMap,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
