import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Player } from './Player.js';
import { Enemy, prewarmEnemyMaterials, sprinterMaterialCache, hitFlashMaterialCache } from './Enemy.js';
import { PowerUp } from './PowerUp.js';

// --- Scene Setup ---
const canvasContainer = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a1a); // Darker night sky
scene.fog = new THREE.FogExp2(0x0a0a1a, 0.015); // Cinematic fog

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 10, 20);

const isPerfMode = localStorage.getItem('perf_mode') === 'true';

const renderer = new THREE.WebGLRenderer({ antialias: !isPerfMode });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(isPerfMode ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = !isPerfMode;
canvasContainer.appendChild(renderer.domElement);

// Camera follow will be handled by Player class
// const controls = new OrbitControls(camera, renderer.domElement);
// controls.enableDamping = true;

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6); // Dimmer for realism
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
directionalLight.position.set(50, 100, 50);
directionalLight.castShadow = !isPerfMode;
scene.add(directionalLight);

const pointLight = new THREE.PointLight(0xffaa00, 150, 100); // Warm streetlight feel
pointLight.position.set(0, 10, 0);
scene.add(pointLight);

// --- Stage Spotlights ---
const spotLights = [];
const spotLightColors = [0x00f2ff, 0xff00ea, 0x9900ff, 0x00ff66];

const spot1 = new THREE.SpotLight(0x00f2ff, 20, 80, Math.PI / 5, 0.5, 1);
spot1.position.set(-30, 20, -35);
scene.add(spot1);
spotLights.push(spot1);

const spot2 = new THREE.SpotLight(0xff00ea, 20, 80, Math.PI / 5, 0.5, 1);
spot2.position.set(30, 20, -35);
scene.add(spot2);
spotLights.push(spot2);

// Add target objects so spotlights can rotate/follow
const spotTarget1 = new THREE.Object3D();
spotTarget1.position.set(-15, 0, 0);
scene.add(spotTarget1);
spot1.target = spotTarget1;

const spotTarget2 = new THREE.Object3D();
spotTarget2.position.set(15, 0, 0);
scene.add(spotTarget2);
spot2.target = spotTarget2;

// Fallback ground removed to prevent Z-fighting with map ground
// --- Game Variables ---
let isPlaying = false;
let clock = new THREE.Clock();
let player = null;
let player2 = null; // Player 2 local multiplayer reference
let gameMode = 'solo'; // 'solo' or 'coop'
let selectedCharacterId2 = null; // Character choice for Player 2
let playerModel2 = null;
let playerAnims2 = {};
let activeUltimatePlayer = null; // Tracking which player initiated the dance ultimate

let enemies = [];
let projectiles = [];
let wave = 1;
let hpSono = 500;
let hpSonoMax = 500;
let soundSystemPos = new THREE.Vector3(0, 0, -35); // Default centered position
let lastSpawnTime = 0;
let enemiesToSpawn = 0;
let enemiesAlive = 0;
let standardFlicsToSpawn = 0;
let commissairesToSpawn = 0;
let gignsToSpawn = 0;

// Premium Rave & Arcade upgrade systems
let sonoMeshes = [];
let particles = [];
let activePowerUps = [];
let arcadeFloaters = [];
let sonoDamageFlashTimer = 0;

// --- Combo & Fever Rave Mode globals ---
let comboCount = 0;
let feverModeActive = false;
let feverTimer = 0;
const FEVER_DURATION = 10.0;

// --- Equalizer Bars global array ---
let equalizerBars = [];

// Option B & Option D Premium systems globals
let shockwaves = [];
let ultimateShowTimer = 0;
const shockwaveGeometry = new THREE.RingGeometry(0.1, 1.2, 32);

let screenShakeTime = 0;
let screenShakeIntensity = 0;

// --- Pre-allocated Arcade Object Pools to prevent dynamic allocation & GPU shader recompiles ---
const IMPACT_LIGHT_LIMIT = 4;
const preallocatedImpactLights = [];
let preallocatedUltimateLight = null;

const SHOCKWAVE_POOL_LIMIT = 6;
const shockwaveMeshPool = [];

function initArcadeObjectPools() {
  // 1. Pre-create impact lights and add them to the scene
  for (let i = 0; i < IMPACT_LIGHT_LIMIT; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 10); // Start with 0 intensity
    scene.add(light);
    preallocatedImpactLights.push({
      light,
      life: 0,
      maxLife: 0.15,
      initialIntensity: 0
    });
  }

  // 2. Pre-create ultimate light and add to scene
  preallocatedUltimateLight = new THREE.PointLight(0x9900ff, 0, 45); // Start with 0 intensity
  scene.add(preallocatedUltimateLight);

  // 3. Pre-create flat ground shockwaves and add to scene
  for (let i = 0; i < SHOCKWAVE_POOL_LIMIT; i++) {
    const mat = new THREE.MeshBasicMaterial({ 
      color: 0xffea00, 
      side: THREE.DoubleSide, 
      transparent: true, 
      opacity: 0.8 
    });
    const mesh = new THREE.Mesh(shockwaveGeometry, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    shockwaveMeshPool.push({ mesh, material: mat, active: false });
  }
}

// Call pool initialization
initArcadeObjectPools();

// 3D Menu Preview Studio Variables
let previewScene, previewCamera, previewRenderer, previewMixer, previewClock;
let previewModel = null;
let activePreviewLoadId = 0;

function triggerShake(duration = 0.2, intensity = 0.5) {
  screenShakeTime = duration;
  screenShakeIntensity = intensity;
}

// Preloaded models
let copModel = null;
let copAnims = {}; // Dictionary of animations
let commissaireModel = null;
let commissaireAnims = {};
let gignModel = null;
let gignAnims = {};
let pouleModel = null;
let poulesToSpawn = 0;
const gltfLoader = new GLTFLoader();

// Background Music Playlist
const BACKGROUND_TRACKS = [
  '103_subway_shamans_-_lucy_(rising_dust_remix)-psymind.flac',
  'Dekel, Satcha - Ceremony [2021 Stereo Society].flac',
  'Freedom Fighters & Sphera - Beyond Belief [2021 Stereo Society].flac',
  'Hujaboy & Hallucinogen - Callisto (5) [2024 140bpm Future Music].flac',
  'James Monro - Hycean (5) [2024 137bpm].flac',
  'Juno Reactor - Conga Fury (Gorovich Remix) [2022].flac',
  'Loud - Small Talk (2014 Edit) (4) [2023 Memo604].flac',
  'Migdalor - Manifesting Generator (4)[2024 Shamanic Tales].flac',
  'Modus (ISR) - Visitors (5) [2021,2023 Stereo Society].flac'
];
let bgMusicAudio = null;
let bgAudioSource = null;
let hasShownCommissaireAlert = false;

let mapBounds = null;
let mapScene = null;
let mapObstacles = [];
let walkableMeshes = [];
let fallingNeons = [];
let neonSpawnTimer = 0;

// Reusable Vector3 to prevent garbage collection allocations in update loops
const tempEnemyPos = new THREE.Vector3();

let charactersData = {};
let selectedCharacterId = null;
let playerAnims = {};
let playerModel = null;

// UI Elements
const menu = document.getElementById('menu');
const hud = document.getElementById('hud');
const gameOverScreen = document.getElementById('game-over');
const btnPlay = document.getElementById('btn-play');
const btnRestart = document.getElementById('btn-restart');
const uiWave = document.getElementById('wave-count');
const uiHpSono = document.getElementById('hp-sono');
const uiHpPlayer = document.getElementById('hp-player');
const charGrid = document.getElementById('character-grid');
const loadingScreen = document.getElementById('loading-screen');
const loadingProgress = document.getElementById('loading-progress');
const loadingText = document.getElementById('loading-text');

const uiHpSonoBar = document.getElementById('hp-sono-bar');
const uiHpPlayerBar = document.getElementById('hp-player-bar');
const ammoContainer = document.getElementById('ammo-container');
const vignette = document.getElementById('vignette');

// Load the Map
gltfLoader.load(
  '/models/plan site fx v2.glb',
  (gltf) => {
    mapScene = gltf.scene;
    const initialBox = new THREE.Box3().setFromObject(mapScene);
    const initialSize = initialBox.getSize(new THREE.Vector3());
    const targetWidth = 130;
    const currentMaxDim = Math.max(initialSize.x, initialSize.z);
    const s = targetWidth / currentMaxDim;
    mapScene.scale.set(s, s, s);
    const box2 = new THREE.Box3().setFromObject(mapScene);
    const center2 = box2.getCenter(new THREE.Vector3());
    mapScene.position.sub(center2);
    mapScene.position.y = 0; 
    mapScene.updateMatrixWorld(true);
    mapBounds = new THREE.Box3().setFromObject(mapScene);
    const sonoBox = new THREE.Box3();
    let hasSono = false;
    mapScene.traverse((child) => {
      if (child.isMesh) {
        child.receiveShadow = true;
        child.frustumCulled = true; // Enable automatic view-frustum culling!
        if (child.name.toLowerCase().includes('sono') || child.name.toLowerCase().includes('speaker')) {
          sonoBox.expandByObject(child);
          hasSono = true;
          sonoMeshes.push({ mesh: child, originalScale: child.scale.clone() });
        }
        if (child.material) child.material.side = THREE.DoubleSide;

        // Extract walkable ground meshes to optimize raycasting
        const box = new THREE.Box3().setFromObject(child);
        const size = box.getSize(new THREE.Vector3());
        const isGround = (size.x > 15 || size.z > 15) && size.y < 3;
        child.castShadow = !isGround; // Huge performance win: ground meshes don't cast dynamic shadows
        
        if (isGround) {
          walkableMeshes.push(child);
        } else {
          mapObstacles.push(child); // Populate optimized flat obstacle collision array!
        }
      }
    });
    if (walkableMeshes.length === 0) {
      walkableMeshes.push(mapScene);
    }
    console.log(`Optimized ground raycasting: Found ${walkableMeshes.length} walkable meshes.`);
    if (hasSono) {
      sonoBox.getCenter(soundSystemPos);
      // We no longer force x = 0, we let the bounding box define the actual center of the sound system.
      console.log("Sound system detected at center:", soundSystemPos);
    } else {
      // Fallback if no sono meshes found: The stage is on the right side
      soundSystemPos.set(28, 0, -40);
      
      // CREATE DYNAMIC NEON SPEAKER TOWERS
      const speakerPositions = [
        new THREE.Vector3(20, 0, -42),
        new THREE.Vector3(36, 0, -42)
      ];
      
      speakerPositions.forEach((pos) => {
        // 1. Cabinet Box
        const cabGeo = new THREE.BoxGeometry(3, 8, 3);
        const cabMat = new THREE.MeshStandardMaterial({
          color: 0x111111,
          roughness: 0.5,
          metalness: 0.8
        });
        const cabinet = new THREE.Mesh(cabGeo, cabMat);
        cabinet.position.copy(pos);
        cabinet.position.y = 4; // Bottom at Y=0
        cabinet.castShadow = true;
        cabinet.receiveShadow = true;
        scene.add(cabinet);
        
        // Add cabinet to sonoMeshes for scaling
        sonoMeshes.push({ mesh: cabinet, originalScale: cabinet.scale.clone() });
        
        // 2. Glowing Neon Rings (Speakers)
        const ringHeights = [2.2, 5.8];
        ringHeights.forEach((h) => {
          // Emissive Ring
          const ringGeo = new THREE.RingGeometry(0.8, 1.1, 32);
          const ringMat = new THREE.MeshStandardMaterial({
            color: 0x00f2ff,
            emissive: 0x00f2ff,
            emissiveIntensity: 2.0,
            side: THREE.DoubleSide
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.set(pos.x, h, pos.z + 1.51); // Front of the cabinet
          scene.add(ring);
          
          // Add ring to sonoMeshes for scaling AND damage flashing
          sonoMeshes.push({ mesh: ring, originalScale: ring.scale.clone() });
          
          // Dust Cap (Center Sphere)
          const capGeo = new THREE.SphereGeometry(0.4, 16, 16);
          const capMat = new THREE.MeshStandardMaterial({
            color: 0x222222,
            roughness: 0.8
          });
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.set(pos.x, h, pos.z + 1.51);
          scene.add(cap);
          
          sonoMeshes.push({ mesh: cap, originalScale: cap.scale.clone() });
        });
      });
    }
    scene.add(mapScene);

    // --- CREATE 3D AUDIO-REACTIVE EQUALIZER BARS ---
    const numBars = 10;
    const barWidth = 1.2;
    const barDepth = 1.2;
    const barHeight = 8.0;
    const barSpacing = 2.4;
    const startX = soundSystemPos.x - ((numBars - 1) * barSpacing) / 2;

    for (let i = 0; i < numBars; i++) {
      // Geometry with bottom-aligned origin
      const eqGeo = new THREE.BoxGeometry(barWidth, barHeight, barDepth);
      eqGeo.translate(0, barHeight / 2, 0); // shift origin to bottom
      
      const hue = 180 + (i / (numBars - 1)) * 120; // 180 (Cyan) to 300 (Magenta)
      const color = new THREE.Color(`hsl(${hue}, 100%, 50%)`);
      
      const eqMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 2.0,
        transparent: true,
        opacity: 0.65,
        roughness: 0.2,
        metalness: 0.9
      });
      
      const barMesh = new THREE.Mesh(eqGeo, eqMat);
      
      // Position behind the sound system
      const barX = startX + i * barSpacing;
      const barZ = soundSystemPos.z - 6; // slightly behind the soundsystem
      barMesh.position.set(barX, 0, barZ);
      barMesh.scale.set(1, 0.1, 1); // start at minimum height
      
      scene.add(barMesh);
      equalizerBars.push(barMesh);
    }
    console.log("3D Audio-Reactive Equalizer initialized with 10 bars behind the soundsystem.");
  }
);

// Preload Cop Model
gltfLoader.load('/models/Flic 3D/Drunk Run Forward.glb', (gltf) => {
  copModel = gltf.scene;
  copModel.scale.set(1.5, 1.5, 1.5);
  copModel.traverse((child) => { if (child.isMesh) { child.castShadow = false; child.receiveShadow = false; } });
  if (gltf.animations && gltf.animations.length > 0) copAnims['run'] = gltf.animations[0];
  const animFiles = [
    { name: 'idle', file: 'Breathing Idle.glb' },
    { name: 'attack_kick', file: 'Mma Kick.glb' },
    { name: 'attack_punch', file: 'Mutant Punch.glb' },
    { name: 'die_ko', file: 'Knocked Out.glb' },
    { name: 'die_sweep', file: 'Sweep Fall.glb' },
    { name: 'hurt', file: 'Receive Punch To The Face.glb' }
  ];
  animFiles.forEach(anim => {
    gltfLoader.load(`/models/Flic 3D/${anim.file}`, (gltfAnim) => {
      if (gltfAnim.animations && gltfAnim.animations.length > 0) copAnims[anim.name] = gltfAnim.animations[0];
    });
  });
});

// Preload Commissaire Model
gltfLoader.load('/models/perso comissaire/Run Forward.glb', (gltf) => {
  commissaireModel = gltf.scene;
  commissaireModel.scale.set(1.75, 1.75, 1.75); // Large mini-boss but not a giant
  commissaireModel.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
  if (gltf.animations && gltf.animations.length > 0) commissaireAnims['run'] = gltf.animations[0];
  
  const commAnimFiles = [
    { name: 'die', file: 'Dying.glb' },
    { name: 'attack', file: 'Zombie Punching.glb' }
  ];
  commAnimFiles.forEach(anim => {
    gltfLoader.load(`/models/perso comissaire/${anim.file}`, (gltfAnim) => {
      if (gltfAnim.animations && gltfAnim.animations.length > 0) commissaireAnims[anim.name] = gltfAnim.animations[0];
    });
  });
});

// Preload GIGN Model
gltfLoader.load('/models/perso gign/Unarmed Run Forward.glb', (gltf) => {
  gignModel = gltf.scene;
  gignModel.scale.set(1.6, 1.6, 1.6);
  gignModel.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
  if (gltf.animations && gltf.animations.length > 0) {
    gignAnims['run'] = gltf.animations[0];
    gignAnims['idle'] = gltf.animations[0]; // fallback idle
  }
  
  const gignAnimFiles = [
    { name: 'die', file: 'Knocked Out (1).glb' },
    { name: 'hurt', file: 'Taking Punch.glb' },
    { name: 'attack', file: 'Uppercut.glb' },
    { name: 'dance', file: 'Chicken Dance.glb' }
  ];
  gignAnimFiles.forEach(anim => {
    gltfLoader.load(`/models/perso gign/${anim.file}`, (gltfAnim) => {
      if (gltfAnim.animations && gltfAnim.animations.length > 0) gignAnims[anim.name] = gltfAnim.animations[0];
    });
  });
});

// Preload Poule Model
gltfLoader.load('/models/model poule.glb', (gltf) => {
  pouleModel = gltf.scene;
  pouleModel.scale.set(1.35, 1.35, 1.35);
  pouleModel.traverse((child) => { if (child.isMesh) { child.castShadow = false; child.receiveShadow = false; } });
});

// Character details definition with custom stats and signature dances
const CHARACTER_DETAILS = {
  "perso anne so": { force: 75, vitesse: 85, style: 90, dance: "Northern Soul Spin", shotType: "triple" },
  "perso arno":    { force: 85, vitesse: 70, style: 80, dance: "Swing Dancing", shotType: "pierce" },
  "perso bast":    { force: 70, vitesse: 90, style: 75, dance: "Silly Dancing", shotType: "bounce" },
  "perso bru":     { force: 80, vitesse: 80, style: 95, dance: "Thriller Dance", shotType: "normal" },
  "perso camille": { force: 65, vitesse: 75, style: 85, dance: "Twist Dance", shotType: "normal" },
  "perso fx":      { force: 90, vitesse: 60, style: 85, dance: "Dancing Running Man", shotType: "triple" },
  "perso jok":     { force: 80, vitesse: 85, style: 75, dance: "Can Can & Uppercut", shotType: "normal" },
  "perso mimo":    { force: 70, vitesse: 65, style: 80, dance: "Hokey Pokey", shotType: "normal" },
  "perso piou":    { force: 75, vitesse: 80, style: 85, dance: "Hip Hop Dancing", shotType: "normal" },
  "perso rocky":   { force: 95, vitesse: 75, style: 90, dance: "Northern Soul Floor Spin", shotType: "normal" },
  "perso tho":     { force: 85, vitesse: 80, style: 75, dance: "Brooklyn Uprock", shotType: "normal" },
  "perso toons":   { force: 70, vitesse: 85, style: 90, dance: "Breakdance Freeze", shotType: "bounce" },
  "perso tutur":   { force: 90, vitesse: 75, style: 70, dance: "Roundhouse Kick & Uppercut", shotType: "pierce" },
  "perso yona":    { force: 75, vitesse: 80, style: 85, dance: "House Dancing", shotType: "normal" }
};

// UI Details Panel references
const charPlaceholder = document.getElementById('char-placeholder');
const charActualContent = document.getElementById('char-actual-content');
const uiCharName = document.getElementById('char-name');
const uiCharDance = document.getElementById('char-dance');
const uiStatForce = document.getElementById('stat-force');
const uiStatSpeed = document.getElementById('stat-speed');
const uiStatStyle = document.getElementById('stat-style');

// --- 3D Character Preview Studio Functions ---
function resizePreviewStudio() {
  const canvas = document.getElementById('char-preview-canvas');
  if (!canvas || !previewCamera || !previewRenderer) return;
  
  const container = document.getElementById('char-preview-container');
  const width = container ? container.clientWidth : canvas.clientWidth;
  const height = container ? container.clientHeight : canvas.clientHeight;
  
  if (width > 0 && height > 0) {
    previewCamera.aspect = width / height;
    previewCamera.updateProjectionMatrix();
    previewRenderer.setSize(width, height, false);
  }
}

function initPreviewStudio() {
  const canvas = document.getElementById('char-preview-canvas');
  if (!canvas) return;
  
  previewScene = new THREE.Scene();
  
  // Use fallbacks in case UI is hidden on start
  const initialWidth = canvas.clientWidth || 300;
  const initialHeight = canvas.clientHeight || 140;
  
  previewCamera = new THREE.PerspectiveCamera(45, initialWidth / initialHeight, 0.1, 100);
  previewCamera.position.set(0, 1.8, 4.2); // Look at center chest height of character
  previewCamera.lookAt(new THREE.Vector3(0, 0.9, 0));
  
  previewRenderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  previewRenderer.setSize(initialWidth, initialHeight, false);
  previewRenderer.shadowMap.enabled = true;
  
  const pAmbient = new THREE.AmbientLight(0xffffff, 0.8);
  previewScene.add(pAmbient);
  
  const pLight1 = new THREE.PointLight(0xff00ea, 25, 12); // Neon pink
  pLight1.position.set(-2, 4, 3);
  previewScene.add(pLight1);
  
  const pLight2 = new THREE.PointLight(0x00f2ff, 25, 12); // Neon cyan
  pLight2.position.set(2, 4, 3);
  previewScene.add(pLight2);
  
  previewClock = new THREE.Clock();
  
  resizePreviewStudio();
}

function showCharacterPreview(charId) {
  activePreviewLoadId++;
  const currentLoadId = activePreviewLoadId;
  
  // Force a resize calculation before loading the model
  resizePreviewStudio();
  
  // Clear old preview model
  if (previewModel) {
    previewScene.remove(previewModel);
    previewModel = null;
  }
  previewMixer = null;
  
  const files = charactersData[charId];
  if (!files || files.length === 0) return;
  
  // Find signature dance file
  const danceFile = files.find(file => {
    const animName = file.toLowerCase();
    return animName.includes('dance') || 
           animName.includes('dancing') || 
           animName.includes('uprock') || 
           animName.includes('freeze') || 
           animName.includes('can can') || 
           animName.includes('hokey pokey') || 
           animName.includes('thriller') ||
           animName.includes('floor spin') ||
           (charId.includes('anne so') && animName.includes('northern soul spin')) ||
           (charId.includes('tutur') && animName.includes('roundhouse kick'));
  }) || files.find(file => file.toLowerCase().includes('idle')) || files[0];
  
  gltfLoader.load(`/models/${charId}/${danceFile}`, (gltf) => {
    // If a newer load has started, discard this one to avoid overlap
    if (currentLoadId !== activePreviewLoadId) {
      return;
    }
    
    // Force a resize calculation now that elements are rendered in layout
    resizePreviewStudio();
    
    previewModel = gltf.scene;
    previewModel.scale.set(1.5, 1.5, 1.5);
    previewModel.position.set(0, 0, 0);
    
    previewModel.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    
    previewScene.add(previewModel);
    
    if (gltf.animations && gltf.animations.length > 0) {
      previewMixer = new THREE.AnimationMixer(previewModel);
      const clip = gltf.animations[0];
      const action = previewMixer.clipAction(clip);
      action.play();
    }
  });
}

function showCurrentSelectionPreview() {
  const activeId = selectedCharacterId || selectedCharacterId2;
  if (activeId) {
    const details = CHARACTER_DETAILS[activeId] || { force: 50, vitesse: 50, style: 50, dance: "Inconnue" };
    if (charPlaceholder && charActualContent) {
      charPlaceholder.style.display = 'none';
      charActualContent.style.display = 'flex';
    }
    if (uiCharName) uiCharName.textContent = activeId.replace('perso ', '');
    if (uiCharDance) uiCharDance.textContent = details.dance;
    if (uiStatForce) uiStatForce.style.width = `${details.force}%`;
    if (uiStatSpeed) uiStatSpeed.style.width = `${details.vitesse}%`;
    if (uiStatStyle) uiStatStyle.style.width = `${details.style}%`;
    showCharacterPreview(activeId);
  } else {
    if (charPlaceholder && charActualContent) {
      charPlaceholder.style.display = 'flex';
      charActualContent.style.display = 'none';
    }
    if (previewModel) {
      previewScene.remove(previewModel);
      previewModel = null;
    }
    previewMixer = null;
  }
}

// --- Character selection visual grid state ---
let nextSelectionPlayer = 1; // 1 for J1, 2 for J2 selection targeting

function updateCharacterGridUI() {
  document.querySelectorAll('.char-btn').forEach(btn => {
    const btnCharId = 'perso ' + btn.textContent.trim();
    btn.className = 'char-btn'; // reset selection classes
    
    if (gameMode === 'solo') {
      if (selectedCharacterId === btnCharId) {
        btn.classList.add('selected-p1');
      }
    } else {
      if (selectedCharacterId === btnCharId) {
        btn.classList.add('selected-p1');
      }
      if (selectedCharacterId2 === btnCharId) {
        btn.classList.add('selected-p2');
      }
    }
  });
  
  // Enable play button if selections are complete
  if (gameMode === 'solo') {
    btnPlay.disabled = !selectedCharacterId;
  } else {
    btnPlay.disabled = !selectedCharacterId || !selectedCharacterId2;
  }
}

function resetCharacterSelection() {
  selectedCharacterId = null;
  selectedCharacterId2 = null;
  nextSelectionPlayer = 1;
  updateCharacterGridUI();
  showCurrentSelectionPreview();
}

// Mode Selection Buttons Listeners
const btnModeSolo = document.getElementById('btn-mode-solo');
const btnModeCoop = document.getElementById('btn-mode-coop');

btnModeSolo.addEventListener('click', () => {
  if (gameMode === 'solo') return;
  gameMode = 'solo';
  btnModeSolo.classList.add('active');
  btnModeCoop.classList.remove('active');
  document.getElementById('hud-p2').style.display = 'none';
  resetCharacterSelection();
});

btnModeCoop.addEventListener('click', () => {
  if (gameMode === 'coop') return;
  gameMode = 'coop';
  btnModeCoop.classList.add('active');
  btnModeSolo.classList.remove('active');
  resetCharacterSelection();
});

// Load Characters Manifest
fetch('/characters.json')
  .then(res => res.json())
  .then(data => {
    charactersData = data;
    
    // Initialize Preview Studio canvas setup
    initPreviewStudio();
    
    Object.keys(data).forEach(charId => {
      const btn = document.createElement('button');
      btn.className = 'char-btn';
      btn.textContent = charId.replace('perso ', '');
      
      // OnClick Character selection targeting P1/P2 cyclically
      btn.onclick = () => {
        if (gameMode === 'solo') {
          selectedCharacterId = charId;
        } else {
          if (nextSelectionPlayer === 1) {
            selectedCharacterId = charId;
            nextSelectionPlayer = 2;
          } else {
            selectedCharacterId2 = charId;
            nextSelectionPlayer = 1;
          }
        }
        
        // Show actual selection preview card
        const details = CHARACTER_DETAILS[charId] || { force: 50, vitesse: 50, style: 50, dance: "Inconnue" };
        if (charPlaceholder && charActualContent) {
          charPlaceholder.style.display = 'none';
          charActualContent.style.display = 'flex';
        }
        if (uiCharName) uiCharName.textContent = charId.replace('perso ', '');
        if (uiCharDance) uiCharDance.textContent = details.dance;
        if (uiStatForce) uiStatForce.style.width = `${details.force}%`;
        if (uiStatSpeed) uiStatSpeed.style.width = `${details.vitesse}%`;
        if (uiStatStyle) uiStatStyle.style.width = `${details.style}%`;
        
        showCharacterPreview(charId);
        updateCharacterGridUI();
      };
      
      // Hover previews on mouseenter/mouseleave
      btn.onmouseenter = () => {
        const details = CHARACTER_DETAILS[charId] || { force: 50, vitesse: 50, style: 50, dance: "Inconnue" };
        if (charPlaceholder && charActualContent) {
          charPlaceholder.style.display = 'none';
          charActualContent.style.display = 'flex';
        }
        if (uiCharName) uiCharName.textContent = charId.replace('perso ', '');
        if (uiCharDance) uiCharDance.textContent = details.dance;
        if (uiStatForce) uiStatForce.style.width = `${details.force}%`;
        if (uiStatSpeed) uiStatSpeed.style.width = `${details.vitesse}%`;
        if (uiStatStyle) uiStatStyle.style.width = `${details.style}%`;
        
        showCharacterPreview(charId);
      };
      
      btn.onmouseleave = () => {
        showCurrentSelectionPreview();
      };
      
      if (charGrid) charGrid.appendChild(btn);
    });
  });

// --- Event Listeners ---
btnPlay.addEventListener('click', () => {
  unlockAudio();
  playWaveSound(); // Synchronous trigger for wave 1 using global volume
  startGame();
});
btnRestart.addEventListener('click', () => {
  unlockAudio();
  playWaveSound(); // Synchronous trigger for restarted game using global volume
  restartGame();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  
  // Also resize selection menu 3D preview canvas
  resizePreviewStudio();
});

window.addEventListener('damage-soundsystem', (e) => {
  hpSono -= e.detail;
  updateUI();
  resetCombo();
  sonoDamageFlashTimer = 0.3; // Trigger red damage blink for 0.3s
  if (hpSono <= 0) gameOver();
});

const sonoAlertEl = document.getElementById('sono-alert');
let sonoAlertTimer = null;

window.addEventListener('soundsystem-under-attack', () => {
  if (!sonoAlertEl) return;
  sonoAlertEl.style.display = 'block';
  
  if (sonoAlertTimer) clearTimeout(sonoAlertTimer);
  sonoAlertTimer = setTimeout(() => {
    sonoAlertEl.style.display = 'none';
    sonoAlertTimer = null;
  }, 2000);
});

window.addEventListener('player-damaged', () => {
  resetCombo();
  if (vignette) {
    vignette.classList.remove('hit-flash');
    void vignette.offsetWidth; // force reflow to restart CSS animation
    vignette.classList.add('hit-flash');
  }
});

window.addEventListener('update-player-hp', () => {
  updateUI();
  if (gameMode === 'solo') {
    if (player && player.hp <= 0) gameOver();
  } else {
    const p1Dead = !player || player.hp <= 0;
    const p2Dead = !player2 || player2.hp <= 0;
    if (p1Dead && p2Dead) gameOver();
  }
});

window.addEventListener('player-attack', (e) => {
  const attackingPlayer = e.detail?.player || player;
  if (!attackingPlayer || !attackingPlayer.model) return;
  
  const force = attackingPlayer.charDetails?.force || 50;
  let attackRange = 2.5 + (force / 100) * 1.5; // range: 2.5 to 4.0 units
  let attackDamage = 30 + (force / 100) * 40;  // range: 30 to 70 damage
  
  if (typeof feverModeActive !== 'undefined' && feverModeActive) {
    attackDamage *= 2.0; // Double damage during Fever RAVE!
    attackRange *= 1.2;  // Extra range
  }
  
  let hitSomething = false;
  enemies.forEach((enemy) => {
    if (!enemy.isDead && enemy.model) {
      const dist = attackingPlayer.model.position.distanceTo(enemy.model.position);
      if (dist < attackRange) {
        enemy.takeDamage(attackDamage, attackingPlayer.model.position);
        
        // Increment Combo Counter on successful kick!
        if (typeof incrementCombo === 'function') {
          incrementCombo();
        }
        
        // Critical kick yellow neon particles
        tempEnemyPos.copy(enemy.model.position);
        tempEnemyPos.y += 1.5;
        spawnParticles(tempEnemyPos, 0xffea00, 12);
        
        // Flat expanding neon shockwave ring on the ground (Option D) using Pool
        const freeShockwave = shockwaveMeshPool.find(sw => !sw.active);
        if (freeShockwave) {
          freeShockwave.mesh.position.copy(enemy.model.position);
          freeShockwave.mesh.position.y = 0.15; // flat on ground
          freeShockwave.mesh.scale.set(1, 1, 1);
          freeShockwave.material.opacity = 0.8;
          freeShockwave.mesh.visible = true;
          freeShockwave.active = true;
          
          shockwaves.push({
            poolItem: freeShockwave,
            life: 0.4,
            maxLife: 0.4
          });
        }

        // Glowing impact flash point light (Option D)
        tempEnemyPos.copy(enemy.model.position);
        tempEnemyPos.y += 1.0;
        spawnImpactLight(tempEnemyPos, 0xffea00, 20);

        if (enemy.isDead) {
          enemiesAlive--;
          updateUI();
          // Massive death particle burst
          tempEnemyPos.copy(enemy.model.position);
          tempEnemyPos.y += 1.5;
          spawnParticles(tempEnemyPos, 0xff00ea, 20);
          
          window.dispatchEvent(new CustomEvent('arcade-float-text', {
            detail: { text: "K.O. !", color: "glow-pink", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
          }));
          
          rollPowerUpDrop(enemy.model.position);

          // Charge ultimate on kills (Option B)
          if (attackingPlayer) {
            let chargeAmount = 10;
            if (enemy.type === 'sprinter') chargeAmount = 15;
            else if (enemy.type === 'gign') chargeAmount = 50; // +50% ultimate charge for GIGN mini-boss
            else if (enemy.type === 'commissaire') chargeAmount = 40;
            else if (enemy.type === 'poule') chargeAmount = 2; // +2% ultimate charge for chickens
            attackingPlayer.ultimateCharge = Math.min(100, attackingPlayer.ultimateCharge + chargeAmount);
            updateUI();
          }
        } else {
          window.dispatchEvent(new CustomEvent('arcade-float-text', {
            detail: { text: "CRITICAL !", color: "glow-yellow", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
          }));
        }
        hitSomething = true;
      }
    }
  });
  
  if (hitSomething) triggerShake(0.15, 0.6);
});

window.addEventListener('ammo-updated', (e) => {
  const { ammo, max, player: triggeringPlayer } = e.detail;
  const targetContainer = (triggeringPlayer && triggeringPlayer.playerIndex === 2) 
    ? document.getElementById('ammo-container-p2') 
    : document.getElementById('ammo-container');
    
  if (!targetContainer) return;
  targetContainer.innerHTML = '';
  for (let i = 0; i < max; i++) {
    const dot = document.createElement('div');
    dot.className = `ammo-dot ${i < ammo ? 'active' : ''}`;
    targetContainer.appendChild(dot);
  }
});

// --- Combo & Fever Rave Mode Logic ---
function incrementCombo() {
  if (!isPlaying) return;
  
  if (feverModeActive) {
    // Hits in Fever extend duration by +0.4s (capped at 10.0s max)
    feverTimer = Math.min(FEVER_DURATION, feverTimer + 0.4);
    return;
  }
  
  comboCount++;
  
  // Show/Update Combo HUD
  const hudCombo = document.getElementById('hud-combo');
  if (hudCombo) {
    hudCombo.style.display = 'flex';
    const comboNum = hudCombo.querySelector('.combo-number');
    if (comboNum) comboNum.textContent = `x${comboCount}`;
  }
  
  if (comboCount >= 15) {
    triggerFeverMode();
  }
}

function resetCombo() {
  if (feverModeActive) return; // Fever active means combo is locked / immune during phase
  comboCount = 0;
  
  const hudCombo = document.getElementById('hud-combo');
  if (hudCombo) {
    hudCombo.style.display = 'none';
  }
}

function triggerFeverMode() {
  feverModeActive = true;
  feverTimer = FEVER_DURATION;
  
  if (player) player.feverModeActive = true;
  if (player2) player2.feverModeActive = true;
  
  // Update overlays
  const feverHud = document.getElementById('fever-hud');
  if (feverHud) feverHud.style.display = 'flex';
  const feverOverlay = document.getElementById('fever-overlay');
  if (feverOverlay) feverOverlay.classList.add('active');
  
  // Hide combo counter during Fever
  const hudCombo = document.getElementById('hud-combo');
  if (hudCombo) hudCombo.style.display = 'none';
  
  // Flash text & screen shake
  window.dispatchEvent(new CustomEvent('arcade-float-text', {
    detail: { 
      text: "FEVER RAVE !", 
      color: "glow-yellow", 
      position: player ? player.model.position.clone().add(new THREE.Vector3(0, 3, 0)) : new THREE.Vector3(0, 3, 0) 
    }
  }));
  
  triggerShake(0.5, 0.8);
}

window.addEventListener('player-shoot', (e) => {
  const { position, direction, isBoosted, player: shooter } = e.detail;
  if (isBoosted) {
    // Spread 3 projectiles at -15, 0, and 15 degrees around Y axis
    const angleRad = 15 * Math.PI / 180;
    const dirCenter = direction.clone();
    const dirLeft = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -angleRad);
    const dirRight = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
    
    spawnProjectile(position, dirLeft, true, shooter);
    spawnProjectile(position, dirCenter, true, shooter);
    spawnProjectile(position, dirRight, true, shooter);
  } else {
    const shotType = shooter.charDetails?.shotType || "normal";
    if (shotType === "triple") {
      // Triple fan spread: fires 3 normal projectiles of 25 damage each
      const angleRad = 12 * Math.PI / 180;
      const dirCenter = direction.clone();
      const dirLeft = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -angleRad);
      const dirRight = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angleRad);
      
      spawnProjectile(position, dirLeft, false, shooter, 25, false, 0);
      spawnProjectile(position, dirCenter, false, shooter, 25, false, 0);
      spawnProjectile(position, dirRight, false, shooter, 25, false, 0);
    } else if (shotType === "pierce") {
      // Piercing green projectile (traverses up to 2 targets, deals 60 damage)
      spawnProjectile(position, direction, false, shooter, 60, false, 2);
    } else if (shotType === "bounce") {
      // Bouncing yellow projectile (bounces off map bounds, deals 50 damage)
      spawnProjectile(position, direction, false, shooter, 50, true, 0);
    } else {
      // Standard cyan projectile (1 bullet, 50 damage)
      spawnProjectile(position, direction, false, shooter, 50, false, 0);
    }
  }
  triggerShake(0.1, 0.3);
});

// Redundant keydown handler on 'f' key is removed to prevent double shooting as Player.js handles character shooting

// Listen for ultimate triggers (Option B)
window.addEventListener('player-ultimate', (e) => {
  const { position, player: triggeringPlayer } = e.detail;
  activeUltimatePlayer = triggeringPlayer;
  
  // Floating text
  window.dispatchEvent(new CustomEvent('arcade-float-text', {
    detail: { text: "ULTE-RÂVE DANCE !", color: "glow-pink", position: position.clone().add(new THREE.Vector3(0, 3, 0)) }
  }));
  
  triggerShake(0.8, 0.9);
  
  // Use preallocated ultimate light instead of creating one
  if (preallocatedUltimateLight) {
    preallocatedUltimateLight.position.copy(position).add(new THREE.Vector3(0, 6, 0));
    preallocatedUltimateLight.color.setHex(0x9900ff);
    preallocatedUltimateLight.intensity = 250;
  }
  
  ultimateShowTimer = 4.0;
  neonSpawnTimer = 0;
  
  // High-hype particles show
  spawnParticles(position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x9900ff, 35);
  spawnParticles(position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x00f2ff, 35);
});

const fallingNeonMeshPool = [];
const particlePool = [];

class FallingNeon {
  constructor(scene, startPos, targetY, color) {
    this.scene = scene;
    this.pos = startPos.clone();
    this.targetY = targetY;
    this.color = color;
    this.speed = 35 + Math.random() * 15;
    this.isDead = false;

    // Use shared geometry and shared material to prevent GC overhead and memory leaks
    const material = getSharedMaterial(color);
    if (fallingNeonMeshPool.length > 0) {
      this.mesh = fallingNeonMeshPool.pop();
      this.mesh.material = material;
      this.mesh.position.copy(this.pos);
      this.mesh.visible = true;
    } else {
      this.mesh = new THREE.Mesh(neonGeometry, material);
      this.mesh.position.copy(this.pos);
      this.scene.add(this.mesh);
    }

    // Individual PointLight is removed to prevent GPU lag and blinking overload
    this.light = null;
  }

  update(delta, enemies) {
    if (this.isDead) return;

    this.pos.y -= this.speed * delta;
    this.mesh.position.copy(this.pos);

    if (this.pos.y <= this.targetY) {
      this.explode(enemies);
    }
  }

  explode(enemies) {
    this.isDead = true;
    const impactPos = new THREE.Vector3(this.pos.x, this.targetY, this.pos.z);
    
    // Splash particles (reduced slightly to keep rendering clean and high FPS)
    spawnParticles(impactPos, this.color, 6);
    triggerShake(0.08, 0.15);

    // Dynamic impact PointLight (throttled inside spawnImpactLight to max 3 active lights)
    spawnImpactLight(impactPos, this.color, 25);

    // Dégâts de zone aux policiers
    const damageRadius = 2.5;
    const damageAmount = 80;
    enemies.forEach((enemy) => {
      if (!enemy.isDead && enemy.model) {
        const enemyXZ = new THREE.Vector3(enemy.model.position.x, 0, enemy.model.position.z);
        const neonXZ = new THREE.Vector3(this.pos.x, 0, this.pos.z);
        if (enemyXZ.distanceTo(neonXZ) <= damageRadius) {
          enemy.takeDamage(damageAmount, impactPos);

          if (enemy.isDead) {
            enemiesAlive--;
            updateUI();
            
            // Massive K.O. neon pink particle explosion
            tempEnemyPos.copy(enemy.model.position);
            tempEnemyPos.y += 1.5;
            spawnParticles(tempEnemyPos, 0xff00ea, 20);
            
            // Floating text
            window.dispatchEvent(new CustomEvent('arcade-float-text', {
              detail: { text: "K.O. !", color: "glow-pink", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
            }));
            
            // Roll Power-Up drop
            rollPowerUpDrop(enemy.model.position);

            // Charge ultimate on kills for the player who activated the ultimate!
            const targetShooter = activeUltimatePlayer || player;
            if (targetShooter) {
              let chargeAmount = 10;
              if (enemy.type === 'sprinter') chargeAmount = 15;
              else if (enemy.type === 'gign') chargeAmount = 50; // +50% for GIGN
              else if (enemy.type === 'commissaire') chargeAmount = 40;
              else if (enemy.type === 'poule') chargeAmount = 2; // +2% ultimate charge for chickens
              targetShooter.ultimateCharge = Math.min(100, targetShooter.ultimateCharge + chargeAmount);
              updateUI();
            }
          } else {
            // Floating damage score
            window.dispatchEvent(new CustomEvent('arcade-float-text', {
              detail: { text: `+${damageAmount}`, color: "glow-cyan", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
            }));
          }
        }
      }
    });

    this.cleanup();
  }

  cleanup() {
    if (this.mesh) {
      this.mesh.visible = false;
      fallingNeonMeshPool.push(this.mesh);
    }
  }
}

// --- Shared Geometries & Materials for Performance Optimization ---
const particleGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.12);
const projectileGeometryStandard = new THREE.SphereGeometry(0.2, 8, 8);
const projectileGeometryBoosted = new THREE.SphereGeometry(0.45, 8, 8);
const neonGeometry = new THREE.CylinderGeometry(0.04, 0.04, 3.0, 6);
const sharedMaterials = {};

function getSharedMaterial(colorHex) {
  if (!sharedMaterials[colorHex]) {
    sharedMaterials[colorHex] = new THREE.MeshBasicMaterial({ color: colorHex });
  }
  return sharedMaterials[colorHex];
}

// --- Projectile System ---
function spawnProjectile(pos, dir, isBoosted = false, shooter = null, damageOverride = null, isBouncy = false, pierces = 0, colorOverride = null) {
  const size = isBoosted ? 0.45 : 0.2;
  let damage = isBoosted ? 100 : 50;
  if (damageOverride !== null) damage = damageOverride;
  
  if (typeof feverModeActive !== 'undefined' && feverModeActive) {
    damage *= 2.0; // Double damage during Fever RAVE!
  }
  
  const color = colorOverride ? colorOverride : (isBoosted ? 0xff00ff : (isBouncy ? 0xffea00 : (pierces > 0 ? 0x00ff66 : 0x00f2ff)));
  const geometry = isBoosted ? projectileGeometryBoosted : projectileGeometryStandard;
  const material = getSharedMaterial(color);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(pos);
  scene.add(mesh);
  projectiles.push({ 
    mesh, 
    direction: dir, 
    speed: 45, 
    life: 2, 
    damage, 
    size, 
    shooter, 
    isBouncy, 
    bounceCount: 0,
    pierces,
    initialColor: color
  });
}

function updateProjectiles(delta) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.mesh.position.addScaledVector(p.direction, p.speed * delta);
    p.life -= delta;
    
    // Bouncy Projectile Physics (Map bounds bounce)
    if (p.isBouncy && mapBounds) {
      const margin = 1.0;
      let bounced = false;
      if (p.mesh.position.x < mapBounds.min.x + margin && p.direction.x < 0) {
        p.direction.x = -p.direction.x;
        bounced = true;
      } else if (p.mesh.position.x > mapBounds.max.x - margin && p.direction.x > 0) {
        p.direction.x = -p.direction.x;
        bounced = true;
      }
      
      if (p.mesh.position.z < mapBounds.min.z + margin && p.direction.z < 0) {
        p.direction.z = -p.direction.z;
        bounced = true;
      } else if (p.mesh.position.z > mapBounds.max.z - margin && p.direction.z > 0) {
        p.direction.z = -p.direction.z;
        bounced = true;
      }
          if (bounced) {
        p.bounceCount = (p.bounceCount || 0) + 1;
        spawnParticles(p.mesh.position, 0xffea00, 5);
        if (p.bounceCount >= 3) {
          p.life = -1; // Clean up
        }
      }
    }
    
    // Spawn neon trail particle behind bullet (Option D) - staggered to every 4th frame for high performance!
    p.frameCount = (p.frameCount || 0) + 1;
    if (p.frameCount % 4 === 0) {
      const trailColor = p.initialColor || (p.damage > 50 ? 0xff00ff : 0x00f2ff);
      spawnParticles(p.mesh.position, trailColor, 1);
    }
    
    let hit = false;
    for (let j = 0; j < enemies.length; j++) {
      const enemy = enemies[j];
      if (!enemy.isDead && enemy.model) {
        // Prevent hitting the same enemy multiple times with piercing shots
        p.hitEnemies = p.hitEnemies || [];
        if (p.hitEnemies.includes(enemy)) continue;
        
        tempEnemyPos.copy(enemy.model.position);
        tempEnemyPos.y += 1.5;
        const dist = p.mesh.position.distanceTo(tempEnemyPos);
        const collisionRadius = (p.size || 0.2) + 1.5;
        if (dist < collisionRadius) {
          p.hitEnemies.push(enemy);
          enemy.takeDamage(p.damage || 50, p.mesh.position);
          
          // Increment Combo Counter on hit!
          if (typeof incrementCombo === 'function') {
            incrementCombo();
          }
          
          // Combat neon particles on hit (use shot color)
          spawnParticles(p.mesh.position, p.initialColor || 0x00f2ff, 8);
          
          // Glowing impact flash point light (Option D)
          spawnImpactLight(p.mesh.position, p.damage > 50 ? 0xff00ff : 0x00f2ff, 25);
          
          if (enemy.isDead) {
            enemiesAlive--;
            updateUI();
            
            // Massive K.O. particle explosion (Rainbow confettis if Fever active!)
            let koColor = 0xff00ea;
            if (typeof feverModeActive !== 'undefined' && feverModeActive) {
              koColor = "rainbow";
            }
            tempEnemyPos.copy(enemy.model.position);
            tempEnemyPos.y += 1.5;
            spawnParticles(tempEnemyPos, koColor, 20);
            
            // Floating text
            window.dispatchEvent(new CustomEvent('arcade-float-text', {
              detail: { text: "K.O. !", color: "glow-pink", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
            }));
            
            // Roll Power-Up drop
            rollPowerUpDrop(enemy.model.position);
 
            // Charge ultimate on kills (Option B) - augmented if high Style stat!
            const targetShooter = p.shooter || player;
            if (targetShooter) {
              const styleMultiplier = 1.0 + ((targetShooter.charDetails?.style || 50) - 50) / 100; // style 50 -> 1.0, style 100 -> 1.5
              let chargeAmount = 10;
              if (enemy.type === 'sprinter') chargeAmount = 15;
              else if (enemy.type === 'gign') chargeAmount = 50;
              else if (enemy.type === 'commissaire') chargeAmount = 40;
              else if (enemy.type === 'poule') chargeAmount = 2; // +2% ultimate charge for chickens
              
              const finalCharge = chargeAmount * styleMultiplier;
              targetShooter.ultimateCharge = Math.min(100, targetShooter.ultimateCharge + finalCharge);
              updateUI();
            }
          } else {
            // Floating damage score
            window.dispatchEvent(new CustomEvent('arcade-float-text', {
              detail: { text: `+${p.damage || 50}`, color: "glow-cyan", position: enemy.model.position.clone().add(new THREE.Vector3(0, 2.5, 0)) }
            }));
          }
          
          // Piercing handling
          if (p.pierces && p.pierces > 0) {
            p.pierces--;
            spawnParticles(p.mesh.position, 0x00ff66, 6);
          } else {
            hit = true;
            break;
          }
        }
      }
    }
    if (hit || p.life <= 0) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }
}

// --- Neon Particle System ---
function spawnParticles(pos, color, count = 15) {
  const neonColors = [0xff00ff, 0x00f2ff, 0xffea00, 0x00ff66, 0xff0055, 0x9900ff];
  const isRainbow = color === "rainbow";
  
  let spawned = 0;
  for (let i = 0; i < particlePool.length; i++) {
    const p = particlePool[i];
    if (p.active) continue;
    
    const finalColor = isRainbow ? neonColors[Math.floor(Math.random() * neonColors.length)] : color;
    const material = getSharedMaterial(finalColor);
    
    p.mesh.material = material;
    p.mesh.position.copy(pos);
    p.mesh.scale.set(1, 1, 1);
    p.mesh.visible = true;
    
    p.velocity.set(
      (Math.random() - 0.5) * 8,
      Math.random() * 5 + 3, // Upward bias for fountain effect
      (Math.random() - 0.5) * 8
    );
    
    p.life = 0.5;
    p.maxLife = 0.5;
    p.active = true;
    
    spawned++;
    if (spawned >= count) break;
  }
  
  // Dynamic allocation if we exceed 400 active particles (rare fallback)
  if (spawned < count) {
    const needed = count - spawned;
    const dummyMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < needed; i++) {
      const mesh = new THREE.Mesh(particleGeometry, dummyMaterial);
      mesh.visible = false;
      scene.add(mesh);
      
      const p = {
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 0,
        active: false
      };
      particlePool.push(p);
      
      const finalColor = isRainbow ? neonColors[Math.floor(Math.random() * neonColors.length)] : color;
      const material = getSharedMaterial(finalColor);
      
      p.mesh.material = material;
      p.mesh.position.copy(pos);
      p.mesh.scale.set(1, 1, 1);
      p.mesh.visible = true;
      
      p.velocity.set(
        (Math.random() - 0.5) * 8,
        Math.random() * 5 + 3,
        (Math.random() - 0.5) * 8
      );
      
      p.life = 0.5;
      p.maxLife = 0.5;
      p.active = true;
    }
  }
}

// --- Neon Impact Flashes (Option D) ---
function spawnImpactLight(pos, color, intensity = 25) {
  // Find an inactive light in the preallocated pool
  const inactive = preallocatedImpactLights.find(il => il.life <= 0);
  if (!inactive) return; // All lights are active

  inactive.light.position.copy(pos);
  inactive.light.color.setHex(color);
  inactive.light.intensity = intensity;
  inactive.initialIntensity = intensity;
  inactive.life = 0.15;
  inactive.maxLife = 0.15;
}

function updateParticles(delta) {
  for (let i = 0; i < particlePool.length; i++) {
    const p = particlePool[i];
    if (!p.active) continue;
    
    p.mesh.position.addScaledVector(p.velocity, delta);
    p.velocity.y -= 9.8 * delta; // Gravity pull
    p.life -= delta;
    
    // Shrink particle dynamically
    const s = Math.max(0.01, p.life / p.maxLife);
    p.mesh.scale.set(s, s, s);
    
    if (p.life <= 0) {
      p.mesh.visible = false;
      p.active = false;
    }
  }
}

// --- Power-Up Drop System ---
function rollPowerUpDrop(pos) {
  if (Math.random() < 0.33) {
    const types = ['speed', 'shield', 'bassboost'];
    const randomType = types[Math.floor(Math.random() * types.length)];
    // Pass mapScene so power-up can clamp height relative to actual ground
    activePowerUps.push(new PowerUp(scene, pos.clone(), randomType, mapScene, walkableMeshes));
  }
}

function updatePowerUps(delta) {
  for (let i = activePowerUps.length - 1; i >= 0; i--) {
    const powerUp = activePowerUps[i];
    powerUp.update(delta, mapScene);
    
    // Find who gets the power-up
    let pickingPlayer = null;
    if (player && !player.isDead && player.model && powerUp.checkCollision(player.model.position)) {
      pickingPlayer = player;
    } else if (gameMode === 'coop' && player2 && !player2.isDead && player2.model && powerUp.checkCollision(player2.model.position)) {
      pickingPlayer = player2;
    }
    
    if (pickingPlayer) {
      const type = powerUp.type;
      if (type === 'speed') {
        pickingPlayer.speedTimer = 8.0;
        window.dispatchEvent(new CustomEvent('arcade-float-text', {
          detail: { text: "SPEED BOOST !", color: "glow-yellow", position: pickingPlayer.model.position.clone(), player: pickingPlayer }
        }));
        spawnParticles(pickingPlayer.model.position.clone(), 0xffea00, 20);
      } else if (type === 'shield') {
        pickingPlayer.enableShield();
        // pickingPlayer.enableShield already dispatches its own arcade-float-text!
        spawnParticles(pickingPlayer.model.position.clone(), 0x00ff66, 20);
      } else if (type === 'bassboost') {
        pickingPlayer.bassBoostTimer = 8.0;
        window.dispatchEvent(new CustomEvent('arcade-float-text', {
          detail: { text: "BASS BOOST !", color: "glow-cyan", position: pickingPlayer.model.position.clone(), player: pickingPlayer }
        }));
        spawnParticles(pickingPlayer.model.position.clone(), 0xff00ff, 20);
      }
      activePowerUps.splice(i, 1);
    }
  }
}

// --- Floating Arcade Scores Projection System ---
const arcadeTextContainer = document.getElementById('arcade-text-container');

window.addEventListener('arcade-float-text', (e) => {
  const { text, color, position } = e.detail;
  if (!arcadeTextContainer) return;
  
  const span = document.createElement('span');
  span.className = `arcade-float ${color}`;
  span.textContent = text;
  arcadeTextContainer.appendChild(span);
  
  arcadeFloaters.push({
    position3D: position.clone(),
    el: span,
    age: 0,
    maxAge: 0.8
  });
});

function updateArcadeFloaters(delta) {
  const tempV = new THREE.Vector3();
  const width = window.innerWidth;
  const height = window.innerHeight;
  
  for (let i = arcadeFloaters.length - 1; i >= 0; i--) {
    const f = arcadeFloaters[i];
    f.age += delta;
    
    if (f.age >= f.maxAge) {
      if (f.el.parentNode) {
        f.el.parentNode.removeChild(f.el);
      }
      arcadeFloaters.splice(i, 1);
      continue;
    }
    
    tempV.copy(f.position3D).project(camera);
    if (tempV.z > 1) {
      f.el.style.display = 'none';
      continue;
    }
    
    f.el.style.display = 'block';
    const x = (tempV.x * 0.5 + 0.5) * width;
    const y = (-(tempV.y * 0.5) + 0.5) * height;
    
    f.el.style.left = `${x}px`;
    f.el.style.top = `${y}px`;
  }
}

// --- Game Logic ---
function updateUI() {
  if (uiWave) uiWave.textContent = wave;
  if (uiHpSono) uiHpSono.textContent = Math.max(0, hpSono);
  if (uiHpSonoBar) uiHpSonoBar.style.width = `${(hpSono / hpSonoMax) * 100}%`;
  
  // Calculate enemiesAlive dynamically to prevent any out-of-sync bugs
  enemiesAlive = enemiesToSpawn + enemies.filter(enemy => !enemy.isDead).length;
  
  const uiEnemiesRemaining = document.getElementById('enemies-remaining');
  if (uiEnemiesRemaining) {
    uiEnemiesRemaining.textContent = Math.max(0, enemiesAlive);
  }
  
  // Player 1 HP
  if (player) {
    if (uiHpPlayer) uiHpPlayer.textContent = Math.max(0, player.hp);
    if (uiHpPlayerBar) uiHpPlayerBar.style.width = `${Math.max(0, player.hp)}%`;
  } else {
    if (uiHpPlayer) uiHpPlayer.textContent = 100;
    if (uiHpPlayerBar) uiHpPlayerBar.style.width = '100%';
  }
  
  // Player 1 Ultimate
  const ultimateBar = document.getElementById('ultimate-bar');
  const ultimateValue = document.getElementById('ultimate-value');
  const ultimateCard = document.querySelector('#hud-p1 .ultimate-card');
  if (player && ultimateBar && ultimateValue) {
    const charge = Math.min(100, Math.floor(player.ultimateCharge));
    ultimateBar.style.width = `${charge}%`;
    ultimateValue.textContent = `${charge}%`;
    if (charge >= 100) {
      ultimateValue.textContent = "PRÊT !";
      if (ultimateCard) ultimateCard.classList.add('ultimate-ready');
    } else {
      if (ultimateCard) ultimateCard.classList.remove('ultimate-ready');
    }
  }

  // Player 2 HP & Ultimate
  const uiHpPlayer2 = document.getElementById('hp-player2');
  const uiHpPlayer2Bar = document.getElementById('hp-player2-bar');
  const ultimate2Bar = document.getElementById('ultimate2-bar');
  const ultimate2Value = document.getElementById('ultimate2-value');
  const ultimate2Card = document.querySelector('#hud-p2 .ultimate-card');
  
  if (gameMode === 'coop' && player2) {
    if (uiHpPlayer2) uiHpPlayer2.textContent = Math.max(0, player2.hp);
    if (uiHpPlayer2Bar) uiHpPlayer2Bar.style.width = `${Math.max(0, player2.hp)}%`;
    
    if (ultimate2Bar && ultimate2Value) {
      const charge2 = Math.min(100, Math.floor(player2.ultimateCharge));
      ultimate2Bar.style.width = `${charge2}%`;
      ultimate2Value.textContent = `${charge2}%`;
      if (charge2 >= 100) {
        ultimate2Value.textContent = "PRÊT !";
        if (ultimate2Card) ultimate2Card.classList.add('ultimate-ready');
      } else {
        if (ultimate2Card) ultimate2Card.classList.remove('ultimate-ready');
      }
    }
  } else {
    if (uiHpPlayer2) uiHpPlayer2.textContent = 100;
    if (uiHpPlayer2Bar) uiHpPlayer2Bar.style.width = '100%';
    if (ultimate2Bar) ultimate2Bar.style.width = '0%';
    if (ultimate2Value) ultimate2Value.textContent = '0%';
    if (ultimate2Card) ultimate2Card.classList.remove('ultimate-ready');
  }

  const isP1Low = player && player.hp < 30;
  const isP2Low = gameMode === 'coop' && player2 && player2.hp < 30;
  if (isP1Low || isP2Low) vignette.classList.add('active');
  else vignette.classList.remove('active');
}

// --- Web Audio API Audio System ---
const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const audioCtx = AudioContextClass ? new AudioContextClass() : null;
const globalGainNode = audioCtx ? audioCtx.createGain() : null;

if (globalGainNode && audioCtx) {
  globalGainNode.connect(audioCtx.destination);
  globalGainNode.gain.setValueAtTime(1.0, audioCtx.currentTime); // Default 100% volume
}

// Store decoded AudioBuffers in memory
const audioBuffers = {};
const audioTrackUrls = {
  'audio each wave.mp3': '/audio/audio each wave.mp3',
  'audio wave 10 25 40.mp3': '/audio/audio wave 10 25 40.mp3',
  'audio wave 15 30 45.mp3': '/audio/audio wave 15 30 45.mp3',
  'audio wave 5 20 35.mp3': '/audio/audio wave 5 20 35.mp3'
};

// Preload and decode audio files into Web Audio Buffers
async function preloadAudioFiles() {
  const trackNames = Object.keys(audioTrackUrls);
  for (const name of trackNames) {
    const url = audioTrackUrls[name];
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP status ${response.status}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      if (audioCtx) {
        const buffer = await new Promise((resolve, reject) => {
          audioCtx.decodeAudioData(arrayBuffer, resolve, reject);
        });
        audioBuffers[name] = buffer;
        console.log(`Audio preloaded and decoded successfully: ${name}`);
      }
    } catch (err) {
      console.error(`Failed to preload audio ${name}:`, err);
    }
  }
}

// Trigger preloading immediately when script is parsed
preloadAudioFiles();

// Get current volume from slider
function getGlobalVolume() {
  return (typeof volumeSlider !== 'undefined') ? parseFloat(volumeSlider.value) : 1.0;
}

// Connect slider input to the GainNode
if (typeof volumeSlider !== 'undefined') {
  volumeSlider.addEventListener('input', (e) => {
    const vol = parseFloat(e.target.value);
    if (typeof volumeValLabel !== 'undefined') volumeValLabel.textContent = `${Math.round(vol * 100)}%`;
    if (globalGainNode && audioCtx) {
      globalGainNode.gain.setValueAtTime(vol, audioCtx.currentTime);
    }
  });
}

// Track active audio nodes
let currentSourceNode = null;

function playWaveSound(volume = null) {
  if (!audioCtx) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const finalVolume = volume !== null ? volume : getGlobalVolume();
  if (globalGainNode) {
    globalGainNode.gain.setValueAtTime(finalVolume, audioCtx.currentTime);
  }

  if (currentSourceNode) {
    try {
      currentSourceNode.stop();
    } catch (e) {}
    currentSourceNode = null;
  }

  // Select exact audio track based on wave number to match audio file specifications
  let selectedName = 'audio each wave.mp3';
  const mod = wave % 15;
  if (mod === 5) {
    selectedName = 'audio wave 5 20 35.mp3';
  } else if (mod === 10) {
    selectedName = 'audio wave 10 25 40.mp3';
  } else if (mod === 0) {
    selectedName = 'audio wave 15 30 45.mp3';
  }

  const buffer = audioBuffers[selectedName];
  if (buffer) {
    try {
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.loop = false; // play once at the start of the wave without looping!
      source.connect(globalGainNode);
      source.start(0);
      currentSourceNode = source;
    } catch (err) {
      console.error("Web Audio Playback failed:", err);
    }
  }
}

function playBackgroundMusic(trackName) {
  if (!audioCtx) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  if (!bgMusicAudio) {
    bgMusicAudio = new Audio();
    bgMusicAudio.loop = true;
    bgMusicAudio.crossOrigin = "anonymous";
    
    try {
      bgAudioSource = audioCtx.createMediaElementSource(bgMusicAudio);
      bgAudioSource.connect(globalGainNode);
    } catch (err) {
      console.error("Failed to connect background music to Web Audio Node:", err);
    }
  }

  bgMusicAudio.src = `/audio/sound/${trackName}`;
  bgMusicAudio.play().catch(err => {
    console.warn("Background music play deferred until user interaction:", err);
  });
}

let isAudioEngineUnlocked = false;
function unlockAudio() {
  if (isAudioEngineUnlocked) return;
  isAudioEngineUnlocked = true;
  
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(err => console.error(err));
  }

  if (bgMusicAudio) {
    bgMusicAudio.play().catch(err => console.warn(err));
  }
}

function startWave() {
  // Clear dead enemies from previous waves to clean memory and prevent index out-of-sync
  enemies = enemies.filter(enemy => !enemy.isDead);

  poulesToSpawn = 0;
  gignsToSpawn = 0;
  commissairesToSpawn = 0;
  standardFlicsToSpawn = 0;

  // Chicken Wave occurs at Wave 2, and then every 4 waves (6, 10, 14...)
  const isChickenWave = wave === 2 || (wave > 2 && (wave - 2) % 4 === 0);

  if (isChickenWave) {
    poulesToSpawn = 10 + wave * 5; // Wave 2: 20 poules, Wave 6: 40 poules...
    enemiesToSpawn = poulesToSpawn;
  } else {
    if (wave % 5 === 0) {
      gignsToSpawn = Math.floor(wave / 5);
    }
    commissairesToSpawn = wave >= 3 ? (wave - 2) : 0;
    standardFlicsToSpawn = wave * 5;
    enemiesToSpawn = standardFlicsToSpawn + commissairesToSpawn + gignsToSpawn;
  }

  enemiesAlive = enemiesToSpawn;
  lastSpawnTime = 0;
  
  const bossAlert = document.getElementById('boss-alert');
  if (bossAlert) {
    const glitchText = bossAlert.querySelector('.boss-glitch-text');
    if (isChickenWave) {
      if (glitchText) {
        glitchText.textContent = "ALERTE : NUÉE DE POULES EN FURIE !";
        glitchText.setAttribute('data-text', "ALERTE : NUÉE DE POULES EN FURIE !");
      }
      bossAlert.style.display = 'flex';
      setTimeout(() => {
        bossAlert.style.display = 'none';
      }, 3000);
    } else if (commissairesToSpawn > 0 && !hasShownCommissaireAlert) {
      hasShownCommissaireAlert = true;
      if (glitchText) {
        glitchText.textContent = "ALERT : L'ARRIVÉE DU COMMISSAIRE !";
        glitchText.setAttribute('data-text', "ALERT : L'ARRIVÉE DU COMMISSAIRE !");
      }
      bossAlert.style.display = 'flex';
      setTimeout(() => {
        bossAlert.style.display = 'none';
      }, 3000);
    } else {
      bossAlert.style.display = 'none';
    }
  }
  
  if (wave > 1) {
    playWaveSound();
  }
  
  updateUI();
}

function loadCharacterAssets(charId) {
  return new Promise((resolve, reject) => {
    const files = charactersData[charId];
    if (!files || files.length === 0) {
      resolve({ model: null, anims: {} });
      return;
    }
    
    let loadedCount = 0;
    const anims = {};
    let model = null;
    let baseFile = files.find(f => f.toLowerCase().includes('idle')) || files[0];
    
    files.forEach(file => {
      gltfLoader.load(`/models/${charId}/${file}`, (gltf) => {
        if (file === baseFile) {
          model = gltf.scene;
          model.scale.set(2, 2, 2);
          model.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
        }
        if (gltf.animations && gltf.animations.length > 0) {
          const animName = file.toLowerCase();
          let key = null;
          
          if (animName.includes('receive punch')) key = 'hurt';
          else if (animName.includes('punching')) key = 'shoot';
          else if (animName.includes('mma kick')) key = 'attack';
          else if (animName.includes('fast run')) key = 'run';
          
          if (
            animName.includes('dance') || 
            animName.includes('dancing') || 
            animName.includes('uprock') || 
            animName.includes('freeze') || 
            animName.includes('can can') || 
            animName.includes('hokey pokey') || 
            animName.includes('thriller') ||
            animName.includes('floor spin') ||
            (charId.includes('anne so') && animName.includes('northern soul spin')) ||
            (charId.includes('tutur') && animName.includes('roundhouse kick'))
          ) {
            key = 'dance';
          }
          
          if (!key) {
            if (animName.includes('idle')) key = 'idle_generic';
            else if (animName.includes('run') || animName.includes('jog')) key = 'run_generic';
            else if (animName.includes('kick') || animName.includes('hook') || animName.includes('uppercut') || animName.includes('attack') || animName.includes('chapa') || animName.includes('martelo') || animName.includes('armada')) key = 'attack_generic';
            else if (animName.includes('fall') || animName.includes('death') || animName.includes('knocked')) key = 'die';
            else if (animName.includes('hurt')) key = 'hurt_generic';
            else if (animName.includes('punch')) key = 'attack_generic';
          }
          
          if (key) {
            if (key.includes('_generic')) {
              const actualKey = key.replace('_generic', '');
              if (!anims[actualKey]) {
                anims[actualKey] = gltf.animations[0];
              }
            } else {
              anims[key] = gltf.animations[0];
            }
          }
        }
        
        loadedCount++;
        if (loadedCount === files.length) {
          if (!anims['hurt'] && typeof copAnims !== 'undefined' && copAnims['hurt']) {
            anims['hurt'] = copAnims['hurt'];
          }
          resolve({ model, anims });
        }
      }, undefined, reject);
    });
  });
}

function initLoadingQuotes() {
  const loadingQuotes = [
    "Branchement des caissons de basse...",
    "Recherche des clés USB perdues...",
    "Calibrage du limiteur de décibels...",
    "Achat de bières et boissons...",
    "Négociation diplomatique avec les flics...",
    "Mise en place des barrières anti-émeute...",
    "Dépoussiérage des platines vinyles...",
    "Réglage des stroboscopes à fond...",
    "Montage du mur de son...",
    "Vérification du limiteur de son...",
    "Ouverture des hostilités...",
    "Lancement des basses..."
  ];
  let quoteIndex = 0;
  const quoteEl = document.getElementById('loading-quote');
  if (quoteEl) quoteEl.textContent = loadingQuotes[0];
  
  let progressFake = 0;
  const fakeProgressInterval = setInterval(() => {
    progressFake = Math.min(95, progressFake + Math.random() * 8);
    loadingProgress.style.width = `${progressFake}%`;
    loadingText.textContent = `${Math.round(progressFake)}%`;
  }, 100);
  
  const quoteInterval = setInterval(() => {
    quoteIndex = (quoteIndex + 1) % loadingQuotes.length;
    if (quoteEl) quoteEl.textContent = loadingQuotes[quoteIndex];
  }, 900);
  
  return {
    clear: () => {
      clearInterval(fakeProgressInterval);
      clearInterval(quoteInterval);
      loadingProgress.style.width = '100%';
      loadingText.textContent = '100%';
    }
  };
}

// System shader prewarming to completely eliminate micro-stutters on GPU
function prewarmAllShaders() {
  const dummyGroup = new THREE.Group();
  
  // Add a dummy mesh for each cached material
  const dummyGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  
  // Gather all materials
  const uniqueMaterials = new Set();
  
  // Add shared materials
  Object.values(sharedMaterials).forEach(mat => uniqueMaterials.add(mat));
  
  // Add enemy cached materials
  sprinterMaterialCache.forEach(mat => uniqueMaterials.add(mat));
  hitFlashMaterialCache.forEach(mat => uniqueMaterials.add(mat));
  
  // Also gather from preloaded models themselves (original materials)
  const modelsToWarm = [copModel, commissaireModel, gignModel, pouleModel, playerModel, playerModel2];
  modelsToWarm.forEach(model => {
    if (!model) return;
    model.traverse(child => {
      if (child.isMesh && child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(mat => uniqueMaterials.add(mat));
        } else {
          uniqueMaterials.add(child.material);
        }
      }
    });
  });
  
  // Create dummy meshes for each material
  uniqueMaterials.forEach(mat => {
    const mesh = new THREE.Mesh(dummyGeo, mat);
    dummyGroup.add(mesh);
  });
  
  scene.add(dummyGroup);
  
  // Force Three.js to compile all shaders for these materials in this scene configuration
  renderer.compile(scene, camera);
  
  // Remove dummy group cleanly
  scene.remove(dummyGroup);
  dummyGeo.dispose();
  console.log(`Pre-warmed ${uniqueMaterials.size} shader materials to prevent first-hit lags!`);

  // Pre-populate our particle object pool!
  initParticlePool();
}

// Pre-allocate particles to prevent dynamic mesh creation and GC pauses during gameplay
function initParticlePool() {
  const dummyMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 400; i++) {
    const mesh = new THREE.Mesh(particleGeometry, dummyMaterial);
    mesh.visible = false;
    scene.add(mesh);
    particlePool.push({
      mesh,
      velocity: new THREE.Vector3(),
      life: 0,
      maxLife: 0,
      active: false
    });
  }
  console.log("Pre-allocated 400 particles in particlePool for lag-free particle bursts!");
}

async function startGame() {
  if (!copModel || !commissaireModel || !gignModel || !pouleModel) { 
    alert("Chargement des modèles 3D..."); 
    return; 
  }
  
  loadingScreen.style.display = 'flex';
  btnPlay.disabled = true;
  
  const loaderHandle = initLoadingQuotes();
  
  try {
    if (gameMode === 'solo') {
      if (!selectedCharacterId) return;
      const res = await loadCharacterAssets(selectedCharacterId);
      playerModel = res.model;
      playerAnims = res.anims;
    } else {
      if (!selectedCharacterId || !selectedCharacterId2) return;
      const [res1, res2] = await Promise.all([
        loadCharacterAssets(selectedCharacterId),
        loadCharacterAssets(selectedCharacterId2)
      ]);
      playerModel = res1.model;
      playerAnims = res1.anims;
      playerModel2 = res2.model;
      playerAnims2 = res2.anims;
    }
    
    // Warm up all enemy materials first
    prewarmEnemyMaterials(copModel, 'standard');
    prewarmEnemyMaterials(copModel, 'sprinter');
    if (commissaireModel) prewarmEnemyMaterials(commissaireModel, 'commissaire');
    if (gignModel) prewarmEnemyMaterials(gignModel, 'gign');
    if (pouleModel) prewarmEnemyMaterials(pouleModel, 'poule');
    
    // Now pre-compile all shaders!
    prewarmAllShaders();
    
    loaderHandle.clear();
    setTimeout(() => {
      loadingScreen.style.display = 'none';
      finishStartGame();
    }, 400);
  } catch (err) {
    console.error("Failed to start game due to asset load error:", err);
    loaderHandle.clear();
    loadingScreen.style.display = 'none';
    alert("Erreur lors du chargement des fêtards. Veuillez réessayer.");
  }
}

function restartGame() {
  if (gameMode === 'solo' && playerModel) {
    finishStartGame();
  } else if (gameMode === 'coop' && playerModel && playerModel2) {
    finishStartGame();
  } else {
    startGame();
  }
}

function finishStartGame() {
  menu.style.display = 'none';
  gameOverScreen.style.display = 'none';
  hud.style.display = 'flex';
  isPlaying = true;
  wave = 1;
  hpSono = 500;
  hpSonoMax = 500;
  hasShownCommissaireAlert = false;

  // Reset Combo & Fever Mode
  comboCount = 0;
  feverModeActive = false;
  feverTimer = 0;
  
  const hudCombo = document.getElementById('hud-combo');
  if (hudCombo) hudCombo.style.display = 'none';
  const feverHud = document.getElementById('fever-hud');
  if (feverHud) feverHud.style.display = 'none';
  const feverOverlay = document.getElementById('fever-overlay');
  if (feverOverlay) feverOverlay.classList.remove('active');

  // Toggle dual HUD elements
  const hudP2 = document.getElementById('hud-p2');
  if (gameMode === 'coop') {
    if (hudP2) hudP2.style.display = 'flex';
  } else {
    if (hudP2) hudP2.style.display = 'none';
  }

  // Select and play a random background track
  const randomTrack = BACKGROUND_TRACKS[Math.floor(Math.random() * BACKGROUND_TRACKS.length)];
  playBackgroundMusic(randomTrack);

  // Clean up Player 1
  if (player) {
    player.cleanup();
    if (player.model) scene.remove(player.model);
    player = null;
  }
  
  // Clean up Player 2
  if (player2) {
    player2.cleanup();
    if (player2.model) scene.remove(player2.model);
    player2 = null;
  }

  // Instantiate Player 1
  if (playerModel) {
    player = new Player(scene, camera, playerModel, playerAnims, 1, selectedCharacterId, CHARACTER_DETAILS[selectedCharacterId]);
    player.hp = 100;
    player.ultimateCharge = 0;
  }

  // Instantiate Player 2 (Coop only)
  if (gameMode === 'coop' && playerModel2) {
    player2 = new Player(scene, camera, playerModel2, playerAnims2, 2, selectedCharacterId2, CHARACTER_DETAILS[selectedCharacterId2]);
    player2.hp = 100;
    player2.ultimateCharge = 0;
  }

  enemies.forEach(e => { if (e.model) scene.remove(e.model); });
  enemies = [];
  projectiles.forEach(p => { if (p.mesh) scene.remove(p.mesh); });
  projectiles = [];
  
  // Premium systems cleanup
  activePowerUps.forEach(p => p.cleanup());
  activePowerUps = [];
  
  fallingNeons.forEach(fn => fn.cleanup());
  fallingNeons = [];
  fallingNeonMeshPool.forEach(mesh => {
    scene.remove(mesh);
  });
  fallingNeonMeshPool.length = 0;
  
  particlePool.forEach(p => {
    p.mesh.visible = false;
    p.active = false;
  });
  
  // Option B & D Premium visual systems cleanup
  preallocatedImpactLights.forEach(il => {
    il.light.intensity = 0;
    il.life = 0;
  });
  
  shockwaves.forEach(sw => {
    sw.poolItem.mesh.visible = false;
    sw.poolItem.active = false;
  });
  shockwaves = [];
  
  if (preallocatedUltimateLight) {
    preallocatedUltimateLight.intensity = 0;
  }
  ultimateShowTimer = 0;

  if (arcadeTextContainer) {
    arcadeTextContainer.innerHTML = '';
  }
  arcadeFloaters = [];
  
  updateUI();
  
  // Dispatch initial ammo status to proper HUDs
  if (player) {
    window.dispatchEvent(new CustomEvent('ammo-updated', { detail: { ammo: player.ammo, max: player.maxAmmo, player: player } }));
  }
  if (gameMode === 'coop' && player2) {
    window.dispatchEvent(new CustomEvent('ammo-updated', { detail: { ammo: player2.ammo, max: player2.maxAmmo, player: player2 } }));
  }

  startWave();
}

function gameOver() {
  isPlaying = false;
  hud.style.display = 'none';
  gameOverScreen.style.display = 'block';

  // Hide Combo & Fever HUDs on game over
  const hudCombo = document.getElementById('hud-combo');
  if (hudCombo) hudCombo.style.display = 'none';
  const feverHud = document.getElementById('fever-hud');
  if (feverHud) feverHud.style.display = 'none';
  const feverOverlay = document.getElementById('fever-overlay');
  if (feverOverlay) feverOverlay.classList.remove('active');
}

function updateCentralCamera(delta) {
  const targets = [];
  if (player && player.model && !player.isDead) {
    targets.push(player.model.position);
  }
  if (gameMode === 'coop' && player2 && player2.model && !player2.isDead) {
    targets.push(player2.model.position);
  }
  
  if (targets.length === 0) {
    // If all dead, do nothing
    return;
  }
  
  // Calculate average position (midpoint)
  const midpoint = new THREE.Vector3();
  targets.forEach(pos => midpoint.add(pos));
  midpoint.divideScalar(targets.length);
  
  // Target camera position
  const targetCamPos = new THREE.Vector3(
    midpoint.x,
    midpoint.y + 8,
    midpoint.z + 15
  );
  
  // Smoothly interpolate (lerp) camera position
  camera.position.lerp(targetCamPos, delta * 5.0);
  
  // Look at midpoint
  camera.lookAt(midpoint);
}

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  
  // Calculate average equalizerScale based on current spectrum
  const time = clock.getElapsedTime();
  const equalizerScale = 0.2 + Math.abs(Math.sin(time * 12)) * 0.8;

  // --- Fever Mode Update ---
  if (isPlaying && feverModeActive) {
    feverTimer -= delta;
    const feverTimerBar = document.getElementById('fever-timer-bar');
    if (feverTimerBar) {
      const percent = Math.max(0, (feverTimer / FEVER_DURATION) * 100);
      feverTimerBar.style.width = `${percent}%`;
    }
    
    if (feverTimer <= 0) {
      feverModeActive = false;
      comboCount = 0;
      
      const feverHud = document.getElementById('fever-hud');
      if (feverHud) feverHud.style.display = 'none';
      const feverOverlay = document.getElementById('fever-overlay');
      if (feverOverlay) feverOverlay.classList.remove('active');
      
      if (player) player.feverModeActive = false;
      if (player2) player2.feverModeActive = false;
      
      window.dispatchEvent(new CustomEvent('arcade-float-text', {
        detail: { 
          text: "FEVER OVER", 
          color: "glow-cyan", 
          position: player ? player.model.position.clone().add(new THREE.Vector3(0, 3, 0)) : new THREE.Vector3(0, 3, 0) 
        }
      }));
    }
  }

  // Dynamic soundwave visualizer update (Bouncing Equalizer)
  const spectrumBars = document.querySelectorAll('#spectrum-bars .bar');
  if (spectrumBars.length > 0) {
    spectrumBars.forEach((bar, index) => {
      const scale = 0.2 + Math.abs(Math.sin(time * 12 + index * 0.8)) * 0.8 + (Math.random() - 0.5) * 0.15;
      bar.style.transform = `scaleY(${Math.min(1.2, Math.max(0.15, scale))})`;
    });
  }

  // 1. Audio-Reactive 3D Speakers pulsation (Scale and Emissive intensity)
  if (sonoMeshes.length > 0) {
    if (sonoDamageFlashTimer > 0) {
      sonoDamageFlashTimer -= delta;
    }
    
    sonoMeshes.forEach(sono => {
      sono.mesh.scale.copy(sono.originalScale).multiplyScalar(1.0 + equalizerScale * 0.22);
      if (sono.mesh.material && sono.mesh.material.emissive) {
        if (sonoDamageFlashTimer > 0) {
          sono.mesh.material.emissive.setHex(0xff0000); // Glowing Red Flash
          sono.mesh.material.emissiveIntensity = 4.0; // Over-powered neon brightness!
        } else {
          sono.mesh.material.emissive.setHex(0x00f2ff); // Neon cyan default
          sono.mesh.material.emissiveIntensity = 0.4 + equalizerScale * 1.8;
        }
      }
    });
  }

  // 2. Stage spotlights rotation and intensity flash
  if (spotLights.length > 0) {
    spotTarget1.position.x = -15 + Math.sin(time * 2.0) * 12;
    spotTarget1.position.z = Math.cos(time * 2.0) * 12;
    
    spotTarget2.position.x = 15 + Math.cos(time * 2.3) * 12;
    spotTarget2.position.z = Math.sin(time * 2.3) * 12;
    
    spot1.intensity = 15 + equalizerScale * 25;
    spot2.intensity = 15 + equalizerScale * 25;
    
    // Change spotlight colors randomly on strong beats
    if (Math.sin(time * 4) > 0.95) {
      spot1.color.setHex(spotLightColors[Math.floor(Math.random() * spotLightColors.length)]);
      spot2.color.setHex(spotLightColors[Math.floor(Math.random() * spotLightColors.length)]);
    }
  }

  // 3. 3D Audio-Reactive Equalizer columns update
  if (equalizerBars.length > 0) {
    equalizerBars.forEach((bar, index) => {
      // Fluid wave phase based on time and column index
      const phase = time * 12 + index * 0.6;
      // Base scale combining global beat (equalizerScale) and local phase
      const targetScaleY = 0.15 + Math.abs(Math.sin(phase)) * 1.5 * (0.35 + equalizerScale * 0.65);
      
      // Interpolate smoothly to avoid any stuttering
      bar.scale.y = THREE.MathUtils.lerp(bar.scale.y, targetScaleY, delta * 12);
      
      // Modulate emissive intensity to match the scaling beat
      if (bar.material) {
        bar.material.emissiveIntensity = 0.5 + bar.scale.y * 2.0;
      }
    });
  }

  // Update HTML arcade floaters
  updateArcadeFloaters(delta);

  // Render character selection 3D preview
  if (!isPlaying && previewScene && previewCamera && previewRenderer) {
    const pDelta = previewClock ? previewClock.getDelta() : delta;
    if (previewMixer) {
      previewMixer.update(pDelta);
    }
    if (previewModel) {
      previewModel.rotation.y += pDelta * 0.5; // slowly rotate character
    }
    previewRenderer.render(previewScene, previewCamera);
  }

  if (isPlaying) {
    if (player && mapScene) player.update(delta, mapBounds, mapObstacles, enemies, gameMode, walkableMeshes);
    if (gameMode === 'coop' && player2 && mapScene) player2.update(delta, mapBounds, mapObstacles, enemies, gameMode, walkableMeshes);
    
    // Smooth camera midpoint tracking
    updateCentralCamera(delta);
    
    // Update active power-up items
    updatePowerUps(delta);

    // Update combat physical particles
    updateParticles(delta);

    // Update neon impact flashes (Option D)
    for (let i = 0; i < preallocatedImpactLights.length; i++) {
      const il = preallocatedImpactLights[i];
      if (il.life > 0) {
        il.life -= delta;
        if (il.life <= 0) {
          il.light.intensity = 0; // Turn off
        } else {
          il.light.intensity = il.initialIntensity * (il.life / il.maxLife);
        }
      }
    }

    // Update flat ground shockwaves (Option D)
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= delta;
      if (sw.life <= 0) {
        sw.poolItem.mesh.visible = false;
        sw.poolItem.active = false;
        shockwaves.splice(i, 1);
      } else {
        const ratio = 1.0 - (sw.life / sw.maxLife);
        const s = 1.0 + ratio * 8.0;
        sw.poolItem.mesh.scale.set(s, s, 1.0);
        sw.poolItem.material.opacity = 0.8 * (sw.life / sw.maxLife);
      }
    }

    // Update ultimate show stroboscopes (Option B)
    if (ultimateShowTimer > 0 && preallocatedUltimateLight && activeUltimatePlayer && activeUltimatePlayer.model) {
      ultimateShowTimer -= delta;
      preallocatedUltimateLight.position.copy(activeUltimatePlayer.model.position).add(new THREE.Vector3(0, 6, 0));
      // Gentle, stylish neon pulse rather than hyper-blinking stroboscope that blinds the player
      preallocatedUltimateLight.intensity = 60.0 + Math.sin(time * 8.0) * 30.0;
      
      if (Math.sin(time * 4.0) > 0) {
        preallocatedUltimateLight.color.setHex(0x9900ff);
      } else {
        preallocatedUltimateLight.color.setHex(0x00f2ff);
      }

      // SPAWN FALLING NEONS DENSELY (Throttled rate & zero-raycast ground height for ultra 60+ FPS)
      neonSpawnTimer -= delta;
      if (neonSpawnTimer <= 0) {
        // Spawn every 150-300 ms to give rich visuals without blocking view
        neonSpawnTimer = 0.15 + Math.random() * 0.15; 

        const playerPos = activeUltimatePlayer.model.position;
        // Generate random position within 8 units around the player for tighter focus
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 8;
        const neonX = playerPos.x + Math.cos(angle) * dist;
        const neonZ = playerPos.z + Math.sin(angle) * dist;

        // Ground is flat at Y = 0.0, avoiding expensive raycasts entirely!
        const neonTargetY = 0.0;

        // Drop from high above (Y = 25-30)
        const startPos = new THREE.Vector3(neonX, 25 + Math.random() * 5, neonZ);
        const neonColors = [0x00f2ff, 0xff00ea, 0x9900ff, 0x00ff66, 0xffea00];
        const neonColor = neonColors[Math.floor(Math.random() * neonColors.length)];

        fallingNeons.push(new FallingNeon(scene, startPos, neonTargetY, neonColor));
      }
      
      if (ultimateShowTimer <= 0) {
        preallocatedUltimateLight.intensity = 0; // Turn off
        activeUltimatePlayer = null;
      }
    }

    // Update and filter falling neons (Option B Ultimate)
    for (let i = fallingNeons.length - 1; i >= 0; i--) {
      const fn = fallingNeons[i];
      fn.update(delta, enemies);
      if (fn.isDead) {
        fallingNeons.splice(i, 1);
      }
    }

    // Apply screen shake
    if (screenShakeTime > 0) {
      screenShakeTime -= delta;
      const shakeX = (Math.random() - 0.5) * screenShakeIntensity;
      const shakeY = (Math.random() - 0.5) * screenShakeIntensity;
      camera.position.x += shakeX;
      camera.position.y += shakeY;
    }
    
    updateProjectiles(delta);
    if (enemiesToSpawn > 0) {
      lastSpawnTime += delta;
      
      const isChickenWave = wave === 2 || (wave > 2 && (wave - 2) % 4 === 0);
      const spawnInterval = isChickenWave ? 0.3 : 2.0; // Rapid swarm spawning for chickens
      
      if (lastSpawnTime > spawnInterval) {
        lastSpawnTime = 0;
        enemiesToSpawn--;
        let spawnX = 0; let spawnZ = 0;
        if (mapBounds) {
          const margin = 2;
          spawnZ = mapBounds.max.z - margin;
          const width = (mapBounds.max.x - margin) - (mapBounds.min.x + margin);
          spawnX = (mapBounds.min.x + margin) + Math.random() * width;
        } else {
          spawnZ = 40; spawnX = -30 + Math.random() * 60;
        }
        const spawnPos = new THREE.Vector3(spawnX, 0, spawnZ);
        
        if (poulesToSpawn > 0 && pouleModel) {
          poulesToSpawn--;
          enemies.push(new Enemy(scene, spawnPos, soundSystemPos, pouleModel, null, 'poule'));
        } else {
          // Pick enemy type based on remaining counts
          const spawnCommissaire = (commissairesToSpawn > 0) && (standardFlicsToSpawn === 0 || Math.random() < 0.25);
          
          if (gignsToSpawn > 0 && gignModel && gignAnims['run']) {
            gignsToSpawn--;
            enemies.push(new Enemy(scene, spawnPos, soundSystemPos, gignModel, gignAnims, 'gign'));
          } else if (spawnCommissaire && commissaireModel && commissaireAnims['run']) {
            commissairesToSpawn--;
            enemies.push(new Enemy(scene, spawnPos, soundSystemPos, commissaireModel, commissaireAnims, 'commissaire'));
          } else if (standardFlicsToSpawn > 0 && copModel && copAnims['run']) {
            standardFlicsToSpawn--;
            // 20% sprinter spawn rate starting from Wave 2
            const spawnSprinter = (wave >= 2) && (Math.random() < 0.20);
            const type = spawnSprinter ? 'sprinter' : 'standard';
            enemies.push(new Enemy(scene, spawnPos, soundSystemPos, copModel, copAnims, type));
          } else if (copModel && copAnims['run']) {
            // Fallback if counts are zero but enemiesToSpawn is still positive
            enemies.push(new Enemy(scene, spawnPos, soundSystemPos, copModel, copAnims, 'standard'));
          }
        }
      }
    }
    enemies.forEach((enemy) => { enemy.update(delta, player, soundSystemPos, mapScene, player2, walkableMeshes, mapBounds); });
    
    // Dynamically calculate enemiesAlive to ensure perfect accuracy and prevent any out-of-sync bugs
    enemiesAlive = enemiesToSpawn + enemies.filter(enemy => !enemy.isDead).length;
    
    if (enemiesToSpawn <= 0 && enemiesAlive <= 0) { wave++; startWave(); }
  }
  renderer.render(scene, camera);
}

const btnBackToLauncher = document.getElementById('back-to-launcher-btn');
if (btnBackToLauncher) {
  btnBackToLauncher.addEventListener('click', () => {
    window.location.href = './index.html';
  });
}

const btnGameOverBack = document.getElementById('btn-gameover-back');
if (btnGameOverBack) {
  btnGameOverBack.addEventListener('click', () => {
    window.location.href = './index.html';
  });
}

animate();

