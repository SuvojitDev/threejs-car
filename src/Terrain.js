import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// Create a procedurally generated grid texture
function createGridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Light grid paper background
  ctx.fillStyle = '#f6f6f9';
  ctx.fillRect(0, 0, 128, 128);

  // Soft grey line for the grid border
  ctx.strokeStyle = '#e1e1e6';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(65, 65); // Dense grid tile tiling
  return texture;
}

export class Terrain {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.obstacles = [];
    this.obstacleBodies = [];
    this.crystals = [];

    this.size = 300;

    this.buildVisualMesh();
    this.buildPhysicsGround();
    this.buildRoadTrack(); // Build road first so obstacle placement can check distances!
    this.spawnObstacles();
  }

  buildVisualMesh() {
    // 90x90 segments to accommodate mountains at edges smoothly
    const geo = new THREE.PlaneGeometry(this.size, this.size, 90, 90);
    geo.rotateX(-Math.PI / 2);

    const positions = geo.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      
      const distFromCenter = Math.sqrt(x * x + z * z);
      // Subtle terrain wave structure in inner plain
      let y = Math.sin(x * 0.06) * Math.cos(z * 0.06) * 0.35;

      // Raise mountains at boundaries
      const borderLimit = 80;
      if (distFromCenter > borderLimit) {
        const factor = (distFromCenter - borderLimit) / (this.size / 2 - borderLimit);
        const clampedFactor = Math.max(0, Math.min(1, factor));
        
        // Dynamic mountain hills
        const noise = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 7.5 +
                      Math.sin(x * 0.22) * Math.cos(z * 0.22) * 2.5;

        y += (clampedFactor * clampedFactor * 26) + (clampedFactor * noise);
      }
      positions.setY(i, y);
    }

    geo.computeVertexNormals();

    const gridTex = createGridTexture();
    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,       // Clean white terrain
      roughness: 0.92,
      metalness: 0.05,
      emissiveMap: gridTex,
      emissive: new THREE.Color(0xff007f), // Glow tint color
      emissiveIntensity: 0.35, // Soft grid line glow on white ground
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }

  buildPhysicsGround() {
    // Flat ground physics
    this.body = new CANNON.Body({
      mass: 0,
      material: this.physicsWorld.groundMaterial,
    });
    this.body.addShape(new CANNON.Plane());
    this.body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physicsWorld.addBody(this.body);

    // Spawn invisible wall boundary perimeter colliders
    const wallCount = 20;
    const boundaryRadius = 110;
    
    for (let i = 0; i < wallCount; i++) {
      const angle = (i / wallCount) * Math.PI * 2;
      const wx = Math.cos(angle) * boundaryRadius;
      const wz = Math.sin(angle) * boundaryRadius;

      const wallBody = new CANNON.Body({
        mass: 0,
        material: this.physicsWorld.groundMaterial,
      });
      // 36m wide, 20m high invisible barrier slabs
      wallBody.addShape(new CANNON.Box(new CANNON.Vec3(18, 10, 3)));
      wallBody.position.set(wx, 5, wz);
      wallBody.quaternion.setFromEuler(0, -angle, 0);
      
      this.physicsWorld.addBody(wallBody);
      this.obstacleBodies.push(wallBody);
    }
  }

  buildRoadTrack() {
    // 1. Define spline points forming a beautiful loop (straight drag highway on left/center, winding back on right)
    const trackPoints = [
      new THREE.Vector3(0, 0, -90),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 90),
      new THREE.Vector3(45, 0, 105),
      new THREE.Vector3(95, 0, 60),
      new THREE.Vector3(105, 0, 0),
      new THREE.Vector3(85, 0, -60),
      new THREE.Vector3(45, 0, -105),
    ];

    const curve = new THREE.CatmullRomCurve3(trackPoints, true);
    
    // 2. Generate extruded road mesh
    const roadWidth = 14;
    const roadSegments = 200;
    const points = curve.getSpacedPoints(roadSegments);
    const halfWidth = roadWidth / 2;

    const vertices = [];
    const uvs = [];
    const indices = [];

    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= roadSegments; i++) {
      const currIdx = i % roadSegments;
      const nextIdx = (i + 1) % roadSegments;

      const currPoint = points[currIdx];
      const nextPoint = points[nextIdx];

      const tangent = new THREE.Vector3().subVectors(nextPoint, currPoint).normalize();
      const binormal = new THREE.Vector3().crossVectors(tangent, up).normalize();

      const leftVertex = new THREE.Vector3().copy(currPoint).addScaledVector(binormal, halfWidth);
      const rightVertex = new THREE.Vector3().copy(currPoint).addScaledVector(binormal, -halfWidth);

      // Elevate slightly to avoid z-fighting with the ground grid
      leftVertex.y = 0.025;
      rightVertex.y = 0.025;

      vertices.push(leftVertex.x, leftVertex.y, leftVertex.z);
      vertices.push(rightVertex.x, rightVertex.y, rightVertex.z);

      const u = i / roadSegments;
      uvs.push(0, u * 35);
      uvs.push(1, u * 35);

      if (i < roadSegments) {
        const idx0 = i * 2;
        const idx1 = i * 2 + 1;
        const idx2 = (i + 1) * 2;
        const idx3 = (i + 1) * 2 + 1;

        indices.push(idx0, idx2, idx1);
        indices.push(idx1, idx2, idx3);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    // 3. Create high-quality canvas texture for road
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    const roadGrad = ctx.createLinearGradient(0, 0, 128, 0);
    roadGrad.addColorStop(0, '#09080e');
    roadGrad.addColorStop(0.5, '#13111c');
    roadGrad.addColorStop(1, '#09080e');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, 0, 128, 256);

    // Subtle noise for asphalt texture realism
    for (let y = 0; y < 256; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        if (Math.random() < 0.18) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Glowing neon pink borders on left/right edges
    ctx.fillStyle = '#ff007f';
    ctx.fillRect(0, 0, 6, 256);
    ctx.fillRect(122, 0, 6, 256);

    // Glowing neon cyan dashed lines in center
    ctx.fillStyle = '#00f3ff';
    for (let y = 10; y < 256; y += 40) {
      ctx.fillRect(62, y, 4, 20);
    }

    const roadTexture = new THREE.CanvasTexture(canvas);
    roadTexture.wrapS = THREE.RepeatWrapping;
    roadTexture.wrapT = THREE.RepeatWrapping;

    this.roadMaterial = new THREE.MeshStandardMaterial({
      map: roadTexture,
      roughness: 0.35,
      metalness: 0.6,
      emissiveMap: roadTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.8,
    });

    this.roadMesh = new THREE.Mesh(geometry, this.roadMaterial);
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    this.roadPoints = points;
    this.roadCurve = curve;
  }

  isTooCloseToRoad(x, z, minDistance = 14) {
    if (!this.roadPoints) return false;
    for (let i = 0; i < this.roadPoints.length; i++) {
      const dx = x - this.roadPoints[i].x;
      const dz = z - this.roadPoints[i].z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDistance * minDistance) {
        return true;
      }
    }
    return false;
  }

  spawnObstacles() {
    // Cyber Tree components
    const trunkGeo = new THREE.CylinderGeometry(0.15, 0.25, 2.2, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x07020e, roughness: 0.95 });
    
    this.treeCanopyMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      roughness: 0.2,
      metalness: 0.1,
      wireframe: true,
    });

    // Cyber Obelisk tower components
    const obeliskGeo = new THREE.CylinderGeometry(0.18, 0.65, 4.5, 4);
    const obeliskMat = new THREE.MeshStandardMaterial({ color: 0x080312, roughness: 0.2, metalness: 0.85 });

    // Collectible Floating Crystals
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
    
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      roughness: 0.1,
      metalness: 0.9,
      emissive: 0xff007f,
      emissiveIntensity: 1.5,
    });

    const spawnRadius = 95;
    const treeCount = 20;
    const obeliskCount = 15;
    const crystalCount = 30;

    // Spawn crystals (non-colliding, directly along the road curve!)
    if (this.roadCurve) {
      for (let i = 0; i < crystalCount; i++) {
        // Distribute evenly along the loop
        const t = i / crystalCount;
        const pos = this.roadCurve.getPointAt(t);

        const mesh = new THREE.Mesh(crystalGeo, this.crystalMat.clone());
        mesh.position.set(pos.x, 0.8, pos.z);
        mesh.castShadow = true;
        this.scene.add(mesh);

        this.crystals.push({
          mesh,
          collected: false,
        });
      }
    }

    // Spawn Cyber Trees (keeping clear of road)
    let treesSpawned = 0;
    while (treesSpawned < treeCount) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 20 + Math.random() * spawnRadius;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Don't block starting area
      if (Math.abs(x) < 10 && Math.abs(z - (-80)) < 15) continue;
      if (this.isTooCloseToRoad(x, z, 14)) continue;

      this.createTree(x, 0, z, trunkGeo, trunkMat, this.treeCanopyMat);
      treesSpawned++;
    }

    // Spawn Cyber Obelisks (keeping clear of road)
    let obelisksSpawned = 0;
    while (obelisksSpawned < obeliskCount) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 20 + Math.random() * spawnRadius;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Don't block starting area
      if (Math.abs(x) < 10 && Math.abs(z - (-80)) < 15) continue;
      if (this.isTooCloseToRoad(x, z, 14)) continue;

      this.createObelisk(x, 0, z, obeliskGeo, obeliskMat);
      obelisksSpawned++;
    }
  }

  createTree(x, y, z, trunkGeo, trunkMat, canopyMat) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    group.add(trunk);

    const canopyGeo = new THREE.ConeGeometry(1.3, 2.8, 4, 1);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.y = 3.0;
    canopy.castShadow = true;
    group.add(canopy);

    this.scene.add(group);
    this.obstacles.push(group);

    // Tree collision body (cylinder trunk size)
    const trunkBody = new CANNON.Body({
      mass: 0,
      material: this.physicsWorld.groundMaterial,
    });
    trunkBody.addShape(new CANNON.Cylinder(0.15, 0.25, 2.2, 5));
    trunkBody.position.set(x, y + 1.1, z);
    this.physicsWorld.addBody(trunkBody);
    this.obstacleBodies.push(trunkBody);
  }

  createObelisk(x, y, z, obeliskGeo, obeliskMat) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const tower = new THREE.Mesh(obeliskGeo, obeliskMat);
    tower.position.y = 2.25;
    tower.castShadow = true;
    group.add(tower);

    // Glowing obelisk bands
    const ringGeo = new THREE.TorusGeometry(0.38, 0.05, 8, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f3ff, // Cyan glow details
    });
    
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.position.y = 1.5;
    ring1.rotation.x = Math.PI / 2;
    group.add(ring1);

    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.position.y = 3.2;
    ring2.rotation.x = Math.PI / 2;
    group.add(ring2);

    this.scene.add(group);
    this.obstacles.push(group);

    // Obelisk collision body
    const obeliskBody = new CANNON.Body({
      mass: 0,
      material: this.physicsWorld.groundMaterial,
    });
    obeliskBody.addShape(new CANNON.Box(new CANNON.Vec3(0.5, 2.25, 0.5)));
    obeliskBody.position.set(x, y + 2.25, z);
    
    this.physicsWorld.addBody(obeliskBody);
    this.obstacleBodies.push(obeliskBody);
  }

  // Dynamically change grid and foliage colors to match chosen color
  setThemeColor(color) {
    let hex = 0xff007f;
    if (color === 'cyan') hex = 0x00f3ff;
    if (color === 'yellow') hex = 0xffea00;

    // 1. Update terrain grid lines color
    this.material.emissive.setHex(hex);

    // 2. Update tree canopy wireframes
    this.treeCanopyMat.color.setHex(hex);

    // 3. Update crystal colors
    this.crystalMat.color.setHex(hex);
    this.crystalMat.emissive.setHex(hex);
    
    this.crystals.forEach(c => {
      c.mesh.material.color.setHex(hex);
      c.mesh.material.emissive.setHex(hex);
    });

    // 4. Update road neon line emissions
    if (this.roadMaterial) {
      this.roadMaterial.emissive.setHex(hex);
    }
  }
}
