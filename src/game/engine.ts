import { Lighting } from './lighting';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RacingAudio } from './audio';
import { buildCarModel, type BuiltCar } from './carBuilder';
import { CAR_ROSTER, defaultCustomizationFor, getCarById, getEffectiveStats } from './catalog';
import { createEmptyDamage } from './storage';
import { createTextureLibrary, type TextureLibrary } from './textures';
import type {
  CameraModeId,
  CarCustomization,
  CarDefinition,
  CarUpgrades,
  GameModeId,
  GraphicsQuality,
  InputState,
  MinimapEntity,
  RaceHudSnapshot,
  RaceResult,
  VehicleDamageState,
  WeatherId,
} from './types';
import { buildWorld, GARAGE_STAGE_Y, getSurfaceInfo, getZoneName, WORLD_HALF_EXTENT, type WorldData } from './worldBuilder';

interface ParticleItem {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  growRate: number;
  kind: 'smoke' | 'spark' | 'spray';
}

interface SkidMarkItem {
  mesh: THREE.Mesh;
  active: boolean;
}

interface DebrisPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
}

interface TrafficCar {
  mesh: THREE.Group;
  laneIdx: number;
  segIdx: number;
  t: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  nearMissCooldown: number;
}

interface OpponentCar {
  built: BuiltCar;
  carDef: CarDefinition;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  waypointIdx: number;
  lap: number;
  progress: number;
  finished: boolean;
  finishTimeMs: number;
  laneOffset: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: RaceHudSnapshot) => void;
  onRaceFinish: (result: RaceResult) => void;
  onDamageUpdate?: (carId: string, dmg: VehicleDamageState) => void;
  onReady?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

// Module-scope reusable math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();

const CAMERA_ORDER: CameraModeId[] = ['chase', 'close', 'cockpit', 'hood', 'bumper', 'low_angle', 'cinematic'];

// Lightweight 6-tap radial speed motion blur + subtle chromatic fringe & CarX-inspired filmic grading
const SpeedBlurGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBlurStrength: { value: 0.0 },
    uNitro: { value: 0.0 },
    uMood: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uBlurStrength;
    uniform float uNitro;
    uniform float uMood;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      vec3 col;
      if (uBlurStrength > 0.002) {
        float amt = uBlurStrength * dist * 0.042;
        vec3 acc = texture2D(tDiffuse, vUv).rgb * 0.32;
        acc += texture2D(tDiffuse, vUv - dir * amt * 0.45).rgb * 0.22;
        acc += texture2D(tDiffuse, vUv - dir * amt * 0.90).rgb * 0.16;
        acc += texture2D(tDiffuse, vUv - dir * amt * 1.35).rgb * 0.12;
        acc += texture2D(tDiffuse, vUv - dir * amt * 1.85).rgb * 0.10;
        acc += texture2D(tDiffuse, vUv - dir * amt * 2.35).rgb * 0.08;
        col = acc;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }
      // Subtle edge chromatic aberration only during high-speed / nitro surge
      float chroma = uNitro * dist * 0.0055;
      if (chroma > 0.0004) {
        col.r = mix(col.r, texture2D(tDiffuse, vUv + dir * chroma).r, 0.55);
        col.b = mix(col.b, texture2D(tDiffuse, vUv - dir * chroma).b, 0.55);
      }
      // Subtle cool-shadow / warm-highlight filmic balance
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = mix(vec3(1.0), vec3(0.95, 0.99, 1.07), (1.0 - smoothstep(0.0, 0.42, lum)) * uMood * 0.45);
      vec3 highTint = mix(vec3(1.0), vec3(1.04, 1.01, 0.97), smoothstep(0.5, 1.0, lum) * 0.35);
      col *= shadowTint * highTint;
      // Gentle vignette anchored at edges
      col *= 1.0 - smoothstep(0.58, 1.08, dist) * 0.16;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class StreetRacingEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private lighting: Lighting;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private speedGradePass: ShaderPass | null = null;
  private cubeRenderTarget: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCamera: THREE.CubeCamera | null = null;
  private cubeFrameCounter = 0;
  private neonPointLight: THREE.PointLight;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureLibrary;
  private world: WorldData;
  private audio: RacingAudio;

  private rafId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsedClock = 0;
  private hudAccum = 0;

  // View state
  private inShowcase = true;
  private showcaseOrbitYaw = 0.68;
  private showcaseOrbitPitch = 0.24;
  private showcaseDragging = false;
  private showcaseLastX = 0;
  private showcaseLastY = 0;
  private showcaseAutoSpin = true;
  private showcaseDistance = 6.8;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 6.8;
  private readyFired = false;
  private slowFrameCount = 0;
  private dynamicDprScale = 1;
  private qualityPixelRatio = 1;
  private smaaPass: SMAAPass | null = null;

  // Settings
  private graphics: GraphicsQuality = 'high';
  private weather: WeatherId = 'night_neon';
  private dayNightCycle = false;
  private dayNightTime = 0.72; // Start near dramatic sunset when enabled

  // Player vehicle
  private playerCarDef: CarDefinition = CAR_ROSTER[0];
  private playerCustom: CarCustomization = defaultCustomizationFor(CAR_ROSTER[0]);
  private playerUpgrades: CarUpgrades = { engine: 0, turbo: 0, tires: 0, brakes: 0, suspension: 0, nitro: 0 };
  private damageState: VehicleDamageState = createEmptyDamage();
  private showcaseCar: BuiltCar | null = null;
  private playerCar: BuiltCar | null = null;

  // Player physics state
  private px = 0;
  private pz = -130;
  private pyaw = Math.PI / 2;
  private yawVel = 0;
  private vx = 0;
  private vz = 0;
  private speedSigned = 0;
  private steerAngle = 0;
  private wheelSpinAngle = 0;
  private gear = 1;
  private rpm = 1200;
  private nitro = 100;
  private nitroActive = false;
  private damage = 0;
  private engineFailed = false;
  private crashSlowMoTimer = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;
  private suspHeave = 0;
  private suspHeaveVel = 0;
  private shakeAmp = 0;
  private isDrifting = false;
  private driftAngleDeg = 0;
  private currentDriftPts = 0;
  private driftCombo = 1;
  private driftGraceTimer = 0;
  private totalDriftScore = 0;
  private nearMissCount = 0;
  private nearMissCombo = 0;
  private nearMissResetTimer = 0;
  private highwayDistanceM = 0;
  private peakSpeedKmh = 0;
  private sessionCrashes = 0;
  private currentSurfaceName = 'Asphalt';
  private eventBanner = '';
  private eventBannerTimer = 0;
  private impactCooldown = 0;
  private prevThrottleDown = false;
  private bumpSoundCooldown = 0;
  private rearSlipRad = 0;
  private dynFrontLoad = 0.5;
  private dynRearLoad = 0.5;
  private smoothAccelG = 0;

  // Mode / Race state
  private mode: GameModeId = 'street_race';
  private phase: 'countdown' | 'racing' | 'paused' | 'finished' = 'countdown';
  private countdownTimer = 3.2;
  private lastCountdownBeep = 4;
  private raceElapsedMs = 0;
  private remainingMs = 0;
  private lap = 1;
  private totalLaps = 2;
  private lapStartMs = 0;
  private bestLapMs: number | null = null;
  private lastLapMs: number | null = null;
  private waypointIdx = 1;
  private playerProgress = 0;
  private checkpointIdx = 0;
  private cameraMode: CameraModeId = 'chase';
  private cameraSmoothPos = new THREE.Vector3(0, 6, -145);
  private cameraSmoothLook = new THREE.Vector3(0, 1, -120);
  private wrongWay = false;

  // Entities
  private opponents: OpponentCar[] = [];
  private traffic: TrafficCar[] = [];
  private trafficGroup = new THREE.Group();
  private opponentGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private particles: ParticleItem[] = [];
  private skidMarks: SkidMarkItem[] = [];
  private skidCursor = 0;
  private skidDistAccum = 0;
  private prevSpoilerDetached = false;
  private prevSplitterDetached = false;
  private crashReplayAngle = 0;
  private debrisPool: DebrisPiece[] = [];
  private rainPoints: THREE.Points | null = null;

  // Inputs
  private input: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
  };
  private touchInput: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
  };

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  // Headlight real spotlight (subtle forward illumination at night)
  private headlightSpot: THREE.SpotLight;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 820);

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 1100);

    // Zero-dependency procedural Studio Environment Map (RoomEnvironment fallback)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureLibrary(maxAniso);
    this.world = buildWorld(this.textures);
    this.lighting = new Lighting(this.scene,this.world.cityGroup);
    this.camera.position.set(Math.sin(this.showcaseOrbitYaw)*this.showcaseDistance,GARAGE_STAGE_Y+1.95,Math.cos(this.showcaseOrbitYaw)*this.showcaseDistance);
    if (this.isMobile) {
      this.world.sunLight.shadow.mapSize.set(1024, 1024);
    }
    this.scene.add(this.world.cityGroup, this.world.garageGroup);
    this.scene.add(this.world.sunLight, this.world.sunLight.target, this.world.hemiLight, this.world.rimLight);
    this.scene.add(this.trafficGroup, this.opponentGroup, this.particleGroup);

    // Studio RectAreaLight softboxes + real-time CubeCamera reflections (GPU only)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softTop = new THREE.RectAreaLight(0xeef6ff, 2.3, 9.5, 4.5);
      softTop.position.set(0, 5.8, 0);
      softTop.lookAt(0, 0, 0);
      const softSide = new THREE.RectAreaLight(0xff8e42, 1.45, 8.0, 2.2);
      softSide.position.set(-7.5, 2.6, 2.0);
      softSide.lookAt(0, 0.8, 0);
      const softCool = new THREE.RectAreaLight(0x7ac5ff, 1.2, 8.0, 2.2);
      softCool.position.set(7.5, 2.8, -2.5);
      softCool.lookAt(0, 0.8, 0);
      this.world.garageGroup.add(softTop, softSide, softCool);

      // Dynamic CubeCamera for genuine real-time city/neon/sky reflections on hero car paint & glass!
      this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(this.isMobile ? 128 : 256, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      this.cubeCamera = new THREE.CubeCamera(0.75, 920, this.cubeRenderTarget);
      this.scene.add(this.cubeCamera);

      // HD Post-Processing pipeline: Render -> calibrated selective Bloom -> Speed Motion Blur & Color Grade -> ACES Output
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(width, height);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.17,
        0.3,
        1.18,
      );
      const speedGradePass = new ShaderPass(SpeedBlurGradeShader);
      composer.addPass(bloomPass);
      composer.addPass(speedGradePass);
      composer.addPass(new OutputPass());
      // Post-processing renders offscreen, so canvas antialiasing alone cannot smooth its edges.
      this.smaaPass = new SMAAPass();
      composer.addPass(this.smaaPass);
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.speedGradePass = speedGradePass;
    }

    // Dynamic underglow ground-bounce light (lights asphalt & lower panels around player car)
    this.neonPointLight = new THREE.PointLight(0xff6b1a, 0, 12, 1.8);
    this.neonPointLight.position.set(0, 0.35, 0);
    this.scene.add(this.neonPointLight);

    // Player car headlight beam
    this.headlightSpot = new THREE.SpotLight(0xfff4de, 5.2, 86, Math.PI / 5, 0.55, 1.15);
    this.headlightSpot.visible = false;
    this.scene.add(this.headlightSpot, this.headlightSpot.target);

    this.audio = new RacingAudio();
    this.initParticles();
    this.initSkidMarks();
    this.initRain();
    this.applyWeather(this.weather);
    this.rebuildShowcaseCar();
    this.setShowcaseMode(true, true);
    this.refreshReflections(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKey(e, true);
    this.onKeyUpBound = (e) => this.handleKey(e, false);
    this.onPointerDownBound = (e) => {
      if (!this.inShowcase) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartZoom = this.showcaseDistance;
        this.showcaseDragging = false;
      } else {
        this.showcaseDragging = true;
        this.showcaseAutoSpin = false;
        this.showcaseLastX = e.clientX;
        this.showcaseLastY = e.clientY;
      }
    };
    this.onPointerMoveBound = (e) => {
      if (!this.inShowcase) return;
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.pinchStartDist > 10) {
          this.showcaseDistance = THREE.MathUtils.clamp(
            this.pinchStartZoom * (this.pinchStartDist / Math.max(10, dist)),
            4.8,
            9.6,
          );
        }
        return;
      }
      if (!this.showcaseDragging) return;
      const dx = e.clientX - this.showcaseLastX;
      const dy = e.clientY - this.showcaseLastY;
      this.showcaseLastX = e.clientX;
      this.showcaseLastY = e.clientY;
      this.showcaseOrbitYaw -= dx * 0.009;
      this.showcaseOrbitPitch = THREE.MathUtils.clamp(this.showcaseOrbitPitch + dy * 0.0055, 0.06, 0.78);
    };
    this.onPointerUpBound = (e) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.pinchStartDist = 0;
      }
      if (this.activePointers.size === 0) {
        this.showcaseDragging = false;
      }
    };
    this.onWheelBound = (e) => {
      if (!this.inShowcase) return;
      e.preventDefault();
      this.showcaseDistance = THREE.MathUtils.clamp(this.showcaseDistance + e.deltaY * 0.004, 4.8, 9.6);
    };
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextRestored?.();
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private initParticles(): void {
    const count = 120;
    for (let i = 0; i < count; i++) {
      const kind: 'smoke' | 'spark' | 'spray' = i < 65 ? 'smoke' : i < 90 ? 'spark' : 'spray';
      const mat = new THREE.SpriteMaterial({
        map:
          kind === 'spark'
            ? this.textures.sparkSprite
            : kind === 'spray'
              ? this.textures.waterSprayMap
              : this.textures.smokeSprite,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        blending: kind === 'spark' ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const mesh = new THREE.Sprite(mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        growRate: kind === 'spark' ? 0.5 : kind === 'spray' ? 1.85 : 2.2,
        kind,
      });
    }

    // 3D tumbling crash debris shards (pooled, zero runtime allocation)
    const debrisGeo = new THREE.BoxGeometry(0.28, 0.08, 0.36);
    const debrisMatDark = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.5, metalness: 0.65 });
    const debrisMatPaint = new THREE.MeshStandardMaterial({ color: 0xff6b1a, roughness: 0.35, metalness: 0.6 });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(debrisGeo, i % 3 === 0 ? debrisMatPaint : debrisMatDark);
      m.visible = false;
      this.particleGroup.add(m);
      this.debrisPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, life: 0 });
    }
  }

  private initSkidMarks(): void {
    const geo = new THREE.PlaneGeometry(2.15, 2.5);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.skidMarkMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.skidMarks.push({ mesh, active: false });
    }
  }

  private stampSkidMark(x: number, z: number, yaw: number): void {
    if (this.graphics === 'low' || this.skidMarks.length === 0) return;
    const item = this.skidMarks[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidMarks.length;
    item.active = true;
    item.mesh.position.set(x, 0.052, z);
    item.mesh.rotation.set(0, yaw, 0);
    item.mesh.visible = true;
  }

  private refreshReflections(force = false): void {
    if (this.isSoftwareGl || !this.cubeCamera || !this.cubeRenderTarget) return;
    const wantsLive = this.graphics === 'high' || (this.graphics === 'ultra' || this.graphics === 'extreme');
    if (!wantsLive) {
      this.playerCar?.setEnvMap(null);
      this.showcaseCar?.setEnvMap(null);
      return;
    }
    const targetCar = this.inShowcase ? this.showcaseCar : this.playerCar;
    if (!targetCar) return;
    if (!force) {
      this.cubeFrameCounter++;
      const interval = this.graphics === 'extreme' ? (this.isMobile ? 8 : 4) : this.graphics === 'ultra' ? (this.isMobile ? 10 : 6) : this.isMobile ? 20 : 14;
      if (this.cubeFrameCounter % interval !== 0) return;
    }

    targetCar.root.visible = false;
    if (this.inShowcase) {
      this.cubeCamera.position.set(0, GARAGE_STAGE_Y + 1.05, 0);
    } else {
      this.cubeCamera.position.set(this.px, 1.15, this.pz);
    }
    this.cubeCamera.update(this.renderer, this.scene);
    targetCar.root.visible = true;
    targetCar.setEnvMap(this.cubeRenderTarget.texture);
  }

  private spawnDebrisBurst(x: number, y: number, z: number, count: number, colorHex: string): void {
    const col = new THREE.Color(colorHex);
    let spawned = 0;
    for (const d of this.debrisPool) {
      if (d.life > 0) continue;
      d.life = 1.6 + Math.random() * 1.4;
      d.mesh.position.set(x + (Math.random() - 0.5) * 1.2, y + 0.25, z + (Math.random() - 0.5) * 1.2);
      d.mesh.scale.set(0.5 + Math.random() * 1.1, 0.4 + Math.random() * 0.9, 0.5 + Math.random() * 1.2);
      d.mesh.visible = true;
      if (spawned % 2 === 0 && d.mesh.material instanceof THREE.MeshStandardMaterial) {
        d.mesh.material.color.copy(col);
      }
      d.vx = (Math.random() - 0.5) * 18;
      d.vy = 3.5 + Math.random() * 9.5;
      d.vz = (Math.random() - 0.5) * 18;
      d.rx = (Math.random() - 0.5) * 14;
      d.ry = (Math.random() - 0.5) * 14;
      d.rz = (Math.random() - 0.5) * 14;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private initRain(): void {
    const count = 950;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaad4ff,
      size: 0.28,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);
  }

  private spawnParticle(kind: 'smoke' | 'spark' | 'spray', x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    if (this.graphics === 'low' && Math.random() > 0.45) return;
    for (const p of this.particles) {
      if (p.kind !== kind || p.life > 0) continue;
      p.life = life;
      p.maxLife = life;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.set(size, size, 1);
      p.mesh.visible = true;
      (p.mesh.material as THREE.SpriteMaterial).opacity = kind === 'spark' ? 1 : kind === 'spray' ? 0.52 : 0.65;
      return;
    }
  }

  public setAudioVolumes(master: number, engine: number, music: number, musicEnabled: boolean): void {
    this.audio.setVolumes(master, engine, music, musicEnabled);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphics = quality;
    this.dynamicDprScale = 1;
    this.slowFrameCount = 0;
    const dpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (quality === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1));
      this.renderer.shadowMap.enabled = false;
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.camera.far = 750;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      if (this.bloomPass) this.bloomPass.enabled = false;
      this.camera.far = 1150;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      if (this.bloomPass) {
        this.bloomPass.enabled = true;
        this.bloomPass.strength = 0.17;
      }
      this.camera.far = 1650;
    } else {
      // Ultra preset: maximum crispness & draw distance for modern GPUs / phones
      this.renderer.setPixelRatio(quality === 'extreme' ? Math.min(2.5,Math.max(1.35,dpr*1.25)) : Math.min(dpr, 2.25));
      this.renderer.shadowMap.enabled = true;
      if (this.bloomPass) {
        this.bloomPass.enabled = true;
        this.bloomPass.strength = 0.21;
      }
      this.camera.far = 2350;
    }
    this.qualityPixelRatio = this.renderer.getPixelRatio();
    const shadow = this.world.sunLight.shadow;
    const shadowSize = Math.min(this.renderer.capabilities.maxTextureSize,
      this.isMobile ? ((quality === 'ultra' || quality === 'extreme') ? 2048 : 1024) :
      (quality === 'ultra' || quality === 'extreme') ? 4096 : quality === 'high' ? 2048 : 1024);
    if (shadow.mapSize.x !== shadowSize) {
      shadow.mapSize.set(shadowSize, shadowSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
    const range = (quality === 'ultra' || quality === 'extreme') ? 90 : quality === 'high' ? 72 : 54;
    shadow.camera.left = -range;
    shadow.camera.right = range;
    shadow.camera.top = range;
    shadow.camera.bottom = -range;
    shadow.camera.updateProjectionMatrix();
    if (this.smaaPass) this.smaaPass.enabled = quality === 'ultra' || quality === 'extreme' || quality === 'high';
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    this.refreshReflections(true);
  }

  public setDayNightCycle(enabled: boolean): void {
    this.dayNightCycle = enabled;
    if (!enabled && !this.inShowcase) {
      this.world.applyWeather(this.weather, this.scene);
    }
  }

  public applyWeather(weather: WeatherId): void {
    this.weather = weather;
    if (!this.inShowcase && !this.dayNightCycle) {
      this.world.applyWeather(weather, this.scene);
    }
    if (!this.inShowcase) {
      this.renderer.toneMappingExposure =
        weather === 'daylight' ? 0.8 : weather === 'sunset' ? 0.88 : weather === 'night_rain' ? 0.96 : 0.92;
    }
    if (this.rainPoints) {
      this.rainPoints.visible = !this.inShowcase && weather === 'night_rain';
    }
    const isNight = weather === 'night_neon' || weather === 'night_rain';
    this.headlightSpot.visible = !this.inShowcase && isNight;
    if (this.playerCar) {
      this.playerCar.setHeadlights(isNight ? 3.2 : 0.95);
      this.playerCar.setHeadlightBeams(!this.inShowcase && isNight, weather === 'night_rain' ? 0.24 : 0.18);
    }
    if (this.speedGradePass) {
      this.speedGradePass.uniforms.uMood.value =
        weather === 'daylight' ? 0.0 : weather === 'sunset' ? 0.4 : weather === 'night_rain' ? 0.85 : 0.72;
    }
    this.refreshReflections(true);
  }

  public setPlayerVehicle(
    carDef: CarDefinition,
    custom: CarCustomization,
    upgrades: CarUpgrades,
    persistedDamage?: VehicleDamageState,
  ): void {
    this.playerCarDef = carDef;
    this.playerCustom = { ...custom };
    this.playerUpgrades = { ...upgrades };
    if (persistedDamage) {
      this.damageState = { ...persistedDamage };
      this.damage = persistedDamage.overall;
      this.engineFailed = persistedDamage.engine >= 100;
    }
    this.audio.setEngineLayout(carDef.engineLayout);
    this.rebuildShowcaseCar();
    if (!this.inShowcase) {
      this.rebuildPlayerCar();
    }
  }

  private rebuildShowcaseCar(): void {
    if (this.showcaseCar) {
      this.world.garageGroup.remove(this.showcaseCar.root);
      this.showcaseCar.dispose();
      this.showcaseCar = null;
    }
    const built = buildCarModel(this.playerCarDef, this.playerCustom, this.textures);
    built.root.position.set(0, 0.02, 0);
    built.setHeadlights(2.6);
    built.setBrakeLight(1.4);
    built.setRideHeight(this.playerUpgrades.suspension * 0.012);
    built.applyDetailedDamage(this.damageState);
    this.world.garageGroup.add(built.root);
    this.showcaseCar = built;
    if (this.inShowcase) this.refreshReflections(true);
  }

  private rebuildPlayerCar(): void {
    if (this.playerCar) {
      this.scene.remove(this.playerCar.root);
      this.playerCar.dispose();
      this.playerCar = null;
    }
    const built = buildCarModel(this.playerCarDef, this.playerCustom, this.textures);
    const isNight = this.weather === 'night_neon' || this.weather === 'night_rain';
    built.setHeadlights(isNight ? 3.4 : 1.1);
    built.setHeadlightBeams(isNight, this.weather === 'night_rain' ? 0.3 : 0.22);
    built.setRideHeight(this.playerUpgrades.suspension * 0.012);
    built.applyDetailedDamage(this.damageState);
    const detached = built.getDetachedState();
    this.prevSpoilerDetached = detached.spoiler;
    this.prevSplitterDetached = detached.splitter;
    this.scene.add(built.root);
    this.playerCar = built;
    this.refreshReflections(true);
  }

  public setShowcaseMode(enabled: boolean, autoSpin = true): void {
    this.inShowcase = enabled;
    this.showcaseAutoSpin = autoSpin;
    this.world.garageGroup.visible = enabled;
    this.world.cityGroup.visible = !enabled;
    this.trafficGroup.visible = !enabled;
    this.opponentGroup.visible = !enabled;
    this.particleGroup.visible = !enabled;
    this.headlightSpot.visible = !enabled && (this.weather === 'night_neon' || this.weather === 'night_rain');
    if (this.rainPoints) this.rainPoints.visible = !enabled && this.weather === 'night_rain';

    if (enabled) {
      this.world.sunLight.visible = false;
      this.world.hemiLight.visible = false;
      this.world.rimLight.visible = false;
      this.scene.environmentIntensity = 0.72;
      this.renderer.toneMappingExposure = 0.88;
      this.scene.background = new THREE.Color(0x07090d);
      this.scene.fog = new THREE.FogExp2(0x07090d, 0.028);
      this.neonPointLight.intensity = 0;
      for (const sk of this.skidMarks) {
        sk.active = false;
        sk.mesh.visible = false;
      }
      this.audio.setDrivingActive(false);
      this.clearAllInputs();
      this.refreshReflections(true);
    } else {
      this.world.sunLight.visible = true;
      this.world.hemiLight.visible = true;
      this.world.rimLight.visible = true;
      this.world.applyWeather(this.weather, this.scene);
    }
  }

  private clearAllInputs(): void {
    this.input.throttle = false;
    this.input.brake = false;
    this.input.left = false;
    this.input.right = false;
    this.input.handbrake = false;
    this.input.nitro = false;
    this.touchInput.throttle = false;
    this.touchInput.brake = false;
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.handbrake = false;
    this.touchInput.nitro = false;
  }

  public setShowcaseZoom(dist: number): void {
    this.showcaseDistance = THREE.MathUtils.clamp(dist, 4.8, 9.6);
  }

  public startGameMode(mode: GameModeId, weather?: WeatherId, defaultCamera?: CameraModeId): void {
    this.audio.init();
    this.mode = mode;
    if (weather) this.weather = weather;
    if (defaultCamera) this.cameraMode = defaultCamera;
    this.setShowcaseMode(false);
    this.applyWeather(this.weather);
    this.rebuildPlayerCar();

    // Reset player physics (keep persistent vehicle damage until repaired in Garage!)
    this.vx = 0;
    this.vz = 0;
    this.yawVel = 0;
    this.speedSigned = 0;
    this.steerAngle = 0;
    this.gear = 1;
    this.rpm = 1100;
    this.nitro = 100;
    this.nitroActive = false;
    this.damage = this.damageState.overall;
    this.engineFailed = this.damageState.engine >= 100;
    this.crashSlowMoTimer = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.suspHeave = 0;
    this.suspHeaveVel = 0;
    this.shakeAmp = 0;
    this.isDrifting = false;
    this.driftAngleDeg = 0;
    this.currentDriftPts = 0;
    this.driftCombo = 1;
    this.driftGraceTimer = 0;
    this.totalDriftScore = 0;
    this.nearMissCount = 0;
    this.nearMissCombo = 0;
    this.nearMissResetTimer = 0;
    this.highwayDistanceM = 0;
    this.peakSpeedKmh = 0;
    this.sessionCrashes = 0;
    this.eventBanner = '';
    this.eventBannerTimer = 0;
    this.raceElapsedMs = 0;
    this.lap = 1;
    this.lapStartMs = 0;
    this.bestLapMs = null;
    this.lastLapMs = null;
    this.waypointIdx = 1;
    this.playerProgress = 0;
    this.checkpointIdx = 0;
    this.wrongWay = false;

    // Mode-specific spawns & objectives
    if (mode === 'highway_racing') {
      this.px = -180;
      this.pz = -260;
      this.pyaw = Math.PI / 2;
      this.remainingMs = 120000;
      this.totalLaps = 1;
      this.spawnTraffic(26);
      this.clearOpponents();
      this.world.checkpointGate.visible = false;
    } else if (mode === 'street_race') {
      this.px = -10;
      this.pz = -134;
      this.pyaw = Math.PI / 2;
      this.totalLaps = 2;
      this.remainingMs = 0;
      this.spawnOpponents();
      this.spawnTraffic(8);
      this.updateCheckpointGateVisual(this.world.streetCircuit[1]);
    } else if (mode === 'time_trial') {
      this.px = -6;
      this.pz = -130;
      this.pyaw = Math.PI / 2;
      this.totalLaps = 2;
      this.remainingMs = 0;
      this.clearOpponents();
      this.clearTraffic();
      this.updateCheckpointGateVisual(this.world.streetCircuit[1]);
    } else if (mode === 'drift_challenge') {
      this.px = 65;
      this.pz = -65; // Open Parking Plaza right next to downtown corners!
      this.pyaw = Math.PI / 2;
      this.remainingMs = 90000;
      this.totalLaps = 1;
      this.clearOpponents();
      this.spawnTraffic(6);
      this.world.checkpointGate.visible = false;
    } else if (mode === 'checkpoint_challenge') {
      this.px = -10;
      this.pz = -130;
      this.pyaw = Math.PI / 2;
      this.remainingMs = 45000;
      this.totalLaps = 1;
      this.clearOpponents();
      this.spawnTraffic(10);
      this.updateCheckpointGateVisual(this.world.checkpoints[0]);
    } else {
      // free_drive
      this.px = 0;
      this.pz = -130;
      this.pyaw = Math.PI / 2;
      this.remainingMs = 0;
      this.totalLaps = 1;
      this.clearOpponents();
      this.spawnTraffic(14);
      this.world.checkpointGate.visible = false;
    }

    if (this.playerCar) {
      this.playerCar.root.position.set(this.px, 0, this.pz);
      this.playerCar.root.rotation.set(0, this.pyaw, 0);
    }

    // Snap camera behind car on launch
    const sin = Math.sin(this.pyaw);
    const cos = Math.cos(this.pyaw);
    this.cameraSmoothPos.set(this.px - sin * 8.2, 3.3, this.pz - cos * 8.2);
    this.cameraSmoothLook.set(this.px + sin * 8, 1.3, this.pz + cos * 8);
    this.camera.position.copy(this.cameraSmoothPos);
    this.camera.lookAt(this.cameraSmoothLook);

    this.audio.setCabinMode(this.cameraMode === 'cockpit');
    if (mode === 'free_drive') {
      this.phase = 'racing';
      this.countdownTimer = 0;
      this.audio.setDrivingActive(true);
      this.audio.playStartup();
    } else {
      this.phase = 'countdown';
      this.countdownTimer = 3.2;
      this.lastCountdownBeep = 4;
      this.audio.setDrivingActive(true);
      this.audio.playStartup();
    }

    this.pushHud();
  }

  private clearOpponents(): void {
    for (const op of this.opponents) {
      this.opponentGroup.remove(op.built.root);
      op.built.dispose();
    }
    this.opponents = [];
  }

  private spawnOpponents(): void {
    this.clearOpponents();
    const candidates = CAR_ROSTER.filter((c) => c.id !== this.playerCarDef.id);
    // Pick 3 balanced rivals
    const picks = [candidates[1], candidates[3], candidates[5]].filter(Boolean);
    const gridOffsets = [
      { x: -10, z: -126 },
      { x: -20, z: -134 },
      { x: -20, z: -126 },
    ];
    picks.forEach((carDef, idx) => {
      const cust = defaultCustomizationFor(carDef);
      cust.neonColor = idx === 0 ? '#00e5ff' : idx === 1 ? '#ff2e4c' : '#eab308';
      const built = buildCarModel(carDef, cust, this.textures);
      built.setHeadlights(2.5);
      const go = gridOffsets[idx];
      built.root.position.set(go.x, 0, go.z);
      built.root.rotation.y = Math.PI / 2;
      this.opponentGroup.add(built.root);
      this.opponents.push({
        built,
        carDef,
        x: go.x,
        z: go.z,
        yaw: Math.PI / 2,
        speed: 0,
        waypointIdx: 1,
        lap: 1,
        progress: 0,
        finished: false,
        finishTimeMs: 0,
        laneOffset: (idx - 1) * 4.2,
      });
    });
  }

  private clearTraffic(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const tc of this.traffic) {
      tc.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          geometries.add(child.geometry);
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => materials.add(m));
          } else {
            materials.add(child.material);
          }
        }
      });
      this.trafficGroup.remove(tc.mesh);
    }
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.traffic = [];
  }

  private buildSimpleTrafficMesh(colorHex: number, variant: 'sedan' | 'suv' | 'hatch'): THREE.Group {
    const g = new THREE.Group();
    const isSuv = variant === 'suv';
    const isHatch = variant === 'hatch';
    const length = isSuv ? 4.65 : isHatch ? 4.02 : 4.58;
    const width = isSuv ? 2.0 : isHatch ? 1.84 : 1.92;
    const beltY = isSuv ? 1.08 : isHatch ? 0.94 : 0.9;
    const roofY = isSuv ? 1.74 : isHatch ? 1.48 : 1.42;
    const halfL = length * 0.5;
    const halfW = width * 0.5;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: 0.65,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.95,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.68, metalness: 0.22 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x070e18,
      roughness: 0.05,
      metalness: 0.22,
      clearcoat: 1.0,
      envMapIntensity: 1.15,
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.26, metalness: 0.86 });
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5db });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });

    // Helper: smooth side-profile extrusion for traffic silhouettes (car forward = +Z)
    const makeProfile = (pts: [number, number][], w: number, bevel = 0.09) => {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.1, w - bevel * 2),
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: bevel,
        bevelThickness: bevel,
      });
      geo.translate(0, 0, -(w - bevel * 2) / 2);
      geo.rotateY(-Math.PI / 2);
      geo.computeVertexNormals();
      return geo;
    };

    // Grounded soft contact shadow
    const csGeo = new THREE.PlaneGeometry(width * 1.42, length * 1.18);
    csGeo.rotateX(-Math.PI / 2);
    const cs = new THREE.Mesh(csGeo, shadowMat);
    cs.position.y = 0.025;
    g.add(cs);

    // Sculpted lower hull (sloped hood, rounded nose & tail bumpers)
    const hullPts: [number, number][] = isSuv
      ? [
          [-halfL + 0.08, 0.34],
          [-halfL - 0.02, 0.72],
          [-halfL + 0.14, beltY],
          [halfL * 0.42, beltY - 0.04],
          [halfL - 0.16, beltY - 0.14],
          [halfL + 0.04, 0.72],
          [halfL - 0.04, 0.34],
        ]
      : [
          [-halfL + 0.08, 0.28],
          [-halfL - 0.03, 0.62],
          [-halfL + 0.2, beltY],
          [halfL * 0.36, beltY - 0.05],
          [halfL - 0.2, beltY - 0.19],
          [halfL + 0.05, 0.56],
          [halfL - 0.04, 0.26],
        ];
    const body = new THREE.Mesh(makeProfile(hullPts, width, 0.1), bodyMat);
    g.add(body);

    // Tapered sloped greenhouse (windshield, side glass, rear hatch/glass)
    const cabPts: [number, number][] = isSuv
      ? [
          [-halfL + 0.18, beltY - 0.06],
          [-halfL + 0.34, roofY - 0.04],
          [halfL * 0.2, roofY - 0.02],
          [halfL * 0.48, beltY - 0.08],
        ]
      : isHatch
        ? [
            [-halfL + 0.18, beltY - 0.06],
            [-halfL + 0.42, roofY - 0.04],
            [halfL * 0.14, roofY - 0.02],
            [halfL * 0.48, beltY - 0.08],
          ]
        : [
            [-halfL + 0.52, beltY - 0.06],
            [-halfL + 0.96, roofY - 0.04],
            [halfL * 0.12, roofY - 0.02],
            [halfL * 0.46, beltY - 0.08],
          ];
    const cab = new THREE.Mesh(makeProfile(cabPts, width * 0.84, 0.065), glassMat);
    g.add(cab);

    // Body-colored roof cap
    const rLen = isSuv ? length * 0.54 : isHatch ? length * 0.44 : length * 0.34;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.075, rLen), bodyMat);
    roof.position.set(0, roofY - 0.015, isSuv ? -0.45 : isHatch ? -0.35 : -0.2);
    g.add(roof);

    // Sculpted bumpers, grille recess, side mirrors & wheel well shadow liners
    const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, isSuv ? 0.28 : 0.2, 0.12), trimMat);
    grille.position.set(0, isSuv ? 0.68 : 0.52, halfL + 0.01);
    const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.48, 0.025, 0.13), chromeMat);
    grilleBar.position.set(0, isSuv ? 0.72 : 0.54, halfL + 0.016);
    const fLip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.14, 0.16), trimMat);
    fLip.position.set(0, 0.34, halfL - 0.04);
    const rLip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.16, 0.18), trimMat);
    rLip.position.set(0, 0.36, -halfL + 0.02);
    g.add(grille, grilleBar, fLip, rLip);

    const mirrorGeo = new THREE.BoxGeometry(0.16, 0.075, 0.14);
    const hlGeo = new THREE.BoxGeometry(0.4, isSuv ? 0.12 : 0.1, 0.12);
    const tlGeo = new THREE.BoxGeometry(0.48, isSuv ? 0.12 : 0.1, 0.12);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(mirrorGeo, bodyMat);
      m.position.set(side * (halfW * 0.94), beltY + 0.06, halfL * 0.22);
      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(side * (halfW * 0.62), isSuv ? 0.8 : 0.64, halfL - 0.02);
      hl.rotation.y = side * 0.2;
      const tl = new THREE.Mesh(tlGeo, tlMat);
      tl.position.set(side * (halfW * 0.62), isSuv ? 0.86 : 0.72, -halfL + 0.02);
      tl.rotation.y = side * -0.18;
      g.add(m, hl, tl);
    }

    // Wheels with dark tires + recessed metallic alloy rims
    const wheelZ = length * 0.31;
    const wheelR = isSuv ? 0.37 : 0.31;
    const wGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 14);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, 0.255, 10);
    rGeo.rotateZ(Math.PI / 2);
    const wellGeo = new THREE.CylinderGeometry(wheelR * 1.12, wheelR * 1.12, width + 0.02, 12);
    wellGeo.rotateZ(Math.PI / 2);
    for (const wz of [wheelZ, -wheelZ]) {
      const well = new THREE.Mesh(wellGeo, trimMat);
      well.position.set(0, wheelR, wz);
      g.add(well);
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.position.set(side * (halfW - 0.05), wheelR, wz);
        const r = new THREE.Mesh(rGeo, rimMat);
        r.position.set(side * (halfW - 0.05), wheelR, wz);
        g.add(w, r);
      }
    }
    return g;
  }

  private spawnTraffic(count: number): void {
    this.clearTraffic();
    const colors = [0xdbe4ef, 0x263142, 0x1e3a6e, 0x7f1d1d, 0x2e343c, 0x115e59, 0xb45309, 0x4b5563];
    const variants: ('sedan' | 'suv' | 'hatch')[] = ['sedan', 'suv', 'hatch', 'sedan'];
    const lanes = this.world.trafficLanes;
    for (let i = 0; i < count; i++) {
      const laneIdx = i % lanes.length;
      const lane = lanes[laneIdx];
      const segIdx = Math.floor(Math.random() * lane.points.length);
      const t = Math.random();
      const a = lane.points[segIdx];
      const b = lane.points[(segIdx + 1) % lane.points.length];
      const x = THREE.MathUtils.lerp(a.x, b.x, t);
      const z = THREE.MathUtils.lerp(a.z, b.z, t);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const mesh = this.buildSimpleTrafficMesh(colors[i % colors.length], variants[i % variants.length]);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = yaw;
      this.trafficGroup.add(mesh);
      this.traffic.push({
        mesh,
        laneIdx,
        segIdx,
        t,
        x,
        z,
        yaw,
        speed: lane.speed * (0.85 + Math.random() * 0.3),
        nearMissCooldown: 0,
      });
    }
  }

  private updateCheckpointGateVisual(target: THREE.Vector3): void {
    this.world.checkpointGate.visible = true;
    this.world.checkpointGate.position.set(target.x, 0, target.z);
    // Face next checkpoint slightly for readability
    const list = this.mode === 'checkpoint_challenge' ? this.world.checkpoints : this.world.streetCircuit;
    const nextIdx =
      this.mode === 'checkpoint_challenge'
        ? (this.checkpointIdx + 1) % list.length
        : (this.waypointIdx + 1) % list.length;
    const next = list[nextIdx];
    this.world.checkpointGate.rotation.y = Math.atan2(next.x - target.x, next.z - target.z);
  }

  public setPaused(paused: boolean): void {
    if (this.phase === 'finished' || this.inShowcase) return;
    this.phase = paused ? 'paused' : this.countdownTimer > 0 ? 'countdown' : 'racing';
    this.audio.setDrivingActive(!paused);
    this.pushHud();
  }

  public finishFreeDrive(): void {
    if (this.mode !== 'free_drive') return;
    this.completeRace(true, 'Session Complete');
  }

  public cycleCamera(): CameraModeId {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.audio.setCabinMode(this.cameraMode === 'cockpit');
    this.pushHud();
    return this.cameraMode;
  }

  public setTouchInput(partial: Partial<InputState>): void {
    Object.assign(this.touchInput, partial);
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    if (this.inShowcase) return;
    const code = e.code;
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
      e.preventDefault();
    }
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.throttle = down;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.brake = down;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = down;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = down;
        break;
      case 'Space':
        this.input.handbrake = down;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.nitro = down;
        break;
      case 'KeyC':
        if (down) this.cycleCamera();
        break;
      case 'Escape':
        if (down && (this.phase === 'racing' || this.phase === 'countdown' || this.phase === 'paused')) {
          this.setPaused(this.phase !== 'paused');
        }
        break;
      case 'KeyR':
        if (down && this.phase === 'racing') {
          this.respawnOnTrack();
        }
        break;
    }
  }

  public respawnOnTrack(): void {
    this.vx = 0;
    this.vz = 0;
    this.yawVel = 0;
    this.speedSigned = 0;
    this.crashSlowMoTimer = 0;
    if (this.mode === 'checkpoint_challenge') {
      const target = this.world.checkpoints[Math.max(0, this.checkpointIdx - 1)];
      this.px = target.x;
      this.pz = target.z;
    } else if (this.mode === 'highway_racing') {
      this.px = 0;
      this.pz = -260;
      this.pyaw = Math.PI / 2;
    } else {
      const pt = this.world.streetCircuit[Math.max(0, this.waypointIdx - 1)];
      const next = this.world.streetCircuit[this.waypointIdx % this.world.streetCircuit.length];
      this.px = pt.x;
      this.pz = pt.z;
      this.pyaw = Math.atan2(next.x - pt.x, next.z - pt.z);
    }
    if (this.engineFailed) {
      // Field tow reset lets player limp back to the Garage
      this.damageState.engine = Math.min(this.damageState.engine, 72);
      this.engineFailed = false;
      this.showBanner('LIMP MODE ACTIVE · REPAIR IN GARAGE');
      this.callbacks.onDamageUpdate?.(this.playerCarDef.id, { ...this.damageState });
    }
  }

  private getCombinedInput(): InputState {
    return {
      throttle: this.input.throttle || this.touchInput.throttle,
      brake: this.input.brake || this.touchInput.brake,
      left: this.input.left || this.touchInput.left,
      right: this.input.right || this.touchInput.right,
      handbrake: this.input.handbrake || this.touchInput.handbrake,
      nitro: this.input.nitro || this.touchInput.nitro,
    };
  }

  private stepPhysics(dt: number): void {
    const eff = getEffectiveStats(this.playerCarDef, this.playerUpgrades);
    const inp = this.getCombinedInput();
    const sin = Math.sin(this.pyaw);
    const cos = Math.cos(this.pyaw);

    // Local velocity decomposition: forward (+Z local) and lateral (+X local)
    let vForward = this.vx * sin + this.vz * cos;
    let vLateral = this.vx * cos - this.vz * sin;

    // Damage reduces top speed & engine damage/failure stalls acceleration
    const engineLoss = (this.damageState.engine / 100) * 0.34;
    const dmgPenalty = 1 - Math.min(0.45, (this.damage / 100) * 0.16 + engineLoss);
    const maxSpeed = this.engineFailed ? 0 : eff.physMaxSpeed * dmgPenalty;

    // Nitro boost
    const wantsNitro = !this.engineFailed && inp.nitro && this.nitro > 2 && inp.throttle;
    this.nitroActive = wantsNitro && vForward > 3;
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt * 28);
      vForward += eff.physAccel * 0.62 * eff.nitroPower * dt;
    } else {
      const recharge = this.isDrifting ? 15 * eff.nitroRecharge : 5.5 * eff.nitroRecharge;
      this.nitro = Math.min(100, this.nitro + dt * recharge);
    }

    const boostCap = this.nitroActive ? 1.24 * (1 + this.playerUpgrades.nitro * 0.04) : 1.0;

    // Throttle / Brake / Reverse
    let accelNorm = 0;
    if (inp.throttle && !this.engineFailed) {
      const speedFrac = Math.min(1, Math.abs(vForward) / Math.max(1, maxSpeed * boostCap));
      const accelCurve = (1.15 - speedFrac * 0.58) * dmgPenalty;
      vForward += eff.physAccel * accelCurve * dt;
      accelNorm = 1;
    }
    if (inp.brake) {
      if (vForward > 1.5) {
        vForward -= eff.physBrake * dt;
        accelNorm = -1;
      } else if (!this.engineFailed) {
        vForward -= eff.physAccel * 0.52 * dt;
        vForward = Math.max(vForward, -22);
      }
    }
    if (inp.handbrake) {
      vForward *= Math.pow(0.28, dt);
      accelNorm = -0.6;
    }

    // Natural drag & rolling resistance
    const drag = inp.throttle && !this.engineFailed ? 0.12 : this.engineFailed ? 1.35 : 0.72;
    vForward *= Math.max(0, 1 - drag * dt);
    if (vForward > maxSpeed * boostCap && !this.engineFailed) {
      vForward = THREE.MathUtils.damp(vForward, maxSpeed * boostCap, 3.2, dt);
    }

    // 2. Dynamic longitudinal weight transfer (throttle squats rear, braking dives nose!)
    const accelG = (vForward - this.speedSigned) / Math.max(0.008, dt) / 9.81;
    this.smoothAccelG = THREE.MathUtils.damp(this.smoothAccelG, THREE.MathUtils.clamp(accelG, -1.6, 1.4), 7.5, dt);
    this.dynRearLoad = THREE.MathUtils.clamp(0.5 + this.smoothAccelG * 0.14, 0.3, 0.72);
    this.dynFrontLoad = 1.0 - this.dynRearLoad;

    // 3. Steering & alignment damage pull
    const wheelPull = this.damageState.wheels > 35 ? Math.sin(this.elapsedClock * 3.2) * 0.08 * (this.damageState.wheels / 100) : 0;
    const steerInput = (inp.left ? 1 : 0) - (inp.right ? 1 : 0) + wheelPull;
    // Slightly faster steer response when counter-steering into a slide
    const targetSteer = steerInput * (0.62 - Math.min(0.24, Math.abs(vForward) / 190));
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, inp.handbrake ? 11.5 : 8.5, dt);

    // 4. Surface, weather & drivetrain grip factors
    const surf = getSurfaceInfo(this.px, this.pz);
    this.currentSurfaceName = this.weather === 'night_rain' && !surf.dusty ? `Wet ${surf.name}` : surf.name;
    const rainGrip = this.weather === 'night_rain' ? 0.76 : 1.0;
    const tireDmgGrip = 1 - (this.damageState.wheels / 100) * 0.2;
    const totalMu = eff.physGrip * rainGrip * surf.grip * tireDmgGrip;

    // 5. Genuine 2-axle Pacejka-inspired slip-angle vehicle dynamics (RWD vs AWD + LSD + weight transfer)
    const speedAbs = Math.abs(vForward);
    const Lf = this.playerCarDef.geometry.wheelbase * 0.48;
    const Lr = this.playerCarDef.geometry.wheelbase * 0.52;
    const isAWD = this.playerCarDef.drivetrain === 'awd';
    const vFwdSafe = Math.max(2.6, speedAbs);
    const dirSign = vForward >= -0.25 ? 1 : -1;

    // Front and rear tire slip angles from velocity, yaw rate, wheelbase, and steer angle
    const alphaF = Math.atan2(vLateral + this.yawVel * Lf, vFwdSafe) - this.steerAngle * dirSign;
    const alphaR = Math.atan2(vLateral - this.yawVel * Lr, vFwdSafe);
    this.rearSlipRad = Math.abs(alphaR);

    // Friction circle torque bias: RWD power-oversteers smoothly under heavy throttle!
    const powerSlip = inp.throttle && !this.engineFailed
      ? isAWD
        ? 0.9
        : Math.max(0.56, 1 - 0.34 * (this.nitroActive ? 1.2 : 0.92) / Math.max(0.7, eff.physDriftFactor))
      : 1.0;
    const frontDrive = this.playerCarDef.drivetrain === 'fwd';
    const slipDemand = THREE.MathUtils.smoothstep(speedAbs, 2, 12);
    const handbrakeRear = 1 - (inp.handbrake ? .77 * slipDemand : 0);
    const driveGrip = THREE.MathUtils.lerp(1, powerSlip, slipDemand);
    const recovery = this.steerAngle * alphaR > 0 ? 1 + Math.min(.08, Math.abs(alphaR)*.15) : 1;

    // Pacejka simplified lateral curve: F_y = -peak * sin(C * atan(B * alpha))
    const pacejka = (alpha: number, B: number, C: number, peak: number) =>
      -peak * Math.sin(C * Math.atan(B * alpha));

    const massScale = THREE.MathUtils.clamp(1600 / Math.max(1150, this.playerCarDef.massKg), 0.78, 1.22);
    const peakBase = 16.5 * totalMu * massScale;
    const frontPeak = peakBase * (0.88 + this.dynFrontLoad * 0.38) * (frontDrive ? driveGrip : 1);
    const rearPeak = peakBase * (0.84 + this.dynRearLoad * 0.36) * (frontDrive ? 1 : driveGrip) * handbrakeRear * recovery;

    const fyF = pacejka(alphaF, 3.1, 1.38, frontPeak);
    const fyR = pacejka(alphaR, 2.75 / Math.sqrt(Math.max(0.8, eff.physDriftFactor)), 1.34, rearPeak);

    if (speedAbs > 1.2) {
      // Lateral force accelerates chassis sideways; yaw torque pivots around CoG naturally!
      const latAccel = (fyF + fyR) * (speedAbs > 5 ? 1 : speedAbs / 5);
      const yawAccel = (fyF * Lf - fyR * Lr) * 0.42;

      vLateral += latAccel * dt;
      this.yawVel += yawAccel * dt;

      // Subtle low-speed steering responsiveness & self-aligning LSD stability in deep drifts
      const angularDamp = inp.handbrake ? 1.65 : isAWD ? 3.8 : 2.35;
      this.yawVel = THREE.MathUtils.damp(this.yawVel, 0, angularDamp, dt);
      this.yawVel = THREE.MathUtils.clamp(this.yawVel, -2.9, 2.9);
      this.pyaw += this.yawVel * dt;

      // Gentle counter-steer drift stabilization so slides feel silky & controllable (not spin-happy!)
      if (Math.abs(alphaR) > 0.35 && !inp.handbrake) {
        const excess = Math.abs(alphaR) - 0.85;
        if (excess > 0) {
          vLateral *= Math.max(0.25, 1 - excess * 2.2 * dt);
        }
      }
      // Low-speed parking cleanup so car doesn't creep sideways when nearly stopped
      if (speedAbs < 6 && !inp.handbrake) {
        vLateral = THREE.MathUtils.damp(vLateral, 0, 7.5, dt);
      }
    } else {
      vLateral = THREE.MathUtils.damp(vLateral, 0, 12, dt);
      this.yawVel = THREE.MathUtils.damp(this.yawVel, 0, 8, dt);
    }

    // Overrun exhaust crackle when lifting off throttle at high RPM!
    const rpmNormPre = this.rpm / Math.max(1, this.playerCarDef.redlineRpm);
    if (this.prevThrottleDown && !inp.throttle && rpmNormPre > 0.56) {
      this.audio.playOverrunCrackle();
    }
    this.prevThrottleDown = inp.throttle;

    // Subtle off-road drag, suspension thump & dust puffs on sand/grass
    if (this.bumpSoundCooldown > 0) this.bumpSoundCooldown -= dt;
    if (surf.dusty && speedAbs > 12) {
      vForward *= Math.max(0, 1 - 0.32 * dt);
      if (this.bumpSoundCooldown <= 0 && Math.random() < 0.08) {
        this.bumpSoundCooldown = 0.28 + Math.random() * 0.22;
        this.audio.playSuspensionBump(Math.min(0.65, speedAbs / 60));
        this.suspHeaveVel -= 0.14;
      }
      if (Math.random() < 0.45) {
        const sx = this.px - Math.sin(this.pyaw) * 1.5 + (Math.random() - 0.5) * 1.4;
        const sz = this.pz - Math.cos(this.pyaw) * 1.5 + (Math.random() - 0.5) * 1.4;
        this.spawnParticle('smoke', sx, 0.22, sz, (Math.random() - 0.5) * 2.6, 0.9, (Math.random() - 0.5) * 2.6, 0.95, 0.55);
      }
    }

    // Recompose world velocity
    const newSin = Math.sin(this.pyaw);
    const newCos = Math.cos(this.pyaw);
    this.vx = vForward * newSin + vLateral * newCos;
    this.vz = vForward * newCos - vLateral * newSin;
    this.speedSigned = vForward;

    // Integrate position
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Track highway distance
    if (this.mode === 'highway_racing' || this.mode === 'free_drive') {
      this.highwayDistanceM += Math.hypot(this.vx, this.vz) * dt;
    }

    // Collisions against buildings, tunnel walls, gas pillars, outer highway guardrails
    this.resolveCollisions(dt);

    // Drift detection & scoring
    const slipRad = speedAbs > 8 ? Math.abs(Math.atan2(vLateral, Math.max(1, Math.abs(vForward)))) : 0;
    this.driftAngleDeg = Math.round(THREE.MathUtils.radToDeg(slipRad));
    this.isDrifting = speedAbs > 11 && (slipRad > 0.18 || (inp.handbrake && speedAbs > 9));

    if (this.isDrifting) {
      const gained = (speedAbs * slipRad * 18 + (this.nitroActive ? 120 : 0)) * dt;
      this.currentDriftPts += gained;
      this.driftGraceTimer = 1.15;
      if (this.currentDriftPts > 800 && this.driftCombo < 2) this.driftCombo = 2;
      if (this.currentDriftPts > 2000 && this.driftCombo < 3) this.driftCombo = 3;
      if (this.currentDriftPts > 4000 && this.driftCombo < 4) this.driftCombo = 4;
      if (this.currentDriftPts > 7000 && this.driftCombo < 5) this.driftCombo = 5;

      // Drift tire smoke & persistent dark asphalt skid marks
      this.skidDistAccum += speedAbs * dt;
      if (this.skidDistAccum > 1.7) {
        this.skidDistAccum = 0;
        this.stampSkidMark(this.px - newSin * 1.35, this.pz - newCos * 1.35, this.pyaw);
      }
      if (Math.random() < (this.graphics === 'high' || (this.graphics === 'ultra' || this.graphics === 'extreme') ? 0.92 : 0.55)) {
        for (const side of [-0.95, 0.95]) {
          const sx = this.px - newSin * 1.45 + newCos * side;
          const sz = this.pz - newCos * 1.45 - newSin * side;
          this.spawnParticle('smoke', sx, 0.25, sz, (Math.random() - 0.5) * 2.2, 1.1 + Math.random() * 1.1, (Math.random() - 0.5) * 2.2, 1.1, 0.68);
        }
      }
    } else if (this.driftGraceTimer > 0) {
      this.driftGraceTimer -= dt;
      if (this.driftGraceTimer <= 0 && this.currentDriftPts > 40) {
        const banked = Math.round(this.currentDriftPts * this.driftCombo);
        this.totalDriftScore += banked;
        if (this.mode === 'drift_challenge' || this.mode === 'free_drive') {
          this.showBanner(`+${banked.toLocaleString()} DRIFT`);
        }
        this.currentDriftPts = 0;
        this.driftCombo = 1;
      }
    }

    // Automatic gearbox & RPM calculation
    const speedKmh = Math.abs(vForward) * 3.6;
    const oldGear = this.gear;
    if (vForward < -1) {
      this.gear = -1;
      this.rpm = 1800 + (Math.abs(vForward) / 24) * (this.playerCarDef.redlineRpm - 2200);
    } else {
      const topKmh = this.playerCarDef.stats.topSpeedKmh * (1 + this.playerUpgrades.engine * 0.045);
      const gearSpan = topKmh / this.playerCarDef.gears;
      this.gear = THREE.MathUtils.clamp(Math.floor(speedKmh / gearSpan) + 1, 1, this.playerCarDef.gears);
      const localFrac = (speedKmh - (this.gear - 1) * gearSpan) / gearSpan;
      this.rpm = THREE.MathUtils.clamp(
        1100 + localFrac * (this.playerCarDef.redlineRpm - 1400) + (this.nitroActive ? 650 : 0),
        950,
        this.playerCarDef.redlineRpm,
      );
      if (this.gear > oldGear && oldGear >= 1 && speedKmh > 25) {
        this.audio.playGearShift();
      }
    }

    // Spring-damper suspension physics (pitch, roll, heave scaled by Coilover upgrade!)
    const suspStiff = eff.suspensionStiff;
    const targetPitch = -accelNorm * (0.036 / Math.sqrt(suspStiff));
    const targetRoll = -steerInput * Math.min(1, speedAbs / 30) * (0.055 / Math.sqrt(suspStiff));
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 7.5 * Math.sqrt(suspStiff), dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 7.5 * Math.sqrt(suspStiff), dt);
    const roadBump = speedAbs > 10 ? Math.sin(this.elapsedClock * 26) * 0.004 * Math.min(1, speedAbs / 50) : 0;
    const suspForce = (roadBump - this.suspHeave) * 85 * suspStiff - this.suspHeaveVel * 11 * Math.sqrt(suspStiff);
    this.suspHeaveVel += suspForce * dt;
    this.suspHeave += this.suspHeaveVel * dt;
    this.suspHeave = THREE.MathUtils.clamp(this.suspHeave, -0.09, 0.09);

    this.wheelSpinAngle += (vForward / this.playerCarDef.geometry.wheelRadius) * dt;
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 8, dt);

    if (this.playerCar) {
      const baseDrop = this.playerUpgrades.suspension * 0.012;
      this.playerCar.root.position.set(this.px, 0, this.pz);
      this.playerCar.root.rotation.set(0, this.pyaw, 0);
      this.playerCar.bodyGroup.position.y = this.suspHeave - baseDrop;
      this.playerCar.bodyGroup.rotation.set(this.bodyPitch, 0, this.bodyRoll);
      this.playerCar.wheels.flPivot.rotation.y = this.steerAngle;
      this.playerCar.wheels.frPivot.rotation.y = this.steerAngle;
      this.playerCar.wheels.flSpin.rotation.x = this.wheelSpinAngle;
      this.playerCar.wheels.frSpin.rotation.x = this.wheelSpinAngle;
      this.playerCar.wheels.rlSpin.rotation.x = this.wheelSpinAngle;
      this.playerCar.wheels.rrSpin.rotation.x = this.wheelSpinAngle;
      this.playerCar.steeringWheel.rotation.z = -this.steerAngle * 1.4;
      this.playerCar.setBrakeLight(inp.brake || inp.handbrake ? 4.2 : 1.1);
      this.playerCar.setReverseLight(vForward < -0.8);
      this.playerCar.indicate(inp.left?-1:inp.right?1:0,this.elapsedClock);
      if(speedAbs<4 && this.graphics!=='low' && Math.random()<dt*4){
        const side=Math.random()<.5?-.56:.56;
        const d=this.playerCarDef.geometry.length*.5+.1;
        this.spawnParticle('smoke',this.px-newSin*d+newCos*side,.27,this.pz-newCos*d-newSin*side,-newSin*.62,.33,-newCos*.62,.38,.11);
      }
      this.playerCar.setNitroFlames(this.nitroActive, 1.0 + this.playerUpgrades.nitro * 0.15);
      this.playerCar.applyDetailedDamage(this.damageState);

      // Wet-road tire water spray plumes behind all 4 wheels during rain!
      if (this.weather === 'night_rain' && speedAbs > 10 && Math.random() < (this.graphics === 'low' ? 0.35 : 0.85)) {
        const sprayScale = 0.72 + Math.min(0.85, speedAbs / 68);
        for (const side of [-0.95, 0.95]) {
          const wx = this.px - newSin * 1.65 + newCos * side;
          const wz = this.pz - newCos * 1.65 - newSin * side;
          this.spawnParticle('spray', wx, 0.28, wz, -newSin * speedAbs * 0.14 + (Math.random() - 0.5) * 1.5, 0.95 + Math.random() * 1.1, -newCos * speedAbs * 0.14 + (Math.random() - 0.5) * 1.5, sprayScale, 0.42);
        }
      }

      // Engine steam/smoke rises from under the popped hood when damaged
      if ((this.damageState.engine > 40 || this.damage > 48) && Math.random() < (this.engineFailed ? 0.65 : 0.28)) {
        this.spawnParticle('smoke', this.px + newSin * 1.65, 0.88, this.pz + newCos * 1.65, (Math.random() - 0.5) * 1.4, 2.5, (Math.random() - 0.5) * 1.4, this.engineFailed ? 1.35 : 0.95, 0.85);
      }

      // Check newly detached aero parts to trigger tumbling wing/splitter debris & banner
      const detached = this.playerCar.getDetachedState();
      if (detached.spoiler && !this.prevSpoilerDetached) {
        this.prevSpoilerDetached = true;
        this.spawnDebrisBurst(this.px - newSin * 1.9, 1.0, this.pz - newCos * 1.9, 6, '#1e222a');
        this.showBanner('SPOILER DETACHED');
      }
      if (detached.splitter && !this.prevSplitterDetached) {
        this.prevSplitterDetached = true;
        this.spawnDebrisBurst(this.px + newSin * 2.0, 0.35, this.pz + newCos * 2.0, 6, '#1e222a');
        this.showBanner('SPLITTER SHREDDED');
      }
    }

    // Update headlights beam & dynamic neon ground-bounce PointLight
    if (this.headlightSpot.visible) {
      this.headlightSpot.position.set(this.px + newSin * 2.1, 1.05, this.pz + newCos * 2.1);
      this.headlightSpot.target.position.set(this.px + newSin * 42, 0.1, this.pz + newCos * 42);
    }
    if (this.playerCustom.neonColor && this.graphics !== 'low' && !this.isSoftwareGl) {
      this.neonPointLight.color.set(this.playerCustom.neonColor);
      this.neonPointLight.position.set(this.px, 0.38, this.pz);
      this.neonPointLight.intensity = this.weather === 'daylight' ? 0.65 : this.weather === 'night_rain' ? 3.8 : 2.6;
    } else {
      this.neonPointLight.intensity = 0;
    }


    // Audio driven directly by actual rear tire slip angle (dry squeal vs wet sizzle!)
    const speedNorm = Math.min(1, Math.abs(this.speedSigned) / Math.max(1, eff.physMaxSpeed));
    const tireSlipAudio = speedAbs > 6 ? Math.min(1, Math.max(slipRad, this.rearSlipRad) * 1.95) : 0;
    this.audio.tunnel(getZoneName(this.px,this.pz).includes('Tunnel'));
    this.audio.update(
      this.rpm / this.playerCarDef.redlineRpm,
      inp.throttle ? 1 : 0.15,
      this.isDrifting || tireSlipAudio > 0.28 ? tireSlipAudio : 0,
      this.nitroActive,
      speedNorm,
      this.weather === 'night_rain',
    );
    if (speedKmh > this.peakSpeedKmh) this.peakSpeedKmh = speedKmh;
  }

  private resolveCollisions(dt: number): void {
    if (this.impactCooldown > 0) this.impactCooldown -= dt;
    const carRadius = 1.95;

    // Expanded 2km Grand Outer Beltway perimeter guardrail clamp
    const bound = 772;
    let collided = false;
    let impactSpeed = 0;
    let hitNx = 0;
    let hitNz = 0;

    if (this.px < -bound) {
      impactSpeed = Math.max(impactSpeed, Math.abs(this.vx));
      this.px = -bound;
      this.vx = Math.abs(this.vx) * 0.35;
      hitNx = 1;
      collided = true;
    } else if (this.px > bound) {
      impactSpeed = Math.max(impactSpeed, Math.abs(this.vx));
      this.px = bound;
      this.vx = -Math.abs(this.vx) * 0.35;
      hitNx = -1;
      collided = true;
    }
    if (this.pz < -bound) {
      impactSpeed = Math.max(impactSpeed, Math.abs(this.vz));
      this.pz = -bound;
      this.vz = Math.abs(this.vz) * 0.35;
      hitNz = 1;
      collided = true;
    } else if (this.pz > bound) {
      impactSpeed = Math.max(impactSpeed, Math.abs(this.vz));
      this.pz = bound;
      this.vz = -Math.abs(this.vz) * 0.35;
      hitNz = -1;
      collided = true;
    }

    // Building, mountain, mesa, warehouse, terminal & tunnel AABBs
    for (const box of this.world.colliders) {
      const closestX = THREE.MathUtils.clamp(this.px, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(this.pz, box.minZ, box.maxZ);
      const dx = this.px - closestX;
      const dz = this.pz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < carRadius * carRadius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = carRadius - dist;
        this.px += nx * overlap;
        this.pz += nz * overlap;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          impactSpeed = Math.max(impactSpeed, Math.abs(vn));
          this.vx -= 1.45 * vn * nx;
          this.vz -= 1.45 * vn * nz;
          this.vx *= 0.72;
          this.vz *= 0.72;
          hitNx = nx;
          hitNz = nz;
          collided = true;
        }
      }
    }

    if (collided && impactSpeed > 5 && this.impactCooldown <= 0) {
      this.onImpact(impactSpeed, this.px - hitNx * 1.4, 0.75, this.pz - hitNz * 1.4, hitNx, hitNz);
    }
  }

  private onImpact(
    impactSpeed: number,
    x: number,
    y: number,
    z: number,
    hitNormalX = 0,
    hitNormalZ = 0,
  ): void {
    this.impactCooldown = 0.24;
    this.sessionCrashes++;
    const intensity = Math.min(1, impactSpeed / 38);

    // Vehicle mass inertia & damage profile sensitivity
    const massFactor = THREE.MathUtils.clamp(this.playerCarDef.massKg / 1550, 0.82, 1.26);
    const dmgProfileScale =
      this.playerCarDef.damageProfile === 'carbon_monocoque'
        ? 1.12
        : this.playerCarDef.damageProfile === 'steel_muscle'
          ? 0.88
          : 1.0;

    // Local-space directional impact mapping (normal points from obstacle TOWARD car center)
    const sin = Math.sin(this.pyaw);
    const cos = Math.cos(this.pyaw);
    // Forward = (+sin, +cos), Left = (+cos, -sin)
    const localFwd = -(hitNormalX * sin + hitNormalZ * cos); // >0 means nose struck obstacle
    const localLeft = -(hitNormalX * cos - hitNormalZ * sin); // >0 means left side struck obstacle

    const baseAmt = intensity * 26 * dmgProfileScale;
    const d = this.damageState;
    if (localFwd > 0.35) {
      d.front = Math.min(100, d.front + baseAmt * (0.9 + localFwd * 0.45));
      d.engine = Math.min(100, d.engine + baseAmt * 0.65);
      d.glass = Math.min(100, d.glass + baseAmt * 0.52);
    } else if (localFwd < -0.35) {
      d.rear = Math.min(100, d.rear + baseAmt * (0.9 + Math.abs(localFwd) * 0.45));
    }
    if (localLeft > 0.3) {
      d.left = Math.min(100, d.left + baseAmt * 0.95);
      d.wheels = Math.min(100, d.wheels + baseAmt * 0.55);
    } else if (localLeft < -0.3) {
      d.right = Math.min(100, d.right + baseAmt * 0.95);
      d.wheels = Math.min(100, d.wheels + baseAmt * 0.55);
    }
    if (Math.abs(localFwd) <= 0.35 && Math.abs(localLeft) <= 0.3) {
      d.front = Math.min(100, d.front + baseAmt * 0.6);
      d.wheels = Math.min(100, d.wheels + baseAmt * 0.4);
    }
    if (impactSpeed > 18) {
      d.glass = Math.min(100, d.glass + intensity * 14 * (this.playerCarDef.damageProfile === 'carbon_monocoque' ? 1.25 : 0.95));
      d.wheels = Math.min(100, d.wheels + intensity * 12);
    }
    d.overall = Math.min(
      100,
      Math.round((d.front * 0.24 + d.rear * 0.16 + d.left * 0.14 + d.right * 0.14 + d.glass * 0.1 + d.engine * 0.14 + d.wheels * 0.08)),
    );
    this.damage = d.overall;

    if (d.engine >= 100 && !this.engineFailed) {
      this.engineFailed = true;
      this.showBanner('ENGINE FAILED · PRESS R OR REPAIR');
    }

    // Rotational crash knockback (heavier cars spin less!) & suspension jolt
    this.yawVel += ((localLeft * 1.85 + (Math.random() - 0.5) * 0.6) * intensity) / massFactor;
    this.suspHeaveVel -= (0.75 * intensity) / Math.sqrt(massFactor);
    this.shakeAmp = Math.min(0.68, intensity * 0.58);

    // Cinematic short slow-motion + dramatic orbit replay on severe high-speed impacts
    if (impactSpeed > 26 && this.crashSlowMoTimer <= 0 && !this.isSoftwareGl) {
      this.crashSlowMoTimer = 1.25;
      this.crashReplayAngle = this.pyaw + Math.PI * 0.72;
      this.showBanner('MAJOR IMPACT');
    }

    this.audio.playCollision(intensity);
    this.callbacks.onDamageUpdate?.(this.playerCarDef.id, { ...d });

    // Sparks + flying 3D debris particles (carbon cars shed extra shards)
    const sparkCount = (this.graphics === 'ultra' || this.graphics === 'extreme') ? 16 : 10;
    for (let i = 0; i < sparkCount; i++) {
      this.spawnParticle(
        'spark',
        x + (Math.random() - 0.5) * 1.4,
        y,
        z + (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 16,
        2.5 + Math.random() * 6.5,
        (Math.random() - 0.5) * 16,
        0.48,
        0.35 + Math.random() * 0.25,
      );
    }
    if (impactSpeed > 11 && this.graphics !== 'low') {
      const debrisMult = this.playerCarDef.damageProfile === 'carbon_monocoque' ? 1.35 : 1.0;
      this.spawnDebrisBurst(x, y, z, Math.min(12, Math.round(intensity * 10 * debrisMult)), this.playerCustom.paintColor);
    }
    if (this.mode === 'highway_racing' && this.damage >= 100) {
      this.completeRace(false, 'Vehicle Wrecked');
    }
  }

  private stepTraffic(dt: number): void {
    if (this.nearMissResetTimer > 0) {
      this.nearMissResetTimer -= dt;
      if (this.nearMissResetTimer <= 0) this.nearMissCombo = 0;
    }

    for (const tc of this.traffic) {
      const lane = this.world.trafficLanes[tc.laneIdx];
      const a = lane.points[tc.segIdx];
      const b = lane.points[(tc.segIdx + 1) % lane.points.length];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      tc.t += (tc.speed * dt) / segLen;
      if (tc.t >= 1) {
        tc.t -= 1;
        tc.segIdx = (tc.segIdx + 1) % lane.points.length;
      }
      const na = lane.points[tc.segIdx];
      const nb = lane.points[(tc.segIdx + 1) % lane.points.length];
      tc.x = THREE.MathUtils.lerp(na.x, nb.x, tc.t);
      tc.z = THREE.MathUtils.lerp(na.z, nb.z, tc.t);
      tc.yaw = Math.atan2(nb.x - na.x, nb.z - na.z);
      tc.mesh.position.set(tc.x, 0, tc.z);
      tc.mesh.rotation.y = tc.yaw;

      if (tc.nearMissCooldown > 0) tc.nearMissCooldown -= dt;

      // Player collision & near-miss check
      const dx = this.px - tc.x;
      const dz = this.pz - tc.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.4) {
        const nx = dx / (d || 0.01);
        const nz = dz / (d || 0.01);
        this.px += nx * (3.4 - d);
        this.pz += nz * (3.4 - d);
        const relSpd = Math.hypot(this.vx, this.vz);
        this.vx = this.vx * 0.45 + nx * 10;
        this.vz = this.vz * 0.45 + nz * 10;
        if (this.impactCooldown <= 0) {
          this.onImpact(Math.max(12, relSpd * 0.8), (this.px + tc.x) / 2, 0.8, (this.pz + tc.z) / 2, nx, nz);
        }
      } else if (d < 6.4 && tc.nearMissCooldown <= 0 && Math.abs(this.speedSigned) > 25) {
        tc.nearMissCooldown = 2.0;
        this.nearMissCount++;
        this.nearMissCombo = Math.min(8, this.nearMissCombo + 1);
        this.nearMissResetTimer = 4.2;
        if (this.mode === 'highway_racing' || this.mode === 'free_drive') {
          this.showBanner(`NEAR MISS x${this.nearMissCombo}`);
        }
      }
    }
  }

  private stepOpponents(dt: number): void {
    const circuit = this.world.streetCircuit;
    for (const op of this.opponents) {
      if (op.finished) continue;
      const target = circuit[op.waypointIdx];
      const tx = target.x + op.laneOffset;
      const tz = target.z + op.laneOffset;
      const dx = tx - op.x;
      const dz = tz - op.z;
      const dist = Math.hypot(dx, dz);
      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - op.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      op.yaw += THREE.MathUtils.clamp(diff, -2.6 * dt, 2.6 * dt);

      // Gentle rubber-banding keeps Street Races exciting & competitive
      const playerAhead = this.playerProgress - op.progress;
      const rbFactor = THREE.MathUtils.clamp(1 + playerAhead * 0.08, 0.84, 1.18);
      const turnBrake = Math.abs(diff) > 0.45 ? 0.65 : 1.0;
      const targetSpd = Math.min(72, op.carDef.physMaxSpeed * 0.72) * rbFactor * turnBrake;
      op.speed = THREE.MathUtils.damp(op.speed, targetSpd, 2.4, dt);

      op.x += Math.sin(op.yaw) * op.speed * dt;
      op.z += Math.cos(op.yaw) * op.speed * dt;

      op.built.root.position.set(op.x, 0, op.z);
      op.built.root.rotation.y = op.yaw;
      op.built.wheels.flSpin.rotation.x += op.speed * dt * 2.5;
      op.built.wheels.frSpin.rotation.x += op.speed * dt * 2.5;
      op.built.wheels.rlSpin.rotation.x += op.speed * dt * 2.5;
      op.built.wheels.rrSpin.rotation.x += op.speed * dt * 2.5;
      op.built.setBrakeLight(turnBrake < 1 ? 3.5 : 1.1);

      if (dist < 22) {
        op.waypointIdx = (op.waypointIdx + 1) % circuit.length;
        if (op.waypointIdx === 0) {
          op.lap++;
          if (op.lap > this.totalLaps) {
            op.finished = true;
            op.finishTimeMs = this.raceElapsedMs;
          }
        }
      }
      op.progress = (op.lap - 1) * circuit.length + op.waypointIdx + Math.max(0, 1 - dist / 140);

      // Car-to-car bump with player
      const pdx = this.px - op.x;
      const pdz = this.pz - op.z;
      const pd = Math.hypot(pdx, pdz);
      if (pd < 3.4) {
        const nx = pdx / (pd || 0.01);
        const nz = pdz / (pd || 0.01);
        this.px += nx * (3.4 - pd) * 0.65;
        this.pz += nz * (3.4 - pd) * 0.65;
        op.x -= nx * (3.4 - pd) * 0.35;
        op.z -= nz * (3.4 - pd) * 0.35;
        if (this.impactCooldown <= 0) {
          this.onImpact(14, (this.px + op.x) / 2, 0.8, (this.pz + op.z) / 2, nx, nz);
        }
      }
    }
  }

  private stepModeRules(dt: number): void {
    this.raceElapsedMs += dt * 1000;

    if (this.mode === 'street_race' || this.mode === 'time_trial') {
      const circuit = this.world.streetCircuit;
      const target = circuit[this.waypointIdx];
      const dist = Math.hypot(target.x - this.px, target.z - this.pz);
      this.playerProgress = (this.lap - 1) * circuit.length + this.waypointIdx + Math.max(0, 1 - dist / 160);

      // Wrong-way check
      const fwdX = Math.sin(this.pyaw);
      const fwdZ = Math.cos(this.pyaw);
      const toX = (target.x - this.px) / (dist || 1);
      const toZ = (target.z - this.pz) / (dist || 1);
      this.wrongWay = this.speedSigned > 8 && fwdX * toX + fwdZ * toZ < -0.42;

      if (dist < 24) {
        this.audio.playCheckpoint();
        this.waypointIdx = (this.waypointIdx + 1) % circuit.length;
        if (this.waypointIdx === 1) {
          const lapMs = this.raceElapsedMs - this.lapStartMs;
          this.lastLapMs = lapMs;
          if (this.bestLapMs === null || lapMs < this.bestLapMs) {
            this.bestLapMs = lapMs;
          }
          this.lapStartMs = this.raceElapsedMs;
          if (this.lap >= this.totalLaps) {
            const pos = this.getRacePosition();
            this.completeRace(
              this.mode === 'street_race' ? pos === 1 : this.raceElapsedMs <= 95000,
              this.mode === 'street_race' ? (pos === 1 ? 'Victory!' : `Finished ${pos}th`) : 'Time Trial Complete',
            );
            return;
          }
          this.lap++;
          this.showBanner(`LAP ${this.lap} / ${this.totalLaps}`);
        }
        this.updateCheckpointGateVisual(circuit[this.waypointIdx]);
      }
    } else if (this.mode === 'drift_challenge') {
      this.remainingMs -= dt * 1000;
      if (this.remainingMs <= 0) {
        this.remainingMs = 0;
        if (this.currentDriftPts > 0) {
          this.totalDriftScore += Math.round(this.currentDriftPts * this.driftCombo);
          this.currentDriftPts = 0;
        }
        this.completeRace(
          this.totalDriftScore >= 12000,
          this.totalDriftScore >= 12000 ? 'Drift Master!' : 'Time Up',
        );
      }
    } else if (this.mode === 'highway_racing') {
      this.remainingMs -= dt * 1000;
      if (this.highwayDistanceM >= 3000) {
        this.completeRace(true, 'Highway Run Complete!');
      } else if (this.remainingMs <= 0) {
        this.remainingMs = 0;
        this.completeRace(false, 'Time Expired');
      }
    } else if (this.mode === 'checkpoint_challenge') {
      this.remainingMs -= dt * 1000;
      const target = this.world.checkpoints[this.checkpointIdx];
      if (target && Math.hypot(target.x - this.px, target.z - this.pz) < 22) {
        this.audio.playCheckpoint();
        this.checkpointIdx++;
        if (this.checkpointIdx >= this.world.checkpoints.length) {
          this.completeRace(true, 'All Checkpoints Cleared!');
          return;
        }
        this.remainingMs += 10000;
        this.showBanner('+10.0s CHECKPOINT');
        this.updateCheckpointGateVisual(this.world.checkpoints[this.checkpointIdx]);
      }
      if (this.remainingMs <= 0) {
        this.remainingMs = 0;
        this.completeRace(false, 'Out of Time');
      }
    }
  }

  private getRacePosition(): number {
    if (this.mode !== 'street_race') return 1;
    let pos = 1;
    for (const op of this.opponents) {
      if (op.progress > this.playerProgress) pos++;
    }
    return pos;
  }

  private showBanner(text: string): void {
    this.eventBanner = text;
    this.eventBannerTimer = 1.9;
  }

  private completeRace(victory: boolean, headline: string): void {
    this.phase = 'finished';
    this.audio.setDrivingActive(false);
    this.audio.playCheckpoint();

    const pos = this.getRacePosition();
    let prizeCash = 0;
    if (this.mode === 'street_race') {
      prizeCash = pos === 1 ? 22000 : pos === 2 ? 12000 : pos === 3 ? 6500 : 3000;
    } else if (this.mode === 'time_trial') {
      prizeCash = victory ? 16000 : 6000;
    } else if (this.mode === 'drift_challenge') {
      prizeCash = Math.min(18000, Math.max(3000, Math.round(this.totalDriftScore * 1.15)));
    } else if (this.mode === 'highway_racing') {
      prizeCash = victory ? 20000 : Math.round((this.highwayDistanceM / 3000) * 10000);
    } else if (this.mode === 'checkpoint_challenge') {
      prizeCash = victory ? 17000 : this.checkpointIdx * 950;
    } else {
      prizeCash = Math.round(this.highwayDistanceM * 0.8 + this.totalDriftScore * 0.35);
    }

    const bonusCash = Math.round(this.totalDriftScore * 0.12 + this.nearMissCount * 450);
    const totalCashEarned = prizeCash + bonusCash;
    const xpEarned = Math.round(victory ? 650 + totalCashEarned * 0.02 : 260 + totalCashEarned * 0.015);

    this.callbacks.onRaceFinish({
      mode: this.mode,
      victory,
      headline,
      position: this.mode === 'street_race' ? pos : undefined,
      totalRacers: this.mode === 'street_race' ? this.opponents.length + 1 : undefined,
      timeMs: this.raceElapsedMs,
      bestLapMs: this.bestLapMs,
      driftScore: this.totalDriftScore,
      nearMisses: this.nearMissCount,
      distanceM: Math.round(this.highwayDistanceM),
      checkpointsHit: this.checkpointIdx,
      totalCheckpoints: this.world.checkpoints.length,
      prizeCash,
      bonusCash,
      totalCashEarned,
      xpEarned,
      leveledUp: false,
      newLevel: 1,
      newRecord: false,
      peakSpeedKmh: Math.round(this.peakSpeedKmh),
      crashes: this.sessionCrashes,
    });
    this.pushHud();
  }

  private stepParticlesAndRain(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.kind === 'spark') {
        p.vy -= 18 * dt;
      } else {
        p.mesh.scale.x += p.growRate * dt;
        p.mesh.scale.y += p.growRate * dt;
      }
      const alpha = p.life / p.maxLife;
      (p.mesh.material as THREE.SpriteMaterial).opacity =
        p.kind === 'spark' ? alpha : p.kind === 'spray' ? alpha * 0.42 : alpha * 0.55;
    }

    // Step 3D tumbling debris pieces with gravity & ground bounce
    for (const d of this.debrisPool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 21 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.mesh.position.y < 0.08) {
        d.mesh.position.y = 0.08;
        d.vy = Math.abs(d.vy) * 0.36;
        d.vx *= 0.72;
        d.vz *= 0.72;
        d.rx *= 0.75;
        d.ry *= 0.75;
        d.rz *= 0.75;
      }
    }

    if (this.rainPoints && this.rainPoints.visible) {
      const pos = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let ry = pos.getY(i) - 42 * dt;
        if (ry < 0) {
          ry = 26 + Math.random() * 4;
          pos.setX(i, this.px + (Math.random() - 0.5) * 90);
          pos.setZ(i, this.pz + (Math.random() - 0.5) * 90);
        }
        pos.setY(i, ry);
      }
      pos.needsUpdate = true;
    }
  }

  private stepCamera(dt: number): void {
    if (this.inShowcase) {
      if (this.showcaseAutoSpin) {
        this.showcaseOrbitYaw += dt * 0.24;
      }
      const r = this.showcaseDistance;
      const targetX = Math.sin(this.showcaseOrbitYaw) * r;
      const targetZ = Math.cos(this.showcaseOrbitYaw) * r;
      const targetY = GARAGE_STAGE_Y + 1.15 + Math.sin(this.showcaseOrbitPitch) * r * 0.55;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 6, dt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 44, 6, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(0, GARAGE_STAGE_Y + 0.65, 0);
      return;
    }

    const sin = Math.sin(this.pyaw);
    const cos = Math.cos(this.pyaw);
    const speedKmh = Math.abs(this.speedSigned) * 3.6;

    let desiredFov = 58 + Math.min(20, speedKmh * 0.065) + (this.nitroActive ? 9 : 0);

    if (this.crashSlowMoTimer > 0 && !this.isSoftwareGl) {
      // Dramatic low-angle slow-mo crash replay orbit around impact!
      this.crashReplayAngle += dt * 1.35;
      _camTarget.set(
        this.px + Math.sin(this.crashReplayAngle) * 6.8,
        1.55,
        this.pz + Math.cos(this.crashReplayAngle) * 6.8,
      );
      _camLook.set(this.px, 0.85, this.pz);
      this.cameraSmoothPos.lerp(_camTarget, 1 - Math.exp(-9 * dt));
      this.cameraSmoothLook.lerp(_camLook, 1 - Math.exp(-12 * dt));
      desiredFov = 50;
    } else if (this.cameraMode === 'cockpit') {
      desiredFov = 68 + Math.min(12, speedKmh * 0.04) + (this.nitroActive ? 6 : 0);
      const cab = this.playerCarDef.geometry;
      const eyeOffsetZ = cab.cabinOffsetZ + 0.08;
      const eyeOffsetX = cab.width * 0.17;
      _camTarget.set(
        this.px + sin * eyeOffsetZ + cos * eyeOffsetX,
        cab.groundClearance + cab.height - 0.17,
        this.pz + cos * eyeOffsetZ - sin * eyeOffsetX,
      );
      _camLook.set(this.px + sin * 24 + cos * eyeOffsetX, cab.groundClearance + cab.height - 0.25, this.pz + cos * 24 - sin * eyeOffsetX);
      this.cameraSmoothPos.copy(_camTarget);
      this.cameraSmoothLook.copy(_camLook);
    } else if (this.cameraMode === 'hood' || this.cameraMode === 'bumper') {
      const hood=this.cameraMode==='hood';
      const g=this.playerCarDef.geometry;
      const offset=hood?g.cabinOffsetZ+g.cabinLength*.62:g.length*.5+.3;
      this.cameraSmoothPos.set(this.px+sin*offset, hood?g.noseHeight+g.groundClearance+.38:.48,this.pz+cos*offset);
      this.cameraSmoothLook.set(this.px+sin*25,hood?.65:.82,this.pz+cos*25);
      desiredFov=(hood?64:70)+Math.min(12,speedKmh*.04);
    } else if (this.cameraMode === 'low_angle') {
      // Skims dramatically low over wet asphalt near rear bumper for CarX-style speed & reflection drama
      const dist = 5.6 + Math.min(1.6, speedKmh * 0.005);
      _camTarget.set(this.px - sin * dist + cos * 1.35, 0.92, this.pz - cos * dist - sin * 1.35);
      _camLook.set(this.px + sin * 11, 0.72, this.pz + cos * 11);
      this.cameraSmoothPos.x = THREE.MathUtils.damp(this.cameraSmoothPos.x, _camTarget.x, 11, dt);
      this.cameraSmoothPos.y = THREE.MathUtils.damp(this.cameraSmoothPos.y, _camTarget.y, 10, dt);
      this.cameraSmoothPos.z = THREE.MathUtils.damp(this.cameraSmoothPos.z, _camTarget.z, 11, dt);
      this.cameraSmoothLook.lerp(_camLook, 1 - Math.exp(-14 * dt));
      desiredFov = 64 + Math.min(20, speedKmh * 0.07) + (this.nitroActive ? 10 : 0);
    } else if (this.cameraMode === 'close') {
      const dist = 5.4 + Math.min(1.4, speedKmh * 0.005);
      _camTarget.set(this.px - sin * dist, 1.95, this.pz - cos * dist);
      _camLook.set(this.px + sin * 10, 1.05, this.pz + cos * 10);
      this.cameraSmoothPos.x = THREE.MathUtils.damp(this.cameraSmoothPos.x, _camTarget.x, 12, dt);
      this.cameraSmoothPos.y = THREE.MathUtils.damp(this.cameraSmoothPos.y, _camTarget.y, 10, dt);
      this.cameraSmoothPos.z = THREE.MathUtils.damp(this.cameraSmoothPos.z, _camTarget.z, 12, dt);
      this.cameraSmoothLook.lerp(_camLook, 1 - Math.exp(-15 * dt));
    } else if (this.cameraMode === 'cinematic') {
      const ang = this.elapsedClock * 0.55;
      _camTarget.set(this.px + Math.sin(ang) * 14, 5.2 + Math.sin(ang * 0.6) * 2.2, this.pz + Math.cos(ang) * 14);
      _camLook.set(this.px + sin * 3, 1.1, this.pz + cos * 3);
      this.cameraSmoothPos.x = THREE.MathUtils.damp(this.cameraSmoothPos.x, _camTarget.x, 4.5, dt);
      this.cameraSmoothPos.y = THREE.MathUtils.damp(this.cameraSmoothPos.y, _camTarget.y, 4.5, dt);
      this.cameraSmoothPos.z = THREE.MathUtils.damp(this.cameraSmoothPos.z, _camTarget.z, 4.5, dt);
      this.cameraSmoothLook.lerp(_camLook, 1 - Math.exp(-8 * dt));
    } else {
      // Third-person chase camera aligned smoothly toward velocity vector so drifts swing heroically!
      const dist = 6.6 + Math.min(2.0, speedKmh * 0.006) + (this.nitroActive ? 1.1 : 0);
      const velLen = Math.hypot(this.vx, this.vz);
      const driftBlend = this.isDrifting && velLen > 8 ? 0.58 : 0.18;
      const moveSin = velLen > 4 ? this.vx / velLen : sin;
      const moveCos = velLen > 4 ? this.vz / velLen : cos;
      const camSin = THREE.MathUtils.lerp(sin, moveSin, driftBlend);
      const camCos = THREE.MathUtils.lerp(cos, moveCos, driftBlend);
      const cNorm = Math.hypot(camSin, camCos) || 1;
      _vec3A.set(this.px - (camSin / cNorm) * dist, 2.47, this.pz - (camCos / cNorm) * dist);
      _vec3B.set(this.px + sin * 9.5, 1.22, this.pz + cos * 9.5);
      this.cameraSmoothPos.x = THREE.MathUtils.damp(this.cameraSmoothPos.x, _vec3A.x, 8.2, dt);
      this.cameraSmoothPos.y = THREE.MathUtils.damp(this.cameraSmoothPos.y, _vec3A.y, 7.5, dt);
      this.cameraSmoothPos.z = THREE.MathUtils.damp(this.cameraSmoothPos.z, _vec3A.z, 8.2, dt);
      this.cameraSmoothLook.lerp(_vec3B, 1 - Math.exp(-12 * dt));
    }

    // Impact camera shake
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;
    this.camera.position.set(this.cameraSmoothPos.x + sx, this.cameraSmoothPos.y + sy, this.cameraSmoothPos.z);
    this.camera.lookAt(this.cameraSmoothLook);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 7, dt);
    this.camera.updateProjectionMatrix();
  }

  private pushHud(): void {
    if (this.inShowcase) return;
    const entities: MinimapEntity[] = [];
    for (const op of this.opponents) {
      entities.push({ x: op.x, z: op.z, yaw: op.yaw, kind: 'opponent' });
    }
    for (const tc of this.traffic) {
      if (Math.hypot(tc.x - this.px, tc.z - this.pz) < 260) {
        entities.push({ x: tc.x, z: tc.z, yaw: tc.yaw, kind: 'traffic' });
      }
    }
    if (this.mode === 'checkpoint_challenge' && this.world.checkpoints[this.checkpointIdx]) {
      const cp = this.world.checkpoints[this.checkpointIdx];
      entities.push({ x: cp.x, z: cp.z, yaw: 0, kind: 'checkpoint' });
    } else if ((this.mode === 'street_race' || this.mode === 'time_trial') && this.world.streetCircuit[this.waypointIdx]) {
      const cp = this.world.streetCircuit[this.waypointIdx];
      entities.push({ x: cp.x, z: cp.z, yaw: 0, kind: 'checkpoint' });
    }

    this.callbacks.onHudUpdate({
      mode: this.mode,
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer - 0.2)),
      speedKmh: Math.round(Math.abs(this.speedSigned) * 3.6),
      rpm: Math.round(this.rpm),
      redlineRpm: this.playerCarDef.redlineRpm,
      gear: this.gear,
      nitro: this.nitro,
      nitroActive: this.nitroActive,
      damage: Math.round(this.damage),
      damageState: { ...this.damageState },
      engineFailed: this.engineFailed,
      zoneName: getZoneName(this.px, this.pz),
      surfaceName: this.currentSurfaceName,
      crashSlowMo: this.crashSlowMoTimer > 0,
      isDrifting: this.isDrifting,
      driftAngleDeg: this.driftAngleDeg,
      currentDriftPoints: Math.round(this.currentDriftPts),
      driftCombo: this.driftCombo,
      totalDriftScore: this.totalDriftScore,
      nearMissCount: this.nearMissCount,
      nearMissCombo: this.nearMissCombo,
      elapsedMs: this.raceElapsedMs,
      remainingMs: Math.max(0, this.remainingMs),
      lap: this.lap,
      totalLaps: this.totalLaps,
      position: this.getRacePosition(),
      totalRacers: this.mode === 'street_race' ? this.opponents.length + 1 : 1,
      checkpointIndex: this.checkpointIdx,
      totalCheckpoints: this.world.checkpoints.length,
      highwayDistanceM: Math.round(this.highwayDistanceM),
      highwayTargetM: 3000,
      cameraMode: this.cameraMode,
      wrongWay: this.wrongWay,
      eventBanner: this.eventBannerTimer > 0 ? this.eventBanner : '',
      minimapPlayerX: this.px,
      minimapPlayerZ: this.pz,
      minimapPlayerYaw: this.pyaw,
      minimapEntities: entities,
      bestLapMs: this.bestLapMs,
      lastLapMs: this.lastLapMs,
    });
  }

  public getRoadSegments() {
    return this.world.roadSegments;
  }

  public getWorldHalfExtent() {
    return WORLD_HALF_EXTENT;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync && gl.deleteSync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Cinematic short slow-motion on severe crash impacts
    let timeScale = 1;
    if (this.crashSlowMoTimer > 0) {
      this.crashSlowMoTimer = Math.max(0, this.crashSlowMoTimer - rawDt);
      timeScale = 0.32;
    }
    const dt = rawDt * timeScale;
    this.elapsedClock += dt;

    if (!this.inShowcase) {
      if (this.dayNightCycle) {
        // Full 24h lighting cycle roughly every ~110 seconds
        this.dayNightTime = (this.dayNightTime + rawDt * 0.009) % 1;
        this.world.applyDayNightTime(this.dayNightTime, this.scene, this.weather === 'night_rain');
      }
      if (this.eventBannerTimer > 0) this.eventBannerTimer -= rawDt;
      if (this.phase === 'countdown') {
        this.countdownTimer -= dt;
        const ceilVal = Math.ceil(this.countdownTimer - 0.2);
        if (ceilVal < this.lastCountdownBeep && ceilVal >= 0) {
          this.lastCountdownBeep = ceilVal;
          this.audio.playBeep(ceilVal === 0);
        }
        if (this.countdownTimer <= 0.15) {
          this.phase = 'racing';
          this.showBanner('GO!');
        }
        // Subtle revving visual
        this.stepTraffic(dt * 0.45);
      } else if (this.phase === 'racing') {
        this.stepPhysics(dt);
        this.stepTraffic(dt);
        if (this.mode === 'street_race') this.stepOpponents(dt);
        this.stepModeRules(dt);
      }
      this.stepParticlesAndRain(dt);
      const streamDist =
        this.graphics === 'low' ? 680 : this.graphics === 'medium' ? 980 : this.graphics === 'high' ? 1320 : 1850;
      this.world.followSun(this.px, this.pz);
      this.world.updateStreaming(this.px, this.pz, streamDist);
      this.world.updateWorldProps(dt, this.px, this.pz, Math.abs(this.speedSigned));
      this.hudAccum += rawDt;
      if (this.hudAccum >= 0.05) {
        this.hudAccum = 0;
        this.pushHud();
      }
    }

    // Subtle automatic DPR safeguard for struggling hardware (no visible telemetry clutter)
    if (!this.isSoftwareGl && rawDt > 0.044) {
      this.slowFrameCount++;
      if (this.slowFrameCount > 45 && this.dynamicDprScale > 0.72) {
        this.dynamicDprScale = Math.max(0.72, this.dynamicDprScale - 0.12);
        this.slowFrameCount = 0;
        this.renderer.setPixelRatio(Math.max(0.65, this.qualityPixelRatio * this.dynamicDprScale));
        if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
      }
    } else if (this.slowFrameCount > 0) {
      this.slowFrameCount--;
    }

    this.stepCamera(rawDt);
    let mood=this.weather;
    if(this.dayNightCycle && mood!=='night_rain'){
      const elev=Math.sin((this.dayNightTime-.25)*Math.PI*2);
      mood=elev>.2375?'daylight':Math.abs(elev)<.19?'sunset':'night_neon';
    }
    this.lighting.update(this.inShowcase?'garage':mood,this.elapsedClock);

    // Update GPU radial speed motion blur + nitro chromatic fringe shader uniforms
    if (this.speedGradePass) {
      const speedKmh = Math.abs(this.speedSigned) * 3.6;
      const targetBlur = this.inShowcase
        ? 0
        : THREE.MathUtils.clamp((speedKmh - 135) / 210, 0, 1) * (this.nitroActive ? 1.35 : 0.85);
      this.speedGradePass.uniforms.uBlurStrength.value = THREE.MathUtils.damp(
        this.speedGradePass.uniforms.uBlurStrength.value,
        targetBlur,
        8,
        rawDt,
      );
      this.speedGradePass.uniforms.uNitro.value = THREE.MathUtils.damp(
        this.speedGradePass.uniforms.uNitro.value,
        this.nitroActive ? 1.0 : 0.0,
        10,
        rawDt,
      );
    }

    // Periodically refresh real-time CubeCamera reflections around moving hero car (high/ultra GPU only)
    if (!this.inShowcase && this.phase === 'racing') {
      this.refreshReflections(false);
    }

    if (this.composer && !this.isSoftwareGl && (this.graphics === 'high' || (this.graphics === 'ultra' || this.graphics === 'extreme'))) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    if (!this.readyFired) {
      this.readyFired = true;
      this.callbacks.onReady?.();
    }
    this.scheduleNextFrame();
  }

  private handleResize(): void {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    for (const d of this.debrisPool) {
      d.mesh.geometry.dispose();
      if (d.mesh.material instanceof THREE.Material) d.mesh.material.dispose();
    }
    for (const p of this.particles) {
      p.mesh.material.dispose();
    }
    for (const sk of this.skidMarks) {
      sk.mesh.geometry.dispose();
      if (sk.mesh.material instanceof THREE.Material) sk.mesh.material.dispose();
    }
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      if (this.rainPoints.material instanceof THREE.Material) this.rainPoints.material.dispose();
    }
    this.cubeRenderTarget?.dispose();

    this.showcaseCar?.dispose();
    this.playerCar?.dispose();
    this.clearOpponents();
    this.clearTraffic();
    this.lighting.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.smaaPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
