import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class Vehicle {
  constructor(scene, physicsWorld, spawnPosition, modelPath) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.modelPath = modelPath || null;

    this.maxSteerVal = 0.45;
    this.maxForce = 850;
    this.maxBrakeForce = 65;

    this.boostEnergy = 100; // 0 to 100%
    this.themeColor = 'pink';
    this.particles = [];

    this.keys = { w: false, a: false, s: false, d: false, r: false, shift: false };

    this.buildChassis(spawnPosition);
    this.buildRaycastVehicle();
    this.buildWheels();
    this.bindControls();
  }

  buildChassis(spawnPosition) {
    // Rigid body colliders for physics (box shape matching general vehicle dimensions)
    const chassisShape = new CANNON.Box(new CANNON.Vec3(0.8, 0.22, 2.0));
    this.chassisBody = new CANNON.Body({ mass: 145 });
    this.chassisBody.addShape(chassisShape);
    this.chassisBody.position.set(spawnPosition.x, spawnPosition.y + 1.2, spawnPosition.z);
    this.chassisBody.angularDamping = 0.42;
    this.chassisBody.linearDamping = 0.25;
    this.physicsWorld.addBody(this.chassisBody);

    this.chassisMesh = new THREE.Group();
    this.scene.add(this.chassisMesh);

    // --- PROCEDURAL FUTURISTIC CYBER-SPORTS CAR ASSEMBLY ---
    
    // Core body panel material
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x0c0816, // Slate carbon-indigo body panels
      roughness: 0.18,
      metalness: 0.9,
    });

    // Glass canopy material
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x00f3ff,
      roughness: 0.05,
      metalness: 0.95,
      transparent: true,
      opacity: 0.65,
    });

    // Glowing trim pinstripes material
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0xff007f, // Neon Pink by default
      roughness: 0.1,
      metalness: 0.1,
      emissive: 0xff007f,
      emissiveIntensity: 2.5,
    });

    this.bodyPartsGroup = new THREE.Group();
    this.chassisMesh.add(this.bodyPartsGroup);

    // 1. Lower main base chassis wedge
    const baseGeo = new THREE.BoxGeometry(1.8, 0.2, 4.0);
    const baseMesh = new THREE.Mesh(baseGeo, this.bodyMat);
    baseMesh.position.y = -0.05;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.bodyPartsGroup.add(baseMesh);

    // 2. Sloped aerodynamic hood wedge
    const hoodGeo = new THREE.BoxGeometry(1.76, 0.12, 1.6);
    const hood = new THREE.Mesh(hoodGeo, this.bodyMat);
    hood.position.set(0, -0.02, 1.2);
    hood.rotation.x = 0.08;
    hood.castShadow = true;
    this.bodyPartsGroup.add(hood);

    // 3. Futuristic glass cockpit cockpit pod
    const cabinGeo = new THREE.BoxGeometry(1.15, 0.42, 1.4);
    const cabin = new THREE.Mesh(cabinGeo, this.glassMat);
    cabin.position.set(0, 0.24, -0.15);
    cabin.castShadow = true;
    this.bodyPartsGroup.add(cabin);

    // 4. Roof panel
    const roofGeo = new THREE.BoxGeometry(1.1, 0.05, 0.95);
    const roof = new THREE.Mesh(roofGeo, this.bodyMat);
    roof.position.set(0, 0.45, -0.15);
    roof.castShadow = true;
    this.bodyPartsGroup.add(roof);

    // 5. Rear bumper deck
    const deckGeo = new THREE.BoxGeometry(1.76, 0.22, 1.0);
    const deck = new THREE.Mesh(deckGeo, this.bodyMat);
    deck.position.set(0, 0.01, -1.5);
    deck.castShadow = true;
    this.bodyPartsGroup.add(deck);

    // 6. Cyber wing spoiler assembly
    const wingStrutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.15), this.bodyMat);
    wingStrutL.position.set(-0.7, 0.2, -1.9);
    wingStrutL.rotation.x = -0.2;
    wingStrutL.castShadow = true;
    this.bodyPartsGroup.add(wingStrutL);

    const wingStrutR = wingStrutL.clone();
    wingStrutR.position.x = 0.7;
    this.bodyPartsGroup.add(wingStrutR);

    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.04, 0.42), this.bodyMat);
    wingBlade.position.set(0, 0.45, -1.95);
    wingBlade.rotation.x = 0.08;
    wingBlade.castShadow = true;
    this.bodyPartsGroup.add(wingBlade);

    // 7. Glowing trim lines along body skirts
    this.trimL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 3.8), this.trimMat);
    this.trimL.position.set(-0.91, -0.06, 0);
    this.bodyPartsGroup.add(this.trimL);

    this.trimR = this.trimL.clone();
    this.trimR.position.x = 0.91;
    this.bodyPartsGroup.add(this.trimR);

    // 8. Dual exhausts rocket cylinders
    const exhaustGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.35, 8);
    exhaustGeo.rotateX(Math.PI / 2);
    
    this.exhaustL = new THREE.Mesh(exhaustGeo, this.bodyMat);
    this.exhaustL.position.set(-0.35, -0.05, -2.02);
    this.bodyPartsGroup.add(this.exhaustL);

    this.exhaustR = this.exhaustL.clone();
    this.exhaustR.position.x = 0.35;
    this.bodyPartsGroup.add(this.exhaustR);

    // 9. Functional Headlight SpotLights (pointing forward, casting shadows)
    this.headlightL = new THREE.SpotLight(0xff007f, 3.5, 45, Math.PI / 5, 0.6, 1.0);
    this.headlightL.position.set(-0.65, 0.0, 1.95);
    this.headlightL.castShadow = true;
    this.headlightL.shadow.bias = -0.001;
    this.headlightL.shadow.mapSize.width = 512;
    this.headlightL.shadow.mapSize.height = 512;
    this.chassisMesh.add(this.headlightL);

    this.headlightLTarget = new THREE.Object3D();
    this.headlightLTarget.position.set(-0.65, -0.5, 8.0);
    this.chassisMesh.add(this.headlightLTarget);
    this.headlightL.target = this.headlightLTarget;

    this.headlightR = new THREE.SpotLight(0xff007f, 3.5, 45, Math.PI / 5, 0.6, 1.0);
    this.headlightR.position.set(0.65, 0.0, 1.95);
    this.headlightR.castShadow = true;
    this.headlightR.shadow.bias = -0.001;
    this.headlightR.shadow.mapSize.width = 512;
    this.headlightR.shadow.mapSize.height = 512;
    this.chassisMesh.add(this.headlightR);

    this.headlightRTarget = new THREE.Object3D();
    this.headlightRTarget.position.set(0.65, -0.5, 8.0);
    this.chassisMesh.add(this.headlightRTarget);
    this.headlightR.target = this.headlightRTarget;

    // Small headlight visual spheres
    const headlightVisualGeo = new THREE.SphereGeometry(0.06, 8, 6);
    const headlightVisualMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    
    const headlightVisualL = new THREE.Mesh(headlightVisualGeo, headlightVisualMat);
    headlightVisualL.position.set(-0.65, 0.0, 2.01);
    this.bodyPartsGroup.add(headlightVisualL);

    const headlightVisualR = headlightVisualL.clone();
    headlightVisualR.position.x = 0.65;
    this.bodyPartsGroup.add(headlightVisualR);

    // 10. Brake/Taillights visual spheres (glow brighter on brake/reverse)
    const taillightGeo = new THREE.SphereGeometry(0.06, 8, 6);
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff0000,
      emissiveIntensity: 0.6,
    });

    const taillightL = new THREE.Mesh(taillightGeo, this.taillightMat);
    taillightL.position.set(-0.75, 0.0, -2.01);
    this.bodyPartsGroup.add(taillightL);

    const taillightR = taillightL.clone();
    taillightR.position.x = 0.75;
    this.bodyPartsGroup.add(taillightR);

    // Dynamic model loading fallback remains supported
    if (this.modelPath) {
      this.loadGLBModel(this.modelPath, this.bodyPartsGroup);
    }
  }

  loadGLBModel(path, fallbackBody) {
    const loader = new GLTFLoader();
    loader.load(
      path,
      (gltf) => {
        const model = gltf.scene;
        this.loadedModel = model; // Keep reference to GLB model for theme color updates

        // Face forward (+Z direction in world space)
        model.rotation.y = 0;

        model.traverse((child) => {
          // Hide the GLB's static wheels (by checking name and all ancestors for wheel indicators)
          let isWheelComponent = false;
          let parent = child;
          while (parent) {
            const pName = parent.name ? parent.name.toLowerCase() : '';
            if (
              pName.includes('wheel') ||
              pName.includes('tire') ||
              pName.includes('rim') ||
              pName.includes('hub') ||
              pName.includes('brake') ||
              pName.includes('disc') ||
              pName.includes('caliper')
            ) {
              isWheelComponent = true;
              break;
            }
            parent = parent.parent;
          }

          if (isWheelComponent) {
            child.visible = false;
          } else if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        const maxDim = Math.max(size.x, size.y, size.z);
        const targetLength = 4.2; // Slightly larger for visual wrap
        const scale = targetLength / maxDim;
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
        
        // Center the Bugatti model body on the physics chassis body coordinate
        model.position.sub(scaledCenter);
        model.position.y += -0.15; // Shift down slightly so the wheel arches cover our wheels perfectly

        // Clear procedural components if loading GLB, keeping spotlights
        this.chassisMesh.remove(fallbackBody);
        this.chassisMesh.add(model);

        // Apply theme color to the newly loaded GLB model
        this.setThemeColor(this.themeColor);
      },
      undefined,
      (err) => {
        console.warn('Failed to load GLB model, using fallback:', err);
      }
    );
  }

  buildRaycastVehicle() {
    const options = {
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    };

    this.raycastVehicle = new CANNON.RaycastVehicle(options);

    // Positions correspond to: Rear-Left, Rear-Right, Front-Left, Front-Right
    // Track width and height offsets updated to fit the Bugatti arches and sleek low profile wheels
    const wheelPositions = [
      { x: -0.80, y: -0.18, z: -1.25 },
      { x: 0.80, y: -0.18, z: -1.25 },
      { x: -0.80, y: -0.18, z: 1.25 },
      { x: 0.80, y: -0.18, z: 1.25 },
    ];

    wheelPositions.forEach((pos) => {
      this.raycastVehicle.addWheel({
        chassisConnectionPointLocal: new CANNON.Vec3(pos.x, pos.y, pos.z),
        axleLocal: new CANNON.Vec3(-1, 0, 0),
        directionLocal: new CANNON.Vec3(0, -1, 0),
        suspensionRestLength: 0.22, // Slightly stiffer and shorter suspension for high-performance feel
        suspensionStiffness: 55,
        dampingRelaxation: 3.2,
        dampingCompression: 4.5,
        frictionSlip: 4.2,
        rollInfluence: 0.12,
        radius: 0.32, // Matches visual wheel radius exactly to prevent road sinking
      });
    });

    this.raycastVehicle.addToWorld(this.physicsWorld.world);
  }

  buildWheels() {
    // Premium, high-detail low-profile tires (Outer radius = 0.26 + 0.06 = 0.32)
    const tireGeo = new THREE.TorusGeometry(0.26, 0.06, 16, 32); 
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x101012, // Deep matte charcoal tire
      roughness: 0.85,
      metalness: 0.1,
    });

    // Outer lip rings for polished aluminum highlights (outer radius = 0.25 + 0.012 = 0.262)
    const lipGeo = new THREE.TorusGeometry(0.25, 0.012, 8, 32);
    lipGeo.rotateY(Math.PI / 2);
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, // Polished chrome lip
      roughness: 0.1,
      metalness: 1.0,
    });

    // Cylindrical outer rim walls (deep dish structure)
    const rimOuterGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.18, 32, 1, true);
    rimOuterGeo.rotateZ(Math.PI / 2);
    const rimOuterMat = new THREE.MeshStandardMaterial({
      color: 0x1c1c1f, // Dark titanium cylinder
      roughness: 0.2,
      metalness: 0.9,
    });

    const rimFaceGeo = new THREE.CircleGeometry(0.24, 32);
    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0xff007f, // Glowing theme-colored background inner face
      roughness: 0.2,
      metalness: 0.8,
      side: THREE.DoubleSide,
      emissive: 0xff007f,
      emissiveIntensity: 1.5,
    });

    // Dark carbon double-spokes
    const spokeGeo = new THREE.BoxGeometry(0.018, 0.018, 0.24);
    const spokeMat = new THREE.MeshStandardMaterial({
      color: 0x0c0c0e,
      roughness: 0.4,
      metalness: 0.8,
    });

    this.wheelMeshes = [];

    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();

      // Tire (rotated around Y to align its axis with X)
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;
      group.add(tire);

      // Deep dish cylinder
      const dish = new THREE.Mesh(rimOuterGeo, rimOuterMat);
      dish.castShadow = true;
      group.add(dish);

      // Outer Rim Lip
      const lipL = new THREE.Mesh(lipGeo, lipMat);
      lipL.position.x = 0.095;
      group.add(lipL);
      
      const lipR = new THREE.Mesh(lipGeo, lipMat);
      lipR.position.x = -0.095;
      group.add(lipR);

      // Outer Rim Face (rotated around Y, shifted along X sideways)
      const rimFaceOuter = new THREE.Mesh(rimFaceGeo, this.rimMat);
      rimFaceOuter.rotation.y = Math.PI / 2;
      rimFaceOuter.position.x = 0.09;
      group.add(rimFaceOuter);

      // Inner Rim Face (rotated around Y, shifted along X sideways)
      const rimFaceInner = new THREE.Mesh(rimFaceGeo, this.rimMat);
      rimFaceInner.rotation.y = Math.PI / 2;
      rimFaceInner.position.x = -0.09;
      group.add(rimFaceInner);

      // Distribute spokes radially in the YZ plane (rotating around X)
      for (let s = 0; s < 5; s++) {
        const angle = (s / 5) * Math.PI * 2;

        const spokeL = new THREE.Mesh(spokeGeo, spokeMat);
        spokeL.position.x = 0.092;
        spokeL.rotation.x = angle;
        group.add(spokeL);

        const spokeR = new THREE.Mesh(spokeGeo, spokeMat);
        spokeR.position.x = -0.092;
        spokeR.rotation.x = angle;
        group.add(spokeR);
      }

      this.scene.add(group);
      this.wheelMeshes.push(group);
    }
  }

  bindControls() {
    window.addEventListener('keydown', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.w = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.s = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.a = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.d = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.shift = true;
          break;
        case 'KeyR':
          this.reset();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.w = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.s = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.a = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.d = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.shift = false;
          break;
      }
    });
  }

  spawnExhaustParticle(exhaustLocalOffset, isBoosting) {
    const particleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    
    let colorHex = 0xff007f;
    if (this.themeColor === 'cyan') colorHex = 0x00f3ff;
    if (this.themeColor === 'yellow') colorHex = 0xffea00;

    const particleMat = new THREE.MeshBasicMaterial({
      color: isBoosting ? 0xffffff : colorHex,
      transparent: true,
      opacity: 0.9,
    });
    
    const pMesh = new THREE.Mesh(particleGeo, particleMat);

    // Calculate exhaust outlet world coordinate
    const spawnWorldPos = new THREE.Vector3().copy(exhaustLocalOffset).applyMatrix4(this.chassisMesh.matrixWorld);
    pMesh.position.copy(spawnWorldPos);

    this.scene.add(pMesh);

    // Velocity opposite to forward heading
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.chassisMesh.quaternion);
    const speed = this.getSpeed();
    const velocity = forward.clone().multiplyScalar(-16 - speed * 0.5);
    
    // Spread noise
    velocity.x += (Math.random() - 0.5) * 4;
    velocity.y += (Math.random() - 0.3) * 2;
    velocity.z += (Math.random() - 0.5) * 4;

    this.particles.push({
      mesh: pMesh,
      velocity,
      age: 0,
      maxAge: isBoosting ? 26 : 14,
      scaleSpeed: isBoosting ? 0.045 : 0.075,
    });
  }

  spawnTireSparks(wheelIndex) {
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffaa00, // Bright orange spark sparks
      transparent: true,
      opacity: 1.0,
    });

    const sparkMesh = new THREE.Mesh(sparkGeo, sparkMat);
    const wheelPos = this.wheelMeshes[wheelIndex].position;
    
    sparkMesh.position.copy(wheelPos);
    sparkMesh.position.y -= 0.22; // Wheel bottom contact point
    
    this.scene.add(sparkMesh);

    const velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 8,
      2 + Math.random() * 5,
      (Math.random() - 0.5) * 8
    );

    this.particles.push({
      mesh: sparkMesh,
      velocity,
      age: 0,
      maxAge: 12,
      scaleSpeed: 0.09,
    });
  }

  setThemeColor(color) {
    this.themeColor = color;
    let hex = 0xff007f; // Default pink
    let bodyColor = 0xd9006c; // Metallic hot pink
    
    if (color === 'cyan') {
      hex = 0x00f3ff;
      bodyColor = 0x00a8cc; // Metallic cyan
    }
    if (color === 'yellow') {
      hex = 0xffea00;
      bodyColor = 0xd9c300; // Metallic gold-yellow
    }

    // Update body panels to a vibrant metallic color with subtle emissive lighting
    this.bodyMat.color.setHex(bodyColor);
    this.bodyMat.emissive.setHex(bodyColor);
    this.bodyMat.emissiveIntensity = 0.08;

    // Emissive stripe updates
    this.trimMat.color.setHex(hex);
    this.trimMat.emissive.setHex(hex);

    // Spotlight updates
    this.headlightL.color.setHex(hex);
    this.headlightR.color.setHex(hex);

    // Rim updates
    this.rimMat.color.setHex(hex);
    this.rimMat.emissive.setHex(hex);

    // Update loaded GLB model materials dynamically to match selected theme
    if (this.loadedModel) {
      this.loadedModel.traverse((child) => {
        if (child.isMesh && child.material) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((mat) => {
            const matName = mat.name.toLowerCase();
            if (matName.includes('paint')) {
              mat.color.setHex(bodyColor);
              mat.roughness = 0.15;
              mat.metalness = 0.9;
              if (mat.emissive) {
                mat.emissive.setHex(bodyColor);
                mat.emissiveIntensity = 0.05;
              }
            } else if (matName.includes('emissive') || matName.includes('lightemissive')) {
              mat.color.setHex(hex);
              if (mat.emissive) {
                mat.emissive.setHex(hex);
                mat.emissiveIntensity = 2.0;
              }
            } else if (matName.includes('coloured') || matName.includes('colored')) {
              mat.color.setHex(hex);
              if (mat.emissive) {
                mat.emissive.setHex(hex);
                mat.emissiveIntensity = 0.5;
              }
            }
          });
        }
      });
    }
  }

  addBoost(amount) {
    this.boostEnergy = Math.min(100, this.boostEnergy + amount);
  }

  update(dt) {
    const vehicle = this.raycastVehicle;
    
    // Evaluate if shifting to Nitro boost
    let engineForce = this.maxForce;
    const isBoosting = this.keys.shift && this.boostEnergy > 0 && this.keys.w;
    
    // Use GLB-specific exhaust offsets if the 3D model is loaded, otherwise use procedural coordinates
    const exhaustOffsetL = new THREE.Vector3(-0.35, -0.05, -2.0);
    const exhaustOffsetR = new THREE.Vector3(0.35, -0.05, -2.0);

    if (this.loadedModel) {
      exhaustOffsetL.set(-0.06, 0.16, -2.16);
      exhaustOffsetR.set(0.06, 0.16, -2.16);
    }

    if (isBoosting) {
      engineForce = this.maxForce * 1.8;
      this.boostEnergy = Math.max(0, this.boostEnergy - 34 * dt);
      
      // Ignite double booster fire particles!
      this.spawnExhaustParticle(exhaustOffsetL, true);
      this.spawnExhaustParticle(exhaustOffsetR, true);
    } else {
      // Small visual smoke puff when driving normally
      if (this.keys.w && Math.random() < 0.6) {
        this.spawnExhaustParticle(exhaustOffsetL, false);
        this.spawnExhaustParticle(exhaustOffsetR, false);
      }
      // Re-fill boost slowly
      this.boostEnergy = Math.min(100, this.boostEnergy + 7.5 * dt);
    }

    if (this.keys.w) {
      vehicle.applyEngineForce(-engineForce, 2);
      vehicle.applyEngineForce(-engineForce, 3);
      vehicle.setBrake(0, 0);
      vehicle.setBrake(0, 1);
      vehicle.setBrake(0, 2);
      vehicle.setBrake(0, 3);
      this.taillightMat.emissiveIntensity = 0.5; // normal tail light brightness
    } else if (this.keys.s) {
      vehicle.applyEngineForce(engineForce * 0.65, 2);
      vehicle.applyEngineForce(engineForce * 0.65, 3);
      vehicle.setBrake(0, 0);
      vehicle.setBrake(0, 1);
      vehicle.setBrake(0, 2);
      vehicle.setBrake(0, 3);
      this.taillightMat.emissiveIntensity = 2.0; // intense red reverse/brake lights
    } else {
      vehicle.applyEngineForce(0, 2);
      vehicle.applyEngineForce(0, 3);
      vehicle.setBrake(this.maxBrakeForce * 0.15, 0);
      vehicle.setBrake(this.maxBrakeForce * 0.15, 1);
      vehicle.setBrake(this.maxBrakeForce * 0.15, 2);
      vehicle.setBrake(this.maxBrakeForce * 0.15, 3);
      this.taillightMat.emissiveIntensity = 0.5;
    }

    let steerDirection = 0;
    if (this.keys.a) steerDirection = -this.maxSteerVal;
    if (this.keys.d) steerDirection = this.maxSteerVal;

    vehicle.setSteeringValue(steerDirection, 0);
    vehicle.setSteeringValue(steerDirection, 1);

    this.syncVisuals();
    
    // Evaluate drifting tire sparks
    const speed = this.getSpeed();
    if (speed > 5.0) {
      const heading = new THREE.Vector3(0, 0, 1).applyQuaternion(this.chassisMesh.quaternion);
      const velocity = new THREE.Vector3(this.chassisBody.velocity.x, 0, this.chassisBody.velocity.z).normalize();
      const dot = heading.dot(velocity);
      
      const isSliding = Math.abs(dot) < 0.88;
      
      if (isSliding && (this.keys.a || this.keys.d)) {
        // Spawn sparks at both rear tires (indices 0 and 1)
        this.spawnTireSparks(0);
        this.spawnTireSparks(1);
      }
    }

    // Process particles physics & decay
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age++;
      p.mesh.position.addScaledVector(p.velocity, dt);

      // Decelerate particles slightly (air friction)
      p.velocity.multiplyScalar(0.92);

      p.mesh.scale.subScalar(p.scaleSpeed);
      p.mesh.material.opacity = 1.0 - (p.age / p.maxAge);

      if (p.age >= p.maxAge || p.mesh.scale.x <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  syncVisuals() {
    this.chassisMesh.position.copy(this.chassisBody.position);
    this.chassisMesh.quaternion.copy(this.chassisBody.quaternion);

    for (let i = 0; i < 4; i++) {
      const wheelInfo = this.raycastVehicle.wheelInfos[i];
      const t = wheelInfo.worldTransform;

      this.wheelMeshes[i].position.copy(t.position);
      this.wheelMeshes[i].quaternion.copy(t.quaternion);
    }
  }

  reset() {
    this.chassisBody.position.set(0, 5, 0);
    this.chassisBody.quaternion.set(0, 0, 0, 1);
    this.chassisBody.velocity.setZero();
    this.chassisBody.angularVelocity.setZero();
    this.chassisBody.force.setZero();
    this.chassisBody.torque.setZero();
    this.boostEnergy = 100;
  }

  getSpeed() {
    return this.chassisBody.velocity.length();
  }

  getPosition() {
    return this.chassisBody.position;
  }

  getQuaternion() {
    return this.chassisBody.quaternion;
  }
}
