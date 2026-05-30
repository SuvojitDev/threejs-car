import * as THREE from 'three';
import { PhysicsWorld } from './PhysicsWorld.js';
import { Terrain } from './Terrain.js';
import { Vehicle } from './Vehicle.js';
import { CameraController } from './CameraController.js';

// Procedural sound synthesizer using Web Audio API
class EngineSound {
  constructor() {
    this.ctx = null;
    this.osc1 = null;
    this.osc2 = null;
    this.gainNode = null;
    this.filter = null;
    this.active = false;
    this.muted = false;
  }

  init() {
    if (this.ctx) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();

      this.osc1 = this.ctx.createOscillator();
      this.osc2 = this.ctx.createOscillator();
      this.filter = this.ctx.createBiquadFilter();
      this.gainNode = this.ctx.createGain();

      this.osc1.type = 'sawtooth';
      this.osc2.type = 'triangle';

      this.osc1.frequency.value = 45;
      this.osc2.frequency.value = 22.5;

      this.filter.type = 'lowpass';
      this.filter.frequency.value = 160;

      const osc1Gain = this.ctx.createGain();
      const osc2Gain = this.ctx.createGain();
      osc1Gain.gain.value = 0.35;
      osc2Gain.gain.value = 0.55;

      this.osc1.connect(osc1Gain);
      osc1Gain.connect(this.filter);
      
      this.osc2.connect(osc2Gain);
      osc2Gain.connect(this.filter);

      this.filter.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);

      this.osc1.start(0);
      this.osc2.start(0);

      this.gainNode.gain.value = 0.0;
      this.active = true;
    } catch (e) {
      console.warn("Web Audio failed to initialize:", e);
    }
  }

  setSpeed(speedRatio) {
    if (!this.active || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const baseFreq1 = 35 + speedRatio * 90;
    const baseFreq2 = 17.5 + speedRatio * 45;
    
    this.osc1.frequency.setTargetAtTime(baseFreq1, this.ctx.currentTime, 0.1);
    this.osc2.frequency.setTargetAtTime(baseFreq2, this.ctx.currentTime, 0.1);

    const filterFreq = 130 + speedRatio * 240;
    this.filter.frequency.setTargetAtTime(filterFreq, this.ctx.currentTime, 0.12);

    const targetGain = 0.12 + speedRatio * 0.16;
    this.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
  }

  playCrystalSound() {
    if (!this.active || this.muted) return;
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
    osc.frequency.setValueAtTime(1046.50, now + 0.24); // C6
    
    gain.gain.setValueAtTime(0.0, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.04);
    gain.gain.setTargetAtTime(0.0, now + 0.22, 0.1);
    
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playBoostSound(active) {
    if (!this.active || this.muted) return;
    if (active) {
      this.filter.frequency.setTargetAtTime(450, this.ctx.currentTime, 0.05);
      this.gainNode.gain.setTargetAtTime(0.35, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.gainNode) {
      this.gainNode.gain.value = 0;
    }
    return this.muted;
  }
}

// Procedural Sunset Sun texture
function createSunsetSunTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ff007f'); // Neon Pink
  grad.addColorStop(0.5, '#ff4b00'); // Sunset Orange
  grad.addColorStop(1, '#ffea00'); // Acid Yellow
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Sliced horizontal lines (thicker at the bottom)
  ctx.fillStyle = '#ffffff'; // Match white background
  const sliceCount = 12;
  for (let i = 0; i < sliceCount; i++) {
    const y = size * (0.50 + 0.50 * (i / sliceCount));
    const h = 4 + (i * 3.8);
    ctx.fillRect(0, y, size, h);
  }

  return new THREE.CanvasTexture(canvas);
}

// Procedural environment map for premium metallic reflections
function createProceduralEnvMap(renderer) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Sunset-like sky gradient (white sky, pink horizon, grey ground)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffffff'); // Overhead white sky
  grad.addColorStop(0.35, '#ffeef4'); // Soft blush pink
  grad.addColorStop(0.70, '#ffccaa'); // Sunset orange horizon
  grad.addColorStop(1.0, '#e2e2e8'); // Soft grey ground
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size * 2, size);

  // Add high-contrast white "studio softbox" strips to produce premium glossy reflections
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(size * 0.35, 0, size * 0.15, size); // Panel 1
  ctx.fillRect(size * 1.35, 0, size * 0.15, size); // Panel 2
  
  // Extra horizontal reflection streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(0, size * 0.25, size * 2, size * 0.12);

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envMap = pmremGenerator.fromEquirectangular(texture).texture;
  
  pmremGenerator.dispose();
  texture.dispose();
  
  return envMap;
}

class Game {
  constructor() {
    this.gameState = 'menu'; // 'menu' or 'playing'
    this.selectedColor = 'pink';
    this.score = 0;
    this.crystalsCollected = 0;
    this.totalCrystals = 30;
    this.effects = [];

    this.soundSynth = new EngineSound();

    this.initRenderer();
    this.initScene();
    this.initLighting();
    this.initStarsAndSun();
    this.initHUD();

    this.physicsWorld = new PhysicsWorld();
    this.terrain = new Terrain(this.scene, this.physicsWorld);
    
    // Spawn car at start of the straight highway (0, 2, -80)
    this.vehicle = new Vehicle(this.scene, this.physicsWorld, { x: 0, y: 2, z: -80 }, '/models/bugatti_bolide_2024.glb');
    this.cameraController = new CameraController(this.camera, this.canvas);

    this.clock = new THREE.Clock();

    window.addEventListener('resize', () => this.onResize());
    this.onResize();
    this.loop();
  }

  initRenderer() {
    this.canvas = document.getElementById('gameCanvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0xffffff); // White space background
  }

  initScene() {
    this.scene = new THREE.Scene();
    // Pure white fog
    this.scene.fog = new THREE.Fog(0xffffff, 50, 180);

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      500
    );
  }

  initStarsAndSun() {
    // Starfield background
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1000;
    const starPositions = new Float32Array(starCount * 3);
    
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85); // High dome overhead
      const distance = 160;
      
      starPositions[i * 3] = distance * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = distance * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = distance * Math.cos(phi);
    }
    
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    
    const starMat = new THREE.PointsMaterial({
      color: 0x888888, // Soft grey drifting particles on white background
      size: 0.6,
      transparent: true,
      opacity: 0.8,
      sizeAttenuation: true,
    });
    
    this.starfield = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starfield);

    // Sunset Sun mesh
    const sunGeo = new THREE.PlaneGeometry(130, 130);
    const sunTex = createSunsetSunTexture();
    const sunMat = new THREE.MeshBasicMaterial({
      map: sunTex,
      transparent: true,
      depthWrite: false,
    });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunMesh.position.set(0, 15, -135);
    this.scene.add(this.sunMesh);
  }

  initLighting() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7); // Brighter ambient for light theme
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e2e8, 0.4);
    this.scene.add(hemiLight);

    // Shadow directional light (Sunset direction)
    this.dirLight = new THREE.DirectionalLight(0xff007f, 1.5);
    this.dirLight.position.set(0, 40, -110);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 250;
    this.dirLight.shadow.camera.left = -60;
    this.dirLight.shadow.camera.right = 60;
    this.dirLight.shadow.camera.top = 60;
    this.dirLight.shadow.camera.bottom = -60;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    // Apply procedural reflection environment map globally to all PBR materials
    this.scene.environment = createProceduralEnvMap(this.renderer);
  }

  initHUD() {
    this.speedValueEl = document.getElementById('speedValue');
    this.speedGaugeFill = document.getElementById('speedGaugeFill');
    
    this.scoreValueEl = document.getElementById('scoreValue');
    this.crystalValueEl = document.getElementById('crystalValue');
    
    this.boostPercentEl = document.getElementById('boostPercent');
    this.boostFillEl = document.getElementById('boostFill');
    
    this.startOverlay = document.getElementById('startOverlay');
    this.hudEl = document.getElementById('hud');
    this.resetPromptEl = document.getElementById('resetPrompt');
    this.startButton = document.getElementById('startButton');
    this.audioBtn = document.getElementById('audioBtn');

    // Setup color buttons interaction
    const colorBtns = document.querySelectorAll('.color-btn');
    colorBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        colorBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedColor = btn.dataset.color;
        
        // Dynamically change UI highlights inside CSS
        const themeColor = btn.style.getPropertyValue('--theme-color');
        const themeGlow = btn.style.getPropertyValue('--theme-glow');
        document.documentElement.style.setProperty('--active-theme', themeColor);
        document.documentElement.style.setProperty('--active-glow', themeGlow);
        
        // Update SVG Gradient End
        const gradEnd = document.getElementById('gradientEnd');
        if (gradEnd) gradEnd.setAttribute('stop-color', themeColor);
      });
    });

    // Start Button trigger
    this.startButton.addEventListener('click', () => {
      this.startGame();
    });

    // Audio Button trigger
    this.audioBtn.addEventListener('click', () => {
      const isMuted = this.soundSynth.toggleMute();
      if (isMuted) {
        this.audioBtn.className = 'sound-off';
      } else {
        this.audioBtn.className = 'sound-on';
      }
    });
  }

  startGame() {
    this.soundSynth.init();
    
    // Set theme color of the vehicle
    this.vehicle.setThemeColor(this.selectedColor);
    
    // Fade out start screen and show HUD
    this.startOverlay.classList.add('fade-out');
    this.hudEl.classList.remove('hidden');
    this.resetPromptEl.classList.remove('hidden');
    
    this.gameState = 'playing';
    
    // Start camera transition glide
    this.cameraController.startIntroGlide(this.vehicle.getPosition());
  }

  spawnCrystalPickupEffect(pos) {
    const ringGeo = new THREE.RingGeometry(0.1, 1.4, 16);
    ringGeo.rotateX(-Math.PI / 2);
    
    let ringColor = 0xff007f;
    if (this.selectedColor === 'cyan') ringColor = 0x00f3ff;
    if (this.selectedColor === 'yellow') ringColor = 0xffea00;

    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
    });
    
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(pos);
    ring.position.y += 0.5;
    this.scene.add(ring);
    
    this.effects.push({
      mesh: ring,
      type: 'ring',
      age: 0,
      maxAge: 35,
    });
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(w, h);
  }

  checkCrystals(dt) {
    if (!this.terrain || !this.terrain.crystals) return;

    const carPos = this.vehicle.getPosition();
    
    this.terrain.crystals.forEach((crystal) => {
      if (!crystal.collected) {
        // Spin crystal in scene
        crystal.mesh.rotation.y += 2.0 * dt;
        crystal.mesh.rotation.x += 0.5 * dt;
        crystal.mesh.position.y = 0.8 + Math.sin(this.clock.getElapsedTime() * 3 + crystal.mesh.position.x) * 0.18;

        const dx = carPos.x - crystal.mesh.position.x;
        const dz = carPos.z - crystal.mesh.position.z;
        const distSq = dx * dx + dz * dz;

        if (distSq < 5.0) { // Check collision within 2.2 units
          crystal.collected = true;
          crystal.mesh.visible = false;
          
          this.soundSynth.playCrystalSound();
          this.crystalsCollected++;
          this.score += 350;
          this.vehicle.addBoost(25); // Add 25% Boost
          
          this.crystalValueEl.textContent = `${this.crystalsCollected}/${this.totalCrystals}`;
          this.spawnCrystalPickupEffect(crystal.mesh.position);
          
          // Respawn crystal somewhere else after 10 seconds
          setTimeout(() => {
            crystal.collected = false;
            crystal.mesh.visible = true;
            
            const size = this.terrain.size;
            const angle = Math.random() * Math.PI * 2;
            const radius = 25 + Math.random() * (size * 0.38);
            
            crystal.mesh.position.set(
              Math.cos(angle) * radius,
              0.8,
              Math.sin(angle) * radius
            );
          }, 10000);
        }
      }
    });
  }

  loop() {
    requestAnimationFrame(() => this.loop());

    const dt = Math.min(this.clock.getDelta(), 0.05);

    // Keep background elements relative to camera to simulate infinite depth
    this.starfield.position.copy(this.camera.position);
    this.starfield.rotation.y += 0.00015 * dt; // Slow starry glide

    this.sunMesh.position.x = this.camera.position.x;
    this.sunMesh.position.z = this.camera.position.z - 140; // Follow camera depth

    if (this.gameState === 'menu') {
      // Cinematic camera rotation before start
      const elapsed = this.clock.getElapsedTime() * 0.12;
      const radius = 10;
      this.camera.position.set(
        Math.sin(elapsed) * radius,
        4.0,
        Math.cos(elapsed) * radius
      );
      this.camera.lookAt(new THREE.Vector3(0, 1.2, 0));
    } else {
      // Game logic
      this.physicsWorld.step(dt);
      
      // Update vehicle (accepts dt)
      this.vehicle.update(dt);

      const pos = this.vehicle.getPosition();
      const quat = this.vehicle.getQuaternion();
      
      // Update camera follow
      this.cameraController.update(
        new THREE.Vector3(pos.x, pos.y, pos.z),
        new THREE.Quaternion(quat.x, quat.y, quat.z, quat.w),
        this.vehicle.getSpeed(),
        this.vehicle.keys.shift
      );

      // Collectibles check
      this.checkCrystals(dt);

      // Update score according to speed
      const speed = this.vehicle.getSpeed();
      if (speed > 1.0) {
        this.score += Math.round(speed * dt * 0.8);
        this.scoreValueEl.textContent = this.score;
      }

      // Update Speedometer HUD
      const kmh = Math.round(speed * 3.6);
      this.speedValueEl.textContent = kmh;
      
      // Adjust SVG gauge fill
      const maxKmh = 140;
      const fillPercent = Math.min(kmh / maxKmh, 1.0);
      const dashoffset = 188.5 - (fillPercent * 188.5);
      this.speedGaugeFill.setAttribute('stroke-dashoffset', dashoffset);

      // Update Boost HUD
      const boostVal = Math.round(this.vehicle.boostEnergy);
      this.boostPercentEl.textContent = `${boostVal}%`;
      this.boostFillEl.style.width = `${boostVal}%`;

      // Update engine audio pitch
      const speedRatio = Math.min(speed / 40.0, 1.0); // normalize speed to 0..1
      this.soundSynth.setSpeed(speedRatio);
      this.soundSynth.playBoostSound(this.vehicle.keys.shift && this.vehicle.boostEnergy > 0);

      // Update visual pickup ring effects
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const effect = this.effects[i];
        effect.age++;
        
        if (effect.type === 'ring') {
          effect.mesh.scale.addScalar(0.065);
          effect.mesh.material.opacity = 1.0 - (effect.age / effect.maxAge);
        }
        
        if (effect.age >= effect.maxAge) {
          this.scene.remove(effect.mesh);
          effect.mesh.geometry.dispose();
          effect.mesh.material.dispose();
          this.effects.splice(i, 1);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new Game();
