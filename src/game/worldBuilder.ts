import * as THREE from 'three';
import type { WeatherId } from './types';
import type { TextureLibrary } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface RoadSegmentDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface TrafficLane {
  points: { x: number; z: number }[];
  speed: number;
}

export interface SurfaceInfo {
  name: string;
  grip: number;
  dusty: boolean;
}

interface StreamingChunk {
  group: THREE.Group;
  cx: number;
  cz: number;
  radius: number;
}

export interface WorldData {
  cityGroup: THREE.Group;
  garageGroup: THREE.Group;
  colliders: ColliderBox[];
  roadSegments: RoadSegmentDef[];
  streetCircuit: THREE.Vector3[];
  highwayLoop: THREE.Vector3[];
  checkpoints: THREE.Vector3[];
  trafficLanes: TrafficLane[];
  checkpointGate: THREE.Group;
  roadMats: THREE.MeshStandardMaterial[];
  buildingMats: THREE.MeshStandardMaterial[];
  streetLightGlowMat: THREE.MeshBasicMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  applyWeather: (weather: WeatherId, scene: THREE.Scene) => void;
  followSun: (x: number, z: number) => void;
  applyDayNightTime: (t: number, scene: THREE.Scene, isRaining: boolean) => void;
  updateStreaming: (px: number, pz: number, drawDist: number) => void;
  updateWorldProps: (dt: number, playerX?: number, playerZ?: number, playerSpeed?: number) => void;
  dispose: () => void;
}

export const WORLD_HALF_EXTENT = 1000;
export const GARAGE_STAGE_Y = 180;

// Shared city grid coordinates — every road, building, light, waypoint, and minimap derives from these
const HWY = 260;
const INNER = 130;
const BELTWAY = 760;
const ROAD_W = 24;
const HWY_W = 28;
const BELT_W = 32;

export function getZoneName(x: number, z: number): string {
  if (Math.abs(x) <= 290 && Math.abs(z) <= 290) {
    if (x > 20 && x < 115 && z < -20 && z > -115) return 'Downtown Parking Plaza';
    if (x > 145 && x < 245 && z < -20 && z > -115) return 'Multi-Story Parking Garage';
    if (x < -20 && x > -115 && z > 20 && z < 115) return 'Apex Fuel Pit Stop';
    if (Math.abs(x + 260) < 26 && Math.abs(z) < 85) return 'West Neon Tunnel';
    if (Math.abs(z + 260) < 26 && Math.abs(x) < 95) return 'Harbor Suspension Bridge';
    return 'Downtown District';
  }
  if (Math.abs(z - 760) < 30 && Math.abs(x) < 120) return 'South Beltway Tunnel';
  if (z < -300 && Math.abs(x) < 320) return 'Coastal Causeway & Bay';
  if (x >= 320 && z < -290) return 'Apex Racing Circuit';
  if (x >= 320 && z >= -290 && z <= 310) return 'International Airport';
  if (x >= 320 && z > 310) return 'Industrial Shipping Port';
  if (x <= -320 && z < -300) return 'Alpine Mountain Pass';
  if (x <= -320 && z > 300) return 'Red Rock Desert Highway';
  if (x <= -320) return 'Westside Residences';
  if (Math.abs(x) > 720 || Math.abs(z) > 720) return 'Grand Outer Beltway';
  return 'Metro Connector';
}

export function getSurfaceInfo(x: number, z: number): SurfaceInfo {
  // Check major paved road bands first (inner avenues, highway ring, outer beltway, spurs)
  const onInner =
    (Math.abs(x) <= 278 && (Math.abs(z) <= 13 || Math.abs(Math.abs(z) - INNER) <= 13)) ||
    (Math.abs(z) <= 278 && (Math.abs(x) <= 13 || Math.abs(Math.abs(x) - INNER) <= 13));
  const onHwy =
    (Math.abs(x) <= 278 && Math.abs(Math.abs(z) - HWY) <= 15) ||
    (Math.abs(z) <= 278 && Math.abs(Math.abs(x) - HWY) <= 15);
  const onBelt =
    (Math.abs(x) <= 780 && Math.abs(Math.abs(z) - BELTWAY) <= 18) ||
    (Math.abs(z) <= 780 && Math.abs(Math.abs(x) - BELTWAY) <= 18);
  const onSpur =
    (Math.abs(z) >= 260 && Math.abs(z) <= 760 && (Math.abs(x) <= 15 || Math.abs(Math.abs(x) - HWY) <= 14)) ||
    (Math.abs(x) >= 260 && Math.abs(x) <= 760 && (Math.abs(z) <= 15 || Math.abs(Math.abs(z) - HWY) <= 14));

  if (onInner || onHwy || onBelt || onSpur) {
    return { name: 'Asphalt', grip: 1.0, dusty: false };
  }
  // Dedicated NE racing circuit tarmac
  if (x >= 370 && x <= 670 && z >= -655 && z <= -385) {
    const onTrack =
      Math.abs(z - -640) <= 16 ||
      Math.abs(z - -400) <= 16 ||
      Math.abs(x - 385) <= 16 ||
      Math.abs(x - 655) <= 16;
    if (onTrack) return { name: 'Race Tarmac', grip: 1.06, dusty: false };
    return { name: 'Alpine Grass', grip: 0.72, dusty: true };
  }
  // Airport runway tarmac vs concrete apron
  if (x >= 570 && x <= 630 && z >= -245 && z <= 275) {
    return { name: 'Runway Tarmac', grip: 1.02, dusty: false };
  }
  if (x >= 300 && z >= -290 && z <= 980) {
    return { name: 'Concrete', grip: 0.94, dusty: false };
  }
  if (Math.abs(x) <= 290 && Math.abs(z) <= 290) {
    return { name: 'Concrete', grip: 0.95, dusty: false };
  }
  // SW Desert Sand
  if (x <= -300 && z >= 290) {
    return { name: 'Desert Sand', grip: 0.68, dusty: true };
  }
  // NW Alpine Pass & Westside Grass
  if (x <= -300) {
    return { name: 'Alpine Grass', grip: 0.72, dusty: true };
  }
  return { name: 'Asphalt', grip: 0.98, dusty: false };
}

export const STREET_CIRCUIT_POINTS: THREE.Vector3[] = [
  new THREE.Vector3(0, 0, -INNER),
  new THREE.Vector3(INNER, 0, -INNER),
  new THREE.Vector3(INNER, 0, 0),
  new THREE.Vector3(HWY, 0, 0),
  new THREE.Vector3(HWY, 0, HWY),
  new THREE.Vector3(0, 0, HWY),
  new THREE.Vector3(-INNER, 0, HWY),
  new THREE.Vector3(-INNER, 0, INNER),
  new THREE.Vector3(-HWY, 0, INNER),
  new THREE.Vector3(-HWY, 0, -HWY),
  new THREE.Vector3(-INNER, 0, -HWY),
  new THREE.Vector3(-INNER, 0, -INNER),
];

export const HIGHWAY_LOOP_POINTS: THREE.Vector3[] = [
  new THREE.Vector3(-HWY + 4, 0, -HWY + 4),
  new THREE.Vector3(HWY - 4, 0, -HWY + 4),
  new THREE.Vector3(HWY - 4, 0, HWY - 4),
  new THREE.Vector3(-HWY + 4, 0, HWY - 4),
];

export const CHECKPOINT_ROUTE_POINTS: THREE.Vector3[] = [
  new THREE.Vector3(INNER, 0, -INNER),
  new THREE.Vector3(INNER, 0, 0),
  new THREE.Vector3(INNER, 0, INNER),
  new THREE.Vector3(0, 0, INNER),
  new THREE.Vector3(0, 0, HWY),
  new THREE.Vector3(HWY, 0, HWY),
  new THREE.Vector3(HWY, 0, 0),
  new THREE.Vector3(HWY, 0, -HWY),
  new THREE.Vector3(0, 0, -HWY),
  new THREE.Vector3(-HWY, 0, -HWY),
  new THREE.Vector3(-HWY, 0, 0),
  new THREE.Vector3(0, 0, -INNER),
];

export function buildWorld(textures: TextureLibrary): WorldData {
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const cityGroup = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const roadSegments: RoadSegmentDef[] = [];
  const roadMats: THREE.MeshStandardMaterial[] = [];
  const buildingMats: THREE.MeshStandardMaterial[] = [];

  // Lighting Rig (warm/cool contrast + soft rim)
  const sunLight = new THREE.DirectionalLight(0xffd7a8, 1.8);
  sunLight.position.set(160, 220, 120);
  const sunOffset = sunLight.position.clone();
  const followSun = (x: number, z: number) => {
    sunLight.target.position.set(x, 0, z);
    sunLight.position.copy(sunOffset).add(sunLight.target.position);
  };
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  const sc = 110;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;

  const hemiLight = new THREE.HemisphereLight(0x4b6fa8, 0x161922, 0.75);
  const rimLight = new THREE.DirectionalLight(0x4fa8ff, 0.65);
  rimLight.position.set(-140, 110, -160);

  // Extended natural terrain ground extending beyond 2km world to horizon fog
  const outerGroundGeo = new THREE.PlaneGeometry(4200, 4200);
  outerGroundGeo.rotateX(-Math.PI / 2);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x161a20,
    roughness: 0.94,
    metalness: 0.05,
  });
  disposables.push(outerGroundGeo, outerGroundMat);
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.position.y = -0.22;
  outerGround.receiveShadow = true;
  cityGroup.add(outerGround);

  // Biome Ground Patches (Alpine Grass NW, Desert Sand SW, Industrial Concrete SE, Airport Apron E)
  const addBiomePatch = (x: number, z: number, w: number, d: number, map: THREE.Texture, y = -0.14) => {
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.9,
      metalness: 0.06,
    });
    disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    cityGroup.add(mesh);
  };
  addBiomePatch(-660, -640, 740, 720, textures.grassTerrainMap, -0.12); // NW Mountain Grass
  addBiomePatch(660, -620, 760, 700, textures.grassTerrainMap, -0.12); // NE Race Circuit Grass
  addBiomePatch(-660, 640, 780, 740, textures.desertSandMap, -0.12); // SW Desert Sand
  addBiomePatch(660, 640, 740, 740, textures.industrialConcreteMap, -0.12); // SE Industrial Yard
  addBiomePatch(660, 10, 720, 560, textures.industrialConcreteMap, -0.13); // East Airport Apron
  addBiomePatch(-520, 0, 440, 560, textures.grassTerrainMap, -0.13); // West Residential Lawn

  // Waterfront Ocean Bay on North side (z < -305, framing coastal road)
  const waterGeo = new THREE.PlaneGeometry(4200, 1500);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x071626,
    roughness: 0.16,
    metalness: 0.42,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.65,
  });
  disposables.push(waterGeo, waterMat);
  const swell=textures.asphaltNormalMap.clone();
  swell.repeat.set(175,62);swell.needsUpdate=true;disposables.push(swell);
  waterMat.normalMap=swell;
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(0, -0.1, -1100);
  cityGroup.add(water);

  // HD Panoramic Sky Dome (enlarged for 2km open world)
  const skyGeo = new THREE.SphereGeometry(2050, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyMaps.night_neon,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  disposables.push(skyGeo, skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name='Sky fallback';
  skyDome.scale.setScalar(.29);
  skyDome.frustumCulled=false;
  skyDome.onBeforeRender=(_r,_s,c)=>{skyDome.position.copy(c.position); skyDome.updateMatrixWorld();};
  cityGroup.add(skyDome);

  // Concrete city deck base
  const deckGeo = new THREE.PlaneGeometry(HWY * 2 + 120, HWY * 2 + 120);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalkMap,
    roughness: 0.85,
    metalness: 0.08,
  });
  disposables.push(deckGeo, deckMat);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = -0.04;
  deck.receiveShadow = true;
  cityGroup.add(deck);

  // Helper to create road strips without Z-fighting
  const makeRoadStrip = (
    x: number,
    z: number,
    width: number,
    length: number,
    isHorizontal: boolean,
    isHighway: boolean,
  ) => {
    const tex = (isHighway ? textures.highwayMap : textures.asphaltMap).clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, Math.max(1, Math.round(length / 28)));
    const rTex = textures.asphaltRoughness.clone();
    rTex.needsUpdate = true;
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    rTex.repeat.set(1, Math.max(1, Math.round(length / 32)));
    const nTex = textures.asphaltNormalMap.clone();
    nTex.needsUpdate = true;
    nTex.wrapS = THREE.RepeatWrapping;
    nTex.wrapT = THREE.RepeatWrapping;
    nTex.repeat.set(1, Math.max(1, Math.round(length / 22)));

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughnessMap: rTex,
      normalMap: nTex,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughness: 0.65,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    roadMats.push(mat);
    disposables.push(mat,tex,rTex,nTex);

    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    if (isHorizontal) geo.rotateY(Math.PI / 2);
    disposables.push(geo);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, isHighway ? 0.03 : 0.02, z);
    mesh.receiveShadow = true;
    cityGroup.add(mesh);

    if (isHorizontal) {
      roadSegments.push({ x1: x - length / 2, z1: z, x2: x + length / 2, z2: z, width });
    } else {
      roadSegments.push({ x1: x, z1: z - length / 2, x2: x, z2: z + length / 2, width });
    }
  };

  // Perimeter Highway Ring (±HWY)
  const hwySpan = HWY * 2 + HWY_W;
  makeRoadStrip(0, -HWY, HWY_W, hwySpan, true, true); // North Waterfront Bridge Highway
  makeRoadStrip(0, HWY, HWY_W, hwySpan, true, true); // South Highway
  makeRoadStrip(-HWY, 0, HWY_W, hwySpan, false, true); // West Tunnel Highway
  makeRoadStrip(HWY, 0, HWY_W, hwySpan, false, true); // East Highway

  // Grand Outer Beltway Highway (±BELTWAY = ±760m, connecting all 10 biomes!)
  const beltSpan = BELTWAY * 2 + BELT_W;
  makeRoadStrip(0, -BELTWAY, BELT_W, beltSpan, true, true); // North Coastal Causeway Beltway
  makeRoadStrip(0, BELTWAY, BELT_W, beltSpan, true, true); // South Desert-Industrial Beltway
  makeRoadStrip(-BELTWAY, 0, BELT_W, beltSpan, false, true); // West Mountain-Desert Beltway
  makeRoadStrip(BELTWAY, 0, BELT_W, beltSpan, false, true); // East Airport-Circuit Beltway

  // Connector Expressways joining Downtown Core to Outer Beltway
  makeRoadStrip(0, -510, HWY_W, 500, false, true); // North Bay Bridge Spur
  makeRoadStrip(0, 510, HWY_W, 500, false, true); // South Highway Spur
  makeRoadStrip(-510, 0, HWY_W, 500, true, true); // West Residential Spur
  makeRoadStrip(510, 0, HWY_W, 500, true, true); // East Airport Access Road
  makeRoadStrip(-510, -HWY, ROAD_W, 500, true, false); // NW Pass Connector
  makeRoadStrip(510, -HWY, ROAD_W, 500, true, false); // NE Circuit Connector
  makeRoadStrip(-510, HWY, ROAD_W, 500, true, false); // SW Desert Connector
  makeRoadStrip(510, HWY, ROAD_W, 500, true, false); // SE Industrial Connector
  makeRoadStrip(-HWY, 510, ROAD_W, 500, false, false); // South-West Connector
  makeRoadStrip(HWY, 510, ROAD_W, 500, false, false); // South-East Connector
  makeRoadStrip(-HWY, -510, ROAD_W, 500, false, false); // North-West Connector
  makeRoadStrip(HWY, -510, ROAD_W, 500, false, false); // North-East Connector

  // Inner City Avenues (-INNER, 0, +INNER)
  const innerSpan = HWY * 2;
  for (const coord of [-INNER, 0, INNER]) {
    makeRoadStrip(0, coord, ROAD_W, innerSpan, true, false);
    makeRoadStrip(coord, 0, ROAD_W, innerSpan, false, false);
  }

  // Intersection patches so road markings don't fight weirdly
  const patchMat = new THREE.MeshStandardMaterial({
    map: new THREE.TextureLoader().load('/media/diff.jpg', t=>{t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;}),
    color: 0x888f98,
    normalMap:textures.asphaltNormalMap,normalScale:new THREE.Vector2(.26,.26),roughnessMap:textures.asphaltRoughness,
    roughness: 0.62,
    metalness: 0.16,
  });
  roadMats.push(patchMat);
  disposables.push(patchMat,patchMat.map!);
  const gridCoords = [-HWY, -INNER, 0, INNER, HWY];
  for(const tex of [patchMat.map!]){tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(3,3);}
  const patchGeo = new THREE.PlaneGeometry(ROAD_W + 2, ROAD_W + 2);
  patchGeo.rotateX(-Math.PI / 2);
  disposables.push(patchGeo);
  for (const gx of gridCoords) {
    for (const gz of gridCoords) {
      const p = new THREE.Mesh(patchGeo, patchMat);
      const isHwyNode = Math.abs(gx) === HWY || Math.abs(gz) === HWY;
      p.scale.setScalar(isHwyNode ? 1.15 : 1);
      p.position.set(gx, 0.042, gz);
      p.receiveShadow = true;
      cityGroup.add(p);
    }
  }

  // Pedestrian crosswalk zebra stripes around downtown intersections
  const cwGeo = new THREE.PlaneGeometry(ROAD_W * 0.82, 4.4);
  cwGeo.rotateX(-Math.PI / 2);
  const cwMat = new THREE.MeshBasicMaterial({
    map: textures.crosswalkMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(cwGeo, cwMat);
  for (const gx of [-INNER, 0, INNER]) {
    for (const gz of [-INNER, 0, INNER]) {
      for (const side of [-1, 1]) {
        const c1 = new THREE.Mesh(cwGeo, cwMat);
        c1.position.set(gx, 0.055, gz + side * (ROAD_W * 0.56));
        const c2 = new THREE.Mesh(cwGeo, cwMat);
        c2.rotation.y = Math.PI / 2;
        c2.position.set(gx + side * (ROAD_W * 0.56), 0.055, gz);
        cityGroup.add(c1, c2);
      }
    }
  }

  // Architectural skyscraper & masonry materials (glass reflects crisply, limestone & brick stay matte!)
  for (let i = 0; i < textures.buildingFacades.length; i++) {
    const f = textures.buildingFacades[i];
    const isMasonry = i === 2 || i === 4;
    const bm = new THREE.MeshStandardMaterial({
      map: f.map,
      emissiveMap: f.emissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.62,
      normalMap: textures.buildingNormalMap,
      normalScale: new THREE.Vector2(isMasonry ? 0.95 : 0.65, isMasonry ? 0.95 : 0.65),
      roughness: isMasonry ? 0.86 : 0.28,
      metalness: isMasonry ? 0.06 : 0.56,
    });
    buildingMats.push(bm);
    disposables.push(bm);
  }
  const storefrontMat = new THREE.MeshStandardMaterial({
    map: textures.storefrontMap,
    emissiveMap: textures.storefrontEmissive,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.72,
    roughness: 0.3,
    metalness: 0.3,
  });
  buildingMats.push(storefrontMat);
  const aoSkirtMat = new THREE.MeshBasicMaterial({
    color: 0x05070b,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.78,
    metalness: 0.3,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff451a });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262b36,
    roughness: 0.4,
    metalness: 0.72,
  });
  const streetLightGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd7a3 });
  disposables.push(storefrontMat, aoSkirtMat, roofMat, beaconMat, trimSteelMat, streetLightGlowMat);

  // Build City Blocks between avenues
  const blockCenters = [-195, -65, 65, 195];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Reserve special districts:
  // (65, -65) = Parking Plaza, (-65, 65) = Gas Station + Pit Area
  for (let bi = 0; bi < blockCenters.length; bi++) {
    for (let bj = 0; bj < blockCenters.length; bj++) {
      const cx = blockCenters[bi];
      const cz = blockCenters[bj];

      // Elevated block sidewalk curb
      const curbGeo = new THREE.BoxGeometry(92, 0.24, 92);
      disposables.push(curbGeo);
      const curb = new THREE.Mesh(curbGeo, deckMat);
      curb.position.set(cx, 0.08, cz);
      curb.receiveShadow = true;
      cityGroup.add(curb);

      if (cx === 65 && cz === -65) {
        // PARKING PLAZA (open drivable area for donuts/drifting!)
        const parkLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
        disposables.push(parkLineMat);
        const lineGeo = new THREE.PlaneGeometry(0.35, 12);
        lineGeo.rotateX(-Math.PI / 2);
        disposables.push(lineGeo);
        for (let sx = -32; sx <= 32; sx += 8) {
          const l1 = new THREE.Mesh(lineGeo, parkLineMat);
          l1.position.set(cx + sx, 0.22, cz - 24);
          const l2 = new THREE.Mesh(lineGeo, parkLineMat);
          l2.position.set(cx + sx, 0.22, cz + 24);
          cityGroup.add(l1, l2);
        }
        // Corner concrete bollards
        const bolGeo = new THREE.CylinderGeometry(0.45, 0.5, 1.2, 10);
        disposables.push(bolGeo);
        for (const [bx, bz] of [
          [-38, -38],
          [38, -38],
          [-38, 38],
          [38, 38],
        ]) {
          const bol = new THREE.Mesh(bolGeo, trimSteelMat);
          bol.position.set(cx + bx, 0.8, cz + bz);
          cityGroup.add(bol);
        }
        continue;
      }

      if (cx === -65 && cz === 65) {
        // GAS STATION & PIT STOP (drive-through canopy!)
        const canopyGeo = new THREE.BoxGeometry(36, 1.6, 18);
        const fasciaGeo = new THREE.BoxGeometry(36.3, 2.1, 0.4);
        const signMat = new THREE.MeshBasicMaterial({ map: textures.gasSignMap });
        const pillarGeo = new THREE.BoxGeometry(1.1, 7.2, 1.1);
        const pumpGeo = new THREE.BoxGeometry(1.2, 2.1, 2.0);
        const pumpAccentMat = new THREE.MeshStandardMaterial({
          color: 0xff6b1a,
          roughness: 0.35,
          metalness: 0.3,
        });
        disposables.push(canopyGeo, fasciaGeo, signMat, pillarGeo, pumpGeo, pumpAccentMat);

        const canopy = new THREE.Mesh(canopyGeo, trimSteelMat);
        canopy.position.set(cx, 7.2, cz);
        canopy.castShadow = true;
        cityGroup.add(canopy);

        for (const sz of [-9.1, 9.1]) {
          const sign = new THREE.Mesh(fasciaGeo, signMat);
          sign.position.set(cx, 7.4, cz + sz);
          if (sz < 0) sign.rotation.y = Math.PI;
          cityGroup.add(sign);
        }

        // Glow under canopy
        const glowGeo = new THREE.PlaneGeometry(32, 14);
        glowGeo.rotateX(Math.PI / 2);
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xfff3d9,
          transparent: true,
          opacity: 0.85,
        });
        disposables.push(glowGeo, glowMat);
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.set(cx, 6.35, cz);
        cityGroup.add(glow);

        for (const px of [-14, 0, 14]) {
          const pillar = new THREE.Mesh(pillarGeo, trimSteelMat);
          pillar.position.set(cx + px, 3.6, cz);
          cityGroup.add(pillar);
          colliders.push({
            minX: cx + px - 0.8,
            maxX: cx + px + 0.8,
            minZ: cz - 0.8,
            maxZ: cz + 0.8,
            label: 'gas_pillar',
          });
        }
        for (const px of [-7, 7]) {
          const pump = new THREE.Mesh(pumpGeo, pumpAccentMat);
          pump.position.set(cx + px, 1.15, cz);
          cityGroup.add(pump);
        }
        continue;
      }

      if (cx === 195 && cz === -65) {
        // MULTI-STORY PARKING GARAGE (open concrete decks, pillars, glowing edge lighting)
        const deckSlabGeo = new THREE.BoxGeometry(66, 0.9, 52);
        const railEdgeGeo = new THREE.BoxGeometry(66.4, 1.1, 0.7);
        const pgPillarGeo = new THREE.BoxGeometry(1.5, 19, 1.5);
        const stripLightGeo = new THREE.BoxGeometry(58, 0.35, 0.45);
        const concreteDeckMat = new THREE.MeshStandardMaterial({
          map: textures.industrialConcreteMap,
          color: 0x8b95a5,
          roughness: 0.82,
          metalness: 0.14,
        });
        const orangeStripMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
        disposables.push(deckSlabGeo, railEdgeGeo, pgPillarGeo, stripLightGeo, concreteDeckMat, orangeStripMat);

        for (let floor = 1; floor <= 4; floor++) {
          const fy = floor * 4.6;
          const slab = new THREE.Mesh(deckSlabGeo, concreteDeckMat);
          slab.position.set(cx, fy, cz);
          slab.receiveShadow = true;
          cityGroup.add(slab);
          for (const sz of [-25.8, 25.8]) {
            const rail = new THREE.Mesh(railEdgeGeo, trimSteelMat);
            rail.position.set(cx, fy + 1.0, cz + sz);
            cityGroup.add(rail);
            const glowStrip = new THREE.Mesh(stripLightGeo, orangeStripMat);
            glowStrip.position.set(cx, fy - 0.52, cz + sz * 0.99);
            cityGroup.add(glowStrip);
          }
        }
        for (const px of [-28, -9, 9, 28]) {
          for (const pz of [-22, 0, 22]) {
            const col = new THREE.Mesh(pgPillarGeo, concreteDeckMat);
            col.position.set(cx + px, 9.5, cz + pz);
            cityGroup.add(col);
          }
        }
        // Entrance ramp sign board facing West avenue
        const pgSignGeo = new THREE.BoxGeometry(1.0, 2.6, 18);
        const pgSignMat = new THREE.MeshBasicMaterial({ map: textures.gasSignMap });
        disposables.push(pgSignGeo, pgSignMat);
        const pgSign = new THREE.Mesh(pgSignGeo, pgSignMat);
        pgSign.position.set(cx - 33.6, 5.2, cz);
        cityGroup.add(pgSign);
        colliders.push({
          minX: cx - 32,
          maxX: cx + 32,
          minZ: cz - 25,
          maxZ: cz + 25,
          label: 'parking_garage',
        });
        continue;
      }

      // Skyscraper Cluster (2–3 towers per block for dramatic urban skyline)
      const isDowntown = Math.abs(cx) < 120 && Math.abs(cz) < 120;
      const subLayout =
        rand() > 0.35
          ? [
              { ox: -20, oz: -18, w: 34, d: 34, h: (isDowntown ? 68 : 42) + rand() * 58 },
              { ox: 20, oz: 18, w: 32, d: 32, h: (isDowntown ? 52 : 34) + rand() * 44 },
            ]
          : [
              { ox: 0, oz: 0, w: 54, d: 52, h: (isDowntown ? 86 : 48) + rand() * 68 },
            ];

      for (const b of subLayout) {
        const facadeCount = textures.buildingFacades.length;
        const mat = buildingMats[Math.floor(rand() * facadeCount)];
        const bGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
        disposables.push(bGeo);
        const tower = new THREE.Mesh(bGeo, [mat, mat, roofMat, roofMat, mat, mat]);
        tower.position.set(cx + b.ox, b.h / 2 + 0.1, cz + b.oz);
        tower.castShadow = isDowntown;
        tower.receiveShadow = true;
        cityGroup.add(tower);

        // Ground-floor illuminated storefront podium + dark base AO skirt (street-level realism!)
        const podGeo = new THREE.BoxGeometry(b.w + 1.4, 6.2, b.d + 1.4);
        const skirtGeo = new THREE.PlaneGeometry(b.w + 5.6, b.d + 5.6);
        skirtGeo.rotateX(-Math.PI / 2);
        disposables.push(podGeo, skirtGeo);
        const pod = new THREE.Mesh(podGeo, [storefrontMat, storefrontMat, roofMat, roofMat, storefrontMat, storefrontMat]);
        pod.position.set(cx + b.ox, 3.2, cz + b.oz);
        const aoSkirt = new THREE.Mesh(skirtGeo, aoSkirtMat);
        aoSkirt.position.set(cx + b.ox, 0.215, cz + b.oz);
        cityGroup.add(pod, aoSkirt);

        // Architectural setback crown + rooftop mechanical HVAC penthouse
        if (b.h > 48) {
          const crownH = 12 + rand() * 14;
          const crownGeo = new THREE.BoxGeometry(b.w * 0.62, crownH, b.d * 0.62);
          const hvacGeo = new THREE.BoxGeometry(b.w * 0.22, 3.4, b.d * 0.2);
          disposables.push(crownGeo, hvacGeo);
          const crown = new THREE.Mesh(crownGeo, [mat, mat, roofMat, roofMat, mat, mat]);
          crown.position.set(cx + b.ox, b.h + crownH / 2, cz + b.oz);
          const hvac = new THREE.Mesh(hvacGeo, trimSteelMat);
          hvac.position.set(cx + b.ox + b.w * 0.12, b.h + crownH + 1.7, cz + b.oz - b.d * 0.08);
          cityGroup.add(crown, hvac);

          // Spire beacon
          if (rand() > 0.45) {
            const spireGeo = new THREE.CylinderGeometry(0.18, 0.45, 16, 8);
            const dotGeo = new THREE.SphereGeometry(0.8, 8, 8);
            disposables.push(spireGeo, dotGeo);
            const spire = new THREE.Mesh(spireGeo, trimSteelMat);
            spire.position.set(cx + b.ox, b.h + crownH + 8, cz + b.oz);
            const dot = new THREE.Mesh(dotGeo, beaconMat);
            dot.position.set(cx + b.ox, b.h + crownH + 16, cz + b.oz);
            cityGroup.add(spire, dot);
          }
        }

        // Exact collision box matching tower footprint
        colliders.push({
          minX: cx + b.ox - b.w / 2,
          maxX: cx + b.ox + b.w / 2,
          minZ: cz + b.oz - b.d / 2,
          maxZ: cz + b.oz + b.d / 2,
          label: 'building',
        });
      }
    }
  }

  // LANDMARK 1: Neon Highway Tunnel on West Highway (x = -HWY, z = -90..90)
  const tunnelLen = 150;
  const tunnelW = HWY_W + 4;
  const tunnelH = 12.5;
  const tunnelWallGeo = new THREE.BoxGeometry(2.6, tunnelH, tunnelLen);
  const tunnelRoofGeo = new THREE.BoxGeometry(tunnelW + 5.2, 2.4, tunnelLen);
  const tunnelStripGeo = new THREE.BoxGeometry(0.6, 0.5, tunnelLen - 6);
  const tunnelMat = new THREE.MeshStandardMaterial({
    color: 0x1b202b,
    roughness: 0.58,
    metalness: 0.45,
  });
  const tunnelNeonOrange = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
  const tunnelNeonCyan = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
  disposables.push(tunnelWallGeo, tunnelRoofGeo, tunnelStripGeo, tunnelMat, tunnelNeonOrange, tunnelNeonCyan);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(tunnelWallGeo, tunnelMat);
    wall.position.set(-HWY + side * (tunnelW / 2 + 1.3), tunnelH / 2, 0);
    cityGroup.add(wall);
    colliders.push({
      minX: -HWY + side * (tunnelW / 2 + 1.3) - 1.3,
      maxX: -HWY + side * (tunnelW / 2 + 1.3) + 1.3,
      minZ: -tunnelLen / 2,
      maxZ: tunnelLen / 2,
      label: 'tunnel_wall',
    });

    const strip = new THREE.Mesh(tunnelStripGeo, side === -1 ? tunnelNeonOrange : tunnelNeonCyan);
    strip.position.set(-HWY + side * (tunnelW / 2 - 0.1), 5.6, 0);
    cityGroup.add(strip);
  }
  const tunnelRoof = new THREE.Mesh(tunnelRoofGeo, tunnelMat);
  tunnelRoof.position.set(-HWY, tunnelH + 1.2, 0);
  cityGroup.add(tunnelRoof);

  // Overhead ring arches inside tunnel
  const archBarGeo = new THREE.BoxGeometry(tunnelW - 1, 0.35, 0.8);
  disposables.push(archBarGeo);
  for (let tz = -65; tz <= 65; tz += 22) {
    const ab = new THREE.Mesh(archBarGeo, streetLightGlowMat);
    ab.position.set(-HWY, tunnelH - 0.35, tz);
    cityGroup.add(ab);
  }

  // LANDMARK 2: Cable-Stayed Harbor Bridge Pylons on North Highway (z = -HWY)
  const pylonGeo = new THREE.BoxGeometry(3.2, 58, 3.2);
  const crossBeamGeo = new THREE.BoxGeometry(3.2, 2.6, HWY_W + 10);
  disposables.push(pylonGeo, crossBeamGeo);
  const cableMat = new THREE.LineBasicMaterial({ color: 0x94a3b8 });
  disposables.push(cableMat);
  for (const bx of [-65, 65]) {
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(pylonGeo, trimSteelMat);
      pylon.position.set(bx, 29, -HWY + side * (HWY_W / 2 + 3.2));
      cityGroup.add(pylon);
      // Orange crown strip
      const tip = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 3.6), tunnelNeonOrange);
      disposables.push(tip.geometry);
      tip.position.set(bx, 56, -HWY + side * (HWY_W / 2 + 3.2));
      cityGroup.add(tip);

      // Stay cables fanning down to bridge deck
      for (const span of [-42, -28, -14, 14, 28, 42]) {
        const pts = [
          new THREE.Vector3(bx, 52, -HWY + side * (HWY_W / 2 + 3.2)),
          new THREE.Vector3(bx + span, 1.2, -HWY + side * (HWY_W / 2 + 1.5)),
        ];
        const cGeo = new THREE.BufferGeometry().setFromPoints(pts);
        disposables.push(cGeo);
        cityGroup.add(new THREE.Line(cGeo, cableMat));
      }
    }
    const cross = new THREE.Mesh(crossBeamGeo, trimSteelMat);
    cross.position.set(bx, 46, -HWY);
    cityGroup.add(cross);
  }

  // LANDMARK 3: Start/Finish Racing Arch at (0, 0, -INNER)
  const archPostGeo = new THREE.BoxGeometry(1.4, 11, 1.4);
  const archTopGeo = new THREE.BoxGeometry(3.2, 2.8, ROAD_W + 4);
  const startBannerMat = new THREE.MeshBasicMaterial({ map: textures.startBannerMap });
  disposables.push(archPostGeo, archTopGeo, startBannerMat);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(archPostGeo, trimSteelMat);
    post.position.set(0, 5.5, -INNER + side * (ROAD_W / 2 + 1.4));
    cityGroup.add(post);
  }
  const archTop = new THREE.Mesh(archTopGeo, startBannerMat);
  archTop.position.set(0, 10.6, -INNER);
  cityGroup.add(archTop);

  // Highway Billboards
  const bbGeo = new THREE.BoxGeometry(20, 9.5, 0.8);
  const bbPostGeo = new THREE.CylinderGeometry(0.5, 0.6, 11, 10);
  disposables.push(bbGeo, bbPostGeo);
  const bbSpots = [
    { x: 185, z: -286, rot: 0, idx: 0 },
    { x: -185, z: 286, rot: Math.PI, idx: 1 },
    { x: 286, z: 120, rot: -Math.PI / 2, idx: 2 },
    { x: 18, z: -158, rot: -Math.PI / 2, idx: 0 },
  ];
  for (const spot of bbSpots) {
    const bMat = new THREE.MeshBasicMaterial({ map: textures.billboardMaps[spot.idx] });
    disposables.push(bMat);
    const board = new THREE.Mesh(bbGeo, [trimSteelMat, trimSteelMat, trimSteelMat, trimSteelMat, bMat, bMat]);
    board.position.set(spot.x, 14, spot.z);
    board.rotation.y = spot.rot;
    const post = new THREE.Mesh(bbPostGeo, trimSteelMat);
    post.position.set(spot.x, 5.5, spot.z);
    cityGroup.add(board, post);
  }

  // Instanced Street Lights along avenues & highway
  const polePositions: { x: number; z: number; yaw: number }[] = [];
  for (let p = -220; p <= 220; p += 55) {
    if (Math.abs(p) < 18) continue;
    polePositions.push({ x: p, z: -INNER - 13.5, yaw: 0 });
    polePositions.push({ x: p, z: INNER + 13.5, yaw: Math.PI });
    polePositions.push({ x: p, z: HWY + 15.5, yaw: Math.PI });
    if (Math.abs(p) > 85) {
      polePositions.push({ x: -HWY - 15.5, z: p, yaw: Math.PI / 2 });
    }
    polePositions.push({ x: HWY + 15.5, z: p, yaw: -Math.PI / 2 });
  }
  const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 9.5, 6);
  const armGeo = new THREE.BoxGeometry(0.2, 0.22, 2.8);
  const lampHeadGeo = new THREE.BoxGeometry(0.7, 0.16, 1.3);
  disposables.push(poleGeo, armGeo, lampHeadGeo);

  const polesInst = new THREE.InstancedMesh(poleGeo, trimSteelMat, polePositions.length);
  const armsInst = new THREE.InstancedMesh(armGeo, trimSteelMat, polePositions.length);
  const lampsInst = new THREE.InstancedMesh(lampHeadGeo, streetLightGlowMat, polePositions.length);
  const poolGeo = new THREE.PlaneGeometry(23, 23);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: textures.lightPoolMap,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.42,
  });
  disposables.push(poolGeo, poolMat);
  const poolsInst = new THREE.InstancedMesh(poolGeo, poolMat, polePositions.length);

  const dummy = new THREE.Object3D();
  polePositions.forEach((pp, i) => {
    dummy.position.set(pp.x, 4.75, pp.z);
    dummy.rotation.set(0, pp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);

    const dx = Math.sin(pp.yaw) * 1.25;
    const dz = Math.cos(pp.yaw) * 1.25;
    dummy.position.set(pp.x + dx, 9.3, pp.z + dz);
    dummy.updateMatrix();
    armsInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pp.x + dx * 1.65, 9.15, pp.z + dz * 1.65);
    dummy.updateMatrix();
    lampsInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pp.x + dx * 2.2, 0.06, pp.z + dz * 2.2);
    dummy.updateMatrix();
    poolsInst.setMatrixAt(i, dummy.matrix);
  });
  polesInst.instanceMatrix.needsUpdate = true;
  armsInst.instanceMatrix.needsUpdate = true;
  lampsInst.instanceMatrix.needsUpdate = true;
  poolsInst.instanceMatrix.needsUpdate = true;
  polesInst.computeBoundingSphere();
  armsInst.computeBoundingSphere();
  lampsInst.computeBoundingSphere();
  poolsInst.computeBoundingSphere();
  cityGroup.add(polesInst, armsInst, lampsInst, poolsInst);

  // Multi-Species Realistic Trees (Broadleaf Maple/Oak with alpha-cutout leaf cards + Columnar Cypress) + Wind Sway
  interface LeafTreeSpec {
    x: number;
    z: number;
    s: number;
    rot: number;
    phase: number;
    kind: 'broadleaf' | 'cypress';
  }
  const treeSpecs: LeafTreeSpec[] = [];
  for (let p = -230; p <= 230; p += 42) {
    if (Math.abs(p % 130) < 24) continue;
    treeSpecs.push({ x: p, z: 16.5, s: 0.9 + rand() * 0.35, rot: rand() * Math.PI * 2, phase: rand() * 6.28, kind: 'broadleaf' });
    treeSpecs.push({ x: p, z: -16.5, s: 0.9 + rand() * 0.35, rot: rand() * Math.PI * 2, phase: rand() * 6.28, kind: 'broadleaf' });
    treeSpecs.push({ x: p, z: 296, s: 0.95 + rand() * 0.45, rot: rand() * Math.PI * 2, phase: rand() * 6.28, kind: Math.abs(p) % 84 === 0 ? 'cypress' : 'broadleaf' });
    treeSpecs.push({ x: 296, z: p, s: 0.95 + rand() * 0.45, rot: rand() * Math.PI * 2, phase: rand() * 6.28, kind: 'cypress' });
    treeSpecs.push({ x: -296, z: p, s: 0.95 + rand() * 0.45, rot: rand() * Math.PI * 2, phase: rand() * 6.28, kind: 'broadleaf' });
  }
  const broadleafList = treeSpecs.filter((t) => t.kind === 'broadleaf');
  const cypressList = treeSpecs.filter((t) => t.kind === 'cypress');

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.1, 8);
  const branchGeo = new THREE.CylinderGeometry(0.11, 0.18, 2.2, 6);
  const leafCardGeo = new THREE.PlaneGeometry(5.6, 5.2);
  const cypressGeo = new THREE.ConeGeometry(1.45, 8.6, 9);
  const canopyGeo = new THREE.ConeGeometry(2.6, 5.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.barkMap, roughness: 0.95 });
  const leafCardMat = new THREE.MeshStandardMaterial({
    map: textures.leafCanopyMap,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.02,
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x264b34, roughness: 0.88 });
  disposables.push(trunkGeo, branchGeo, leafCardGeo, cypressGeo, canopyGeo, trunkMat, leafCardMat, canopyMat);

  const bTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, broadleafList.length);
  const bBranches = new THREE.InstancedMesh(branchGeo, trunkMat, broadleafList.length * 2);
  // 3 crossed angled leaf cluster cards per tree = airy organic volume from every angle!
  const bLeaves = new THREE.InstancedMesh(leafCardGeo, leafCardMat, broadleafList.length * 3);
  const cTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, cypressList.length));
  const cCones = new THREE.InstancedMesh(cypressGeo, canopyMat, Math.max(1, cypressList.length));
  const tintColor = new THREE.Color();

  broadleafList.forEach((ts, i) => {
    dummy.position.set(ts.x, 2.0 * ts.s, ts.z);
    dummy.rotation.set(0, ts.rot, 0);
    dummy.scale.setScalar(ts.s);
    dummy.updateMatrix();
    bTrunks.setMatrixAt(i, dummy.matrix);

    for (let b = 0; b < 2; b++) {
      const ang = ts.rot + b * Math.PI + 0.4;
      dummy.position.set(ts.x + Math.cos(ang) * 0.6 * ts.s, 4.1 * ts.s, ts.z + Math.sin(ang) * 0.6 * ts.s);
      dummy.rotation.set(Math.sin(ang) * 0.55, ang, Math.cos(ang) * 0.55);
      dummy.scale.setScalar(ts.s);
      dummy.updateMatrix();
      bBranches.setMatrixAt(i * 2 + b, dummy.matrix);
    }

    tintColor.setHSL(0.28 + (rand() - 0.5) * 0.08, 0.34, 0.72 + rand() * 0.28);
    for (let k = 0; k < 3; k++) {
      dummy.position.set(ts.x, (5.4 + (k === 2 ? 0.65 : 0)) * ts.s, ts.z);
      dummy.rotation.set(k === 2 ? 0.32 : 0.08, ts.rot + (k * Math.PI) / 3, 0);
      dummy.scale.setScalar(ts.s * (k === 2 ? 0.88 : 1.0));
      dummy.updateMatrix();
      bLeaves.setMatrixAt(i * 3 + k, dummy.matrix);
      bLeaves.setColorAt(i * 3 + k, tintColor);
    }
  });
  bTrunks.instanceMatrix.needsUpdate = true;
  bBranches.instanceMatrix.needsUpdate = true;
  bLeaves.instanceMatrix.needsUpdate = true;
  if (bLeaves.instanceColor) bLeaves.instanceColor.needsUpdate = true;
  bTrunks.computeBoundingSphere();
  bBranches.computeBoundingSphere();
  bLeaves.frustumCulled = false;
  cityGroup.add(bTrunks, bBranches, bLeaves);

  cypressList.forEach((ts, i) => {
    dummy.position.set(ts.x, 1.8 * ts.s, ts.z);
    dummy.rotation.set(0, ts.rot, 0);
    dummy.scale.setScalar(ts.s * 0.85);
    dummy.updateMatrix();
    cTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ts.x, 5.9 * ts.s, ts.z);
    dummy.scale.setScalar(ts.s);
    dummy.updateMatrix();
    cCones.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.35 + (rand() - 0.5) * 0.04, 0.32, 0.22 + rand() * 0.1);
    cCones.setColorAt(i, tintColor);
  });
  cTrunks.instanceMatrix.needsUpdate = true;
  cCones.instanceMatrix.needsUpdate = true;
  if (cCones.instanceColor) cCones.instanceColor.needsUpdate = true;
  cTrunks.computeBoundingSphere();
  cCones.computeBoundingSphere();
  cityGroup.add(cTrunks, cCones);

  // Instanced Crossed 3D Grass Blade Tufts across parks, lawns, and boulevard verges
  const grassSpots: { x: number; z: number; s: number; rot: number }[] = [];
  for (let i = 0; i < 360; i++) {
    const zone = i % 3;
    let gx = 0;
    let gz = 0;
    if (zone === 0) {
      gx = -335 - rand() * 340;
      gz = -210 + rand() * 420;
      if (Math.abs(gz) < 28) continue;
    } else if (zone === 1) {
      gx = 405 + rand() * 230;
      gz = -610 + rand() * 190;
    } else {
      gx = -270 + rand() * 540;
      gz = rand() > 0.5 ? 290 + rand() * 26 : -290 - rand() * 26;
    }
    grassSpots.push({ x: gx, z: gz, s: 0.75 + rand() * 0.85, rot: rand() * Math.PI * 2 });
  }
  const grassTuftGeo = new THREE.PlaneGeometry(1.55, 0.92);
  const grassTuftMat = new THREE.MeshStandardMaterial({
    map: textures.grassBladeMap,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });
  disposables.push(grassTuftGeo, grassTuftMat);
  const grassInst = new THREE.InstancedMesh(grassTuftGeo, grassTuftMat, grassSpots.length * 2);
  grassSpots.forEach((gs, i) => {
    for (let k = 0; k < 2; k++) {
      dummy.position.set(gs.x, 0.4 * gs.s - 0.08, gs.z);
      dummy.rotation.set(0, gs.rot + k * (Math.PI / 2), 0);
      dummy.scale.setScalar(gs.s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i * 2 + k, dummy.matrix);
      tintColor.setHSL(0.25 + (rand() - 0.5) * 0.08, 0.35, 0.65 + rand() * 0.3);
      grassInst.setColorAt(i * 2 + k, tintColor);
    }
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  cityGroup.add(grassInst);

  // Sidewalk Street Furniture (wooden park benches & modern glass bus shelters along downtown avenues)
  const benchSeatGeo = new THREE.BoxGeometry(2.1, 0.14, 0.65);
  const benchBackGeo = new THREE.BoxGeometry(2.1, 0.52, 0.12);
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x5d4029, roughness: 0.85 });
  const shelterRoofGeo = new THREE.BoxGeometry(4.4, 0.18, 1.9);
  const shelterGlassGeo = new THREE.BoxGeometry(4.2, 2.3, 0.09);
  const shelterGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x8fb3d4, transparent: true, opacity: 0.38, roughness: 0.06, metalness: 0.2 });
  disposables.push(benchSeatGeo, benchBackGeo, benchMat, shelterRoofGeo, shelterGlassGeo, shelterGlassMat);
  for (const bx of [-85, 85, -175, 175]) {
    for (const bz of [-114, 114]) {
      const seat = new THREE.Mesh(benchSeatGeo, benchMat);
      seat.position.set(bx, 0.68, bz);
      const back = new THREE.Mesh(benchBackGeo, benchMat);
      back.position.set(bx, 1.0, bz + (bz < 0 ? -0.26 : 0.26));
      cityGroup.add(seat, back);
    }
  }
  for (const [sx, sz, ry] of [
    [-65, -14.8, 0],
    [65, 14.8, Math.PI],
    [-14.8, -65, Math.PI / 2],
    [14.8, 65, -Math.PI / 2],
  ] as [number, number, number][]) {
    const sh = new THREE.Group();
    const rf = new THREE.Mesh(shelterRoofGeo, trimSteelMat);
    rf.position.y = 2.65;
    const gl = new THREE.Mesh(shelterGlassGeo, shelterGlassMat);
    gl.position.set(0, 1.4, -0.82);
    const bn = new THREE.Mesh(benchSeatGeo, benchMat);
    bn.position.set(0, 0.62, -0.45);
    sh.add(rf, gl, bn);
    sh.position.set(sx, 0.05, sz);
    sh.rotation.y = ry;
    cityGroup.add(sh);
  }

  // Grounded 3D Concrete Curbs lining Downtown Avenues + Highway Overhead Directional Gantry Signs
  const curbGeo = new THREE.BoxGeometry(0.45, 0.22, 18);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5f6672, roughness: 0.9, metalness: 0.05 });
  disposables.push(curbGeo, curbMat);
  const curbPositions: { x: number; z: number; ry: number }[] = [];
  for (const coord of [-INNER, 0, INNER]) {
    for (let p = -234; p <= 234; p += 26) {
      if (Math.abs(p % 130) < 20) continue;
      curbPositions.push({ x: p, z: coord + ROAD_W * 0.5 + 0.22, ry: Math.PI / 2 });
      curbPositions.push({ x: p, z: coord - ROAD_W * 0.5 - 0.22, ry: Math.PI / 2 });
      curbPositions.push({ x: coord + ROAD_W * 0.5 + 0.22, z: p, ry: 0 });
      curbPositions.push({ x: coord - ROAD_W * 0.5 - 0.22, z: p, ry: 0 });
    }
  }
  const curbsInst = new THREE.InstancedMesh(curbGeo, curbMat, curbPositions.length);
  curbPositions.forEach((cp, i) => {
    dummy.position.set(cp.x, 0.09, cp.z);
    dummy.rotation.set(0, cp.ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    curbsInst.setMatrixAt(i, dummy.matrix);
  });
  curbsInst.instanceMatrix.needsUpdate = true;
  curbsInst.computeBoundingSphere();
  cityGroup.add(curbsInst);

  // Overhead highway directional gantry signs with crisp destination plaques
  const makeGantryTex = (line1: string, line2: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0d4f38';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#e6eef8';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(line1, 256, 56);
    ctx.font = '600 28px sans-serif';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(line2, 256, 98);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return tex;
  };
  const gantryPillarGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8);
  const gantryBeamGeo = new THREE.BoxGeometry(HWY_W + 6, 0.42, 0.48);
  const gantrySignGeo = new THREE.BoxGeometry(10.8, 2.55, 0.24);
  disposables.push(gantryPillarGeo, gantryBeamGeo, gantrySignGeo);
  const gantrySpecs: { x: number; z: number; ry: number; l1: string; l2: string }[] = [
    { x: -120, z: -HWY, ry: Math.PI / 2, l1: 'BAYSIDE COAST  →', l2: 'EXIT 1 · DOWNTOWN' },
    { x: 120, z: HWY, ry: Math.PI / 2, l1: 'INDUSTRIAL DOCKS', l2: '← AIRPORT  ·  BELTWAY ↑' },
    { x: -HWY, z: 110, ry: 0, l1: 'CANYON PASS  ↑', l2: 'DESERT HIGHWAY 1.2 KM' },
    { x: HWY, z: -110, ry: 0, l1: 'RACE CIRCUIT  ↑', l2: 'AIRPORT TERMINAL →' },
  ];
  for (const gs of gantrySpecs) {
    const gg = new THREE.Group();
    for (const sx of [-(HWY_W * 0.5 + 1.8), HWY_W * 0.5 + 1.8]) {
      const pil = new THREE.Mesh(gantryPillarGeo, trimSteelMat);
      pil.position.set(sx, 4.3, 0);
      gg.add(pil);
    }
    const beam = new THREE.Mesh(gantryBeamGeo, trimSteelMat);
    beam.position.set(0, 8.2, 0);
    const sMat = new THREE.MeshStandardMaterial({
      map: makeGantryTex(gs.l1, gs.l2),
      roughness: 0.42,
      metalness: 0.15,
    });
    disposables.push(sMat);
    const sign = new THREE.Mesh(gantrySignGeo, [trimSteelMat, trimSteelMat, trimSteelMat, trimSteelMat, sMat, sMat]);
    sign.position.set(0, 7.35, 0.28);
    gg.add(beam, sign);
    gg.position.set(gs.x, 0, gs.z);
    gg.rotation.y = gs.ry;
    cityGroup.add(gg);
  }

  // Instanced Concrete Highway Jersey Barriers
  const barrierGeo = new THREE.BoxGeometry(8.5, 1.05, 0.72);
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88, metalness: 0.1 });
  disposables.push(barrierGeo, barrierMat);
  const bSpots: { x: number; z: number; yaw: number }[] = [];
  for (let p = -220; p <= 220; p += 26) {
    if (Math.abs(p) < 30 || Math.abs(Math.abs(p) - INNER) < 28) continue;
    bSpots.push({ x: p, z: HWY + 14.8, yaw: 0 });
    bSpots.push({ x: p, z: -HWY - 14.8, yaw: 0 });
  }
  const barriersInst = new THREE.InstancedMesh(barrierGeo, barrierMat, bSpots.length);
  bSpots.forEach((bs, i) => {
    dummy.position.set(bs.x, 0.52, bs.z);
    dummy.rotation.set(0, bs.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    barriersInst.setMatrixAt(i, dummy.matrix);
  });
  barriersInst.instanceMatrix.needsUpdate = true;
  barriersInst.computeBoundingSphere();
  cityGroup.add(barriersInst);

  // Subtle balanced accent street light pools (toned down from overly garish neon)
  const neonPoolColors = [0xffcf94, 0x93c5fd, 0xfdba74, 0xbae6fd];
  const neonPoolGeo = new THREE.PlaneGeometry(23, 23);
  neonPoolGeo.rotateX(-Math.PI / 2);
  disposables.push(neonPoolGeo);
  for (let i = 0; i < 8; i++) {
    const npMat = new THREE.MeshBasicMaterial({
      map: textures.neonGlowMap,
      color: neonPoolColors[i % neonPoolColors.length],
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.12,
    });
    disposables.push(npMat);
    const np = new THREE.Mesh(neonPoolGeo, npMat);
    const angle = (i / 8) * Math.PI * 2;
    np.position.set(Math.cos(angle) * INNER, 0.058, Math.sin(angle) * INNER);
    cityGroup.add(np);
  }

  // Outer World Perimeter Highway Guardrails (±BELTWAY outer shoulder)
  const railGeoH = new THREE.BoxGeometry(BELTWAY * 2 + BELT_W + 6, 1.4, 1.4);
  const railGeoV = new THREE.BoxGeometry(1.4, 1.4, BELTWAY * 2 + BELT_W + 6);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.55, metalness: 0.65 });
  disposables.push(railGeoH, railGeoV, railMat);
  const edge = BELTWAY + BELT_W / 2 + 1.5;
  const rN = new THREE.Mesh(railGeoH, railMat);
  rN.position.set(0, 0.7, -edge);
  const rS = new THREE.Mesh(railGeoH, railMat);
  rS.position.set(0, 0.7, edge);
  const rW = new THREE.Mesh(railGeoV, railMat);
  rW.position.set(-edge, 0.7, 0);
  const rE = new THREE.Mesh(railGeoV, railMat);
  rE.position.set(edge, 0.7, 0);
  cityGroup.add(rN, rS, rW, rE);

  // =========================================================================
  // NEW EXPANDED OPEN-WORLD BIOMES (9× AREA: 2,000m × 2,000m)
  // =========================================================================
  const rockMat = new THREE.MeshStandardMaterial({ map: textures.rockMap, roughness: 0.92, metalness: 0.05 });
  const desertRockMat = new THREE.MeshStandardMaterial({
    map: textures.rockMap,
    color: 0xd08c5c,
    roughness: 0.94,
    metalness: 0.04,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6eef6, roughness: 0.75 });
  const industrialWallMat = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.72, metalness: 0.35 });
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.45, metalness: 0.38 });
  const houseWallMats = [
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x7c6f64, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x3d4f5f, roughness: 0.78 }),
  ];
  const roofTerracottaMat = new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.85 });
  const greenSignalMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const amberSignalMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const redSignalMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const blueStrobeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  disposables.push(
    rockMat,
    desertRockMat,
    snowMat,
    industrialWallMat,
    hangarMat,
    ...houseWallMats,
    roofTerracottaMat,
    greenSignalMat,
    amberSignalMat,
    redSignalMat,
    blueStrobeMat,
  );

  // A. DOWNTOWN TRAFFIC SIGNALS (instanced poles + glowing R/A/G lamps)
  const sigSpots: { x: number; z: number; yaw: number }[] = [];
  for (const gx of [-INNER, 0, INNER]) {
    for (const gz of [-INNER, 0, INNER]) {
      sigSpots.push({ x: gx + 14.5, z: gz + 14.5, yaw: 0 });
      sigSpots.push({ x: gx - 14.5, z: gz - 14.5, yaw: Math.PI });
    }
  }
  const sigPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.2, 6);
  const sigHeadGeo = new THREE.BoxGeometry(0.65, 1.85, 0.55);
  const sigLensGeo = new THREE.SphereGeometry(0.18, 8, 8);
  disposables.push(sigPoleGeo, sigHeadGeo, sigLensGeo);
  const sigPoles = new THREE.InstancedMesh(sigPoleGeo, trimSteelMat, sigSpots.length);
  const sigHeads = new THREE.InstancedMesh(sigHeadGeo, trimSteelMat, sigSpots.length);
  const sigAmber=new THREE.InstancedMesh(sigLensGeo,amberSignalMat,sigSpots.length);
  const sigRed = new THREE.InstancedMesh(sigLensGeo, redSignalMat, sigSpots.length);
  const sigGreen = new THREE.InstancedMesh(sigLensGeo, greenSignalMat, sigSpots.length);
  sigSpots.forEach((ss, i) => {
    dummy.position.set(ss.x, 3.6, ss.z);
    dummy.rotation.set(0, ss.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sigPoles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ss.x, 6.8, ss.z);
    dummy.updateMatrix();
    sigHeads.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ss.x + (i % 2 === 0 ? 0 : 0.34), 7.3, ss.z + (i % 2 === 0 ? 0.34 : 0));
    dummy.updateMatrix();
    sigRed.setMatrixAt(i, dummy.matrix);
    dummy.position.y=6.8;dummy.updateMatrix();sigAmber.setMatrixAt(i,dummy.matrix);
    dummy.position.set(ss.x + (i % 2 === 0 ? 0 : 0.34), 6.3, ss.z + (i % 2 === 0 ? 0.34 : 0));
    dummy.updateMatrix();
    sigGreen.setMatrixAt(i, dummy.matrix);
  });
  sigPoles.instanceMatrix.needsUpdate = true;
  sigHeads.instanceMatrix.needsUpdate = true;
  sigRed.instanceMatrix.needsUpdate = true;
  sigGreen.instanceMatrix.needsUpdate = true;
  sigPoles.computeBoundingSphere();
  sigHeads.computeBoundingSphere();
  sigRed.computeBoundingSphere();
  sigGreen.computeBoundingSphere();
  cityGroup.add(sigPoles, sigHeads, sigRed, sigGreen,sigAmber);
  let lastSignal=-1;
  const lit=new THREE.Color(2,2,2),unlit=new THREE.Color(.045,.045,.045);
  const updateSignals=(seconds:number)=>{
    const phase=Math.floor(seconds)%20;
    if(phase===lastSignal)return;
    lastSignal=phase;
    sigSpots.forEach((_,i)=>{
      const t=(phase+(i%2)*10)%20;
      sigGreen.setColorAt(i,t<8?lit:unlit);
      sigAmber.setColorAt(i,t>=8&&t<10?lit:unlit);
      sigRed.setColorAt(i,t>=10?lit:unlit);
    });
    for(const m of [sigGreen,sigAmber,sigRed])m.instanceColor!.needsUpdate=true;
  };
  updateSignals(0);
  // Distant coastline towers in three draw calls, outside the driveable boundary.
  const farBlock=new THREE.BoxGeometry(1,1,1);
  disposables.push(farBlock);
  for(let k=0;k<3;k++){
    const towers=new THREE.InstancedMesh(farBlock,buildingMats[k],54);
    for(let i=0;i<54;i++){
      const a=(i+k/3)*Math.PI/27, r=1490+120*Math.sin(i*31+k);
      const h=68+Math.pow(.5+.5*Math.sin(i*1.72+k*17),2)*173;
      dummy.position.set(Math.cos(a)*r,h*.5-2,Math.sin(a)*r);
      dummy.rotation.set(0,-a,0);dummy.scale.set(44+18*Math.cos(i),h,45+16*Math.sin(i));dummy.updateMatrix();
      towers.setMatrixAt(i,dummy.matrix);
    }
    cityGroup.add(towers);
  }
  dummy.scale.setScalar(1);dummy.rotation.set(0,0,0);

  // Streaming chunks container so distant biomes toggle off cleanly for smooth FPS
  const streamingChunks: StreamingChunk[] = [];
  const makeChunk = (cx: number, cz: number, radius: number): THREE.Group => {
    const g = new THREE.Group();
    cityGroup.add(g);
    streamingChunks.push({ group: g, cx, cz, radius });
    return g;
  };

  // B. NW ALPINE MOUNTAIN PASS (layered peaks + snow caps + dense pine forest)
  const alpineChunk = makeChunk(-640, -640, 420);
  const mountainSpecs = [
    { x: -560, z: -560, r: 108, h: 165 },
    { x: -430, z: -610, r: 84, h: 128 },
    { x: -640, z: -420, r: 92, h: 142 },
    { x: -880, z: -540, r: 130, h: 210 },
    { x: -860, z: -840, r: 145, h: 235 },
    { x: -490, z: -880, r: 115, h: 175 },
    { x: -640, z: -640, r: 66, h: 112 },
  ];
  for (const m of mountainSpecs) {
    const mGeo = new THREE.ConeGeometry(m.r, m.h, 9);
    disposables.push(mGeo);
    const peak = new THREE.Mesh(mGeo, rockMat);
    peak.position.set(m.x, m.h / 2 - 4, m.z);
    peak.rotation.y = rand() * Math.PI;
    alpineChunk.add(peak);
    const capGeo = new THREE.ConeGeometry(m.r * 0.34, m.h * 0.34, 9);
    disposables.push(capGeo);
    const cap = new THREE.Mesh(capGeo, snowMat);
    cap.position.set(m.x, m.h * 0.82 - 4, m.z);
    cap.rotation.y = peak.rotation.y;
    alpineChunk.add(cap);
    colliders.push({
      minX: m.x - m.r * 0.52,
      maxX: m.x + m.r * 0.52,
      minZ: m.z - m.r * 0.52,
      maxZ: m.z + m.r * 0.52,
      label: 'mountain',
    });
  }
  const alpineSpots: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 120; i++) {
    const ax = -335 - rand() * 380;
    const az = -335 - rand() * 380;
    if (Math.abs(ax) < 290 || Math.abs(az) < 290) continue;
    alpineSpots.push({ x: ax, z: az, s: 1.15 + rand() * 1.1 });
  }
  const aTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, alpineSpots.length);
  const aCanopies = new THREE.InstancedMesh(canopyGeo, canopyMat, alpineSpots.length);
  alpineSpots.forEach((ts, i) => {
    dummy.position.set(ts.x, 1.9 * ts.s, ts.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(ts.s);
    dummy.updateMatrix();
    aTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ts.x, 5.4 * ts.s, ts.z);
    dummy.updateMatrix();
    aCanopies.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.38 + (rand() - 0.5) * 0.04, 0.42, 0.18 + rand() * 0.12);
    aCanopies.setColorAt(i, tintColor);
  });
  aTrunks.instanceMatrix.needsUpdate = true;
  aCanopies.instanceMatrix.needsUpdate = true;
  if (aCanopies.instanceColor) aCanopies.instanceColor.needsUpdate = true;
  aTrunks.computeBoundingSphere();
  aCanopies.computeBoundingSphere();
  alpineChunk.add(aTrunks, aCanopies);

  // C. SW DESERT HIGHWAY & CANYON MESAS + Outpost
  const desertChunk = makeChunk(-650, 650, 420);
  const mesaSpecs = [
    { x: -530, z: 540, rTop: 48, rBot: 82, h: 68 },
    { x: -410, z: 620, rTop: 32, rBot: 58, h: 46 },
    { x: -640, z: 430, rTop: 38, rBot: 68, h: 58 },
    { x: -890, z: 510, rTop: 58, rBot: 96, h: 86 },
    { x: -880, z: 860, rTop: 64, rBot: 112, h: 98 },
    { x: -480, z: 900, rTop: 42, rBot: 76, h: 62 },
  ];
  for (const ms of mesaSpecs) {
    const msGeo = new THREE.CylinderGeometry(ms.rTop, ms.rBot, ms.h, 8);
    disposables.push(msGeo);
    const mesa = new THREE.Mesh(msGeo, desertRockMat);
    mesa.position.set(ms.x, ms.h / 2 - 2, ms.z);
    mesa.rotation.y = rand() * Math.PI;
    desertChunk.add(mesa);
    colliders.push({
      minX: ms.x - ms.rBot * 0.65,
      maxX: ms.x + ms.rBot * 0.65,
      minZ: ms.z - ms.rBot * 0.65,
      maxZ: ms.z + ms.rBot * 0.65,
      label: 'mesa',
    });
  }
  const desertSign = new THREE.Mesh(new THREE.BoxGeometry(22, 6, 1.2), new THREE.MeshBasicMaterial({ map: textures.gasSignMap }));
  disposables.push(desertSign.geometry, desertSign.material as THREE.Material);
  desertSign.position.set(-460, 8, 725);
  desertChunk.add(desertSign);

  // D. SE INDUSTRIAL ZONE & SHIPPING PORT (warehouses, smokestacks, instanced containers)
  const industrialChunk = makeChunk(560, 560, 380);
  const whSpecs = [
    { x: 440, z: 430, w: 68, h: 18, d: 34 },
    { x: 590, z: 430, w: 62, h: 22, d: 36 },
    { x: 450, z: 620, w: 74, h: 16, d: 30 },
  ];
  for (const wh of whSpecs) {
    const wGeo = new THREE.BoxGeometry(wh.w, wh.h, wh.d);
    disposables.push(wGeo);
    const mesh = new THREE.Mesh(wGeo, industrialWallMat);
    mesh.position.set(wh.x, wh.h / 2, wh.z);
    industrialChunk.add(mesh);
    colliders.push({
      minX: wh.x - wh.w / 2,
      maxX: wh.x + wh.w / 2,
      minZ: wh.z - wh.d / 2,
      maxZ: wh.z + wh.d / 2,
      label: 'warehouse',
    });
  }
  const stackGeo = new THREE.CylinderGeometry(3.2, 4.6, 76, 12);
  const stackDotGeo = new THREE.SphereGeometry(1.1, 8, 8);
  disposables.push(stackGeo, stackDotGeo);
  for (const sx of [645, 672]) {
    const st = new THREE.Mesh(stackGeo, industrialWallMat);
    st.position.set(sx, 38, 635);
    const dot = new THREE.Mesh(stackDotGeo, beaconMat);
    dot.position.set(sx, 77, 635);
    industrialChunk.add(st, dot);
  }
  const contGeo = new THREE.BoxGeometry(6, 5.2, 14);
  const contMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.42 });
  disposables.push(contGeo, contMat);
  const contPalette = [0xdc2626, 0x1d4ed8, 0xd97706, 0x0f766e, 0x475569];
  const contCount = 48;
  const contInst = new THREE.InstancedMesh(contGeo, contMat, contCount);
  let ci = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      for (let stack = 0; stack < 2; stack++) {
        dummy.position.set(530 + col * 14, 2.6 + stack * 5.3, 520 + row * 22);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        contInst.setMatrixAt(ci, dummy.matrix);
        contInst.setColorAt(ci, new THREE.Color(contPalette[(row + col + stack) % contPalette.length]));
        ci++;
      }
    }
  }
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  contInst.computeBoundingSphere();
  industrialChunk.add(contInst);

  // E. EAST INTERNATIONAL AIRPORT & 520m RUNWAY
  const airportChunk = makeChunk(540, 10, 360);
  const rwGeo = new THREE.PlaneGeometry(54, 520);
  rwGeo.rotateX(-Math.PI / 2);
  const rwMat = new THREE.MeshStandardMaterial({
    map: textures.runwayMap,
    roughness: 0.62,
    metalness: 0.14,
  });
  disposables.push(rwGeo, rwMat);
  const runway = new THREE.Mesh(rwGeo, rwMat);
  runway.position.set(600, 0.04, 15);
  runway.receiveShadow = true;
  airportChunk.add(runway);

  const strobeGeo = new THREE.SphereGeometry(0.45, 6, 6);
  disposables.push(strobeGeo);
  const strobeInst = new THREE.InstancedMesh(strobeGeo, blueStrobeMat, 28);
  for (let i = 0; i < 14; i++) {
    const rz = -225 + i * 36;
    dummy.position.set(571, 0.45, rz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    strobeInst.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(629, 0.45, rz);
    dummy.updateMatrix();
    strobeInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  strobeInst.instanceMatrix.needsUpdate = true;
  strobeInst.computeBoundingSphere();
  airportChunk.add(strobeInst);

  const atcShaftGeo = new THREE.CylinderGeometry(4.5, 6.2, 54, 10);
  const atcCabGeo = new THREE.CylinderGeometry(10.5, 7.2, 8.5, 10);
  const termGeo = new THREE.BoxGeometry(44, 18, 128);
  disposables.push(atcShaftGeo, atcCabGeo, termGeo);
  const atcShaft = new THREE.Mesh(atcShaftGeo, trimSteelMat);
  atcShaft.position.set(495, 27, -145);
  const atcCab = new THREE.Mesh(atcCabGeo, buildingMats[1]);
  atcCab.position.set(495, 57, -145);
  const terminal = new THREE.Mesh(termGeo, hangarMat);
  terminal.position.set(445, 9, 45);
  airportChunk.add(atcShaft, atcCab, terminal);
  colliders.push({ minX: 423, maxX: 467, minZ: -19, maxZ: 109, label: 'airport_terminal' });
  colliders.push({ minX: 488, maxX: 502, minZ: -152, maxZ: -138, label: 'atc_tower' });

  const fuseGeo = new THREE.CylinderGeometry(2.6, 2.2, 34, 10);
  fuseGeo.rotateZ(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(10, 0.6, 36);
  const tailGeo = new THREE.BoxGeometry(6, 7.5, 0.9);
  disposables.push(fuseGeo, wingGeo, tailGeo);
  for (const pz of [-95, 130]) {
    const jet = new THREE.Group();
    const fuse = new THREE.Mesh(fuseGeo, hangarMat);
    const wings = new THREE.Mesh(wingGeo, hangarMat);
    const tail = new THREE.Mesh(tailGeo, tunnelNeonOrange);
    tail.position.set(-14, 4, 0);
    jet.add(fuse, wings, tail);
    jet.position.set(495, 4.8, pz);
    jet.rotation.y = 0.25;
    airportChunk.add(jet);
  }

  // F. NE DEDICATED RACING CIRCUIT (with red/white rumble curbs & grandstands)
  const circuitChunk = makeChunk(520, -520, 340);
  const rcX = 520;
  const rcZ = -520;
  makeRoadStrip(rcX, rcZ - 120, 26, 280, true, true);
  makeRoadStrip(rcX, rcZ + 120, 26, 280, true, true);
  makeRoadStrip(rcX - 135, rcZ, 26, 266, false, true);
  makeRoadStrip(rcX + 135, rcZ, 26, 266, false, true);
  const curbStripMat = new THREE.MeshStandardMaterial({ map: textures.circuitCurbMap, roughness: 0.72 });
  const cGeoH = new THREE.PlaneGeometry(270, 3.2);
  cGeoH.rotateX(-Math.PI / 2);
  disposables.push(curbStripMat, cGeoH);
  for (const cz of [rcZ - 106, rcZ + 106]) {
    const cb = new THREE.Mesh(cGeoH, curbStripMat);
    cb.position.set(rcX, 0.05, cz);
    circuitChunk.add(cb);
  }
  const gsGeo = new THREE.BoxGeometry(120, 18, 22);
  disposables.push(gsGeo);
  const gs1 = new THREE.Mesh(gsGeo, industrialWallMat);
  gs1.position.set(rcX, 9, rcZ - 165);
  const gs2 = new THREE.Mesh(gsGeo, industrialWallMat);
  gs2.position.set(rcX, 9, rcZ + 165);
  circuitChunk.add(gs1, gs2);
  colliders.push({ minX: rcX - 60, maxX: rcX + 60, minZ: rcZ - 176, maxZ: rcZ - 154, label: 'grandstand' });
  colliders.push({ minX: rcX - 60, maxX: rcX + 60, minZ: rcZ + 154, maxZ: rcZ + 176, label: 'grandstand' });

  // G. WESTSIDE RESIDENTIAL NEIGHBORHOODS (low-rise homes & shops)
  const residentialChunk = makeChunk(-500, 0, 320);
  const houseBodyGeo = new THREE.BoxGeometry(18, 8.5, 14);
  const houseRoofGeo = new THREE.ConeGeometry(13.5, 5.2, 4);
  houseRoofGeo.rotateY(Math.PI / 4);
  disposables.push(houseBodyGeo, houseRoofGeo);
  for (let hx = -640; hx <= -360; hx += 68) {
    for (let hz = -200; hz <= 200; hz += 72) {
      if (Math.abs(hz) < 42) continue;
      const hm = houseWallMats[Math.floor(rand() * houseWallMats.length)];
      const hb = new THREE.Mesh(houseBodyGeo, hm);
      hb.position.set(hx, 4.25, hz);
      const hr = new THREE.Mesh(houseRoofGeo, roofTerracottaMat);
      hr.position.set(hx, 11.1, hz);
      residentialChunk.add(hb, hr);
      colliders.push({ minX: hx - 9, maxX: hx + 9, minZ: hz - 7, maxZ: hz + 7, label: 'house' });
    }
  }

  // J. ARTICULATED MULTI-PART WALKING PEDESTRIAN NPCs (swinging legs/arms, crosswalk crossing & car avoidance)
  interface PedSpec {
    axis: 'x' | 'z';
    fixed: number;
    pos: number;
    min: number;
    max: number;
    speed: number;
    phase: number;
    pauseTimer: number;
    dodgeOffset: number;
    crosswalk: boolean;
  }
  const pedestrians: PedSpec[] = [];
  for (const side of [-15.2, 15.2]) {
    for (let i = 0; i < 5; i++) {
      pedestrians.push({
        axis: 'x',
        fixed: side + INNER,
        pos: -108 + i * 44,
        min: -120,
        max: 120,
        speed: (1.15 + rand() * 0.55) * (i % 2 === 0 ? 1 : -1),
        phase: rand() * Math.PI * 2,
        pauseTimer: 0,
        dodgeOffset: 0,
        crosswalk: false,
      });
      pedestrians.push({
        axis: 'z',
        fixed: side - INNER,
        pos: -108 + i * 44,
        min: -120,
        max: 120,
        speed: (1.05 + rand() * 0.55) * (i % 2 === 0 ? -1 : 1),
        phase: rand() * Math.PI * 2,
        pauseTimer: 0,
        dodgeOffset: 0,
        crosswalk: false,
      });
    }
  }
  // Active zebra crosswalk walkers crossing downtown streets safely!
  for (const gx of [-INNER, 0, INNER]) {
    pedestrians.push({
      axis: 'x',
      fixed: -ROAD_W * 0.56,
      pos: gx - 12,
      min: gx - 16,
      max: gx + 16,
      speed: 1.3 + rand() * 0.35,
      phase: rand() * Math.PI * 2,
      pauseTimer: rand() * 1.5,
      dodgeOffset: 0,
      crosswalk: true,
    });
    pedestrians.push({
      axis: 'z',
      fixed: gx + ROAD_W * 0.56,
      pos: 10,
      min: -16,
      max: 16,
      speed: -(1.25 + rand() * 0.35),
      phase: rand() * Math.PI * 2,
      pauseTimer: rand() * 1.5,
      dodgeOffset: 0,
      crosswalk: true,
    });
  }

  // Articulated limb geometries (pivoted at shoulder / hip for natural walking stride!)
  const pTorsoGeo = new THREE.BoxGeometry(0.36, 0.56, 0.21);
  const pHeadGeo = new THREE.SphereGeometry(0.145, 10, 10);
  const pHairGeo = new THREE.SphereGeometry(0.152, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const pLegGeo = new THREE.BoxGeometry(0.13, 0.72, 0.14);
  pLegGeo.translate(0, -0.34, 0);
  const pArmGeo = new THREE.BoxGeometry(0.1, 0.52, 0.1);
  pArmGeo.translate(0, -0.22, 0);
  const pTorsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const pLegMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const pSkinMat = new THREE.MeshStandardMaterial({ color: 0xd6b092, roughness: 0.65 });
  const pHairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  disposables.push(pTorsoGeo, pHeadGeo, pHairGeo, pLegGeo, pArmGeo, pTorsoMat, pLegMat, pSkinMat, pHairMat);

  const pCount = pedestrians.length;
  const pTorso = new THREE.InstancedMesh(pTorsoGeo, pTorsoMat, pCount);
  const pHead = new THREE.InstancedMesh(pHeadGeo, pSkinMat, pCount);
  const pHair = new THREE.InstancedMesh(pHairGeo, pHairMat, pCount);
  const pLegL = new THREE.InstancedMesh(pLegGeo, pLegMat, pCount);
  const pLegR = new THREE.InstancedMesh(pLegGeo, pLegMat, pCount);
  const pArmL = new THREE.InstancedMesh(pArmGeo, pTorsoMat, pCount);
  const pArmR = new THREE.InstancedMesh(pArmGeo, pTorsoMat, pCount);

  const jacketPalette = [0x334155, 0x1e3a5f, 0x7c2d12, 0x14532d, 0x475569, 0xe2e8f0, 0x3b2f4a, 0x854d0e];
  const pantsPalette = [0x1e293b, 0x262626, 0x3b4252, 0x2f3b4c, 0x44403c];
  const hairPalette = [0x1a1412, 0x3b2618, 0x5c3d22, 0x0f0e10, 0x786958];
  const skinPalette = [0xdcb799, 0xc79a74, 0x8f6241, 0xe6c7ad];
  pedestrians.forEach((_, i) => {
    const jc = new THREE.Color(jacketPalette[i % jacketPalette.length]);
    pTorso.setColorAt(i, jc);
    pArmL.setColorAt(i, jc);
    pArmR.setColorAt(i, jc);
    pLegL.setColorAt(i, new THREE.Color(pantsPalette[i % pantsPalette.length]));
    pLegR.setColorAt(i, new THREE.Color(pantsPalette[i % pantsPalette.length]));
    pHair.setColorAt(i, new THREE.Color(hairPalette[i % hairPalette.length]));
    pHead.setColorAt(i, new THREE.Color(skinPalette[i % skinPalette.length]));
  });
  for (const im of [pTorso, pArmL, pArmR, pLegL, pLegR, pHair, pHead]) {
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
  }
  cityGroup.add(pTorso, pHead, pHair, pLegL, pLegR, pArmL, pArmR);

  let pedClock = 0;
  const syncWorldProps = (dt: number, playerX = 9999, playerZ = 9999, playerSpeed = 0) => {
    pedClock += dt;
    updateSignals(pedClock);
    swell.offset.set(pedClock*.018,pedClock*.009);
    waterMat.normalScale.set(.27,.33);

    // Gentle real-time wind sway on broadleaf canopy clusters
    for (let i = 0; i < broadleafList.length; i++) {
      const ts = broadleafList[i];
      const sway = Math.sin(pedClock * 1.45 + ts.phase) * 0.045;
      for (let k = 0; k < 3; k++) {
        dummy.position.set(ts.x + sway * 1.8 * ts.s, (5.4 + (k === 2 ? 0.65 : 0)) * ts.s, ts.z);
        dummy.rotation.set(k === 2 ? 0.32 : 0.08, ts.rot + (k * Math.PI) / 3, sway);
        dummy.scale.setScalar(ts.s * (k === 2 ? 0.88 : 1.0));
        dummy.updateMatrix();
        bLeaves.setMatrixAt(i * 3 + k, dummy.matrix);
      }
    }
    bLeaves.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < pCount; i++) {
      const p = pedestrians[i];
      const pxRaw = p.axis === 'x' ? p.pos : p.fixed;
      const pzRaw = p.axis === 'z' ? p.pos : p.fixed;
      const distToCar = Math.hypot(pxRaw - playerX, pzRaw - playerZ);

      // Defensive proximity reaction: pause or step back away from approaching vehicle!
      let yielding = false;
      if (distToCar < (p.crosswalk ? 18 : 8.5) && playerSpeed > 2) {
        yielding = true;
        const sideSign = (p.axis === 'x' ? pzRaw - playerZ : pxRaw - playerX) >= 0 ? 1 : -1;
        p.dodgeOffset = THREE.MathUtils.damp(p.dodgeOffset, sideSign * (p.crosswalk ? 2.1 : 1.2), 6, dt);
      } else {
        p.dodgeOffset = THREE.MathUtils.damp(p.dodgeOffset, 0, 3.2, dt);
      }

      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
      } else if (!yielding) {
        p.pos += p.speed * dt;
        if (p.pos > p.max) {
          p.pos = p.max;
          p.speed = -Math.abs(p.speed);
          if (p.crosswalk) p.pauseTimer = 1.6 + rand() * 1.4;
        } else if (p.pos < p.min) {
          p.pos = p.min;
          p.speed = Math.abs(p.speed);
          if (p.crosswalk) p.pauseTimer = 1.6 + rand() * 1.4;
        }
      }

      const moving = p.pauseTimer <= 0 && !yielding;
      const walkCycle = moving ? pedClock * 6.8 + p.phase : p.phase;
      const swing = moving ? Math.sin(walkCycle) * 0.56 : 0;
      const bob = moving ? Math.abs(Math.sin(walkCycle)) * 0.042 : Math.sin(pedClock * 1.8 + p.phase) * 0.012;
      const yaw = p.axis === 'x' ? (p.speed >= 0 ? Math.PI / 2 : -Math.PI / 2) : p.speed >= 0 ? 0 : Math.PI;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const wx = p.axis === 'x' ? p.pos : p.fixed + p.dodgeOffset;
      const wz = p.axis === 'z' ? p.pos : p.fixed + p.dodgeOffset;

      // Torso
      dummy.position.set(wx, 1.06 + bob, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pTorso.setMatrixAt(i, dummy.matrix);

      // Head & hair cap
      dummy.position.set(wx, 1.52 + bob, wz);
      dummy.updateMatrix();
      pHead.setMatrixAt(i, dummy.matrix);
      dummy.position.set(wx, 1.54 + bob, wz);
      dummy.updateMatrix();
      pHair.setMatrixAt(i, dummy.matrix);

      // Left / Right Legs swinging oppositely around hip
      dummy.position.set(wx + cosY * 0.1, 0.76 + bob, wz - sinY * 0.1);
      dummy.rotation.set(swing, yaw, 0);
      dummy.updateMatrix();
      pLegL.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx - cosY * 0.1, 0.76 + bob, wz + sinY * 0.1);
      dummy.rotation.set(-swing, yaw, 0);
      dummy.updateMatrix();
      pLegR.setMatrixAt(i, dummy.matrix);

      // Left / Right Arms swinging opposite the matching leg
      dummy.position.set(wx + cosY * 0.24, 1.3 + bob, wz - sinY * 0.24);
      dummy.rotation.set(-swing * 0.75, yaw, 0);
      dummy.updateMatrix();
      pArmL.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx - cosY * 0.24, 1.3 + bob, wz + sinY * 0.24);
      dummy.rotation.set(swing * 0.75, yaw, 0);
      dummy.updateMatrix();
      pArmR.setMatrixAt(i, dummy.matrix);
    }

    pTorso.instanceMatrix.needsUpdate = true;
    pHead.instanceMatrix.needsUpdate = true;
    pHair.instanceMatrix.needsUpdate = true;
    pLegL.instanceMatrix.needsUpdate = true;
    pLegR.instanceMatrix.needsUpdate = true;
    pArmL.instanceMatrix.needsUpdate = true;
    pArmR.instanceMatrix.needsUpdate = true;
  };
  syncWorldProps(0);

  const updateStreaming = (px: number, pz: number, drawDist: number) => {
    for (const chunk of streamingChunks) {
      const d = Math.hypot(px - chunk.cx, pz - chunk.cz);
      chunk.group.visible = d <= drawDist + chunk.radius;
    }
  };

  // H. COASTAL LIGHTHOUSE on North Harbor Point
  const lhBaseGeo = new THREE.CylinderGeometry(4.2, 6.4, 48, 12);
  const lhGlowGeo = new THREE.SphereGeometry(4.2, 12, 12);
  disposables.push(lhBaseGeo, lhGlowGeo);
  const lhTower = new THREE.Mesh(lhBaseGeo, hangarMat);
  lhTower.position.set(170, 24, -840);
  const lhLamp = new THREE.Mesh(lhGlowGeo, streetLightGlowMat);
  lhLamp.position.set(170, 50, -840);
  cityGroup.add(lhTower, lhLamp);

  // I. SECOND UNDERGROUND NEON TUNNEL on South Outer Beltway (z = BELTWAY, x = -105..105)
  const t2Len = 210;
  const t2WallGeo = new THREE.BoxGeometry(t2Len, 13, 2.8);
  const t2RoofGeo = new THREE.BoxGeometry(t2Len, 2.6, BELT_W + 9);
  const t2StripGeo = new THREE.BoxGeometry(t2Len - 8, 0.55, 0.65);
  disposables.push(t2WallGeo, t2RoofGeo, t2StripGeo);
  for (const side of [-1, 1]) {
    const w2 = new THREE.Mesh(t2WallGeo, tunnelMat);
    w2.position.set(0, 6.5, BELTWAY + side * (BELT_W / 2 + 2.8));
    cityGroup.add(w2);
    colliders.push({
      minX: -t2Len / 2,
      maxX: t2Len / 2,
      minZ: BELTWAY + side * (BELT_W / 2 + 2.8) - 1.4,
      maxZ: BELTWAY + side * (BELT_W / 2 + 2.8) + 1.4,
      label: 'tunnel_wall_south',
    });
    const st2 = new THREE.Mesh(t2StripGeo, side === -1 ? tunnelNeonCyan : tunnelNeonOrange);
    st2.position.set(0, 5.8, BELTWAY + side * (BELT_W / 2 + 1.2));
    cityGroup.add(st2);
  }
  const r2 = new THREE.Mesh(t2RoofGeo, tunnelMat);
  r2.position.set(0, 14.3, BELTWAY);
  cityGroup.add(r2);

  // Dynamic Checkpoint Gate (repositioned per mode)
  const checkpointGate = new THREE.Group();
  const cpMat = new THREE.MeshBasicMaterial({
    color: 0xff6b1a,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });
  const cpRingGeo = new THREE.TorusGeometry(7.2, 0.45, 10, 32, Math.PI);
  const cpBaseGeo = new THREE.RingGeometry(4.2, 6.2, 32);
  cpBaseGeo.rotateX(-Math.PI / 2);
  const cpBeaconGeo = new THREE.CylinderGeometry(0.4, 0.4, 18, 8);
  disposables.push(cpMat, cpRingGeo, cpBaseGeo, cpBeaconGeo);
  const cpRing = new THREE.Mesh(cpRingGeo, cpMat);
  const cpBase = new THREE.Mesh(cpBaseGeo, cpMat);
  cpBase.position.y = 0.08;
  const cpL = new THREE.Mesh(cpBeaconGeo, cpMat);
  cpL.position.set(-7.2, 9, 0);
  const cpR = new THREE.Mesh(cpBeaconGeo, cpMat);
  cpR.position.set(7.2, 9, 0);
  checkpointGate.add(cpRing, cpBase, cpL, cpR);
  checkpointGate.visible = false;
  cityGroup.add(checkpointGate);

  // Traffic Lane Loops (outer highway + inner avenues)
  const trafficLanes: TrafficLane[] = [
    // Highway clockwise outer lane
    {
      points: [
        { x: -HWY - 7, z: -HWY - 7 },
        { x: HWY + 7, z: -HWY - 7 },
        { x: HWY + 7, z: HWY + 7 },
        { x: -HWY - 7, z: HWY + 7 },
      ],
      speed: 26,
    },
    // Highway counter-clockwise inner lane
    {
      points: [
        { x: -HWY + 7, z: HWY - 7 },
        { x: HWY - 7, z: HWY - 7 },
        { x: HWY - 7, z: -HWY + 7 },
        { x: -HWY + 7, z: -HWY + 7 },
      ],
      speed: 24,
    },
    // Highway fast middle clockwise
    {
      points: [
        { x: -HWY - 2, z: -HWY - 2 },
        { x: HWY + 2, z: -HWY - 2 },
        { x: HWY + 2, z: HWY + 2 },
        { x: -HWY - 2, z: HWY + 2 },
      ],
      speed: 31,
    },
    // Inner boulevard loop
    {
      points: [
        { x: -INNER + 5, z: -INNER + 5 },
        { x: INNER - 5, z: -INNER + 5 },
        { x: INNER - 5, z: INNER - 5 },
        { x: -INNER + 5, z: INNER - 5 },
      ],
      speed: 17,
    },
    // Center cross loop
    {
      points: [
        { x: -INNER - 5, z: -5 },
        { x: INNER + 5, z: -5 },
        { x: INNER + 5, z: INNER + 5 },
        { x: -INNER - 5, z: INNER + 5 },
      ],
      speed: 16,
    },
    // Grand Outer Beltway high-speed clockwise lane
    {
      points: [
        { x: -BELTWAY - 8, z: -BELTWAY - 8 },
        { x: BELTWAY + 8, z: -BELTWAY - 8 },
        { x: BELTWAY + 8, z: BELTWAY + 8 },
        { x: -BELTWAY - 8, z: BELTWAY + 8 },
      ],
      speed: 38,
    },
    // Grand Outer Beltway counter-clockwise lane
    {
      points: [
        { x: -BELTWAY + 8, z: BELTWAY - 8 },
        { x: BELTWAY - 8, z: BELTWAY - 8 },
        { x: BELTWAY - 8, z: -BELTWAY + 8 },
        { x: -BELTWAY + 8, z: -BELTWAY + 8 },
      ],
      speed: 34,
    },
  ];

  // GARAGE SHOWCASE PAVILION (sits high at y = GARAGE_STAGE_Y, isolated clean studio)
  const garageGroup = new THREE.Group();
  garageGroup.position.set(0, GARAGE_STAGE_Y, 0);

  const gFloorGeo = new THREE.CircleGeometry(38, 64);
  gFloorGeo.rotateX(-Math.PI / 2);
  const gFloorMat = new THREE.MeshStandardMaterial({
    map: textures.garageFloorMap,
    roughnessMap: textures.garageFloorRoughness,
    roughness: 0.32,
    metalness: 0.42,
    envMapIntensity: 0.62,
  });
  disposables.push(gFloorGeo, gFloorMat);
  const gFloor = new THREE.Mesh(gFloorGeo, gFloorMat);
  gFloor.receiveShadow = true;
  garageGroup.add(gFloor);

  // Turntable platform ring
  const platGeo = new THREE.CylinderGeometry(4.6, 5.0, 0.14, 64);
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.25,
    metalness: 0.72,
  });
  const platRingGeo = new THREE.RingGeometry(4.55, 4.72, 64);
  platRingGeo.rotateX(-Math.PI / 2);
  const platRingMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
  disposables.push(platGeo, platMat, platRingGeo, platRingMat);
  const plat = new THREE.Mesh(platGeo, platMat);
  plat.position.y = -0.06;
  plat.receiveShadow = true;
  const platRing = new THREE.Mesh(platRingGeo, platRingMat);
  platRing.position.y = 0.015;
  garageGroup.add(plat, platRing);

  // Sleek dark architectural backdrop ring + glowing overhead LED light bars
  const wallGeo = new THREE.CylinderGeometry(24, 24, 14, 48, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0d1016,
    roughness: 0.75,
    metalness: 0.35,
    side: THREE.BackSide,
  });
  const ledBarGeo = new THREE.BoxGeometry(8.5, 0.14, 0.35);
  const ledBarMat = new THREE.MeshBasicMaterial({ color: 0xeef5ff });
  disposables.push(wallGeo, wallMat, ledBarGeo, ledBarMat);
  const gWall = new THREE.Mesh(wallGeo, wallMat);
  gWall.position.y = 7;
  // Panoramic showroom with a ribbed parapet and glazed skyline.
  gWall.scale.y=.06;
  gWall.position.y=.42;
  garageGroup.add(gWall);
  const postGeo=new THREE.BoxGeometry(.14,9,.22);
  const stripGeo=new THREE.BoxGeometry(.055,5.8,.055);
  const stripMat=new THREE.MeshBasicMaterial({color:new THREE.Color(2.1,2.35,2.7)});
  disposables.push(postGeo,stripGeo,stripMat);
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20;
    const post=new THREE.Mesh(postGeo,trimSteelMat);
    post.position.set(Math.sin(a)*15,4.5,Math.cos(a)*15);
    post.rotation.y=a;
    garageGroup.add(post);
    if(i%4===0){
      const strip=new THREE.Mesh(stripGeo,stripMat);
      strip.position.set(Math.sin(a)*14.86,3.1,Math.cos(a)*14.86);
      garageGroup.add(strip);
    }
  }
  for(const y of [.17,.24,5.9]){
    const railGeo=new THREE.TorusGeometry(14.9,.029,6,96);
    const rail=new THREE.Mesh(railGeo,y===.17?platRingMat:stripMat);
    rail.rotation.x=Math.PI/2;rail.position.y=y;garageGroup.add(rail);disposables.push(railGeo);
  }

  for (const lz of [-3.4, 0, 3.4]) {
    const bar = new THREE.Mesh(ledBarGeo, ledBarMat);
    bar.position.set(0, 6.4, lz);
    garageGroup.add(bar);
  }
  const accentArcGeo = new THREE.BoxGeometry(10, 0.12, 0.12);
  disposables.push(accentArcGeo);
  const accentArc = new THREE.Mesh(accentArcGeo, platRingMat);
  accentArc.position.set(0, 2.2, -16);
  garageGroup.add(accentArc);

  const garageKey = new THREE.DirectionalLight(0xfff4e6, 1.35);
  garageKey.position.set(8, 12, 9);
  const garageRim = new THREE.DirectionalLight(0xff8036, 0.78);
  garageRim.position.set(-9, 6, -10);
  const garageCool = new THREE.DirectionalLight(0x6bb8ff, 0.62);
  garageCool.position.set(-8, 7, 7);
  const focus=new THREE.Object3D();
  garageKey.target=garageRim.target=garageCool.target=focus;
  garageGroup.add(focus,garageKey,garageRim,garageCool);

  // Weather & Time-of-Day Preset Controller
  const applyWeather = (weather: WeatherId, scene: THREE.Scene) => {
    skyMat.map = textures.skyMaps[weather];
    skyMat.needsUpdate = true;
    lastSkyKey = weather;

    if (weather === 'daylight') {
      scene.background = new THREE.Color(0x6f9fc9);
      scene.fog = new THREE.FogExp2(0x7aa8cf, 0.00095);
      scene.environmentIntensity = 0.52;
      sunLight.color.set(0xfff0d4);
      sunLight.intensity = 2.05;
      sunLight.position.set(160, 240, 120);
      hemiLight.color.set(0x9bc7f0);
      hemiLight.groundColor.set(0x363a42);
      hemiLight.intensity = 0.55;
      rimLight.color.set(0xe8f2ff);
      rimLight.intensity = 0.22;
      outerGroundMat.color.set(0x28362a);
      waterMat.color.set(0x164a70);
      poolMat.opacity = 0;
      for (const m of roadMats) {
        m.roughness = 0.86;
        m.metalness = 0.04;
        m.envMapIntensity = 0.28;
      }
      for (const m of buildingMats) {
        m.emissiveIntensity = 0.06;
      }
      streetLightGlowMat.color.set(0x64748b);
    } else if (weather === 'sunset') {
      scene.background = new THREE.Color(0x261522);
      scene.fog = new THREE.FogExp2(0x562c2b, 0.00125);
      scene.environmentIntensity = 0.42;
      sunLight.color.set(0xff8c42);
      sunLight.intensity = 1.85;
      sunLight.position.set(220, 62, -160);
      hemiLight.color.set(0xe09668);
      hemiLight.groundColor.set(0x15101c);
      hemiLight.intensity = 0.45;
      rimLight.color.set(0x5090e8);
      rimLight.intensity = 0.45;
      outerGroundMat.color.set(0x181318);
      waterMat.color.set(0x2e1f30);
      poolMat.opacity = 0.16;
      for (const m of roadMats) {
        m.roughness = 0.6;
        m.metalness = 0.16;
        m.envMapIntensity = 0.45;
      }
      for (const m of buildingMats) {
        m.emissiveIntensity = 0.58;
      }
      streetLightGlowMat.color.set(0xffc985);
    } else if (weather === 'night_rain') {
      scene.background = new THREE.Color(0x05080f);
      scene.fog = new THREE.FogExp2(0x070d18, 0.0017);
      scene.environmentIntensity = 0.22;
      sunLight.color.set(0x6c96db);
      sunLight.intensity = 0.48;
      sunLight.position.set(-140, 200, 120);
      hemiLight.color.set(0x223b60);
      hemiLight.groundColor.set(0x080a10);
      hemiLight.intensity = 0.32;
      rimLight.color.set(0xff6b1a);
      rimLight.intensity = 0.52;
      outerGroundMat.color.set(0x0a0d12);
      waterMat.color.set(0x050e18);
      poolMat.opacity = 0.32;
      // Rich wet rain-slick asphalt reflections without blinding white studio wash
      for (const m of roadMats) {
        m.roughness = 0.32;
        m.metalness = 0.19;
        m.envMapIntensity = 0.85;
      }
      for (const m of buildingMats) {
        m.emissiveIntensity = 0.96;
      }
      streetLightGlowMat.color.set(0xffe0b0);
    } else {
      // night_neon (default crisp CarX Street twilight look)
      scene.background = new THREE.Color(0x070b14);
      scene.fog = new THREE.FogExp2(0x080e1a, 0.00145);
      scene.environmentIntensity = 0.26;
      sunLight.color.set(0x7aa4ee);
      sunLight.intensity = 0.55;
      sunLight.position.set(140, 210, 140);
      hemiLight.color.set(0x2c4870);
      hemiLight.groundColor.set(0x0a0c12);
      hemiLight.intensity = 0.34;
      rimLight.color.set(0xff7228);
      rimLight.intensity = 0.48;
      outerGroundMat.color.set(0x0b0e14);
      waterMat.color.set(0x061220);
      poolMat.opacity = 0.24;
      for (const m of roadMats) {
        m.roughness = 0.69;
        m.metalness = 0.09;
        m.envMapIntensity = 0.58;
      }
      for (const m of buildingMats) {
        m.emissiveIntensity = 0.88;
      }
      streetLightGlowMat.color.set(0xffd8a4);
    }
    sunOffset.copy(sunLight.position);
    followSun(sunLight.target.position.x, sunLight.target.position.z);
  };

  // Continuous Dynamic Day/Night Cycle interpolator (t in [0, 1))
  const _cNightBg = new THREE.Color(0x070b15);
  const _cDawnBg = new THREE.Color(0x523446);
  const _cDayBg = new THREE.Color(0x8ec0e8);
  const _cSunsetBg = new THREE.Color(0x4c2938);
  const _cTmp = new THREE.Color();
  const _cTmp2 = new THREE.Color();
  let lastSkyKey: WeatherId = 'night_neon';

  const applyDayNightTime = (t: number, scene: THREE.Scene, isRaining: boolean) => {
    const phase = ((t % 1) + 1) % 1;
    // 0.00 = midnight, 0.25 = dawn, 0.50 = noon, 0.75 = sunset
    const sunElev = Math.sin((phase - 0.25) * Math.PI * 2); // -1..+1
    const sunAz = phase * Math.PI * 2;
    sunOffset.set(Math.cos(sunAz) * 280, Math.max(24, sunElev * 300 + 60), Math.sin(sunAz) * 240);
    followSun(sunLight.target.position.x, sunLight.target.position.z);

    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.12) / 0.55, 0, 1);
    const duskFactor = Math.max(0, 1 - Math.abs(sunElev) * 3.8);

    const desiredSky: WeatherId = isRaining
      ? 'night_rain'
      : dayFactor > 0.65
        ? 'daylight'
        : duskFactor > 0.28
          ? 'sunset'
          : 'night_neon';
    if (desiredSky !== lastSkyKey) {
      skyMat.map = textures.skyMaps[desiredSky];
      skyMat.needsUpdate = true;
      lastSkyKey = desiredSky;
    }

    if (dayFactor > 0.5) {
      _cTmp.copy(_cSunsetBg).lerp(_cDayBg, (dayFactor - 0.5) * 2);
    } else if (phase < 0.5) {
      _cTmp.copy(_cNightBg).lerp(_cDawnBg, Math.min(1, duskFactor * 1.1));
    } else {
      _cTmp.copy(_cNightBg).lerp(_cSunsetBg, Math.min(1, duskFactor * 1.1));
    }
    if (isRaining) _cTmp.multiplyScalar(0.55);

    if (scene.background instanceof THREE.Color) scene.background.copy(_cTmp);
    else scene.background = _cTmp.clone();
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_cTmp);
      scene.fog.density = isRaining ? 0.0014 : THREE.MathUtils.lerp(0.0011, 0.00062, dayFactor);
    }

    _cTmp2.setHex(0x8bb4ff).lerp(new THREE.Color(0xff9b54), duskFactor).lerp(new THREE.Color(0xfff4df), dayFactor * (1 - duskFactor * 0.6));
    sunLight.color.copy(_cTmp2);
    sunLight.intensity = isRaining
      ? 0.48 + dayFactor * 0.55
      : THREE.MathUtils.lerp(0.54, 2.05, dayFactor);
    hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.56, dayFactor);
    rimLight.intensity = THREE.MathUtils.lerp(0.5, 0.24, dayFactor);
    scene.environmentIntensity = isRaining
      ? THREE.MathUtils.lerp(0.22, 0.42, dayFactor)
      : THREE.MathUtils.lerp(0.26, 0.52, dayFactor);

    const nightGlow = 1 - dayFactor * 0.9;
    poolMat.opacity = isRaining ? 0.32 * Math.max(0.3, nightGlow) : 0.24 * nightGlow;
    for (const m of roadMats) {
      m.roughness = isRaining ? 0.32 : THREE.MathUtils.lerp(0.42, 0.86, dayFactor);
      m.metalness = isRaining ? 0.19 : THREE.MathUtils.lerp(0.26, 0.04, dayFactor);
      m.envMapIntensity = isRaining ? 0.85 : THREE.MathUtils.lerp(0.58, 0.28, dayFactor);
    }
    for (const m of buildingMats) {
      m.emissiveIntensity = THREE.MathUtils.lerp(0.06, isRaining ? 0.96 : 0.88, nightGlow);
    }
  };

  return {
    cityGroup,
    garageGroup,
    colliders,
    roadSegments,
    streetCircuit: STREET_CIRCUIT_POINTS,
    highwayLoop: HIGHWAY_LOOP_POINTS,
    checkpoints: CHECKPOINT_ROUTE_POINTS,
    trafficLanes,
    checkpointGate,
    roadMats,
    buildingMats,
    streetLightGlowMat,
    sunLight,
    hemiLight,
    rimLight,
    applyWeather,
    followSun,
    applyDayNightTime,
    updateStreaming,
    updateWorldProps: syncWorldProps,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
