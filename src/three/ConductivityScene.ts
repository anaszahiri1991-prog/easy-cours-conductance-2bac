import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraPreset,
  ConductanceMetrics,
  SimulationParams,
  computeConductanceMetrics,
} from '../types/simulation';
import {
  DynamicGbfDisplay,
  DynamicMeterDisplay,
  createBeakerGraduationTexture,
  createChargeBadgeTexture,
  createContactShadowTexture,
  createIonSphereTexture,
  createLabBenchTexture,
  createTextTagTexture,
} from './proceduralTextures';

const MAX_IONS_PER_TYPE = 18;
const FEATURED_PER_TYPE = 5; // 5 Na+ and 5 Cl-/HO- with live 3D velocity arrows & full trails
const MAX_BUBBLES = 120;
const TRAIL_IONS_COUNT = 10; // All 5 featured cations + 5 featured anions have trails
const TRAIL_POINTS = 36;

const LIQUID_BOTTOM_Y = 0.22;
const LIQUID_TOP_Y = 2.7;
const BEAKER_INNER_RADIUS = 2.15;

const _dummyObj = new THREE.Object3D();
const _color = new THREE.Color();

interface IonParticle {
  x: number;
  y: number;
  z: number;
  seed: number;
  trailHistory: Float32Array;
  trailInitialized: boolean;
}

interface FeaturedIonVisual {
  group: THREE.Group;
  sphere: THREE.Mesh;
  arrowGroup: THREE.Group;
  labelSprite: THREE.Sprite;
  labelNaMat: THREE.SpriteMaterial;
  labelClMat: THREE.SpriteMaterial;
  labelHoMat: THREE.SpriteMaterial;
  chargeSign: 1 | -1;
}

interface GasBubble {
  active: boolean;
  x: number;
  y: number;
  z: number;
  speed: number;
  radius: number;
  phase: number;
  side: -1 | 1;
}

export interface LiveTelemetrySnapshot {
  instantVoltageV: number;
  instantCurrentMa: number;
  phaseRad: number;
  cycleFraction: number;
  metrics: ConductanceMetrics;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ConductivityScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly isSoftwareGl: boolean;
  private readonly clock = new THREE.Clock();

  private params: SimulationParams;
  private metrics: ConductanceMetrics;
  private onTelemetry?: (snap: LiveTelemetrySnapshot) => void;
  private onContextLostCb?: (lost: boolean) => void;

  private frameId = 0;
  private simTime = 0;
  private simPhase = 0;
  private lastTelemetryTime = 0;
  private disposed = false;

  private currentHalfGap = 0.65;
  private currentPlateLift = 0.0;

  private cameraTransitionActive = false;
  private targetCamPos = new THREE.Vector3(0, 4.2, 9.4);
  private targetCamLook = new THREE.Vector3(0, 0.95, -0.4);

  private electrodeLeftGroup!: THREE.Group;
  private electrodeRightGroup!: THREE.Group;
  private leftPlateMat!: THREE.MeshPhysicalMaterial;
  private rightPlateMat!: THREE.MeshPhysicalMaterial;
  private leftPolarMat!: THREE.MeshBasicMaterial;
  private rightPolarMat!: THREE.MeshBasicMaterial;
  private liquidMat!: THREE.MeshPhysicalMaterial;
  private liquidTopDisc!: THREE.Mesh;

  private leftPlusSprite!: THREE.Sprite;
  private leftMinusSprite!: THREE.Sprite;
  private rightPlusSprite!: THREE.Sprite;
  private rightMinusSprite!: THREE.Sprite;

  // Polarity aura & repulsion wave visuals
  private leftPolarityAuraMat!: THREE.MeshBasicMaterial;
  private rightPolarityAuraMat!: THREE.MeshBasicMaterial;
  private leftRepulseWave!: THREE.Mesh;
  private rightRepulseWave!: THREE.Mesh;
  private repulseWaveMat!: THREE.MeshBasicMaterial;
  private repulseBurstSprite!: THREE.Sprite;
  private prevWaveSign = 1;
  private repulsePulseTimer = 0;

  // Dynamic L measurement indicator bar
  private distanceBarMesh!: THREE.Mesh;
  private distanceLabelSprite!: THREE.Sprite;

  // 3D Apparatus French labels group
  private labels3dGroup!: THREE.Group;

  // Electric field arrows
  private fieldGroup!: THREE.Group;
  private fieldArrows: { group: THREE.Group; mat: THREE.MeshBasicMaterial }[] = [];

  // Instanced background ions
  private cationMesh!: THREE.InstancedMesh;
  private anionMesh!: THREE.InstancedMesh;
  private cationMat!: THREE.MeshStandardMaterial;
  private anionMat!: THREE.MeshStandardMaterial;
  private clIonTex!: THREE.CanvasTexture;
  private hoIonTex!: THREE.CanvasTexture;

  // Featured ions with crisp 3D arrows + French ion labels
  private featuredCations: FeaturedIonVisual[] = [];
  private featuredAnions: FeaturedIonVisual[] = [];

  private cations: IonParticle[] = [];
  private anions: IonParticle[] = [];
  private bubbles: GasBubble[] = [];
  private bubbleMesh!: THREE.InstancedMesh;

  private trailGroup!: THREE.Group;
  private trailLines: THREE.Line[] = [];

  private gbfDisplay!: DynamicGbfDisplay;
  private ammeterDisplay!: DynamicMeterDisplay;
  private voltmeterDisplay!: DynamicMeterDisplay;

  private disposables: { dispose: () => void }[] = [];

  constructor(
    container: HTMLElement,
    initialParams: SimulationParams,
    onTelemetry?: (snap: LiveTelemetrySnapshot) => void,
    onContextLost?: (lost: boolean) => void
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.metrics = computeConductanceMetrics(this.params);
    this.onTelemetry = onTelemetry;
    this.onContextLostCb = onContextLost;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.026);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmremGenerator.dispose();

    const aspect =
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 80);
    this.camera.position.copy(this.targetCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.targetCamLook);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.9;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.12;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });

    this.setupLighting();
    this.buildLabBench();
    this.buildBeakerAndSolution();
    this.buildConductimetricCell();
    this.buildBenchInstruments();
    this.build3dLabels();
    this.buildElectricFieldArrows();
    this.buildIonsAndTrails();
    this.buildGasBubbles();

    this.currentHalfGap = this.computeTargetHalfGap();
    this.currentPlateLift = this.computeTargetPlateLift();
    this.applyMechanicalPositions();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.clock.start();
    this.tick();
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.05);
    this.scene.add(hemi);

    // Warm Key Light
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3);
    keyLight.position.set(5.5, 9.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    const d = 7;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Front fill light so plates, ions, and labels inside the beaker are super clear
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.9);
    fillLight.position.set(-3.5, 4.0, 7.0);
    this.scene.add(fillLight);

    // Cool Rim Light
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.1);
    rimLight.position.set(-6.0, 5.5, -5.0);
    this.scene.add(rimLight);
  }

  private buildLabBench() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const benchTex = this.track(createLabBenchTexture(maxAniso));
    const benchGeo = this.track(new THREE.BoxGeometry(28, 0.6, 18));
    const benchMat = this.track(
      new THREE.MeshStandardMaterial({
        map: benchTex,
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -0.3, -1.5);
    bench.receiveShadow = true;
    this.scene.add(bench);

    const shadowTex = this.track(createContactShadowTexture());
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );

    const beakerShadow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(5.6, 5.6)),
      shadowMat
    );
    beakerShadow.rotation.x = -Math.PI / 2;
    beakerShadow.position.set(0, 0.01, 0);
    this.scene.add(beakerShadow);

    const gbfShadow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(4.2, 3.4)),
      shadowMat
    );
    gbfShadow.rotation.x = -Math.PI / 2;
    gbfShadow.position.set(-2.9, 0.01, -3.7);
    this.scene.add(gbfShadow);

    const metersShadow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(5.2, 3.0)),
      shadowMat
    );
    metersShadow.rotation.x = -Math.PI / 2;
    metersShadow.position.set(2.1, 0.01, -3.7);
    this.scene.add(metersShadow);
  }

  private buildBeakerAndSolution() {
    const beakerGroup = new THREE.Group();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const glassMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.06,
        metalness: 0.02,
        transmission: this.isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.22 : 1.0,
        ior: 1.48,
        thickness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const baseGeo = this.track(new THREE.CylinderGeometry(2.35, 2.35, 0.14, 56));
    const baseMesh = new THREE.Mesh(baseGeo, glassMat);
    baseMesh.position.y = 0.07;
    baseMesh.renderOrder = 4;
    beakerGroup.add(baseMesh);

    const wallGeo = this.track(
      new THREE.CylinderGeometry(2.35, 2.35, 3.55, 56, 1, true)
    );
    const wallMesh = new THREE.Mesh(wallGeo, glassMat);
    wallMesh.position.y = 1.915;
    wallMesh.renderOrder = 4;
    beakerGroup.add(wallMesh);

    const rimGeo = this.track(new THREE.TorusGeometry(2.35, 0.065, 16, 64));
    const rimMesh = new THREE.Mesh(rimGeo, glassMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 3.69;
    rimMesh.renderOrder = 4;
    beakerGroup.add(rimMesh);

    const gradTex = this.track(createBeakerGraduationTexture(maxAniso));
    const gradMat = this.track(
      new THREE.MeshBasicMaterial({
        map: gradTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const gradGeo = this.track(
      new THREE.CylinderGeometry(2.368, 2.368, 3.15, 56, 1, true)
    );
    const gradMesh = new THREE.Mesh(gradGeo, gradMat);
    gradMesh.position.y = 1.85;
    gradMesh.renderOrder = 5;
    beakerGroup.add(gradMesh);

    const liquidHeight = LIQUID_TOP_Y - 0.16;
    this.liquidMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0284c7,
        roughness: 0.12,
        metalness: 0.0,
        transparent: true,
        opacity: 0.18,
        ior: 1.333,
        clearcoat: 0.6,
        depthWrite: false,
      })
    );
    const liquidGeo = this.track(
      new THREE.CylinderGeometry(2.26, 2.26, liquidHeight, 48)
    );
    const liquidMesh = new THREE.Mesh(liquidGeo, this.liquidMat);
    liquidMesh.position.y = 0.16 + liquidHeight / 2;
    liquidMesh.renderOrder = 1;
    beakerGroup.add(liquidMesh);

    const meniscusMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const topGeo = this.track(new THREE.CircleGeometry(2.25, 48));
    this.liquidTopDisc = new THREE.Mesh(topGeo, meniscusMat);
    this.liquidTopDisc.rotation.x = -Math.PI / 2;
    this.liquidTopDisc.position.y = LIQUID_TOP_Y;
    this.liquidTopDisc.renderOrder = 3;
    beakerGroup.add(this.liquidTopDisc);

    this.scene.add(beakerGroup);
  }

  private buildConductimetricCell() {
    const cellStandGroup = new THREE.Group();

    const anodizedMetalMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.35,
        metalness: 0.85,
      })
    );
    const chromeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.18,
        metalness: 0.94,
      })
    );
    const insulatorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const brassMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.25,
        metalness: 0.9,
      })
    );

    const standBase = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.1, 0.16, 1.0)),
      anodizedMetalMat
    );
    standBase.position.set(0, 0.08, -2.85);
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    cellStandGroup.add(standBase);

    const verticalPost = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.09, 0.09, 4.65, 24)),
      chromeMat
    );
    verticalPost.position.set(0, 2.38, -2.85);
    verticalPost.castShadow = true;
    cellStandGroup.add(verticalPost);

    const armBeam = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.24, 0.22, 2.95)),
      anodizedMetalMat
    );
    armBeam.position.set(0, 4.55, -1.45);
    armBeam.castShadow = true;
    cellStandGroup.add(armBeam);

    const railBar = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(4.3, 0.16, 0.32)),
      insulatorMat
    );
    railBar.position.set(0, 4.42, 0);
    railBar.castShadow = true;
    cellStandGroup.add(railBar);

    const railRod = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.045, 0.045, 4.1, 16)),
      chromeMat
    );
    railRod.rotation.z = Math.PI / 2;
    railRod.position.set(0, 4.28, 0);
    cellStandGroup.add(railRod);

    this.scene.add(cellStandGroup);

    // Beveled Rectangular Electrode Plate
    const plateShape = new THREE.Shape();
    const plateDepthZ = 1.68;
    const plateHeightY = 1.85;
    const r = 0.06;
    plateShape.moveTo(-plateDepthZ / 2 + r, -plateHeightY / 2);
    plateShape.lineTo(plateDepthZ / 2 - r, -plateHeightY / 2);
    plateShape.quadraticCurveTo(
      plateDepthZ / 2,
      -plateHeightY / 2,
      plateDepthZ / 2,
      -plateHeightY / 2 + r
    );
    plateShape.lineTo(plateDepthZ / 2, plateHeightY / 2 - r);
    plateShape.quadraticCurveTo(
      plateDepthZ / 2,
      plateHeightY / 2,
      plateDepthZ / 2 - r,
      plateHeightY / 2
    );
    plateShape.lineTo(-plateDepthZ / 2 + r, plateHeightY / 2);
    plateShape.quadraticCurveTo(
      -plateDepthZ / 2,
      plateHeightY / 2,
      -plateDepthZ / 2,
      plateHeightY / 2 - r
    );
    plateShape.lineTo(-plateDepthZ / 2, -plateHeightY / 2 + r);
    plateShape.quadraticCurveTo(
      -plateDepthZ / 2,
      -plateHeightY / 2,
      -plateDepthZ / 2 + r,
      -plateHeightY / 2
    );

    const plateGeo = this.track(
      new THREE.ExtrudeGeometry(plateShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 2,
      })
    );
    plateGeo.center();
    plateGeo.rotateY(Math.PI / 2);

    this.leftPlateMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        roughness: 0.2,
        metalness: 0.9,
        anisotropy: 0.7,
        clearcoat: 0.25,
      })
    );
    this.rightPlateMat = this.leftPlateMat.clone();
    this.track(this.rightPlateMat);

    // Crisp rim outline on plates so their shape is unmistakable
    const plateEdgesGeo = this.track(new THREE.EdgesGeometry(plateGeo, 25));
    const plateEdgesMat = this.track(
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );

    const polarGeo = this.track(new THREE.BoxGeometry(0.13, 1.84, 1.66));
    this.leftPolarMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.rightPolarMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const plusTex = this.track(createChargeBadgeTexture('+', '#dc2626', maxAniso));
    const minusTex = this.track(createChargeBadgeTexture('−', '#09090b', maxAniso));

    // Inner-face polarity glow planes
    const auraGeo = this.track(new THREE.PlaneGeometry(1.66, 1.82));
    auraGeo.rotateY(Math.PI / 2);
    this.leftPolarityAuraMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.rightPolarityAuraMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // Repulsion pulse planes sweeping inward from plates on GBF polarity flip
    this.repulseWaveMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.leftRepulseWave = new THREE.Mesh(auraGeo, this.repulseWaveMat);
    this.rightRepulseWave = new THREE.Mesh(auraGeo, this.repulseWaveMat);
    this.leftRepulseWave.renderOrder = 3;
    this.rightRepulseWave.renderOrder = 3;
    this.leftRepulseWave.visible = false;
    this.rightRepulseWave.visible = false;
    this.scene.add(this.leftRepulseWave, this.rightRepulseWave);

    const repulseTex = this.track(
      createTextTagTexture(
        'Répulsion GBF !',
        'rgba(180, 83, 9, 0.94)',
        '#fde047',
        '#ffffff',
        maxAniso
      )
    );
    this.repulseBurstSprite = new THREE.Sprite(
      this.track(new THREE.SpriteMaterial({ map: repulseTex, depthTest: false, opacity: 0 }))
    );
    this.repulseBurstSprite.position.set(0, 3.35, 0.2);
    this.repulseBurstSprite.scale.set(1.5, 0.38, 1);
    this.repulseBurstSprite.renderOrder = 11;
    this.repulseBurstSprite.visible = false;
    this.scene.add(this.repulseBurstSprite);

    const buildElectrodeAssembly = (
      isLeft: boolean,
      plateMat: THREE.MeshPhysicalMaterial,
      polarMat: THREE.MeshBasicMaterial
    ) => {
      const group = new THREE.Group();

      const carriage = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.32, 0.34, 0.46)),
        insulatorMat
      );
      carriage.position.set(0, 4.35, 0);
      carriage.castShadow = true;
      group.add(carriage);

      const terminal = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 20)),
        brassMat
      );
      terminal.position.set(0, 4.62, 0);
      group.add(terminal);

      const liftGroup = new THREE.Group();
      liftGroup.name = 'liftGroup';

      const stem = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.045, 0.045, 2.05, 16)),
        chromeMat
      );
      stem.position.set(0, 3.45, 0);
      liftGroup.add(stem);

      const plateMesh = new THREE.Mesh(plateGeo, plateMat);
      plateMesh.position.set(0, 1.62, 0);
      plateMesh.castShadow = true;
      plateMesh.renderOrder = 2;
      const edgeLines = new THREE.LineSegments(plateEdgesGeo, plateEdgesMat);
      plateMesh.add(edgeLines);
      liftGroup.add(plateMesh);

      const polarMesh = new THREE.Mesh(polarGeo, polarMat);
      polarMesh.position.set(0, 1.62, 0);
      polarMesh.renderOrder = 3;
      liftGroup.add(polarMesh);

      const auraMesh = new THREE.Mesh(
        auraGeo,
        isLeft ? this.leftPolarityAuraMat : this.rightPolarityAuraMat
      );
      auraMesh.position.set(isLeft ? 0.065 : -0.065, 1.62, 0);
      auraMesh.renderOrder = 3;
      liftGroup.add(auraMesh);

      group.add(liftGroup);

      const plusMat = this.track(
        new THREE.SpriteMaterial({ map: plusTex, depthTest: false })
      );
      const minusMat = this.track(
        new THREE.SpriteMaterial({ map: minusTex, depthTest: false })
      );
      const plusSprite = new THREE.Sprite(plusMat);
      plusSprite.position.set(0, 5.15, 0);
      plusSprite.scale.set(0.54, 0.54, 1);
      group.add(plusSprite);

      const minusSprite = new THREE.Sprite(minusMat);
      minusSprite.position.set(0, 5.15, 0);
      minusSprite.scale.set(0.54, 0.54, 1);
      group.add(minusSprite);

      if (isLeft) {
        this.leftPlusSprite = plusSprite;
        this.leftMinusSprite = minusSprite;
      } else {
        this.rightPlusSprite = plusSprite;
        this.rightMinusSprite = minusSprite;
      }

      this.scene.add(group);
      return group;
    };

    this.electrodeLeftGroup = buildElectrodeAssembly(
      true,
      this.leftPlateMat,
      this.leftPolarMat
    );
    this.electrodeRightGroup = buildElectrodeAssembly(
      false,
      this.rightPlateMat,
      this.rightPolarMat
    );
  }

  private buildBenchInstruments() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const chassisMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.4,
        metalness: 0.65,
      })
    );
    const bezelMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.72,
        metalness: 0.2,
      })
    );
    const knobMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.3,
        metalness: 0.88,
      })
    );

    const gbfGroup = new THREE.Group();
    gbfGroup.position.set(-2.9, 0, -3.8);
    gbfGroup.rotation.y = 0.22;

    const gbfBody = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(2.7, 1.55, 1.5)),
      chassisMat
    );
    gbfBody.position.y = 0.775;
    gbfBody.castShadow = true;
    gbfBody.receiveShadow = true;
    gbfGroup.add(gbfBody);

    const gbfBezel = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(2.48, 1.32, 0.08)),
      bezelMat
    );
    gbfBezel.position.set(0, 0.78, 0.74);
    gbfGroup.add(gbfBezel);

    this.gbfDisplay = this.track(new DynamicGbfDisplay(maxAniso));
    const gbfScreen = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(1.55, 0.85)),
      this.track(new THREE.MeshBasicMaterial({ map: this.gbfDisplay.texture }))
    );
    gbfScreen.position.set(-0.34, 0.88, 0.79);
    gbfGroup.add(gbfScreen);

    const knobGeo = this.track(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 24));
    const knob1 = new THREE.Mesh(knobGeo, knobMat);
    knob1.rotation.x = Math.PI / 2;
    knob1.position.set(0.84, 1.05, 0.81);
    gbfGroup.add(knob1);

    const knob2 = new THREE.Mesh(knobGeo, knobMat);
    knob2.rotation.x = Math.PI / 2;
    knob2.position.set(0.84, 0.58, 0.81);
    gbfGroup.add(knob2);

    this.scene.add(gbfGroup);

    const buildMeterUnit = (
      x: number,
      z: number,
      rotY: number,
      display: DynamicMeterDisplay
    ) => {
      const mGroup = new THREE.Group();
      mGroup.position.set(x, 0, z);
      mGroup.rotation.y = rotY;

      const body = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(1.65, 1.25, 1.2)),
        chassisMat
      );
      body.position.y = 0.625;
      body.castShadow = true;
      body.receiveShadow = true;
      mGroup.add(body);

      const screen = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(1.38, 0.74)),
        this.track(new THREE.MeshBasicMaterial({ map: display.texture }))
      );
      screen.position.set(0, 0.74, 0.61);
      mGroup.add(screen);

      this.scene.add(mGroup);
    };

    this.ammeterDisplay = this.track(new DynamicMeterDisplay(maxAniso));
    this.voltmeterDisplay = this.track(new DynamicMeterDisplay(maxAniso));

    buildMeterUnit(0.95, -4.05, -0.08, this.ammeterDisplay);
    buildMeterUnit(3.05, -3.75, -0.26, this.voltmeterDisplay);

    const redWireMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
    );
    const blueWireMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
    );

    const addWire = (points: THREE.Vector3[], mat: THREE.Material) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const geo = this.track(new THREE.TubeGeometry(curve, 36, 0.032, 8, false));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      this.scene.add(mesh);
    };

    addWire(
      [
        new THREE.Vector3(-2.3, 0.35, -3.1),
        new THREE.Vector3(-1.2, 0.08, -2.5),
        new THREE.Vector3(0.45, 0.3, -3.45),
      ],
      redWireMat
    );
    addWire(
      [
        new THREE.Vector3(1.35, 0.3, -3.45),
        new THREE.Vector3(2.2, 1.3, -2.0),
        new THREE.Vector3(1.25, 4.65, -0.1),
      ],
      redWireMat
    );
    addWire(
      [
        new THREE.Vector3(-3.3, 0.35, -3.1),
        new THREE.Vector3(-3.1, 1.5, -1.6),
        new THREE.Vector3(-1.25, 4.65, -0.1),
      ],
      blueWireMat
    );
    addWire(
      [
        new THREE.Vector3(2.65, 0.3, -3.25),
        new THREE.Vector3(2.8, 1.8, -1.8),
        new THREE.Vector3(1.35, 4.55, 0.0),
      ],
      redWireMat
    );
    addWire(
      [
        new THREE.Vector3(3.35, 0.3, -3.25),
        new THREE.Vector3(2.9, 0.12, -2.2),
        new THREE.Vector3(-1.35, 4.55, 0.0),
      ],
      blueWireMat
    );
  }

  private build3dLabels() {
    this.labels3dGroup = new THREE.Group();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const makeLabel = (
      text: string,
      x: number,
      y: number,
      z: number,
      scaleW = 1.65,
      bg = 'rgba(15, 23, 42, 0.9)',
      border = '#38bdf8'
    ) => {
      const tex = this.track(
        createTextTagTexture(text, bg, border, '#f8fafc', maxAniso)
      );
      const mat = this.track(
        new THREE.SpriteMaterial({ map: tex, depthTest: false })
      );
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      sprite.scale.set(scaleW, scaleW * 0.25, 1);
      sprite.renderOrder = 10;
      this.labels3dGroup.add(sprite);
      return sprite;
    };

    makeLabel('GBF (~)', -2.9, 1.92, -3.6, 1.25, 'rgba(15,23,42,0.88)', '#38bdf8');
    makeLabel('Ampèremètre (A)', 0.95, 1.62, -3.9, 1.45, 'rgba(15,23,42,0.88)', '#34d399');
    makeLabel('Voltmètre (V)', 3.05, 1.62, -3.6, 1.38, 'rgba(15,23,42,0.88)', '#38bdf8');
    makeLabel('Solution ionique', -2.95, 0.85, 1.15, 1.45, 'rgba(15,23,42,0.88)', '#0ea5e9');

    // Dynamic L distance bar & label between plates
    const barGeo = this.track(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 10));
    barGeo.rotateZ(Math.PI / 2);
    const barMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 })
    );
    this.distanceBarMesh = new THREE.Mesh(barGeo, barMat);
    this.distanceBarMesh.position.set(0, 3.92, 0.45);
    this.labels3dGroup.add(this.distanceBarMesh);

    this.distanceLabelSprite = makeLabel(
      `L = ${this.params.plateDistanceCm.toFixed(1)} cm`,
      0,
      4.15,
      0.45,
      1.35,
      'rgba(15, 23, 42, 0.92)',
      '#facc15'
    );

    this.scene.add(this.labels3dGroup);
  }

  private buildElectricFieldArrows() {
    this.fieldGroup = new THREE.Group();
    const shaftGeo = this.track(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 10));
    shaftGeo.rotateZ(-Math.PI / 2);
    const headGeo = this.track(new THREE.ConeGeometry(0.068, 0.18, 12));
    headGeo.rotateZ(-Math.PI / 2);

    const rowsY = [1.05, 1.65, 2.25];
    const colsZ = [-0.45, 0.45];

    rowsY.forEach((y) => {
      colsZ.forEach((z) => {
        const arrowGroup = new THREE.Group();
        arrowGroup.position.set(0, y, z);
        const mat = this.track(
          new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            transparent: true,
            opacity: 0.78,
          })
        );
        const shaft = new THREE.Mesh(shaftGeo, mat);
        const head = new THREE.Mesh(headGeo, mat);
        head.position.x = 0.34;
        arrowGroup.add(shaft, head);
        this.fieldGroup.add(arrowGroup);
        this.fieldArrows.push({ group: arrowGroup, mat });
      });
    });

    this.scene.add(this.fieldGroup);
  }

  private buildIonsAndTrails() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const ionGeo = this.track(new THREE.SphereGeometry(0.072, 20, 14));

    const naTex = this.track(createIonSphereTexture('+', '#dc2626', maxAniso));
    this.clIonTex = this.track(
      createIonSphereTexture('−', '#09090b', maxAniso, '#ffffff')
    );
    this.hoIonTex = this.track(
      createIonSphereTexture('−', '#09090b', maxAniso, '#34d399')
    );

    this.cationMat = this.track(
      new THREE.MeshStandardMaterial({
        map: naTex,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.35,
        roughness: 0.24,
        metalness: 0.1,
      })
    );
    this.anionMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.clIonTex,
        emissive: 0x000000,
        emissiveIntensity: 0.0,
        roughness: 0.3,
        metalness: 0.08,
      })
    );

    this.cationMesh = new THREE.InstancedMesh(
      ionGeo,
      this.cationMat,
      MAX_IONS_PER_TYPE
    );
    this.anionMesh = new THREE.InstancedMesh(
      ionGeo,
      this.anionMat,
      MAX_IONS_PER_TYPE
    );
    this.cationMesh.frustumCulled = false;
    this.anionMesh.frustumCulled = false;
    this.cationMesh.renderOrder = 2;
    this.anionMesh.renderOrder = 2;

    this.scene.add(this.cationMesh);
    this.scene.add(this.anionMesh);

    const spawnIon = (idx: number): IonParticle => {
      const r =
        Math.sqrt(((idx * 37) % 100) / 100) * (BEAKER_INNER_RADIUS - 0.35);
      const theta = idx * 2.39996;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y =
        LIQUID_BOTTOM_Y +
        0.18 +
        (((idx * 53) % 100) / 100) * (LIQUID_TOP_Y - LIQUID_BOTTOM_Y - 0.35);
      return {
        x,
        y,
        z,
        seed: idx * 1.71,
        trailHistory: new Float32Array(TRAIL_POINTS * 3),
        trailInitialized: false,
      };
    };

    for (let i = 0; i < MAX_IONS_PER_TYPE; i++) {
      this.cations.push(spawnIon(i));
      this.anions.push(spawnIon(i + 500));
    }

    // Build 10 Featured Ions (5 Na+, 5 Cl-/HO-) with explicit 3D directional arrows & French symbols
    const featSphereGeo = this.track(new THREE.SphereGeometry(0.106, 24, 18));
    const arrowShaftGeo = this.track(
      new THREE.CylinderGeometry(0.022, 0.022, 0.34, 10)
    );
    arrowShaftGeo.rotateZ(-Math.PI / 2);
    const arrowHeadGeo = this.track(new THREE.ConeGeometry(0.068, 0.16, 12));
    arrowHeadGeo.rotateZ(-Math.PI / 2);

    const labelNaTex = this.track(
      createTextTagTexture('Na⁺ (+)', 'rgba(220, 38, 38, 0.96)', '#fecaca', '#ffffff', maxAniso)
    );
    const labelClTex = this.track(
      createTextTagTexture('Cl⁻ (−)', 'rgba(9, 9, 11, 0.96)', '#ffffff', '#ffffff', maxAniso)
    );
    const labelHoTex = this.track(
      createTextTagTexture('HO⁻ (−)', 'rgba(9, 9, 11, 0.96)', '#34d399', '#ffffff', maxAniso)
    );

    const outlineGeo = this.track(new THREE.SphereGeometry(0.118, 22, 16));
    const outlineMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.BackSide,
      })
    );

    const buildFeaturedIon = (
      idx: number,
      chargeSign: 1 | -1
    ): FeaturedIonVisual => {
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        featSphereGeo,
        chargeSign === 1 ? this.cationMat : this.anionMat
      );
      sphere.renderOrder = 3;
      group.add(sphere);

      // Crisp white halo outline around black negative ions so they pop sharply
      if (chargeSign === -1) {
        const outline = new THREE.Mesh(outlineGeo, outlineMat);
        outline.renderOrder = 3;
        group.add(outline);
      }

      // Directional velocity arrow right beside/in front of ion
      const arrowGroup = new THREE.Group();
      arrowGroup.position.set(0, 0, 0.14);
      const arrowMat = this.track(
        new THREE.MeshBasicMaterial({
          color: chargeSign === 1 ? 0xef4444 : 0xf8fafc,
        })
      );
      const shaft = new THREE.Mesh(arrowShaftGeo, arrowMat);
      shaft.position.x = 0.2;
      const head = new THREE.Mesh(arrowHeadGeo, arrowMat);
      head.position.x = 0.42;
      arrowGroup.add(shaft, head);
      group.add(arrowGroup);

      const labelNaMat = this.track(
        new THREE.SpriteMaterial({ map: labelNaTex, depthTest: false })
      );
      const labelClMat = this.track(
        new THREE.SpriteMaterial({ map: labelClTex, depthTest: false })
      );
      const labelHoMat = this.track(
        new THREE.SpriteMaterial({ map: labelHoTex, depthTest: false })
      );

      const labelSprite = new THREE.Sprite(
        chargeSign === 1 ? labelNaMat : labelClMat
      );
      labelSprite.position.set(0, 0.21, 0);
      labelSprite.scale.set(0.46, 0.125, 1);
      labelSprite.renderOrder = 8;
      // Show floating chemical badge on 2 representative ions per type to avoid clutter
      labelSprite.visible = idx < 2;
      group.add(labelSprite);

      // Distribute cleanly in 5 distinct vertical lanes between electrodes
      const laneOffsetsX = [-0.26, 0.14, -0.06, 0.24, -0.16];
      const laneZ = [-0.42, 0.36, -0.04, -0.36, 0.42];
      const initX = chargeSign === 1 ? laneOffsetsX[idx] : -laneOffsetsX[idx];
      const initY = 1.02 + idx * 0.36;
      const initZ = chargeSign === 1 ? laneZ[idx] : -laneZ[idx];

      const particle = chargeSign === 1 ? this.cations[idx] : this.anions[idx];
      particle.x = initX;
      particle.y = initY;
      particle.z = initZ;

      this.scene.add(group);
      return {
        group,
        sphere,
        arrowGroup,
        labelSprite,
        labelNaMat,
        labelClMat,
        labelHoMat,
        chargeSign,
      };
    };

    for (let i = 0; i < FEATURED_PER_TYPE; i++) {
      this.featuredCations.push(buildFeaturedIon(i, 1));
      this.featuredAnions.push(buildFeaturedIon(i, -1));
    }

    // Motion trail lines
    this.trailGroup = new THREE.Group();
    const halfTrails = TRAIL_IONS_COUNT / 2;
    for (let i = 0; i < TRAIL_IONS_COUNT; i++) {
      const isCation = i < halfTrails;
      const lineGeo = this.track(new THREE.BufferGeometry());
      const positions = new Float32Array(TRAIL_POINTS * 3);
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const lineMat = this.track(
        new THREE.LineBasicMaterial({
          color: isCation ? 0xf87171 : 0xe2e8f0,
          transparent: true,
          opacity: 0.95,
        })
      );
      const line = new THREE.Line(lineGeo, lineMat);
      line.frustumCulled = false;
      line.renderOrder = 2;
      this.trailGroup.add(line);
      this.trailLines.push(line);
    }
    this.scene.add(this.trailGroup);
  }

  private buildGasBubbles() {
    const bubbleGeo = this.track(new THREE.SphereGeometry(0.052, 12, 10));
    const bubbleMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.82,
        clearcoat: 1.0,
      })
    );
    this.bubbleMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, MAX_BUBBLES);
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.renderOrder = 3;
    this.scene.add(this.bubbleMesh);

    for (let i = 0; i < MAX_BUBBLES; i++) {
      this.bubbles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        speed: 0.7 + Math.random() * 0.6,
        radius: 0.45 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        side: i % 2 === 0 ? -1 : 1,
      });
    }
  }

  public updateParams(next: SimulationParams) {
    const prevType = this.params.solutionType;
    const prevDist = this.params.plateDistanceCm;
    this.params = { ...next };
    this.metrics = computeConductanceMetrics(this.params);

    if (prevType !== next.solutionType) {
      if (next.solutionType === 'naoh') {
        this.anionMat.map = this.hoIonTex;
        this.anionMat.emissive.setHex(0x000000);
        this.anionMat.needsUpdate = true;
        this.liquidMat.color.setHex(0x0d9488);
        this.featuredAnions.forEach((fa) => {
          fa.labelSprite.material = fa.labelHoMat;
        });
      } else {
        this.anionMat.map = this.clIonTex;
        this.anionMat.emissive.setHex(0x000000);
        this.anionMat.needsUpdate = true;
        this.liquidMat.color.setHex(0x0284c7);
        this.featuredAnions.forEach((fa) => {
          fa.labelSprite.material = fa.labelClMat;
        });
      }
      const half = TRAIL_IONS_COUNT / 2;
      for (let i = half; i < TRAIL_IONS_COUNT; i++) {
        (this.trailLines[i].material as THREE.LineBasicMaterial).color.setHex(
          next.solutionType === 'naoh' ? 0x6ee7b7 : 0xe2e8f0
        );
      }
    }

    if (prevDist !== next.plateDistanceCm) {
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const oldMat = this.distanceLabelSprite.material as THREE.SpriteMaterial;
      oldMat.map?.dispose();
      oldMat.map = this.track(
        createTextTagTexture(
          `L = ${next.plateDistanceCm.toFixed(1)} cm`,
          'rgba(15, 23, 42, 0.92)',
          '#facc15',
          '#f8fafc',
          maxAniso
        )
      );
      oldMat.needsUpdate = true;
    }

    this.fieldGroup.visible = next.showFieldLines;
    this.trailGroup.visible = next.showIonTrails;
    this.labels3dGroup.visible = next.showLabels3D;
    this.featuredCations.forEach(
      (f, idx) => (f.labelSprite.visible = next.showLabels3D && idx < 2)
    );
    this.featuredAnions.forEach(
      (f, idx) => (f.labelSprite.visible = next.showLabels3D && idx < 2)
    );
  }

  public setCycleFraction(fraction: number) {
    this.simPhase = fraction * Math.PI * 2;
    this.lastTelemetryTime = -1; // Force immediate telemetry emit
  }

  public setCameraPreset(preset: CameraPreset) {
    if (preset === 'overview') {
      this.targetCamPos.set(0, 4.2, 9.4);
      this.targetCamLook.set(0, 0.95, -0.4);
    } else if (preset === 'plates') {
      this.targetCamPos.set(0, 1.95, 4.75);
      this.targetCamLook.set(0, 1.15, 0);
    } else {
      this.targetCamPos.set(0, 7.8, 2.2);
      this.targetCamLook.set(0, 1.0, 0);
    }
    this.cameraTransitionActive = true;
  }

  private computeTargetHalfGap(): number {
    return 0.34 + ((this.params.plateDistanceCm - 1.0) / 4.0) * 1.21;
  }

  private computeTargetPlateLift(): number {
    const norm = (this.params.immersedAreaCm2 - 2.0) / 8.0;
    return (1 - norm) * 1.35;
  }

  private applyMechanicalPositions() {
    this.electrodeLeftGroup.position.x = -this.currentHalfGap;
    this.electrodeRightGroup.position.x = this.currentHalfGap;

    const leftLift = this.electrodeLeftGroup.getObjectByName('liftGroup');
    const rightLift = this.electrodeRightGroup.getObjectByName('liftGroup');
    if (leftLift) leftLift.position.y = this.currentPlateLift;
    if (rightLift) rightLift.position.y = this.currentPlateLift;

    this.distanceBarMesh.scale.y = Math.max(0.4, this.currentHalfGap * 2);
  }

  private stepSimulation(dt: number) {
    this.currentHalfGap = THREE.MathUtils.damp(
      this.currentHalfGap,
      this.computeTargetHalfGap(),
      9,
      dt
    );
    this.currentPlateLift = THREE.MathUtils.damp(
      this.currentPlateLift,
      this.computeTargetPlateLift(),
      9,
      dt
    );
    this.applyMechanicalPositions();

    if (this.cameraTransitionActive) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.targetCamPos.x,
        6,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.targetCamPos.y,
        6,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.targetCamPos.z,
        6,
        dt
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.targetCamLook.x,
        6,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.targetCamLook.y,
        6,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.targetCamLook.z,
        6,
        dt
      );
      if (this.camera.position.distanceTo(this.targetCamPos) < 0.03) {
        this.cameraTransitionActive = false;
      }
    }

    const f = this.params.frequencyHz;
    if (this.params.isPlaying) {
      const timeScale = this.params.slowMotion ? 0.35 : 1.0;
      const effDt = dt * timeScale;
      this.simTime += effDt;
      const visualHz = f <= 3 ? f : 3 + Math.log10(f / 3) * 4.5;
      this.simPhase += effDt * Math.PI * 2 * visualHz;
    }

    const cycleFraction =
      (((this.simPhase / (Math.PI * 2)) % 1) + 1) % 1;
    const voltageRatio = this.params.amplitudeV / 12;
    const distanceFactor = 2.0 / Math.max(1.0, this.params.plateDistanceCm);
    const waveSign =
      this.params.voltageMode === 'dc' ? 1.0 : Math.sin(this.simPhase);
    const fieldStrength = waveSign * voltageRatio * distanceFactor;

    const leftPositive = waveSign >= 0;
    const badgeScale = 0.42 + 0.16 * Math.abs(waveSign);
    this.leftPlusSprite.visible = leftPositive;
    this.leftMinusSprite.visible = !leftPositive;
    this.rightPlusSprite.visible = !leftPositive;
    this.rightMinusSprite.visible = leftPositive;
    this.leftPlusSprite.scale.set(badgeScale, badgeScale, 1);
    this.leftMinusSprite.scale.set(badgeScale, badgeScale, 1);
    this.rightPlusSprite.scale.set(badgeScale, badgeScale, 1);
    this.rightMinusSprite.scale.set(badgeScale, badgeScale, 1);

    // Inner-face polarity aura color (+ vivid red vs - deep black)
    this.leftPolarityAuraMat.color.setHex(leftPositive ? 0xdc2626 : 0x09090b);
    this.rightPolarityAuraMat.color.setHex(leftPositive ? 0x09090b : 0xdc2626);
    const auraAlpha = 0.16 + 0.34 * Math.abs(waveSign);
    this.leftPolarityAuraMat.opacity = auraAlpha;
    this.rightPolarityAuraMat.opacity = auraAlpha;

    // Detect GBF polarity reversal (crossing 0 or T/2) to emit repulsion pulse
    if (
      this.params.voltageMode === 'ac' &&
      this.params.isPlaying &&
      ((this.prevWaveSign >= 0 && waveSign < 0) ||
        (this.prevWaveSign < 0 && waveSign >= 0))
    ) {
      this.repulsePulseTimer = 1.0;
    }
    this.prevWaveSign = waveSign;

    if (this.repulsePulseTimer > 0 && this.params.voltageMode === 'ac') {
      this.repulsePulseTimer = Math.max(0, this.repulsePulseTimer - dt * 1.8);
      const travel = (1 - this.repulsePulseTimer) * Math.min(0.55, this.currentHalfGap * 0.75);
      const waveY = 1.62 + this.currentPlateLift;
      this.leftRepulseWave.visible = true;
      this.rightRepulseWave.visible = true;
      this.leftRepulseWave.position.set(-this.currentHalfGap + 0.08 + travel, waveY, 0);
      this.rightRepulseWave.position.set(this.currentHalfGap - 0.08 - travel, waveY, 0);
      this.repulseWaveMat.opacity = this.repulsePulseTimer * 0.65;

      this.repulseBurstSprite.visible = true;
      (this.repulseBurstSprite.material as THREE.SpriteMaterial).opacity = Math.min(
        1,
        this.repulsePulseTimer * 1.4
      );
    } else {
      this.leftRepulseWave.visible = false;
      this.rightRepulseWave.visible = false;
      this.repulseBurstSprite.visible = false;
    }

    const arrowScale = Math.min(
      1.25,
      Math.max(0.2, Math.abs(fieldStrength) * 0.95)
    );
    const arrowDir = waveSign >= 0 ? 0 : Math.PI;
    for (let i = 0; i < this.fieldArrows.length; i++) {
      const a = this.fieldArrows[i];
      a.group.rotation.z = arrowDir;
      a.group.scale.set(
        arrowScale * Math.min(1.1, this.currentHalfGap / 0.8),
        1,
        1
      );
      a.mat.opacity = 0.25 + 0.65 * Math.min(1, Math.abs(waveSign));
    }

    const elecIntensity = this.metrics.electrolysisIntensity;
    this.leftPolarMat.opacity = elecIntensity * 0.34;
    this.rightPolarMat.opacity = elecIntensity * 0.34;
    _color
      .setHex(0xe2e8f0)
      .lerp(_color.clone().setHex(0x64748b), elecIntensity * 0.65);
    this.leftPlateMat.color.copy(_color);
    this.rightPlateMat.color.copy(_color);

    this.liquidTopDisc.position.y =
      LIQUID_TOP_Y + Math.sin(this.simTime * 2.2) * 0.008;

    const activeCount = Math.round(
      5 + ((this.params.concentrationMmolL - 1) / 19) * (MAX_IONS_PER_TYPE - 5)
    );
    this.cationMesh.count = activeCount;
    this.anionMesh.count = activeCount;

    const cationMob = 0.95;
    const anionMob = this.params.solutionType === 'naoh' ? 2.15 : 1.15;

    const acAmplitudeScale =
      this.params.voltageMode === 'dc'
        ? 1.0
        : Math.min(1.0, 2.8 / Math.max(1.2, Math.pow(f, 0.56)));

    const immersedBottomY = 0.7 + this.currentPlateLift;
    const innerBoundX = Math.max(0.18, this.currentHalfGap - 0.11);

    const stepIonGroup = (
      list: IonParticle[],
      mesh: THREE.InstancedMesh,
      featuredList: FeaturedIonVisual[],
      chargeSign: 1 | -1,
      mobility: number,
      trailOffset: number
    ) => {
      const halfTrails = TRAIL_IONS_COUNT / 2;
      const moveDt = this.params.isPlaying
        ? dt * (this.params.slowMotion ? 0.35 : 1.0)
        : 0;

      // Instantaneous drift direction for featured velocity arrows (visible even when paused!)
      const instantDriftDir = chargeSign * waveSign;
      const arrowDirRad = instantDriftDir >= 0 ? 0 : Math.PI;
      const arrowMagScale = Math.max(
        0.4,
        Math.min(1.35, Math.abs(fieldStrength) * mobility * 0.95)
      );

      for (let i = 0; i < featuredList.length; i++) {
        featuredList[i].group.visible = i < activeCount;
      }

      for (let i = 0; i < activeCount; i++) {
        const p = list[i];
        const isFeatured = i < FEATURED_PER_TYPE;

        if (moveDt > 0) {
          const inGapX = Math.abs(p.x) < innerBoundX + 0.18;
          const inGapZ = Math.abs(p.z) < 0.88;
          const inGapY = p.y >= immersedBottomY - 0.1 && p.y <= LIQUID_TOP_Y;

          // Keep featured ion paths ultra-clean so direction & reversal are unmistakable
          const jitterAmp = isFeatured ? 0.018 : 0.08;
          const jitterX = Math.sin(this.simTime * 5.0 + p.seed) * jitterAmp;
          const jitterY = Math.cos(this.simTime * 4.2 + p.seed * 1.3) * jitterAmp;
          const jitterZ = Math.sin(this.simTime * 4.6 + p.seed * 0.7) * jitterAmp;

          let driftX = 0;
          if (inGapX && inGapZ && inGapY) {
            driftX =
              chargeSign *
              fieldStrength *
              mobility *
              1.65 *
              acAmplitudeScale;
          } else {
            driftX =
              chargeSign *
              fieldStrength *
              mobility *
              0.22 *
              acAmplitudeScale;
          }

          p.x += (driftX + jitterX) * moveDt;
          p.y += jitterY * moveDt;
          p.z += jitterZ * moveDt;

          const radSq = p.x * p.x + p.z * p.z;
          const maxR = BEAKER_INNER_RADIUS - 0.15;
          if (radSq > maxR * maxR) {
            const scale = maxR / Math.sqrt(radSq);
            p.x *= scale;
            p.z *= scale;
          }
          if (p.y < LIQUID_BOTTOM_Y + 0.1) p.y = LIQUID_BOTTOM_Y + 0.1;
          if (p.y > LIQUID_TOP_Y - 0.1) p.y = LIQUID_TOP_Y - 0.1;

          if (
            this.params.voltageMode === 'dc' &&
            inGapZ &&
            inGapY &&
            Math.abs(p.x) > innerBoundX - 0.02
          ) {
            const movingTowardLeft = chargeSign * waveSign < 0;
            if (
              (movingTowardLeft && p.x < -innerBoundX + 0.03) ||
              (!movingTowardLeft && p.x > innerBoundX - 0.03)
            ) {
              p.x = movingTowardLeft
                ? innerBoundX - 0.08
                : -innerBoundX + 0.08;
              p.trailInitialized = false;
            }
          } else if (
            this.params.voltageMode === 'ac' &&
            inGapZ &&
            inGapY &&
            Math.abs(p.x) > innerBoundX
          ) {
            p.x = Math.sign(p.x) * innerBoundX;
          }

          if (i < halfTrails) {
            if (!p.trailInitialized) {
              for (let k = 0; k < TRAIL_POINTS; k++) {
                p.trailHistory[k * 3] = p.x;
                p.trailHistory[k * 3 + 1] = p.y;
                p.trailHistory[k * 3 + 2] = p.z;
              }
              p.trailInitialized = true;
            } else {
              for (let k = TRAIL_POINTS - 1; k > 0; k--) {
                p.trailHistory[k * 3] = p.trailHistory[(k - 1) * 3];
                p.trailHistory[k * 3 + 1] = p.trailHistory[(k - 1) * 3 + 1];
                p.trailHistory[k * 3 + 2] = p.trailHistory[(k - 1) * 3 + 2];
              }
              p.trailHistory[0] = p.x;
              p.trailHistory[1] = p.y;
              p.trailHistory[2] = p.z;
            }
            const line = this.trailLines[trailOffset + i];
            const attr = line.geometry.attributes
              .position as THREE.BufferAttribute;
            (attr.array as Float32Array).set(p.trailHistory);
            attr.needsUpdate = true;
          }
        }

        if (isFeatured) {
          // Hide instanced duplicate for featured ions so FeaturedIonVisual renders cleanly
          _dummyObj.position.set(0, -50, 0);
          _dummyObj.scale.setScalar(0.001);
          _dummyObj.updateMatrix();
          mesh.setMatrixAt(i, _dummyObj.matrix);

          const feat = featuredList[i];
          feat.group.position.set(p.x, p.y, p.z);
          feat.arrowGroup.rotation.z = arrowDirRad;
          feat.arrowGroup.scale.set(arrowMagScale, 1, 1);
          feat.arrowGroup.visible = Math.abs(waveSign) > 0.04;
        } else {
          _dummyObj.position.set(p.x, p.y, p.z);
          const s =
            chargeSign === -1 && this.params.solutionType === 'naoh'
              ? 0.88
              : 1.0;
          _dummyObj.scale.setScalar(s);
          _dummyObj.updateMatrix();
          mesh.setMatrixAt(i, _dummyObj.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    stepIonGroup(
      this.cations,
      this.cationMesh,
      this.featuredCations,
      1,
      cationMob,
      0
    );
    stepIonGroup(
      this.anions,
      this.anionMesh,
      this.featuredAnions,
      -1,
      anionMob,
      TRAIL_IONS_COUNT / 2
    );

    // Electrolysis Gas Bubbles
    const targetBubbles = Math.round(elecIntensity * MAX_BUBBLES);
    let activeBubbleCount = 0;
    const immersedSurfaceTop = Math.min(
      LIQUID_TOP_Y - 0.08,
      2.55 + this.currentPlateLift
    );
    const immersedSurfaceBottom = Math.max(0.7, immersedBottomY);

    for (let i = 0; i < MAX_BUBBLES; i++) {
      const b = this.bubbles[i];
      if (
        i < targetBubbles &&
        immersedSurfaceTop > immersedSurfaceBottom + 0.05
      ) {
        if (!b.active && this.params.isPlaying) {
          b.active = true;
          b.side = i % 2 === 0 ? -1 : 1;
          const plateX = b.side * this.currentHalfGap;
          b.x =
            plateX + (b.side < 0 ? 0.08 : -0.08) + (Math.random() - 0.5) * 0.06;
          b.y =
            immersedSurfaceBottom +
            Math.random() * (immersedSurfaceTop - immersedSurfaceBottom);
          b.z = (Math.random() - 0.5) * 1.45;
        }
        if (b.active && this.params.isPlaying) {
          b.y += b.speed * dt;
          b.x += Math.sin(this.simTime * 6 + b.phase) * 0.09 * dt;
          if (b.y >= LIQUID_TOP_Y - 0.03) {
            b.active = false;
          }
        }
        if (b.active) {
          _dummyObj.position.set(b.x, b.y, b.z);
          _dummyObj.scale.setScalar(b.radius);
          _dummyObj.updateMatrix();
          this.bubbleMesh.setMatrixAt(activeBubbleCount++, _dummyObj.matrix);
        }
      } else {
        b.active = false;
      }
    }
    this.bubbleMesh.count = activeBubbleCount;
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    this.gbfDisplay.update(
      this.params.voltageMode,
      this.params.frequencyHz,
      this.params.amplitudeV,
      this.simPhase
    );
    this.ammeterDisplay.update(
      'AMPÈREMÈTRE (A)',
      `${this.metrics.effectiveCurrentMa.toFixed(1)} mA`,
      `G = ${this.metrics.measuredConductanceMs.toFixed(2)} mS`,
      this.metrics.isElectrolysisActive ? '#fbbf24' : '#34d399'
    );
    this.voltmeterDisplay.update(
      'VOLTMÈTRE (V)',
      `${this.metrics.effectiveVoltageV.toFixed(2)} V`,
      `R = ${Math.round(this.metrics.resistanceOhm)} Ω`,
      '#38bdf8'
    );

    if (
      this.onTelemetry &&
      (this.lastTelemetryTime < 0 || this.simTime - this.lastTelemetryTime > 0.05)
    ) {
      this.lastTelemetryTime = this.simTime;
      const instantU =
        this.params.voltageMode === 'dc'
          ? this.params.amplitudeV
          : this.params.amplitudeV * Math.sin(this.simPhase);
      const instantI = instantU * this.metrics.measuredConductanceMs;
      this.onTelemetry({
        instantVoltageV: instantU,
        instantCurrentMa: instantI,
        phaseRad: this.simPhase,
        cycleFraction,
        metrics: this.metrics,
      });
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.08);

    this.stepSimulation(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleResize = () => {
    if (!this.container || this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.onContextLostCb?.(true);
  };

  private handleContextRestored = () => {
    this.onContextLostCb?.(false);
    this.clock.start();
    this.tick();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );
    this.controls.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
