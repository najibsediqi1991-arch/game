import * as THREE from 'three';
import type { CarCustomization, CarDefinition, SpoilerStyle, VehicleDamageState, WheelStyle } from './types';
import type { TextureLibrary } from './textures';

export interface BuiltCar {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: {
    flPivot: THREE.Group;
    frPivot: THREE.Group;
    rlMount: THREE.Group;
    rrMount: THREE.Group;
    flSpin: THREE.Group;
    frSpin: THREE.Group;
    rlSpin: THREE.Group;
    rrSpin: THREE.Group;
  };
  paintMat: THREE.MeshPhysicalMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  neonLightMesh: THREE.Mesh;
  neonMat: THREE.MeshBasicMaterial;
  exhaustFlames: THREE.Mesh[];
  steeringWheel: THREE.Group;
  setBrakeLight: (intensity: number) => void;
  setReverseLight: (on: boolean) => void;
  setHeadlights: (intensity: number) => void;
  setHeadlightBeams: (visible: boolean, opacity?: number) => void;
  indicate: (dir:number,time:number)=>void;
  setEnvMap: (tex: THREE.Texture | null) => void;
  setRideHeight: (dropMeters: number) => void;
  getDetachedState: () => { spoiler: boolean; splitter: boolean };
  setNitroFlames: (active: boolean, intensity: number) => void;
  setDamageVisual: (damagePct: number) => void;
  applyDetailedDamage: (dmg: VehicleDamageState) => void;
  dispose: () => void;
}

/**
 * Builds a closed, indexed 3D lofted BufferGeometry from longitudinal cross-section rings
 * swept from rear (-Z) to front (+Z). Uses mathematically verified outward CCW winding
 * (T_theta × T_z = outward normal) so every curve, haunch, hood crown, and tumblehome
 * catches continuous automotive reflections with zero flat-sided slab edges.
 */
function buildLoftedShell(
  stations: { z: number; ring: [number, number][] }[],
): THREE.BufferGeometry {
  const numStations = stations.length;
  const ringLen = stations[0].ring.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < numStations; i++) {
    const st = stations[i];
    const u = i / Math.max(1, numStations - 1);
    for (let j = 0; j < ringLen; j++) {
      const [rx, ry] = st.ring[j];
      positions.push(rx, ry, st.z);
      uvs.push(u, j / ringLen);
    }
  }

  for (let i = 0; i < numStations - 1; i++) {
    const baseA = i * ringLen;
    const baseB = (i + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const a = baseA + j;
      const b = baseA + jn;
      const c = baseB + j;
      const d = baseB + jn;
      // Verified outward winding: (b - a) × (c - a) = T_theta × T_z = outward
      indices.push(a, b, c, b, d, c);
    }
  }

  // Rear cap (i = 0, outward normal -Z)
  let rSumY = 0;
  for (let j = 0; j < ringLen; j++) rSumY += stations[0].ring[j][1];
  const rearCenterIdx = positions.length / 3;
  positions.push(0, rSumY / ringLen, stations[0].z);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringLen; j++) {
    const jn = (j + 1) % ringLen;
    indices.push(rearCenterIdx, jn, j);
  }

  // Front cap (i = numStations - 1, outward normal +Z)
  const last = numStations - 1;
  let fSumY = 0;
  for (let j = 0; j < ringLen; j++) fSumY += stations[last].ring[j][1];
  const frontCenterIdx = positions.length / 3;
  positions.push(0, fSumY / ringLen, stations[last].z);
  uvs.push(1, 0.5);
  const lastBase = last * ringLen;
  for (let j = 0; j < ringLen; j++) {
    const jn = (j + 1) % ringLen;
    indices.push(frontCenterIdx, lastBase + j, lastBase + jn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an automotive cross-section ring in CCW order around (x, y) looking from +Z.
 * Encodes flat underbody, curved rocker, muscular mid-fender flare, crisp shoulder crease,
 * inward tumblehome, and crowned hood/deck top.
 */
function makeBodyRing(
  halfWidth: number,
  yBottom: number,
  yTop: number,
  crown: number,
  tumblehome: number,
  bulge: number,
  shoulderDrop = 0.08,
): [number, number][] {
  const h = Math.max(0.14, yTop - yBottom);
  const wFloor = halfWidth * 0.78;
  const wRocker = halfWidth * 0.94;
  const wMid = halfWidth * (1 + bulge);
  const wShoulder = halfWidth * (0.97 + bulge * 0.45);
  const wTopEdge = halfWidth * (1 - tumblehome);

  const yRocker = yBottom + h * 0.14;
  const yLowerDoor = yBottom + h * 0.38;
  const yMid = yBottom + h * 0.62;
  const yShoulder = yTop - Math.min(shoulderDrop, h * 0.22);
  const yEdge = yTop;

  // Ordered strictly CCW in (x, y) starting at +X lower-mid going over top to -X and under floor
  return [
    [wMid, yMid],
    [wShoulder, yShoulder],
    [wTopEdge, yEdge],
    [wTopEdge * 0.48, yEdge + crown * 0.78],
    [0, yEdge + crown],
    [-wTopEdge * 0.48, yEdge + crown * 0.78],
    [-wTopEdge, yEdge],
    [-wShoulder, yShoulder],
    [-wMid, yMid],
    [-wMid * 0.99, yLowerDoor],
    [-wRocker, yRocker],
    [-wFloor, yBottom],
    [-wFloor * 0.42, yBottom],
    [wFloor * 0.42, yBottom],
    [wFloor, yBottom],
    [wRocker, yRocker],
    [wMid * 0.99, yLowerDoor],
  ];
}

/** Smooth cubic interpolation through sorted [u, value] control points for longitudinal car silhouettes. */
function sampleCurve(pts: [number, number][], u: number): number {
  const cu = THREE.MathUtils.clamp(u, pts[0][0], pts[pts.length - 1][0]);
  if (cu <= pts[0][0]) return pts[0][1];
  if (cu >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [u0, v0] = pts[i];
    const [u1, v1] = pts[i + 1];
    if (cu >= u0 && cu <= u1) {
      const t = (cu - u0) / Math.max(0.0001, u1 - u0);
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return pts[pts.length - 1][1];
}

function buildLoftedGreenhouse(
  cabRear: number,
  cabFront: number,
  beltY: number,
  roofPeakY: number,
  halfBeltW: number,
  taperRatio: number,
  isCLS: boolean,
): THREE.BufferGeometry {
  const stations: { z: number; ring: [number, number][] }[] = [];
  const steps = 40;
  const span = cabFront - cabRear;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const z = cabRear + u * span;
    let hFrac: number;
    let wFactor: number;
    if (isCLS) {
      // Iconic arched CLS 500 banana greenhouse roofline — low fastback rear window, taut arc, raked windshield
      hFrac = sampleCurve(
        [
          [0.0, 0.0],
          [0.14, 0.42],
          [0.3, 0.86],
          [0.48, 1.0],
          [0.68, 0.96],
          [0.84, 0.56],
          [1.0, 0.0],
        ],
        u,
      );
      wFactor = sampleCurve(
        [
          [0.0, 0.84],
          [0.18, 0.98],
          [0.5, 1.0],
          [0.82, 0.96],
          [1.0, 0.84],
        ],
        u,
      );
    } else {
      hFrac = sampleCurve(
        [
          [0.0, 0.0],
          [0.16, 0.56],
          [0.36, 0.96],
          [0.58, 1.0],
          [0.78, 0.72],
          [1.0, 0.0],
        ],
        u,
      );
      wFactor = sampleCurve(
        [
          [0.0, 0.86],
          [0.2, 0.98],
          [0.55, 1.0],
          [0.86, 0.95],
          [1.0, 0.84],
        ],
        u,
      );
    }
    const yBase = beltY - 0.08;
    const yTop = beltY + Math.max(0.03, (roofPeakY - beltY) * hFrac);
    const hw = halfBeltW * wFactor;
    const tw = hw * THREE.MathUtils.lerp(0.95, 1 - taperRatio, hFrac);
    const yMid = THREE.MathUtils.lerp(yBase, yTop, 0.52);
    const crown = 0.025 * hFrac;

    stations.push({
      z,
      ring: [
        [hw * 0.94, yMid],
        [tw * 1.04, yTop - 0.02 * hFrac],
        [tw * 0.56, yTop + crown * 0.75],
        [0, yTop + crown],
        [-tw * 0.56, yTop + crown * 0.75],
        [-tw * 1.04, yTop - 0.02 * hFrac],
        [-hw * 0.94, yMid],
        [-hw, yBase],
        [hw, yBase],
      ],
    });
  }
  return buildLoftedShell(stations);
}

function buildRimSpokes(
  style: WheelStyle,
  radius: number,
  rimMat: THREE.Material,
  darkMat: THREE.Material,
  chromeMat: THREE.Material,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): THREE.Group {
  const group = new THREE.Group();
  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.14, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, 0.16, 14);
  capGeo.rotateZ(Math.PI / 2);
  disposables.push(hubGeo, capGeo);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = 0.06;
  const cap = new THREE.Mesh(capGeo, chromeMat);
  cap.position.x = 0.072;
  group.add(hub, cap);

  const count =
    style === 'multi_spoke' ? 10 : style === 'star_5' ? 5 : style === 'deep_dish' ? 6 : 8;

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const spokeW =
      style === 'aero_turbo' ? radius * 0.15 : style === 'star_5' ? radius * 0.115 : radius * 0.068;
    const spokeGeo = new THREE.BoxGeometry(0.052, radius * 0.68, spokeW);
    disposables.push(spokeGeo);
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.set(
      style === 'deep_dish' ? 0.01 : 0.055,
      Math.cos(a) * radius * 0.43,
      Math.sin(a) * radius * 0.43,
    );
    spoke.rotation.x = a + (style === 'aero_turbo' ? 0.25 : 0);
    group.add(spoke);
  }

  if (style === 'aero_turbo') {
    const discGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.03, 24);
    discGeo.rotateZ(Math.PI / 2);
    disposables.push(discGeo);
    const disc = new THREE.Mesh(discGeo, darkMat);
    disc.position.x = 0.04;
    group.add(disc);
  }

  // Outer machined alloy lip ring
  const lipGeo = new THREE.TorusGeometry(radius * 0.785, radius * 0.052, 10, 32);
  lipGeo.rotateY(Math.PI / 2);
  disposables.push(lipGeo);
  const lip = new THREE.Mesh(lipGeo, style === 'deep_dish' ? chromeMat : rimMat);
  lip.position.x = style === 'deep_dish' ? 0.095 : 0.068;
  group.add(lip);

  // Inner barrel step ring for depth
  const stepGeo = new THREE.TorusGeometry(radius * 0.73, radius * 0.025, 8, 28);
  stepGeo.rotateY(Math.PI / 2);
  disposables.push(stepGeo);
  const step = new THREE.Mesh(stepGeo, darkMat);
  step.position.x = 0.02;
  group.add(step);

  return group;
}

function buildWheelUnit(
  radius: number,
  width: number,
  style: WheelStyle,
  wheelColor: string,
  caliperColor: number,
  isLeft: boolean,
  textures: TextureLibrary,
  chromeMat: THREE.Material,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): { spinGroup: THREE.Group; caliperGroup: THREE.Group } {
  const spinGroup = new THREE.Group();
  const caliperGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    map: textures.tireTreadMap,
    normalMap: textures.tireNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: wheelColor,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.9,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f26,
    roughness: 0.44,
    metalness: 0.78,
  });
  const rotorFaceMat = new THREE.MeshStandardMaterial({
    map: textures.brakeRotorMap,
    color: 0xd0d7e2,
    roughness: 0.26,
    metalness: 0.9,
  });
  const rotorEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x5c6470,
    roughness: 0.36,
    metalness: 0.86,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.24,
    metalness: 0.62,
  });
  disposables.push(tireMat, rimMat, darkMetalMat, rotorFaceMat, rotorEdgeMat, caliperMat);

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 38);
  tireGeo.rotateZ(Math.PI / 2);
  disposables.push(tireGeo);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  const shGeo = new THREE.TorusGeometry(radius * 0.89, radius * 0.115, 10, 38);
  shGeo.rotateY(Math.PI / 2);
  disposables.push(shGeo);
  const shOut = new THREE.Mesh(shGeo, tireMat);
  shOut.position.x = width * 0.38;
  const shIn = new THREE.Mesh(shGeo, tireMat);
  shIn.position.x = -width * 0.38;
  spinGroup.add(shOut, shIn);

  const barrelGeo = new THREE.CylinderGeometry(radius * 0.74, radius * 0.74, width * 0.86, 26);
  barrelGeo.rotateZ(Math.PI / 2);
  disposables.push(barrelGeo);
  const barrel = new THREE.Mesh(barrelGeo, darkMetalMat);
  spinGroup.add(barrel);

  const spokes = buildRimSpokes(style, radius * 0.89, rimMat, darkMetalMat, chromeMat, disposables);
  spokes.position.x = (isLeft ? 1 : -1) * (width * 0.33);
  if (!isLeft) spokes.rotation.y = Math.PI;
  spinGroup.add(spokes);

  const rotorGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.036, 26);
  rotorGeo.rotateZ(Math.PI / 2);
  disposables.push(rotorGeo);
  const rotor = new THREE.Mesh(rotorGeo, [rotorEdgeMat, rotorFaceMat, rotorFaceMat]);
  rotor.position.x = (isLeft ? 1 : -1) * (width * 0.14);
  spinGroup.add(rotor);

  const calGeo = new THREE.BoxGeometry(0.082, radius * 0.36, radius * 0.22);
  disposables.push(calGeo);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.set((isLeft ? 1 : -1) * (width * 0.16), radius * 0.26, -radius * 0.3);
  caliperGroup.add(caliper);

  return { spinGroup, caliperGroup };
}

function buildSpoiler(
  style: SpoilerStyle,
  width: number,
  rearZ: number,
  deckY: number,
  paintMat: THREE.Material,
  carbonMat: THREE.Material,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): THREE.Group | null {
  if (style === 'none') return null;
  const g = new THREE.Group();

  if (style === 'lip') {
    const lipGeo = new THREE.BoxGeometry(width * 0.78, 0.055, 0.17);
    disposables.push(lipGeo);
    const lip = new THREE.Mesh(lipGeo, carbonMat);
    lip.position.set(0, deckY + 0.04, rearZ + 0.22);
    lip.rotation.x = -0.28;
    lip.castShadow = true;
    g.add(lip);
    return g;
  }

  const wingW = style === 'time_attack' ? width * 1.06 : width * 0.92;
  const wingH = style === 'time_attack' ? 0.36 : 0.26;
  const chord = style === 'time_attack' ? 0.38 : 0.27;

  const uprightGeo = new THREE.BoxGeometry(0.055, wingH, 0.2);
  disposables.push(uprightGeo);
  for (const sx of [-width * 0.24, width * 0.24]) {
    const up = new THREE.Mesh(uprightGeo, carbonMat);
    up.position.set(sx, deckY + wingH * 0.45, rearZ + 0.18);
    up.rotation.x = 0.22;
    up.castShadow = true;
    g.add(up);
  }

  const bladeGeo = new THREE.BoxGeometry(wingW, 0.042, chord);
  disposables.push(bladeGeo);
  const blade = new THREE.Mesh(bladeGeo, style === 'gt_wing' ? paintMat : carbonMat);
  blade.position.set(0, deckY + wingH, rearZ + 0.1);
  blade.rotation.x = 0.12;
  blade.castShadow = true;
  g.add(blade);

  const epH = style === 'time_attack' ? 0.22 : 0.14;
  const epGeo = new THREE.BoxGeometry(0.025, epH, chord + 0.12);
  disposables.push(epGeo);
  for (const sx of [-wingW / 2, wingW / 2]) {
    const ep = new THREE.Mesh(epGeo, carbonMat);
    ep.position.set(sx, deckY + wingH - 0.01, rearZ + 0.09);
    g.add(ep);
  }

  return g;
}

/** Builds a clean three-pointed chrome star emblem inside a circular ring. */
function buildStarEmblem(
  radius: number,
  chromeMat: THREE.Material,
  darkMat: THREE.Material,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): THREE.Group {
  const g = new THREE.Group();
  const backingGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.025, 22);
  backingGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(radius, radius * 0.11, 8, 28);
  const spokeGeo = new THREE.BoxGeometry(radius * 0.16, radius * 0.92, 0.032);
  disposables.push(backingGeo, ringGeo, spokeGeo);
  g.add(new THREE.Mesh(backingGeo, darkMat));
  const ring = new THREE.Mesh(ringGeo, chromeMat);
  ring.position.z = 0.012;
  g.add(ring);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const arm = new THREE.Mesh(spokeGeo, chromeMat);
    arm.position.set(Math.sin(ang) * radius * 0.44, Math.cos(ang) * radius * 0.44, 0.016);
    arm.rotation.z = -ang;
    g.add(arm);
  }
  return g;
}

export function buildCarModel(
  carDef: CarDefinition,
  custom: CarCustomization,
  textures: TextureLibrary,
): BuiltCar {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const g = carDef.geometry;
  const isCLS = g.archetype === 'cls_coupe';
  const halfL = g.length / 2;
  const halfW = g.width / 2;
  const kitWiden =
    custom.bodyKit === 'widebody' ? 0.13 : custom.bodyKit === 'track' ? 0.15 : custom.bodyKit === 'street' ? 0.05 : 0;
  const effW = g.width + kitWiden * 2;
  const chassisY = g.groundClearance;
  let rideHeightDrop = 0;

  // PBR Automotive Paint & Finish
  const roughness =
    custom.paintFinish === 'matte'
      ? 0.56
      : custom.paintFinish === 'pearl'
        ? 0.16
        : custom.paintFinish === 'gloss'
          ? 0.095
          : 0.18;
  const metalness =
    custom.paintFinish === 'matte'
      ? 0.28
      : custom.paintFinish === 'gloss'
        ? 0.22
        : custom.paintFinish === 'pearl'
          ? 0.7
          : 0.82;
  const clearcoat = custom.paintFinish === 'matte' ? 0.06 : 1.0;

  const flakeScale =
    custom.paintFinish === 'metallic' ? 0.085 : custom.paintFinish === 'pearl' ? 0.06 : custom.paintFinish === 'matte' ? 0.03 : 0.0;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(custom.paintColor),
    metalness,
    roughness: Math.max(0.05, roughness * 0.78),
    clearcoat,
    clearcoatRoughness: 0.075,
    iridescence: custom.paintFinish === 'pearl' ? 0.42 : custom.paintFinish === 'metallic' ? 0.14 : 0,
    iridescenceIOR: 1.32,
    normalMap: flakeScale > 0 ? textures.carFlakeNormalMap : null,
    normalScale: new THREE.Vector2(flakeScale, flakeScale),
    envMapIntensity: 1.12,
  });
  const basePaintColor = new THREE.Color(custom.paintColor);

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonMap,
    color: 0xffffff,
    metalness: 0.44,
    roughness: 0.3,
    clearcoat: 0.94,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e12,
    metalness: 0.24,
    roughness: 0.56,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    metalness: 0.99,
    roughness: 0.07,
    envMapIntensity: 1.85,
  });
  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: 0x222730,
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x050910).lerp(new THREE.Color(0x3a546d), 1 - custom.windowTint * 0.88),
    metalness: 0.22,
    roughness: 0.065,
    transparent: true,
    opacity: 0.68 + custom.windowTint * 0.28,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.075,
    envMapIntensity: 1.05,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 3.1,
    roughness: 0.06,
    metalness: 0.14,
    toneMapped: false,
  });
  const headlightLeftMat = headlightMat.clone();
  const headlightRightMat = headlightMat.clone();
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xffa62b });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x6b0b12,
    emissive: 0xff1c2b,
    emissiveIntensity: 1.9,
    roughness: 0.14,
    toneMapped: false,
  });
  const brakeLeftMat = brakeLightMat.clone();
  const brakeRightMat = brakeLightMat.clone();
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0x808080,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3b2114,
    roughness: 0.24,
    metalness: 0.12,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: isCLS ? 0x221c18 : 0x181b22,
    roughness: 0.68,
    metalness: 0.08,
  });
  const stitchMat = new THREE.MeshStandardMaterial({
    color: isCLS ? 0x9b7e5c : 0xc2410c,
    roughness: 0.45,
    metalness: 0.12,
  });

  disposables.push(
    paintMat,
    carbonMat,
    trimMat,
    chromeMat,
    darkChromeMat,
    glassMat,
    headlightMat,
    headlightLeftMat,
    headlightRightMat,
    drlMat,
    amberMat,
    brakeLightMat,
    brakeLeftMat,
    brakeRightMat,
    reverseLightMat,
    walnutMat,
    leatherMat,
    stitchMat,
  );

  // Soft grounded contact shadow
  const csGeo = new THREE.PlaneGeometry(g.width * 1.48, g.length * 1.24);
  csGeo.rotateX(-Math.PI / 2);
  const csMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.84,
  });
  disposables.push(csGeo, csMat);
  const contactShadow = new THREE.Mesh(csGeo, csMat);
  contactShadow.position.y = 0.055;
  root.add(contactShadow);

  // Underglow neon plane (disabled cleanly when neonColor is empty)
  const neonGeo = new THREE.PlaneGeometry(effW * 1.55, g.length * 1.22);
  neonGeo.rotateX(-Math.PI / 2);
  const hasNeon = Boolean(custom.neonColor);
  const neonMat = new THREE.MeshBasicMaterial({
    map: textures.neonGlowMap,
    color: hasNeon ? new THREE.Color(custom.neonColor) : new THREE.Color('#ff6b1a'),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: hasNeon ? 0.72 : 0,
  });
  disposables.push(neonGeo, neonMat);
  const neonLightMesh = new THREE.Mesh(neonGeo, neonMat);
  neonLightMesh.position.y = 0.032;
  root.add(neonLightMesh);

  // 1. True multi-station 3D lofted lower automotive hull (plan taper, wasp waist, muscular haunches, tumblehome, crowned hood/deck)
  const arch = g.archetype;
  const numStations = isCLS ? 62 : 40;
  const bodyStations: { z: number; ring: [number, number][] }[] = [];

  for (let i = 0; i <= numStations; i++) {
    const u = i / numStations; // 0 = rear bumper tip, 1 = front bumper tip
    const z = THREE.MathUtils.lerp(-halfL, halfL, u);

    // Longitudinal top & bottom contours tailored per archetype
    let yTop: number;
    let yBot: number;
    let wPlan: number;
    let bulge: number;
    let crown: number;
    let tumble: number;

    if (isCLS) {
      // C218 Mercedes-Benz CLS 500: taut drooping tail, arched rear haunch shoulder, long sweeping crowned hood, pinched corners
      yTop =
        chassisY +
        sampleCurve(
          [
            [0.0, g.tailHeight * 0.78],
            [0.05, g.tailHeight * 0.82],
            [0.14, g.tailHeight * 0.96],
            [0.32, g.tailHeight * 1.02],
            [0.54, g.tailHeight * 0.94],
            [0.72, g.noseHeight + g.hoodSlope * 0.92],
            [0.88, g.noseHeight * 0.98],
            [0.96, g.noseHeight * 0.84],
            [1.0, g.noseHeight * 0.82],
          ],
          u,
        );
      yBot =
        chassisY +
        sampleCurve(
          [
            [0.0, 0.085],
            [0.08, 0.08],
            [0.24, 0.045],
            [0.78, 0.045],
            [0.94, 0.075],
            [1.0, 0.03],
          ],
          u,
        );
      wPlan = sampleCurve(
        [
          [0.0, 0.81],
          [0.06, 0.91],
          [0.2, 1.02], // flared rear haunches over rear axle
          [0.44, 0.955], // subtle waist tuck along doors
          [0.78, 0.99], // crisp front fender flare
          [0.93, 0.945],
          [1.0, 0.85], // pinched elegant CLS nose corners
        ],
        u,
      );
      bulge = sampleCurve(
        [
          [0.0, 0.01],
          [0.22, 0.058], // muscular C218 rear haunch swell
          [0.48, 0.028],
          [0.78, 0.042],
          [1.0, 0.01],
        ],
        u,
      );
      crown = sampleCurve(
        [
          [0.0, 0.018],
          [0.2, 0.032],
          [0.68, 0.048], // sculpted long hood crown
          [0.95, 0.026],
          [1.0, 0.01],
        ],
        u,
      );
      tumble = sampleCurve(
        [
          [0.0, 0.12],
          [0.28, 0.16],
          [0.52, 0.125],
          [0.85, 0.14],
          [1.0, 0.1],
        ],
        u,
      );
    } else if (arch === 'rear_911') {
      yTop =
        chassisY +
        sampleCurve(
          [
            [0.0, g.tailHeight * 0.6],
            [0.08, g.tailHeight * 0.94],
            [0.32, g.tailHeight * 1.02],
            [0.58, g.tailHeight * 0.88],
            [0.8, g.noseHeight + g.hoodSlope * 0.95],
            [0.95, g.noseHeight * 0.78],
            [1.0, g.noseHeight * 0.44],
          ],
          u,
        );
      yBot = chassisY + sampleCurve([[0, 0.15], [0.1, 0.05], [0.9, 0.05], [1, 0.12]], u);
      wPlan = sampleCurve([[0, 0.8], [0.1, 0.95], [0.24, 1.05], [0.5, 0.93], [0.8, 0.98], [0.94, 0.86], [1, 0.7]], u);
      bulge = sampleCurve([[0, 0.01], [0.25, 0.075], [0.52, 0.02], [0.8, 0.045], [1, 0.01]], u);
      crown = 0.032;
      tumble = 0.14;
    } else if (arch === 'wedge_v12' || arch === 'mid_ferrari') {
      yTop =
        chassisY +
        sampleCurve(
          [
            [0.0, g.tailHeight * 0.62],
            [0.08, g.tailHeight * 0.98],
            [0.38, g.tailHeight * 0.96],
            [0.68, g.noseHeight + g.hoodSlope * 0.95],
            [0.92, g.noseHeight * 0.78],
            [1.0, g.noseHeight * 0.36],
          ],
          u,
        );
      yBot = chassisY + sampleCurve([[0, 0.16], [0.08, 0.04], [0.92, 0.04], [1, 0.1]], u);
      wPlan = sampleCurve([[0, 0.84], [0.14, 0.99], [0.28, 1.05], [0.52, 0.94], [0.82, 0.98], [0.95, 0.84], [1, 0.68]], u);
      bulge = sampleCurve([[0, 0.01], [0.28, 0.068], [0.52, 0.025], [0.82, 0.045], [1, 0.01]], u);
      crown = 0.024;
      tumble = arch === 'wedge_v12' ? 0.17 : 0.15;
    } else {
      yTop =
        chassisY +
        sampleCurve(
          [
            [0.0, g.tailHeight * 0.6],
            [0.08, g.tailHeight * 0.92],
            [0.26, g.tailHeight * 0.99],
            [0.52, g.tailHeight * 0.91],
            [0.76, g.noseHeight + g.hoodSlope * 0.95],
            [0.94, g.noseHeight * 0.82],
            [1.0, g.noseHeight * 0.48],
          ],
          u,
        );
      yBot = chassisY + sampleCurve([[0, 0.15], [0.08, 0.05], [0.92, 0.05], [1, 0.12]], u);
      wPlan =
        arch === 'muscle_wide'
          ? sampleCurve([[0, 0.88], [0.08, 0.97], [0.24, 1.03], [0.5, 0.98], [0.8, 1.01], [0.95, 0.92], [1, 0.82]], u)
          : sampleCurve([[0, 0.8], [0.08, 0.93], [0.22, 1.03], [0.5, 0.95], [0.78, 1.0], [0.94, 0.88], [1, 0.74]], u);
      bulge = sampleCurve([[0, 0.01], [0.22, 0.055], [0.5, 0.025], [0.78, 0.045], [1, 0.01]], u);
      crown = arch === 'long_hood_gt' ? 0.042 : 0.032;
      tumble = arch === 'muscle_wide' ? 0.09 : 0.135;
    }

    bodyStations.push({
      z,
      ring: makeBodyRing((effW * 0.5) * wPlan, yBot, yTop, crown, tumble, bulge),
    });
  }

  const lowerGeo = buildLoftedShell(bodyStations);
  disposables.push(lowerGeo);
  const lowerBody = new THREE.Mesh(lowerGeo, paintMat);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // 2. Lofted tapered curved cabin / greenhouse (roof narrows cleanly away from beltline!)
  const cabRear = g.cabinOffsetZ - g.cabinLength * (isCLS ? 0.62 : 0.58);
  const cabFront = g.cabinOffsetZ + g.cabinLength * (isCLS ? 0.5 : 0.54);
  const roofPeakY = g.height + .045;
  const beltY = chassisY + g.tailHeight * (isCLS ? 0.84 : 0.82);
  const cabinW = effW * (isCLS ? 0.82 : arch === 'muscle_wide' ? 0.82 : arch === 'wedge_v12' ? 0.8 : 0.78);

  const cabinGeo = buildLoftedGreenhouse(
    cabRear - (isCLS ? 0.28 : 0.2),
    cabFront + (isCLS ? 0.22 : 0.18),
    beltY,
    roofPeakY - 0.01,
    cabinW * 0.5,
    isCLS ? 0.24 : 0.22,
    isCLS,
  );
  disposables.push(cabinGeo);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.castShadow = true;
  cabinMesh.renderOrder = 2;
  bodyGroup.add(cabinMesh);

  // Follow the actual glazing vertices at each station so the roof and
  // structural rails meet the screen even on the shortest wheelbase.
  const glassPos = cabinGeo.getAttribute('position');
  const point=(i:number,j:number)=>new THREE.Vector3().fromBufferAttribute(glassPos,i*9+j);
  const roofStations:{z:number;ring:[number,number][]}[]=[];
  for(let i=12;i<=27;i++){
    const edge=point(i,1), crown=point(i,3);
    const w=edge.x+.014, y=edge.y+.016, h=crown.y+.014;
    roofStations.push({z:edge.z,ring:[[w,y],[w*.54,h-.006],[0,h],[-w*.54,h-.006],[-w,y],[-w,y-.034],[w,y-.034]]});
  }
  const roofCapGeo=buildLoftedShell(roofStations);
  disposables.push(roofCapGeo);
  const roofCap=new THREE.Mesh(roofCapGeo,custom.bodyKit==='track'?carbonMat:paintMat);
  roofCap.castShadow=true;
  bodyGroup.add(roofCap);
  const rail=(path:THREE.Vector3[],radius:number,mat:THREE.Material)=>{
    const geom=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),Math.max(6,path.length),radius,8,false);
    disposables.push(geom);bodyGroup.add(new THREE.Mesh(geom,mat));
  };
  for(const side of [-1,1]){
    const edge=side===1?1:5;
    const path=Array.from({length:41},(_,i)=>point(i,edge));
    rail(path.slice(0,14),isCLS?.065:.046,paintMat);
    rail(path.slice(26),.033,paintMat);
    rail(path.map(v=>v.clone().add(new THREE.Vector3(side*.03,-.012,0))),.009,chromeMat);
    rail(path.map((v,i)=>new THREE.Vector3(point(i,side===1?8:7).x,beltY-.025,v.z)),.012,darkChromeMat);
    if(isCLS||arch==='muscle_wide')rail([point(19,edge),point(19,side===1?0:6),point(19,side===1?8:7)],.039,trimMat);
  }

  // Detailed cockpit interior (luxury walnut + ambient strip on CLS 500!)
  const dashGeo = new THREE.BoxGeometry(cabinW * 0.82, 0.17, 0.34);
  const dashTrimGeo = new THREE.BoxGeometry(cabinW * 0.79, 0.045, 0.06);
  const ambientGeo = new THREE.BoxGeometry(cabinW * 0.76, 0.012, 0.02);
  const clusterGeo = new THREE.BoxGeometry(0.32, 0.088, 0.03);
  const screenGeo = new THREE.BoxGeometry(0.22, 0.1, 0.025);
  const clusterMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    emissive: isCLS ? 0xe5f0ff : 0xff6b1a,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const ambientMat = new THREE.MeshBasicMaterial({ color: isCLS ? 0xffc878 : 0xff6b1a });
  const seatBackGeo = new THREE.BoxGeometry(cabinW * 0.3, 0.44, 0.1);
  const seatBaseGeo = new THREE.BoxGeometry(cabinW * 0.31, 0.1, 0.38);
  const seatHeadGeo = new THREE.BoxGeometry(cabinW * 0.17, 0.14, 0.085);
  const bolsterGeo = new THREE.BoxGeometry(0.055, 0.36, 0.13);
  const consoleGeo = new THREE.BoxGeometry(0.18, 0.17, isCLS ? 0.96 : 0.74);
  const consoleTopGeo = new THREE.BoxGeometry(0.16, 0.028, isCLS ? 0.88 : 0.56);
  const shifterShaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8);
  const shifterKnobGeo = new THREE.SphereGeometry(0.026, 8, 8);
  disposables.push(
    dashGeo,
    dashTrimGeo,
    ambientGeo,
    clusterGeo,
    screenGeo,
    clusterMat,
    ambientMat,
    seatBackGeo,
    seatBaseGeo,
    seatHeadGeo,
    bolsterGeo,
    consoleGeo,
    consoleTopGeo,
    shifterShaftGeo,
    shifterKnobGeo,
  );

  const dash = new THREE.Mesh(dashGeo, trimMat);
  dash.position.set(0, beltY + 0.05, cabFront - 0.22);
  bodyGroup.add(dash);

  const dashTrim = new THREE.Mesh(dashTrimGeo, isCLS ? walnutMat : carbonMat);
  dashTrim.position.set(0, beltY + 0.04, cabFront - 0.37);
  bodyGroup.add(dashTrim);

  if (isCLS) {
    const ambientStrip = new THREE.Mesh(ambientGeo, ambientMat);
    ambientStrip.position.set(0, beltY + 0.012, cabFront - 0.39);
    bodyGroup.add(ambientStrip);
  }

  const cluster = new THREE.Mesh(clusterGeo, clusterMat);
  cluster.position.set(cabinW * 0.21, beltY + 0.115, cabFront - 0.34);
  cluster.rotation.x = -0.2;
  bodyGroup.add(cluster);

  // Center infotainment screen
  const screen = new THREE.Mesh(screenGeo, clusterMat);
  screen.position.set(0, beltY + 0.115, cabFront - 0.35);
  screen.rotation.x = -0.18;
  bodyGroup.add(screen);

  // Center console + walnut/carbon top + shifter
  const consoleBox = new THREE.Mesh(consoleGeo, trimMat);
  consoleBox.position.set(0, chassisY + 0.34, g.cabinOffsetZ - 0.04);
  const consoleTop = new THREE.Mesh(consoleTopGeo, isCLS ? walnutMat : carbonMat);
  consoleTop.position.set(0, chassisY + 0.432, g.cabinOffsetZ - 0.04);
  bodyGroup.add(consoleBox, consoleTop);
  const shifterShaft = new THREE.Mesh(shifterShaftGeo, chromeMat);
  shifterShaft.position.set(0, chassisY + 0.5, g.cabinOffsetZ + 0.12);
  shifterShaft.rotation.x = -0.14;
  const shifterKnob = new THREE.Mesh(shifterKnobGeo, isCLS ? chromeMat : stitchMat);
  shifterKnob.position.set(0, chassisY + 0.575, g.cabinOffsetZ + 0.11);
  bodyGroup.add(shifterShaft, shifterKnob);

  // Front sculpted bucket seats
  for (const sx of [-cabinW * 0.21, cabinW * 0.21]) {
    const base = new THREE.Mesh(seatBaseGeo, leatherMat);
    base.position.set(sx, chassisY + 0.3, g.cabinOffsetZ - 0.06);
    const back = new THREE.Mesh(seatBackGeo, leatherMat);
    back.position.set(sx, beltY - 0.01, g.cabinOffsetZ - 0.24);
    back.rotation.x = -0.22;
    const head = new THREE.Mesh(seatHeadGeo, isCLS ? leatherMat : stitchMat);
    head.position.set(sx, beltY + 0.21, g.cabinOffsetZ - 0.29);
    head.rotation.x = -0.18;
    const bL = new THREE.Mesh(bolsterGeo, leatherMat);
    bL.position.set(sx - cabinW * 0.145, beltY - 0.02, g.cabinOffsetZ - 0.21);
    bL.rotation.x = -0.22;
    const bR = new THREE.Mesh(bolsterGeo, leatherMat);
    bR.position.set(sx + cabinW * 0.145, beltY - 0.02, g.cabinOffsetZ - 0.21);
    bR.rotation.x = -0.22;
    bodyGroup.add(base, back, head, bL, bR);
  }

  // Rear 2-seat luxury bench inside CLS 500 4-door coupé!
  if (isCLS) {
    const rBaseGeo = new THREE.BoxGeometry(cabinW * 0.68, 0.11, 0.36);
    const rBackGeo = new THREE.BoxGeometry(cabinW * 0.68, 0.38, 0.1);
    disposables.push(rBaseGeo, rBackGeo);
    const rBase = new THREE.Mesh(rBaseGeo, leatherMat);
    rBase.position.set(0, chassisY + 0.31, g.cabinOffsetZ - 0.68);
    const rBack = new THREE.Mesh(rBackGeo, leatherMat);
    rBack.position.set(0, beltY - 0.03, g.cabinOffsetZ - 0.85);
    rBack.rotation.x = -0.24;
    bodyGroup.add(rBase, rBack);
    for (const sx of [-cabinW * 0.2, cabinW * 0.2]) {
      const rh = new THREE.Mesh(seatHeadGeo, leatherMat);
      rh.position.set(sx, beltY + 0.16, g.cabinOffsetZ - 0.9);
      bodyGroup.add(rh);
    }
  }

  // 3-spoke steering wheel with chrome hub ring
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(cabinW * 0.21, beltY + 0.1, cabFront - 0.42);
  const swRingGeo = new THREE.TorusGeometry(0.115, 0.017, 8, 22);
  const swSpokeHGeo = new THREE.BoxGeometry(0.21, 0.018, 0.016);
  const swSpokeVGeo = new THREE.BoxGeometry(0.022, 0.1, 0.016);
  const swHubGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.025, 14);
  swHubGeo.rotateX(Math.PI / 2);
  disposables.push(swRingGeo, swSpokeHGeo, swSpokeVGeo, swHubGeo);
  steeringWheel.add(new THREE.Mesh(swRingGeo, isCLS ? leatherMat : carbonMat));
  steeringWheel.add(new THREE.Mesh(swSpokeHGeo, chromeMat));
  const swV = new THREE.Mesh(swSpokeVGeo, chromeMat);
  swV.position.y = -0.055;
  steeringWheel.add(swV);
  steeringWheel.add(new THREE.Mesh(swHubGeo, chromeMat));
  steeringWheel.rotation.x = -0.35;
  bodyGroup.add(steeringWheel);

  // 3. Sculpted hood bulge / power dome (pivots cleanly at rear cowl when bent/popped)
  const hoodRestY = chassisY + g.noseHeight + g.hoodSlope * (isCLS ? 0.52 : 0.48);
  const hoodRestZ = halfL * (isCLS ? 0.48 : 0.48);
  const hoodRestRotX = Math.atan2(g.hoodSlope, halfL * 0.65);
  const hoodGeo = new THREE.BoxGeometry(effW * (isCLS ? 0.52 : 0.56), 0.048, halfL * 0.72);
  disposables.push(hoodGeo);
  const hoodDome = new THREE.Mesh(hoodGeo, custom.bodyKit === 'track' ? carbonMat : paintMat);
  hoodDome.position.set(0, hoodRestY, hoodRestZ);
  hoodDome.rotation.x = hoodRestRotX;
  bodyGroup.add(hoodDome);

  // Archetype hood details (shaker scoop on Challenger, subtle chrome power creases on CLS, extractor vents on sports cars)
  if (g.archetype === 'muscle_wide') {
    const scoopHGeo = new THREE.BoxGeometry(0.56, 0.14, 0.78);
    const scoopInGeo = new THREE.BoxGeometry(0.48, 0.08, 0.08);
    disposables.push(scoopHGeo, scoopInGeo);
    const sh = new THREE.Mesh(scoopHGeo, trimMat);
    sh.position.set(0, 0.06, 0.08);
    const si = new THREE.Mesh(scoopInGeo, chromeMat);
    si.position.set(0, 0.065, 0.46);
    hoodDome.add(sh, si);
  } else if (isCLS) {
    // Clean Mercedes sculpted dual power-dome crease lines (no bulky vents on luxury CLS)
    const creaseGeo = new THREE.BoxGeometry(0.025, 0.015, halfL * 0.56);
    disposables.push(creaseGeo);
    for (const side of [-1, 1]) {
      const cr = new THREE.Mesh(creaseGeo, paintMat);
      cr.position.set(side * 0.34, 0.028, 0.02);
      cr.rotation.y = side * 0.06;
      hoodDome.add(cr);
    }
  } else {
    const ventGeo = new THREE.BoxGeometry(0.18, 0.022, 0.32);
    disposables.push(ventGeo);
    for (const side of [-1, 1]) {
      const vent = new THREE.Mesh(ventGeo, trimMat);
      vent.position.set(side * effW * 0.21, 0.022, 0.12);
      hoodDome.add(vent);
    }
  }

  // Cracked windshield & scratch overlays
  const crackMat = new THREE.MeshBasicMaterial({
    map: textures.glassCrackMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  });
  const crackGeo = new THREE.PlaneGeometry(cabinW * 0.86, 0.62);
  disposables.push(crackMat, crackGeo);
  const glassCrackMesh = new THREE.Mesh(crackGeo, crackMat);
  glassCrackMesh.position.set(0, (beltY + roofPeakY) * 0.51, cabFront + 0.06);
  glassCrackMesh.rotation.x = -0.92;
  glassCrackMesh.visible = false;
  bodyGroup.add(glassCrackMesh);

  const scratchMat = new THREE.MeshBasicMaterial({
    map: textures.damageScratchMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const scratchHoodGeo = new THREE.PlaneGeometry(effW * 0.88, halfL * 0.78);
  scratchHoodGeo.rotateX(-Math.PI / 2);
  disposables.push(scratchMat, scratchHoodGeo);
  const scratchHood = new THREE.Mesh(scratchHoodGeo, scratchMat);
  scratchHood.position.set(0, hoodRestY + 0.032, hoodRestZ);
  scratchHood.rotation.x = hoodRestRotX;
  scratchHood.visible = false;
  bodyGroup.add(scratchHood);

  // 4. Curved Sculpted Wheel-Arch Fender Flares
  const archTube = custom.bodyKit === 'widebody' || custom.bodyKit === 'track' ? 0.095 : 0.06;
  const archGeo = new THREE.TorusGeometry(g.wheelRadius * 1.11, archTube, 10, 24, Math.PI * 1.05);
  archGeo.rotateY(Math.PI / 2);
  disposables.push(archGeo);
  for (const wz of [g.wheelbase / 2, -g.wheelbase / 2]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, paintMat);
      arch.position.set(side * (effW * 0.5 + archTube * 0.12), g.wheelRadius * 0.96, wz);
      arch.rotation.x = -0.025;
      arch.castShadow = true;
      bodyGroup.add(arch);
    }
  }

  // Dark wheel well liners
  const wellGeo = new THREE.CylinderGeometry(g.wheelRadius * 1.06, g.wheelRadius * 1.06, effW + 0.01, 22);
  wellGeo.rotateZ(Math.PI / 2);
  disposables.push(wellGeo);
  for (const wz of [g.wheelbase / 2, -g.wheelbase / 2]) {
    const well = new THREE.Mesh(wellGeo, trimMat);
    well.position.set(0, g.wheelRadius, wz);
    bodyGroup.add(well);
  }

  // 5. Front Bumper & Signature Archetype Grilles
  const frontBumperGroup = new THREE.Group();
  const frontZ = halfL + 0.02;

  if (isCLS) {
    // Iconic CLS 500 recessed dark shield grille + twin chrome horizontal louvres + central three-pointed star emblem!
    const shieldW = effW * 0.44;
    const shieldH = g.noseHeight * 0.34;
    const frameGeo = new THREE.BoxGeometry(shieldW + 0.06, shieldH + 0.05, 0.14);
    const innerGeo = new THREE.BoxGeometry(shieldW, shieldH, 0.15);
    const louvreGeo = new THREE.BoxGeometry(shieldW - 0.02, 0.026, 0.16);
    disposables.push(frameGeo, innerGeo, louvreGeo);
    const frame = new THREE.Mesh(frameGeo, chromeMat);
    frame.position.set(0, chassisY + g.noseHeight * 0.58, frontZ - 0.03);
    const inner = new THREE.Mesh(innerGeo, trimMat);
    inner.position.set(0, chassisY + g.noseHeight * 0.58, frontZ - 0.02);
    frontBumperGroup.add(frame, inner);
    for (const ly of [-0.042, 0.042]) {
      const lv = new THREE.Mesh(louvreGeo, chromeMat);
      lv.position.set(0, chassisY + g.noseHeight * 0.58 + ly, frontZ - 0.005);
      frontBumperGroup.add(lv);
    }
    const emblem = buildStarEmblem(0.088, chromeMat, trimMat, disposables);
    emblem.position.set(0, chassisY + g.noseHeight * 0.58, frontZ + 0.082);
    frontBumperGroup.add(emblem);

    // Sculpted lower AMG-line bumper mesh intake + side chrome fog blades
    const lowInGeo = new THREE.BoxGeometry(effW * 0.48, g.noseHeight * 0.22, 0.14);
    const fogPktGeo = new THREE.BoxGeometry(effW * 0.19, g.noseHeight * 0.21, 0.14);
    const fogBladeGeo = new THREE.BoxGeometry(effW * 0.16, 0.02, 0.16);
    const fogLampGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.05, 14);
    fogLampGeo.rotateX(Math.PI / 2);
    disposables.push(lowInGeo, fogPktGeo, fogBladeGeo, fogLampGeo);
    const lowIn = new THREE.Mesh(lowInGeo, trimMat);
    lowIn.position.set(0, chassisY + g.noseHeight * 0.22, frontZ - 0.02);
    frontBumperGroup.add(lowIn);
    for (const side of [-1, 1]) {
      const pkt = new THREE.Mesh(fogPktGeo, trimMat);
      pkt.position.set(side * effW * 0.36, chassisY + g.noseHeight * 0.22, frontZ - 0.05);
      pkt.rotation.y = side * -0.18;
      const blade = new THREE.Mesh(fogBladeGeo, chromeMat);
      blade.position.set(side * effW * 0.36, chassisY + g.noseHeight * 0.22, frontZ - 0.03);
      blade.rotation.y = side * -0.18;
      const lamp = new THREE.Mesh(fogLampGeo, drlMat);
      lamp.position.set(side * effW * 0.36, chassisY + g.noseHeight * 0.19, frontZ + 0.02);
      frontBumperGroup.add(pkt, blade, lamp);
    }
  } else if (g.archetype === 'coupe_m') {
    // BMW M4 dual kidney grille with vertical black slats
    const kFrameGeo = new THREE.BoxGeometry(0.28, 0.22, 0.14);
    const kInnerGeo = new THREE.BoxGeometry(0.23, 0.18, 0.15);
    const kSlatGeo = new THREE.BoxGeometry(0.015, 0.17, 0.16);
    disposables.push(kFrameGeo, kInnerGeo, kSlatGeo);
    for (const side of [-1, 1]) {
      const kf = new THREE.Mesh(kFrameGeo, chromeMat);
      kf.position.set(side * 0.19, chassisY + g.noseHeight * 0.45, frontZ - 0.01);
      const ki = new THREE.Mesh(kInnerGeo, trimMat);
      ki.position.set(side * 0.19, chassisY + g.noseHeight * 0.45, frontZ + 0.0);
      frontBumperGroup.add(kf, ki);
      for (let s = -2; s <= 2; s++) {
        const sl = new THREE.Mesh(kSlatGeo, darkChromeMat);
        sl.position.set(side * 0.19 + s * 0.038, chassisY + g.noseHeight * 0.45, frontZ + 0.008);
        frontBumperGroup.add(sl);
      }
    }
  } else if (g.archetype === 'long_hood_gt') {
    // Panamericana vertical chrome grille slats
    const pFrameGeo = new THREE.BoxGeometry(effW * 0.46, g.noseHeight * 0.34, 0.14);
    const pSlatGeo = new THREE.BoxGeometry(0.018, g.noseHeight * 0.31, 0.16);
    disposables.push(pFrameGeo, pSlatGeo);
    const pf = new THREE.Mesh(pFrameGeo, trimMat);
    pf.position.set(0, chassisY + g.noseHeight * 0.44, frontZ - 0.01);
    frontBumperGroup.add(pf);
    for (let s = -5; s <= 5; s++) {
      const sl = new THREE.Mesh(pSlatGeo, chromeMat);
      sl.position.set(s * 0.068, chassisY + g.noseHeight * 0.44, frontZ + 0.012);
      frontBumperGroup.add(sl);
    }
  } else if (g.archetype === 'muscle_wide') {
    // Wide recessed dark Dodge grille bar
    const mGrilleGeo = new THREE.BoxGeometry(effW * 0.84, g.noseHeight * 0.28, 0.16);
    const mLipGeo = new THREE.BoxGeometry(effW * 0.86, 0.025, 0.17);
    disposables.push(mGrilleGeo, mLipGeo);
    const mg = new THREE.Mesh(mGrilleGeo, trimMat);
    mg.position.set(0, chassisY + g.noseHeight * 0.56, frontZ - 0.01);
    const ml = new THREE.Mesh(mLipGeo, darkChromeMat);
    ml.position.set(0, chassisY + g.noseHeight * 0.42, frontZ);
    frontBumperGroup.add(mg, ml);
  } else {
    // Sport / JDM / Exotic wide grille with horizontal aero slats & brake ducts
    const grilleGeo = new THREE.BoxGeometry(effW * 0.56, g.noseHeight * 0.38, 0.16);
    const slatGeo = new THREE.BoxGeometry(effW * 0.54, 0.018, 0.18);
    const ductGeo = new THREE.BoxGeometry(effW * 0.16, g.noseHeight * 0.34, 0.16);
    disposables.push(grilleGeo, slatGeo, ductGeo);
    const grille = new THREE.Mesh(grilleGeo, trimMat);
    grille.position.set(0, chassisY + g.noseHeight * 0.3, frontZ);
    frontBumperGroup.add(grille);
    for (const sy of [-0.05, 0, 0.05]) {
      const slat = new THREE.Mesh(slatGeo, g.archetype === 'jdm_r35' ? darkChromeMat : chromeMat);
      slat.position.set(0, chassisY + g.noseHeight * 0.3 + sy, frontZ + 0.025);
      frontBumperGroup.add(slat);
    }
    for (const side of [-1, 1]) {
      const duct = new THREE.Mesh(ductGeo, trimMat);
      duct.position.set(side * (effW * 0.38), chassisY + g.noseHeight * 0.28, halfL - 0.01);
      duct.rotation.y = side * -0.18;
      frontBumperGroup.add(duct);
    }
  }


  // Front lip splitter (detachable on severe crash)
  const splitterDepth = custom.bodyKit === 'track' ? 0.42 : custom.bodyKit === 'stock' ? (isCLS ? 0.12 : 0.18) : 0.28;
  const splitterGeo = new THREE.BoxGeometry(effW * (custom.bodyKit === 'track' ? 1.04 : 0.96), 0.042, splitterDepth);
  disposables.push(splitterGeo);
  const splitter = new THREE.Mesh(splitterGeo, isCLS && custom.bodyKit === 'stock' ? chromeMat : carbonMat);
  splitter.position.set(0, chassisY + 0.03, halfL - splitterDepth * 0.06);
  frontBumperGroup.add(splitter);
  bodyGroup.add(frontBumperGroup);

  // Side skirts, doors, flush chrome door handles, panel seams & mirrors
  const leftSideGroup = new THREE.Group();
  const rightSideGroup = new THREE.Group();
  const leftMirrorGroup = new THREE.Group();
  const rightMirrorGroup = new THREE.Group();

  const skirtGeo = new THREE.BoxGeometry(0.11, 0.08, g.wheelbase - g.wheelRadius * 1.65);
  const doorDentGeo = new THREE.BoxGeometry(0.055, g.tailHeight * 0.42, g.wheelbase * 0.5);
  const handleGeo = new THREE.BoxGeometry(0.028, 0.032, 0.16);
  const seamGeo = new THREE.BoxGeometry(0.012, g.tailHeight * 0.5, 0.016);
  const mirrorStemGeo = new THREE.BoxGeometry(0.12, 0.036, 0.075);
  const mirrorCapGeo = new THREE.BoxGeometry(0.18, 0.085, 0.155);
  const mirrorBlinkGeo = new THREE.BoxGeometry(0.16, 0.016, 0.03);
  const scoopGeo = new THREE.BoxGeometry(0.075, isCLS ? 0.08 : 0.26, isCLS ? 0.26 : 0.52);
  disposables.push(skirtGeo, doorDentGeo, handleGeo, seamGeo, mirrorStemGeo, mirrorCapGeo, mirrorBlinkGeo, scoopGeo);

  for (const side of [-1, 1]) {
    const sGroup = side === 1 ? leftSideGroup : rightSideGroup;
    const mGroup = side === 1 ? leftMirrorGroup : rightMirrorGroup;

    const skirt = new THREE.Mesh(skirtGeo, custom.bodyKit === 'stock' ? (isCLS ? paintMat : trimMat) : carbonMat);
    skirt.position.set(side * (effW * 0.502), chassisY + 0.05, 0);
    sGroup.add(skirt);

    const doorPanel = new THREE.Mesh(doorDentGeo, paintMat);
    doorPanel.position.set(side * (effW * 0.484), chassisY + g.tailHeight * 0.44, 0.06);
    sGroup.add(doorPanel);

    // Signature CLS 500 dropping flank character line + lower chrome sill accent
    if (isCLS) {
      const sideChromeGeo = new THREE.BoxGeometry(0.02, 0.02, g.wheelbase * 0.62);
      const dropLineGeo = new THREE.BoxGeometry(0.026, 0.026, g.wheelbase * 0.68);
      disposables.push(sideChromeGeo, dropLineGeo);
      const sideChrome = new THREE.Mesh(sideChromeGeo, chromeMat);
      sideChrome.position.set(side * (effW * 0.505), chassisY + 0.22, -0.02);
      const dropLine = new THREE.Mesh(dropLineGeo, paintMat);
      dropLine.position.set(side * (effW * 0.508), beltY - 0.22, -0.04);
      dropLine.rotation.x = 0.082; // graceful downward rear sweep toward haunch!
      sGroup.add(sideChrome, dropLine);
    } else {
      const scoop = new THREE.Mesh(scoopGeo, trimMat);
      scoop.position.set(side * (effW * 0.49), chassisY + 0.46, -0.35);
      sGroup.add(scoop);
    }

    // Flush chrome door handles (4 handles on CLS 500 4-door coupé, 2 on 2-door sports cars!)
    const handleZs = isCLS ? [0.18, -0.78] : [-0.12];
    for (const hz of handleZs) {
      const handle = new THREE.Mesh(handleGeo, chromeMat);
      handle.position.set(side * (effW * 0.508), beltY - 0.085, hz);
      sGroup.add(handle);
    }
    // Crisp door shutlines
    const seamZs = isCLS ? [0.92, -0.08, -1.04] : [0.76, -0.58];
    for (const sz of seamZs) {
      const seam = new THREE.Mesh(seamGeo, trimMat);
      seam.position.set(side * (effW * 0.502), chassisY + g.tailHeight * 0.44, sz);
      sGroup.add(seam);
    }

    // Sculpted side mirrors with glowing amber turn-signal LED strips
    const stem = new THREE.Mesh(mirrorStemGeo, trimMat);
    stem.position.set(side * (cabinW * 0.51 + 0.05), beltY + 0.035, g.cabinOffsetZ + g.cabinLength * 0.22);
    const cap = new THREE.Mesh(mirrorCapGeo, paintMat);
    cap.position.set(side * (cabinW * 0.51 + 0.14), beltY + 0.072, g.cabinOffsetZ + g.cabinLength * 0.21);
    const blink = new THREE.Mesh(mirrorBlinkGeo, amberMat);
    blink.position.set(side * (cabinW * 0.51 + 0.15), beltY + 0.072, g.cabinOffsetZ + g.cabinLength * 0.21 + 0.072);
    mGroup.add(stem, cap, blink);
    sGroup.add(mGroup);
  }
  bodyGroup.add(leftSideGroup, rightSideGroup);

  // Exotic rear louver engine cover visible on Ferrari 488 & Aventador
  if (g.archetype === 'mid_ferrari' || g.archetype === 'wedge_v12') {
    const bayGeo = new THREE.BoxGeometry(cabinW * 0.68, 0.05, 0.92);
    const blockGeo = new THREE.BoxGeometry(0.18, 0.08, 0.68);
    const redValvesMat = new THREE.MeshStandardMaterial({ color: 0xcc1822, roughness: 0.35, metalness: 0.55 });
    disposables.push(bayGeo, blockGeo, redValvesMat);
    const bay = new THREE.Mesh(bayGeo, trimMat);
    bay.position.set(0, chassisY + g.tailHeight * 0.92, -halfL * 0.44);
    bodyGroup.add(bay);
    for (const sx of [-0.18, 0.18]) {
      const vc = new THREE.Mesh(blockGeo, redValvesMat);
      vc.position.set(sx, chassisY + g.tailHeight * 0.94, -halfL * 0.44);
      bodyGroup.add(vc);
    }
  }

  // 6. Rear Bumper Assembly (diffuser + chrome trunk trim bar + oval CLS exhausts)
  const rearBumperGroup = new THREE.Group();

  const diffGeo = new THREE.BoxGeometry(effW * (isCLS ? 0.86 : 0.84), isCLS ? 0.15 : 0.18, 0.24);
  disposables.push(diffGeo);
  const diff = new THREE.Mesh(diffGeo, isCLS ? trimMat : carbonMat);
  diff.position.set(0, chassisY + 0.12, -halfL + 0.052);
  rearBumperGroup.add(diff);

  if (isCLS) {
    // Signature chrome trunk strip bar above license plate + subtle rear star emblem
    const trunkBarGeo = new THREE.BoxGeometry(effW * 0.42, 0.028, 0.045);
    disposables.push(trunkBarGeo);
    const trunkBar = new THREE.Mesh(trunkBarGeo, chromeMat);
    trunkBar.position.set(0, chassisY + g.tailHeight * 0.72, -halfL - 0.005);
    const rEmblem = buildStarEmblem(0.056, chromeMat, trimMat, disposables);
    rEmblem.position.set(0, chassisY + g.tailHeight * 0.81, -halfL + 0.03);
    rEmblem.rotation.y = Math.PI;
    rearBumperGroup.add(trunkBar, rEmblem);
  } else {
    const finGeo = new THREE.BoxGeometry(0.025, 0.16, 0.28);
    disposables.push(finGeo);
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(finGeo, carbonMat);
      fin.position.set(i * (effW * 0.14), chassisY + 0.11, -halfL - 0.06);
      rearBumperGroup.add(fin);
    }
  }
  bodyGroup.add(rearBumperGroup);

  // Exhaust tips (CLS 500 uses iconic wide twin oval chrome exhaust tips!)
  const exhaustFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.065, 0.85, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tipGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.2, 16);
  tipGeo.rotateX(Math.PI / 2);
  if (isCLS) tipGeo.scale(1.65, 0.85, 1.0);
  const boreGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 14);
  boreGeo.rotateX(Math.PI / 2);
  if (isCLS) boreGeo.scale(1.55, 0.78, 1.0);
  disposables.push(flameGeo, flameMat, tipGeo, boreGeo);

  const exPositions =
    g.exhaustCount === 4
      ? g.exhaustCenter
        ? [-0.22, -0.075, 0.075, 0.22]
        : [-effW * 0.34, -effW * 0.25, effW * 0.25, effW * 0.34]
      : g.exhaustCenter
        ? [-0.11, 0.11]
        : [-effW * 0.31, effW * 0.31];

  for (const ex of exPositions) {
    const tip = new THREE.Mesh(tipGeo, chromeMat);
    tip.position.set(ex, chassisY + 0.145, -halfL - 0.08);
    const bore = new THREE.Mesh(boreGeo, trimMat);
    bore.position.set(ex, chassisY + 0.145, -halfL - 0.175);
    bodyGroup.add(tip, bore);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, chassisY + 0.145, -halfL - 0.52);
    flame.visible = false;
    bodyGroup.add(flame);
    exhaustFlames.push(flame);
  }

  // 7. Detailed Headlights, DRL Eyebrows, Projectors & Additive Night Beams
  let headlightLeftMesh: THREE.Mesh | null = null;
  let headlightRightMesh: THREE.Mesh | null = null;
  const beamMat = new THREE.MeshBasicMaterial({
    map: textures.headlightConeMap,
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.ConeGeometry(2.1, 16, 16, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 8);
  disposables.push(beamMat, beamGeo);
  const headlightBeams: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    let hl: THREE.Mesh;
    if (g.headlightStyle === 'cls_almond') {
      // Iconic swept Mercedes CLS almond/boomerang headlight housing with dual projectors & LED eyebrow DRL
      const housingGeo = new THREE.BoxGeometry(0.42, 0.15, 0.26);
      const lensGeo = new THREE.BoxGeometry(0.39, 0.115, 0.08);
      const browGeo = new THREE.BoxGeometry(0.4, 0.024, 0.09);
      const projGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.06, 12);
      projGeo.rotateX(Math.PI / 2);
      disposables.push(housingGeo, lensGeo, browGeo, projGeo);
      const hGroup = new THREE.Group();
      const housing = new THREE.Mesh(housingGeo, trimMat);
      hl = new THREE.Mesh(lensGeo, side === 1 ? headlightLeftMat : headlightRightMat);
      hl.position.z = 0.095;
      const brow = new THREE.Mesh(browGeo, drlMat);
      brow.position.set(0, 0.056, 0.105);
      const p1 = new THREE.Mesh(projGeo, chromeMat);
      p1.position.set(-0.08, -0.01, 0.11);
      const p2 = new THREE.Mesh(projGeo, chromeMat);
      p2.position.set(0.09, -0.005, 0.11);
      hGroup.add(housing, hl, brow, p1, p2);
      hGroup.position.set(side * (halfW * 0.65), chassisY + g.noseHeight * 0.68, halfL - 0.082);
      hGroup.rotation.y = side * 0.42;
      hGroup.rotation.z = side * -0.09;
      bodyGroup.add(hGroup);
    } else if (g.headlightStyle === 'round') {
      const rGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.08, 18);
      rGeo.rotateX(Math.PI / 2);
      disposables.push(rGeo);
      hl = new THREE.Mesh(rGeo, side === 1 ? headlightLeftMat : headlightRightMat);
      hl.position.set(side * (halfW * 0.68), chassisY + g.noseHeight * 0.72, halfL - 0.06);
      bodyGroup.add(hl);
    } else {
      const hlGeo = new THREE.BoxGeometry(0.39, 0.085, 0.16);
      disposables.push(hlGeo);
      hl = new THREE.Mesh(hlGeo, side === 1 ? headlightLeftMat : headlightRightMat);
      hl.position.set(side * (halfW * 0.68), chassisY + g.noseHeight * 0.72, halfL - 0.08);
      if (g.headlightStyle === 'sharp_v' || g.headlightStyle === 'blade' || g.headlightStyle === 'swept') {
        hl.rotation.y = side * 0.26;
        hl.rotation.z = side * -0.14;
      }
      bodyGroup.add(hl);
      // Signature angel-eye halo rings on BMW M4
      if (g.archetype === 'coupe_m') {
        const haloGeo = new THREE.TorusGeometry(0.036, 0.008, 8, 16);
        disposables.push(haloGeo);
        for (const hx of [-0.075, 0.075]) {
          const halo = new THREE.Mesh(haloGeo, drlMat);
          halo.position.set(hx, 0, 0.086);
          hl.add(halo);
        }
      }
      // Dual round quad lamps on Challenger
      if (g.archetype === 'muscle_wide') {
        const chGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 14);
        chGeo.rotateX(Math.PI / 2);
        disposables.push(chGeo);
        for (const hx of [-0.085, 0.085]) {
          const lamp = new THREE.Mesh(chGeo, drlMat);
          lamp.position.set(hx, 0, 0.086);
          hl.add(lamp);
        }
      }
    }

    if (side === 1) headlightLeftMesh = hl;
    else headlightRightMesh = hl;

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * (halfW * 0.68), chassisY + g.noseHeight * 0.66, halfL + 0.06);
    beam.rotation.x = 0.045;
    beam.visible = false;
    bodyGroup.add(beam);
    headlightBeams.push(beam);
  }

  // Taillight signatures
  const tlY = chassisY + g.tailHeight * (isCLS ? 0.7 : 0.74);
  if (g.taillightStyle === 'cls_teardrop') {
    const lensMat=new THREE.MeshPhysicalMaterial({color:0x520714,roughness:.21,clearcoat:1,metalness:.22});
    disposables.push(lensMat);
    for(const side of [-1,1]){
      const light=side===1?brakeLeftMat:brakeRightMat;
      const xy=(t:number,dy:number)=>new THREE.Vector3(side*(.35+.51*t),tlY+dy+.044*t,-halfL-.046+.076*t*t);
      const shell=new THREE.Shape();
      shell.moveTo(0,0);shell.bezierCurveTo(.08,.095,.39,.12,.5,.114);
      shell.bezierCurveTo(.45,-.07,.28,-.095,.04,-.068);shell.closePath();
      const lens=new THREE.ExtrudeGeometry(shell,{depth:.07,bevelSize:.009,bevelThickness:.008,bevelSegments:3});
      const pos=lens.getAttribute('position');
      for(let i=0;i<pos.count;i++)pos.setZ(i,pos.getZ(i)+.076*(pos.getX(i)/.51)**2);
      lens.computeVertexNormals();
      const housing=new THREE.Mesh(lens,lensMat);housing.scale.x=side;
      housing.position.set(side*.35,tlY,-halfL-.012);bodyGroup.add(housing);
      for(const dy of [.032,-.022])rail([xy(.05,dy-.015),xy(.28,dy),xy(.68,dy),xy(.94,dy+.017)],.014,light);
    }
  } else if (g.taillightStyle === 'slim_bar' || g.taillightStyle === 'dodge_bar') {
    const segW = effW * 0.39;
    const barGeo = new THREE.BoxGeometry(segW, g.taillightStyle === 'dodge_bar' ? 0.13 : 0.06, 0.08);
    disposables.push(barGeo);
    const leftBar = new THREE.Mesh(barGeo, brakeLeftMat);
    leftBar.position.set(segW * 0.5, tlY, -halfL + 0.02);
    const rightBar = new THREE.Mesh(barGeo, brakeRightMat);
    rightBar.position.set(-segW * 0.5, tlY, -halfL + 0.02);
    bodyGroup.add(leftBar, rightBar);
  } else if (g.taillightStyle === 'quad_round' || g.taillightStyle === 'twin_round') {
    const rGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16);
    rGeo.rotateX(Math.PI / 2);
    disposables.push(rGeo);
    const xs =
      g.taillightStyle === 'quad_round'
        ? [-halfW * 0.72, -halfW * 0.46, halfW * 0.46, halfW * 0.72]
        : [-halfW * 0.64, halfW * 0.64];
    for (const tx of xs) {
      const lamp = new THREE.Mesh(rGeo, tx > 0 ? brakeLeftMat : brakeRightMat);
      lamp.position.set(tx, tlY, -halfL + 0.02);
      bodyGroup.add(lamp);
    }
  } else {
    const lGeo = new THREE.BoxGeometry(0.4, 0.085, 0.08);
    disposables.push(lGeo);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lGeo, side === 1 ? brakeLeftMat : brakeRightMat);
      lamp.position.set(side * halfW * 0.62, tlY, -halfL + 0.02);
      lamp.rotation.z = side * 0.08;
      bodyGroup.add(lamp);
    }
  }

  const signals=[-1,1].map(side=>{
    const g=new THREE.BoxGeometry(.132,.023,.026);
    disposables.push(g);
    const m=new THREE.Mesh(g,amberMat);
    m.position.set(side*halfW*.74,tlY-.047,-halfL+(isCLS?-.024:-.04));
    m.rotation.y=-side*.47;
    m.visible=false;bodyGroup.add(m);return m;
  });
  // Reverse lights + license plate recess
  const revGeo = new THREE.BoxGeometry(0.18, 0.04, 0.06);
  const plateGeo = new THREE.BoxGeometry(0.54, 0.13, 0.05);
  const face=document.createElement('canvas');face.width=512;face.height=128;
  const pen=face.getContext('2d')!;
  pen.fillStyle='#e9e8df';pen.fillRect(0,0,512,128);pen.fillStyle='#21498b';pen.fillRect(0,0,52,128);
  pen.fillStyle='#141921';pen.font='bold 96px sans-serif';pen.textAlign='center';pen.fillText(isCLS?'CLS 500':'SRX  01',282,99);
  const plateMap=new THREE.CanvasTexture(face);plateMap.colorSpace=THREE.SRGBColorSpace;
  const plateMat=new THREE.MeshStandardMaterial({map:plateMap,emissiveMap:plateMap,emissive:0xffffff,emissiveIntensity:.33,roughness:.44});
  disposables.push(revGeo, plateGeo, plateMat);
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, chassisY + 0.44, -halfL - 0.01);
  rearBumperGroup.add(plate);
  for (const side of [-1, 1]) {
    const rev = new THREE.Mesh(revGeo, reverseLightMat);
    rev.position.set(side * 0.28, tlY - 0.1, -halfL + 0.01);
    bodyGroup.add(rev);
  }

  // 8. Rear Spoiler
  const spoiler = buildSpoiler(
    custom.spoiler,
    effW,
    -halfL,
    chassisY + g.tailHeight - 0.05,
    paintMat,
    carbonMat,
    disposables,
  );
  if (spoiler) bodyGroup.add(spoiler);

  // 9. Four Wheels (Front pivots steer, all spin)
  const trackHalf = effW / 2 - g.wheelWidth * 0.42;
  const frontAxleZ = g.wheelbase / 2;
  const rearZ = -g.wheelbase / 2;
  const caliperColor = isCLS ? 0xb8bec9 : g.archetype === 'mid_ferrari' ? 0xfacc15 : 0xff5a14;

  const flPivot = new THREE.Group();
  flPivot.position.set(trackHalf, g.wheelRadius, frontAxleZ);
  const frPivot = new THREE.Group();
  frPivot.position.set(-trackHalf, g.wheelRadius, frontAxleZ);
  const rlMount = new THREE.Group();
  rlMount.position.set(trackHalf, g.wheelRadius, rearZ);
  const rrMount = new THREE.Group();
  rrMount.position.set(-trackHalf, g.wheelRadius, rearZ);

  const flBuilt = buildWheelUnit(g.wheelRadius, g.wheelWidth, custom.wheels, custom.wheelColor, caliperColor, true, textures, chromeMat, disposables);
  const frBuilt = buildWheelUnit(g.wheelRadius, g.wheelWidth, custom.wheels, custom.wheelColor, caliperColor, false, textures, chromeMat, disposables);
  const rlBuilt = buildWheelUnit(g.wheelRadius, g.wheelWidth, custom.wheels, custom.wheelColor, caliperColor, true, textures, chromeMat, disposables);
  const rrBuilt = buildWheelUnit(g.wheelRadius, g.wheelWidth, custom.wheels, custom.wheelColor, caliperColor, false, textures, chromeMat, disposables);

  flPivot.add(flBuilt.spinGroup, flBuilt.caliperGroup);
  frPivot.add(frBuilt.spinGroup, frBuilt.caliperGroup);
  rlMount.add(rlBuilt.spinGroup, rlBuilt.caliperGroup);
  rrMount.add(rrBuilt.spinGroup, rrBuilt.caliperGroup);
  root.add(flPivot, frPivot, rlMount, rrMount);

  // Persistent damage state cache
  let curFrontDmg = 0;
  let curRearDmg = 0;
  let curLeftDmg = 0;
  let curRightDmg = 0;
  let lastBrakeIntensity = 1.9;
  let lastHeadlightIntensity = 3.1;
  let spoilerDetached = false;
  let splitterDetached = false;

  const syncLightDamage = () => {
    const leftHlBroken = curFrontDmg * 0.7 + curLeftDmg * 0.5 > 42;
    const rightHlBroken = curFrontDmg * 0.7 + curRightDmg * 0.5 > 42;
    headlightLeftMat.emissiveIntensity = leftHlBroken ? 0.05 : lastHeadlightIntensity * (1 - curFrontDmg * 0.004);
    headlightRightMat.emissiveIntensity = rightHlBroken ? 0.05 : lastHeadlightIntensity * (1 - curFrontDmg * 0.004);
    headlightLeftMat.color.setHex(leftHlBroken ? 0x262930 : 0xffffff);
    headlightRightMat.color.setHex(rightHlBroken ? 0x262930 : 0xffffff);
    if (headlightLeftMesh) headlightLeftMesh.rotation.x = leftHlBroken ? 0.18 : 0;
    if (headlightRightMesh) headlightRightMesh.rotation.x = rightHlBroken ? -0.15 : 0;
    if (headlightBeams[0]) headlightBeams[0].visible = headlightBeams[0].visible && !leftHlBroken;
    if (headlightBeams[1]) headlightBeams[1].visible = headlightBeams[1].visible && !rightHlBroken;

    const leftTlBroken = curRearDmg * 0.75 + curLeftDmg * 0.45 > 48;
    const rightTlBroken = curRearDmg * 0.75 + curRightDmg * 0.45 > 48;
    brakeLeftMat.emissiveIntensity = leftTlBroken ? 0.04 : lastBrakeIntensity * (1 - curRearDmg * 0.003);
    brakeRightMat.emissiveIntensity = rightTlBroken ? 0.04 : lastBrakeIntensity * (1 - curRearDmg * 0.003);
  };

  const applyDetailedDamage = (dmg: VehicleDamageState) => {
    const overall = THREE.MathUtils.clamp(dmg.overall / 100, 0, 1);
    const f = THREE.MathUtils.clamp(dmg.front / 100, 0, 1);
    const r = THREE.MathUtils.clamp(dmg.rear / 100, 0, 1);
    const l = THREE.MathUtils.clamp(dmg.left / 100, 0, 1);
    const ri = THREE.MathUtils.clamp(dmg.right / 100, 0, 1);
    const gl = THREE.MathUtils.clamp(dmg.glass / 100, 0, 1);
    const wh = THREE.MathUtils.clamp(dmg.wheels / 100, 0, 1);

    curFrontDmg = dmg.front;
    curRearDmg = dmg.rear;
    curLeftDmg = dmg.left;
    curRightDmg = dmg.right;

    const bendScale =
      carDef.damageProfile === 'steel_muscle' ? 1.24 : carDef.damageProfile === 'carbon_monocoque' ? 0.84 : 1.0;
    const crackScale =
      carDef.damageProfile === 'carbon_monocoque' ? 1.28 : carDef.damageProfile === 'steel_muscle' ? 0.76 : 1.0;

    paintMat.color.copy(basePaintColor).lerp(new THREE.Color(0x212228), overall * 0.42);
    paintMat.roughness = THREE.MathUtils.lerp(roughness, 0.78, overall * 0.72);
    paintMat.clearcoat = THREE.MathUtils.lerp(clearcoat, 0.08, overall * 0.85);
    scratchHood.visible = overall > 0.08 || f > 0.1;
    scratchMat.opacity = Math.min(0.92, Math.max(overall, f) * 0.95 * (carDef.damageProfile === 'carbon_monocoque' ? 1.15 : 1));

    splitterDetached = dmg.front >= 92;
    splitter.visible = !splitterDetached;
    frontBumperGroup.position.set(0, -f * 0.095 * bendScale, -f * 0.16 * bendScale);
    frontBumperGroup.rotation.set(f * 0.14 * bendScale, (l - ri) * 0.07 * bendScale, (ri - l) * 0.085 * bendScale);

    const hoodPop = Math.max(f, dmg.engine / 130);
    hoodDome.position.set(0, hoodRestY + hoodPop * 0.14 * bendScale, hoodRestZ - hoodPop * 0.06);
    hoodDome.rotation.set(hoodRestRotX - hoodPop * 0.24 * bendScale, (ri - l) * 0.05, (l - ri) * 0.06 * bendScale);

    rearBumperGroup.position.set(0, -r * 0.105 * bendScale, r * 0.15 * bendScale);
    rearBumperGroup.rotation.set(-r * 0.15 * bendScale, (l - ri) * 0.06, (l - ri) * 0.075 * bendScale);

    spoilerDetached = Boolean(spoiler) && dmg.rear >= 85;
    if (spoiler) {
      spoiler.visible = !spoilerDetached;
      spoiler.rotation.set(-r * 0.18 * bendScale, (l - ri) * 0.12, (ri - l) * 0.18 * bendScale);
      spoiler.position.y = -r * 0.05;
    }

    leftSideGroup.position.set(-l * 0.11 * bendScale, -l * 0.025, 0);
    leftSideGroup.rotation.z = l * 0.055 * bendScale;
    leftMirrorGroup.rotation.z = l * 0.42;
    leftMirrorGroup.visible = dmg.left < (carDef.damageProfile === 'carbon_monocoque' ? 76 : 88);

    rightSideGroup.position.set(ri * 0.11 * bendScale, -ri * 0.025, 0);
    rightSideGroup.rotation.z = -ri * 0.055 * bendScale;
    rightMirrorGroup.rotation.z = -ri * 0.42;
    rightMirrorGroup.visible = dmg.right < (carDef.damageProfile === 'carbon_monocoque' ? 76 : 88);

    glassCrackMesh.visible = gl > 0.1;
    crackMat.opacity = Math.min(0.96, gl * 1.1 * crackScale);
    glassMat.roughness = THREE.MathUtils.lerp(0.025, 0.36, gl);

    const camberTilt = wh * 0.18;
    flBuilt.spinGroup.rotation.z = -camberTilt * (0.6 + l * 0.6);
    frBuilt.spinGroup.rotation.z = camberTilt * (0.6 + ri * 0.6);
    rlBuilt.spinGroup.rotation.z = -camberTilt * 0.45 * (0.4 + r * 0.6);
    rrBuilt.spinGroup.rotation.z = camberTilt * 0.45 * (0.4 + r * 0.6);

    syncLightDamage();
  };

  return {
    root,
    bodyGroup,
    wheels: {
      flPivot,
      frPivot,
      rlMount,
      rrMount,
      flSpin: flBuilt.spinGroup,
      frSpin: frBuilt.spinGroup,
      rlSpin: rlBuilt.spinGroup,
      rrSpin: rrBuilt.spinGroup,
    },
    paintMat,
    glassMat,
    chromeMat,
    brakeLightMat,
    reverseLightMat,
    headlightMat,
    neonLightMesh,
    neonMat,
    exhaustFlames,
    steeringWheel,
    setBrakeLight: (intensity: number) => {
      lastBrakeIntensity = intensity;
      brakeLightMat.emissiveIntensity = intensity;
      syncLightDamage();
    },
    setReverseLight: (on: boolean) => {
      reverseLightMat.emissiveIntensity = on ? 2.4 : 0;
    },
    setHeadlights: (intensity: number) => {
      lastHeadlightIntensity = intensity;
      headlightMat.emissiveIntensity = intensity;
      syncLightDamage();
    },
    setHeadlightBeams: (visible: boolean, opacity = 0.24) => {
      beamMat.opacity = opacity;
      const leftBroken = curFrontDmg * 0.7 + curLeftDmg * 0.5 > 42;
      const rightBroken = curFrontDmg * 0.7 + curRightDmg * 0.5 > 42;
      if (headlightBeams[0]) headlightBeams[0].visible = visible && !leftBroken;
      if (headlightBeams[1]) headlightBeams[1].visible = visible && !rightBroken;
    },
    indicate:(dir,time)=>{
      const on=time%0.76<.38;
      signals[0].visible=on&&dir>0;signals[1].visible=on&&dir<0;
    },
    setEnvMap: (tex: THREE.Texture | null) => {
      if(paintMat.envMap===tex)return;
      paintMat.envMap = tex;
      glassMat.envMap = tex;
      chromeMat.envMap = tex;
      paintMat.needsUpdate = true;
      glassMat.needsUpdate = true;
      chromeMat.needsUpdate = true;
    },
    setRideHeight: (dropMeters: number) => {
      rideHeightDrop = THREE.MathUtils.clamp(dropMeters, 0, 0.085);
      bodyGroup.position.y = -rideHeightDrop;
    },
    getDetachedState: () => ({ spoiler: spoilerDetached, splitter: splitterDetached }),
    setNitroFlames: (active: boolean, intensity: number) => {
      for (const fl of exhaustFlames) {
        fl.visible = active;
        if (active) {
          const jitter = 0.8 + Math.random() * 0.55;
          fl.scale.set(1, 1, jitter * intensity);
        }
      }
    },
    setDamageVisual: (damagePct: number) => {
      applyDetailedDamage({
        overall: damagePct,
        front: damagePct * 0.9,
        rear: damagePct * 0.5,
        left: damagePct * 0.4,
        right: damagePct * 0.4,
        glass: damagePct * 0.7,
        engine: damagePct * 0.6,
        wheels: damagePct * 0.5,
      });
    },
    applyDetailedDamage,
    dispose: () => {
      plateMap.dispose();
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
