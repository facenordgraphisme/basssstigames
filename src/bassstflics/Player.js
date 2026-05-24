import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Module-level shared Raycasters to prevent GC pressure and performance lag
const sharedGroundRaycaster = new THREE.Raycaster();
const sharedObstacleRaycaster = new THREE.Raycaster();

export class Player {
  constructor(scene, camera, preloadedModel, preloadedAnims, playerIndex = 1, charId = null, charDetails = null) {
    this.scene = scene;
    this.camera = camera;
    this.model = preloadedModel;
    this.playerIndex = playerIndex;
    this.charId = charId;
    this.charDetails = charDetails || { force: 50, vitesse: 50, style: 50, dance: "Inconnue", shotType: "normal" };
    
    this.mixer = null;
    this.animations = {};
    this.currentAction = null;
    this.isAttacking = false;
    this.hp = 100;
    this.isDead = false;
    
    this.feverModeActive = false;
    this.moveSpeed = 7 + (this.charDetails.vitesse / 100) * 6; // range 7.0 to 13.0 based on speed stat
    this.direction = new THREE.Vector3();
    
    this.ammo = 5;
    this.maxAmmo = 5;
    this.lastRechargeTime = 0;
    
    this.keys = { w: false, a: false, s: false, d: false };
    this.prevGamepadButtons = { kick: false, shoot: false, ultimate: false };
    
    // Active Arcade Buff states
    this.speedTimer = 0;
    this.bassBoostTimer = 0;
    this.hasShield = false;
    this.shieldMesh = null;
    
    // Ultimate Dance-Off state
    this.ultimateCharge = 0;
    this.isInvincible = false;
    this.isDancing = false;
    this.ultimateTimer = 0;
    this.ultimateDuration = 4.0;
    
    // Stagger ground raycasting checks across frames (0 to 2 offset)
    this.frameCounter = Math.floor(Math.random() * 3);
    
    this.hitFlashTimer = 0.0;
    this.meshes = [];

    this.init(preloadedAnims);
  }

  init(preloadedAnims) {
    if (!this.model) return;
    
    // Clone the model so each player has a unique, independent 3D mesh and skeleton instance
    this.model = SkeletonUtils.clone(this.model);
    
    // Spawn offset based on player index to prevent overlap
    const spawnX = this.playerIndex === 1 ? -3 : 3;
    this.model.position.set(spawnX, 1.2, 15);
    this.scene.add(this.model);
    
    this.mixer = new THREE.AnimationMixer(this.model);
    
    this.model.traverse((child) => {
      if (child.isMesh && child.material) {
        // Clone the material to make it unique per player instance
        if (Array.isArray(child.material)) {
          child.material = child.material.map(mat => mat.clone());
        } else {
          child.material = child.material.clone();
        }
        
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(mat => {
          if (mat.emissive) {
            this.meshes.push({
              material: mat,
              originalEmissive: mat.emissive.clone(),
              originalIntensity: mat.emissiveIntensity
            });
          }
        });
      }
    });
    
    if (preloadedAnims) {
      for (const [name, clip] of Object.entries(preloadedAnims)) {
        if (!clip) continue;
        
        // Clone and clean up animation tracks
        const animClip = clip.clone();
        animClip.tracks.forEach(track => {
          track.name = track.name.replace(/[a-zA-Z0-9]+:/g, '');
        });
        
        const action = this.mixer.clipAction(animClip);
        if (name === 'attack' || name === 'die' || name === 'hurt' || name === 'shoot') {
          action.setLoop(THREE.LoopOnce);
          action.clampWhenFinished = true;
          if (name === 'attack') action.setEffectiveTimeScale(2.5);
          if (name === 'shoot') action.setEffectiveTimeScale(2.5);
        }
        
        this.animations[name] = action;
      }
      
      // Play initial animation
      if (this.animations['idle']) {
        this.currentAction = this.animations['idle'];
        this.currentAction.play();
      } else if (this.animations['run']) {
        this.currentAction = this.animations['run'];
        this.currentAction.play();
      }
    }

    this.mixer.addEventListener('finished', (e) => {
      if (e.action === this.animations['attack'] || e.action === this.animations['shoot']) {
        if (e.action === this.animations['attack']) this.isAttacking = false;
        // Return to idle or run
        this.currentAction.fadeOut(0.1);
        const nextAction = (this.keys.w || this.keys.a || this.keys.s || this.keys.d) ? this.animations['run'] : this.animations['idle'];
        if (nextAction) {
          nextAction.reset().fadeIn(0.1).play();
          this.currentAction = nextAction;
        }
      } else if (e.action === this.animations['hurt']) {
        if (!this.isDead) {
          this.currentAction.fadeOut(0.2);
          const nextAction = this.animations['idle'];
          if (nextAction) {
            nextAction.reset().fadeIn(0.2).play();
            this.currentAction = nextAction;
          }
        }
      }
    });

    // Listeners with stored references for proper cleanup
    this.keydownHandler = (e) => this.onKeyDown(e);
    this.keyupHandler = (e) => this.onKeyUp(e);
    window.addEventListener('keydown', this.keydownHandler);
    window.addEventListener('keyup', this.keyupHandler);
  }

  onKeyDown(e) {
    if (this.isDead || this.isDancing) return;

    if (this.playerIndex === 1) {
      // Player 1 Ultimate: Layout-independent code check (E or Q)
      if (e.code === 'KeyE' || e.code === 'KeyQ') {
        if (this.ultimateCharge >= 100) {
          this.triggerUltimate();
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'w': case 'z': this.keys.w = true; break;
        case 'a': case 'q': this.keys.a = true; break;
        case 's': this.keys.s = true; break;
        case 'd': this.keys.d = true; break;
        case ' ': 
          if (!this.isAttacking) this.attack();
          break;
        case 'f':
          this.shoot();
          break;
      }
    } else {
      // Player 2 Ultimate: Keycode checks for Enter or physical KeyP
      if (e.key === 'Enter' || e.code === 'KeyP') {
        if (this.ultimateCharge >= 100) {
          this.triggerUltimate();
        }
        return;
      }

      switch (e.key) {
        case 'ArrowUp': this.keys.w = true; break;
        case 'ArrowLeft': this.keys.a = true; break;
        case 'ArrowDown': this.keys.s = true; break;
        case 'ArrowRight': this.keys.d = true; break;
        case 'Shift': // Right Shift/Left Shift
        case 'k': case 'K':
          if (!this.isAttacking) this.attack();
          break;
        case 'Control': // Right Ctrl/Left Ctrl
        case 'l': case 'L':
          this.shoot();
          break;
      }
    }
  }

  onKeyUp(e) {
    if (this.isDead || this.isDancing) {
      // Clean keys to prevent sliding when dance ends
      this.keys.w = false;
      this.keys.a = false;
      this.keys.s = false;
      this.keys.d = false;
      return;
    }

    if (this.playerIndex === 1) {
      switch (e.key.toLowerCase()) {
        case 'w': case 'z': this.keys.w = false; break;
        case 'a': case 'q': this.keys.a = false; break;
        case 's': this.keys.s = false; break;
        case 'd': this.keys.d = false; break;
      }
    } else {
      switch (e.key) {
        case 'ArrowUp': this.keys.w = false; break;
        case 'ArrowLeft': this.keys.a = false; break;
        case 'ArrowDown': this.keys.s = false; break;
        case 'ArrowRight': this.keys.d = false; break;
      }
    }
  }

  attack() {
    if (!this.animations['attack'] || this.isAttacking) return;
    this.isAttacking = true;
    
    if (this.currentAction) {
      this.currentAction.fadeOut(0.05);
    }
    this.animations['attack'].reset().fadeIn(0.05).play();
    this.currentAction = this.animations['attack'];
    
    // Notify main game loop with a small delay to match the "impact" frame
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('player-attack', { detail: { player: this } }));
    }, 150);
  }

  enableShield() {
    if (this.hasShield || !this.model) return;
    this.hasShield = true;
    
    // Create neon green transparent torus shield centered around player
    const geo = new THREE.TorusGeometry(1.2, 0.08, 8, 32);
    const mat = new THREE.MeshBasicMaterial({ 
      color: 0x00ff66, 
      transparent: true, 
      opacity: 0.5 
    });
    this.shieldMesh = new THREE.Mesh(geo, mat);
    this.shieldMesh.rotation.x = Math.PI / 2;
    this.shieldMesh.position.y = -0.5; // Near feet/ground
    this.model.add(this.shieldMesh);
    
    window.dispatchEvent(new CustomEvent('arcade-float-text', { 
      detail: { text: "SHIELD ON !", color: "glow-green", position: this.model.position.clone(), player: this } 
    }));
  }

  takeDamage(amount) {
    if (this.isDead || this.isInvincible) return;
    
    if (this.hasShield) {
      this.hasShield = false;
      if (this.shieldMesh) {
        this.model.remove(this.shieldMesh);
        this.shieldMesh.geometry.dispose();
        this.shieldMesh.material.dispose();
        this.shieldMesh = null;
      }
      window.dispatchEvent(new CustomEvent('arcade-float-text', { 
        detail: { text: "SHIELD BROKEN !", color: "glow-pink", position: this.model.position.clone(), player: this } 
      }));
      return; // Damage successfully absorbed!
    }
    
    this.hp -= amount;
    window.dispatchEvent(new CustomEvent('player-damaged'));
    
    // Trigger player red flash
    this.hitFlashTimer = 0.15;
    this.meshes.forEach(item => {
      if (item.material && item.material.emissive) {
        item.material.emissive.setHex(0xff0000);
        item.material.emissiveIntensity = 4.0;
      }
    });
    
    if (this.hp <= 0) {
      this.hp = 0;
      this.isDead = true;
      if (this.animations['die']) {
        if (this.currentAction) this.currentAction.fadeOut(0.2);
        this.animations['die'].reset().fadeIn(0.2).play();
        this.currentAction = this.animations['die'];
      }
    } else {
      if (this.animations['hurt']) {
        this.isAttacking = false; // interrupt current attack!
        if (this.currentAction) this.currentAction.fadeOut(0.1);
        this.animations['hurt'].reset().fadeIn(0.1).play();
        this.currentAction = this.animations['hurt'];
      }
    }
    // Update UI later
  }

  update(delta, mapBounds = null, map = null, enemies = [], gameMode = 'solo', walkableMeshes = null) {
    if (!this.model || !this.mixer) return;

    this.mixer.update(delta);
    
    // Update player hit flash timer
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= delta;
      if (this.hitFlashTimer <= 0) {
        this.meshes.forEach(item => {
          if (item.material && item.material.emissive) {
            item.material.emissive.copy(item.originalEmissive);
            item.material.emissiveIntensity = item.originalIntensity;
          }
        });
      }
    }

    // Update active timers
    if (this.speedTimer > 0) {
      this.speedTimer -= delta;
      if (this.speedTimer <= 0) {
        window.dispatchEvent(new CustomEvent('arcade-float-text', { 
          detail: { text: "SPEED OVER", color: "glow-yellow", position: this.model.position.clone(), player: this } 
        }));
      }
    }
    if (this.bassBoostTimer > 0) {
      this.bassBoostTimer -= delta;
      if (this.bassBoostTimer <= 0) {
        window.dispatchEvent(new CustomEvent('arcade-float-text', { 
          detail: { text: "BASS OVER", color: "glow-cyan", position: this.model.position.clone(), player: this } 
        }));
      }
    }
    if (this.hasShield && this.shieldMesh) {
      this.shieldMesh.rotation.z += 3.0 * delta; // Spin neon shield
    }

    // Update ultimate timer if dancing
    if (this.isDancing) {
      this.ultimateTimer -= delta;
      
      // Perform style rotation in place during signature dance
      this.model.rotation.y += 2.0 * delta;
      
      if (this.ultimateTimer <= 0) {
        this.isDancing = false;
        this.isInvincible = false;
        if (this.currentAction) this.currentAction.fadeOut(0.2);
        const nextAction = this.animations['idle'];
        if (nextAction) {
          nextAction.reset().fadeIn(0.2).play();
          this.currentAction = nextAction;
        }
      }
    }

    let isMoving = false;
    this.direction.set(0, 0, 0);

    if (!this.isDancing) {
      // Poll and process gamepad actions (Kick, Shoot, Ultimate) with edge-triggering
      const gp = this.getGamepad(gameMode);
      if (gp && !this.isDead) {
        const isPressed = (idx) => gp.buttons[idx] ? (typeof gp.buttons[idx] === 'object' ? gp.buttons[idx].pressed : gp.buttons[idx] === 1.0) : false;
        
        const kickPressed = isPressed(0); // A
        const shootPressed = isPressed(2) || isPressed(7); // X or RT
        const ultimatePressed = isPressed(3) || isPressed(9); // Y or Start
        
        // Edge detection
        if (kickPressed && !this.prevGamepadButtons.kick) {
          if (!this.isAttacking) this.attack();
        }
        
        if (shootPressed && !this.prevGamepadButtons.shoot) {
          this.shoot();
        }
        
        if (ultimatePressed && !this.prevGamepadButtons.ultimate) {
          if (this.ultimateCharge >= 100) {
            this.triggerUltimate();
          }
        }
        
        this.prevGamepadButtons.kick = kickPressed;
        this.prevGamepadButtons.shoot = shootPressed;
        this.prevGamepadButtons.ultimate = ultimatePressed;
      } else {
        this.prevGamepadButtons.kick = false;
        this.prevGamepadButtons.shoot = false;
        this.prevGamepadButtons.ultimate = false;
      }

      // ZQSD / WASD support
      if (this.keys.w) this.direction.z -= 1;
      if (this.keys.s) this.direction.z += 1;
      if (this.keys.a) this.direction.x -= 1;
      if (this.keys.d) this.direction.x += 1;

      // Gamepad analog movement support
      if (gp && !this.isDead) {
        const deadzone = 0.15;
        let axisX = gp.axes[0];
        let axisY = gp.axes[1];
        
        if (Math.abs(axisX) < deadzone) axisX = 0;
        if (Math.abs(axisY) < deadzone) axisY = 0;
        
        if (axisX !== 0 || axisY !== 0) {
          this.direction.x += axisX;
          this.direction.z += axisY;
        }
      }

      if (this.direction.lengthSq() > 0) {
        this.direction.normalize();
        isMoving = true;
        
        // Reduce speed slightly while attacking for better feel
        let baseSpeed = this.speedTimer > 0 ? this.moveSpeed * 1.5 : this.moveSpeed;
        if (this.feverModeActive) {
          baseSpeed *= 1.25; // 25% speed boost during Fever Rave!
        }
        const actualSpeed = this.isAttacking ? baseSpeed * 0.8 : baseSpeed;

        // --- COLLISION LOGIC (Raycaster) ---
        let nextX = this.model.position.x + this.direction.x * actualSpeed * delta;
        let nextZ = this.model.position.z + this.direction.z * actualSpeed * delta;
        const currentY = this.model.position.y;
        
        let canMoveX = true;
        let canMoveZ = true;
        
        // 1. Check map boundaries
        if (mapBounds) {
          if (nextX < mapBounds.min.x || nextX > mapBounds.max.x) canMoveX = false;
          if (nextZ < mapBounds.min.z || nextZ > mapBounds.max.z) canMoveZ = false;
        }
        
        // 2. Check obstacles with Raycaster
        if (map) {
          const collisionDistance = 1.0;
          const playerRadius = 0.7; // Spacing for parallel raycasts representing player width
          const offsets = [0, -playerRadius, playerRadius];
          
          if (canMoveX && this.direction.x !== 0) {
            const dirX = new THREE.Vector3(Math.sign(this.direction.x), 0, 0);
            let collisionX = false;
            
            for (let k = 0; k < offsets.length; k++) {
              const rayOrigin = new THREE.Vector3(this.model.position.x, currentY + 1.0, this.model.position.z + offsets[k]);
              sharedObstacleRaycaster.set(rayOrigin, dirX);
              const intersects = Array.isArray(map) ?
                sharedObstacleRaycaster.intersectObjects(map, false) :
                sharedObstacleRaycaster.intersectObject(map, true);
              if (intersects.length > 0 && intersects[0].distance < collisionDistance) {
                collisionX = true;
                break;
              }
            }
            if (collisionX) canMoveX = false;
          }
          
          if (canMoveZ && this.direction.z !== 0) {
            const dirZ = new THREE.Vector3(0, 0, Math.sign(this.direction.z));
            let collisionZ = false;
            
            for (let k = 0; k < offsets.length; k++) {
              const rayOrigin = new THREE.Vector3(this.model.position.x + offsets[k], currentY + 1.0, this.model.position.z);
              sharedObstacleRaycaster.set(rayOrigin, dirZ);
              const intersects = Array.isArray(map) ?
                sharedObstacleRaycaster.intersectObjects(map, false) :
                sharedObstacleRaycaster.intersectObject(map, true);
              if (intersects.length > 0 && intersects[0].distance < collisionDistance) {
                collisionZ = true;
                break;
              }
            }
            if (collisionZ) canMoveZ = false;
          }
        }

        // 3. Check Enemy collisions (Simple distance check)
        const enemyCollisionRadius = 1.5;
        if (enemies && enemies.length > 0) {
          enemies.forEach(enemy => {
            if (!enemy.isDead && enemy.model) {
              // Check X movement
              if (canMoveX) {
                const nextXPos = new THREE.Vector3(nextX, currentY, this.model.position.z);
                if (nextXPos.distanceTo(enemy.model.position) < enemyCollisionRadius) {
                  canMoveX = false;
                }
              }
              // Check Z movement
              if (canMoveZ) {
                const nextZPos = new THREE.Vector3(this.model.position.x, currentY, nextZ);
                if (nextZPos.distanceTo(enemy.model.position) < enemyCollisionRadius) {
                  canMoveZ = false;
                }
              }
            }
          });
        }
        
        // Apply movement if possible
        if (canMoveX) this.model.position.x = nextX;
        if (canMoveZ) this.model.position.z = nextZ;
        
        // Rotate model towards direction (even if blocked)
        const angle = Math.atan2(this.direction.x, this.direction.z);
        
        // Smooth rotation
        const currentRot = this.model.rotation.y;
        this.model.rotation.y += (angle - currentRot) * 10 * delta; 
      }
    }

    // Animation transition
    if (!this.isDancing) {
      if (this.isAttacking) {
          // Keep playing attack
      } else if (isMoving && this.animations['run'] && this.currentAction !== this.animations['run']) {
        this.currentAction.fadeOut(0.2);
        this.animations['run'].reset().fadeIn(0.2).play();
        this.currentAction = this.animations['run'];
      } else if (!isMoving && this.animations['idle'] && this.currentAction !== this.animations['idle']) {
        this.currentAction.fadeOut(0.2);
        this.animations['idle'].reset().fadeIn(0.2).play();
        this.currentAction = this.animations['idle'];
      }
    }

    // --- AMMO RECHARGE ---
    if (this.ammo < this.maxAmmo) {
      this.lastRechargeTime += delta;
      if (this.lastRechargeTime >= 5) { // 5 seconds per bullet
        this.ammo++;
        this.lastRechargeTime = 0;
        window.dispatchEvent(new CustomEvent('ammo-updated', { detail: { ammo: this.ammo, max: this.maxAmmo, player: this } }));
      }
    }

    // --- GROUND CLAMPING (Throttled every 3 frames) ---
    this.frameCounter++;
    if (this.frameCounter % 3 === 0) {
      const targetMapForGround = walkableMeshes || map;
      if (targetMapForGround) {
        // Cast from above the player downwards
        const groundOrigin = new THREE.Vector3(this.model.position.x, 20, this.model.position.z);
        sharedGroundRaycaster.set(groundOrigin, new THREE.Vector3(0, -1, 0));
        const groundIntersects = Array.isArray(targetMapForGround) ? 
          sharedGroundRaycaster.intersectObjects(targetMapForGround, false) : 
          sharedGroundRaycaster.intersectObject(targetMapForGround, true);
        if (groundIntersects.length > 0) {
          // Find the ground intersection (must be below Y = 1.5 to prevent snapping onto tents/booths)
          const groundIntersect = groundIntersects.find(hit => hit.point.y < 1.5);
          if (groundIntersect) {
            // The character model seems to have an offset of ~1.2 units from its origin to feet or just a base height.
            // We adjust the Y to the ground point + this offset.
            this.model.position.y = groundIntersect.point.y + 1.2; 
          }
        }
      }
    }

    // Camera update is now centralized in main.js to support multiplayer and dual-player midpoint tracking
  }

  shoot() {
    if (this.ammo <= 0 || this.isDancing) return; // Block shooting during dance
    this.ammo--;
    
    if (this.animations['shoot'] && !this.isAttacking) {
      if (this.currentAction) this.currentAction.fadeOut(0.05);
      this.animations['shoot'].reset().fadeIn(0.05).play();
      this.currentAction = this.animations['shoot'];
    }
    
    const isBoosted = this.bassBoostTimer > 0;
    
    // Shoot event for main logic to handle projectile spawning
    window.dispatchEvent(new CustomEvent('player-shoot', { 
      detail: { 
        position: this.model.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 
        direction: new THREE.Vector3(0, 0, 1).applyQuaternion(this.model.quaternion).normalize(),
        isBoosted: isBoosted,
        player: this
      } 
    }));
    
    window.dispatchEvent(new CustomEvent('ammo-updated', { detail: { ammo: this.ammo, max: this.maxAmmo, player: this } }));
  }

  triggerUltimate() {
    this.ultimateCharge = 0;
    this.isInvincible = true;
    this.isDancing = true;
    this.ultimateTimer = this.ultimateDuration;

    if (this.currentAction) {
      this.currentAction.fadeOut(0.1);
    }

    if (this.animations['dance']) {
      // For tutur, double combat animation speed to make it look hyper-frenzied!
      if (this.animations['dance'].getClip().name.toLowerCase().includes('kick')) {
        this.animations['dance'].setEffectiveTimeScale(2.2);
      } else {
        this.animations['dance'].setEffectiveTimeScale(1.0);
      }
      this.animations['dance'].reset().fadeIn(0.1).play();
      this.currentAction = this.animations['dance'];
    }

    // Force refill ammo as a deluxe bonus!
    this.ammo = this.maxAmmo;
    window.dispatchEvent(new CustomEvent('ammo-updated', { detail: { ammo: this.ammo, max: this.maxAmmo, player: this } }));

    // Dispatch ultimate event for visual stroboscopes and stuns in main.js
    window.dispatchEvent(new CustomEvent('player-ultimate', {
      detail: {
        position: this.model.position.clone(),
        player: this
      }
    }));
  }

  cleanup() {
    window.removeEventListener('keydown', this.keydownHandler);
    window.removeEventListener('keyup', this.keyupHandler);
    if (this.shieldMesh) {
      if (this.model) this.model.remove(this.shieldMesh);
      this.shieldMesh.geometry.dispose();
      this.shieldMesh.material.dispose();
    }
  }

  getGamepad(gameMode) {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const gamepads = navigator.getGamepads();
    const activeGamepads = Array.from(gamepads).filter(gp => gp !== null);
    
    if (activeGamepads.length === 0) return null;
    
    if (gameMode === 'coop') {
      if (activeGamepads.length === 1) {
        // Player 1 uses Keyboard, Player 2 uses Gamepad 1 (index 0)
        if (this.playerIndex === 2) {
          return activeGamepads[0];
        }
      } else if (activeGamepads.length >= 2) {
        // Player 1 uses Gamepad 1 (index 0), Player 2 uses Gamepad 2 (index 1)
        if (this.playerIndex === 1) {
          return activeGamepads[0];
        } else if (this.playerIndex === 2) {
          return activeGamepads[1];
        }
      }
    } else {
      // Solo Mode: Player 1 can use Gamepad 1 (index 0)
      if (this.playerIndex === 1) {
        return activeGamepads[0];
      }
    }
    return null;
  }

  updateCamera() {
    this.camera.position.x = this.model.position.x;
    this.camera.position.z = this.model.position.z + 15;
    this.camera.position.y = this.model.position.y + 8;
    this.camera.lookAt(this.model.position);
  }
}
