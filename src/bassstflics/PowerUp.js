import * as THREE from 'three';

// Module-level shared Raycaster to prevent GC pressure
const sharedGroundRaycaster = new THREE.Raycaster();


export class PowerUp {
  constructor(scene, position, type, map = null, walkableMeshes = null) {
    this.scene = scene;
    this.type = type; // 'speed', 'shield', 'bassboost'
    this.isCollected = false;
    this.hoverTime = Math.random() * 100; // Offset for variety
    this.map = map;
    this.walkableMeshes = walkableMeshes;
    
    this.init(position);
  }

  init(position) {
    // Determine color based on power-up type
    let color = 0xffffff;
    if (this.type === 'speed') color = 0xffea00; // Neon Yellow
    else if (this.type === 'shield') color = 0x00ff66; // Neon Green
    else if (this.type === 'bassboost') color = 0xff00ff; // Neon Magenta

    // Create 3D geometry (Icosahedron surrounded by a torus ring)
    this.group = new THREE.Group();
    this.group.position.copy(position);
    
    // Power-ups are spawned on the flat ground Y=0, hover 1.3 units above it. Skip raycasting completely!
    this.baseY = 0 + 1.3;
    this.group.position.y = this.baseY;

    const coreGeo = new THREE.IcosahedronGeometry(0.4, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: color, wireframe: false });
    this.core = new THREE.Mesh(coreGeo, coreMat);
    this.group.add(this.core);

    const ringGeo = new THREE.TorusGeometry(0.6, 0.05, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.6 });
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.rotation.x = Math.PI / 2;
    this.group.add(this.ring);

    // Dynamic light point for glorious glow effect
    this.light = new THREE.PointLight(color, 2, 5);
    this.light.position.set(0, 0, 0);
    this.group.add(this.light);

    this.scene.add(this.group);
  }

  update(delta) {
    if (this.isCollected || !this.group) return;

    // Spin core and ring in opposite directions
    this.core.rotation.y += 2.0 * delta;
    this.core.rotation.x += 1.0 * delta;
    this.ring.rotation.z -= 1.5 * delta;

    // Hover up/down gently
    this.hoverTime += delta * 3;
    
    this.group.position.y = this.baseY + Math.sin(this.hoverTime) * 0.25;
  }

  checkCollision(playerPosition) {
    if (this.isCollected || !this.group) return false;

    // Direct 3D distance check (within 1.8 units is collected)
    const dist = this.group.position.distanceTo(playerPosition);
    if (dist < 1.8) {
      this.isCollected = true;
      this.cleanup();
      return true;
    }
    return false;
  }

  cleanup() {
    if (this.group) {
      this.scene.remove(this.group);
      
      // Dispose materials & geometries cleanly
      this.core.geometry.dispose();
      this.core.material.dispose();
      this.ring.geometry.dispose();
      this.ring.material.dispose();
      this.light.dispose();
      this.group = null;
    }
  }
}

