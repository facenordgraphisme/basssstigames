import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Module-level caches and shared Raycaster for high performance
const sharedGroundRaycaster = new THREE.Raycaster();
export const sprinterMaterialCache = new Map(); // Original material -> Cloned sprinter material
export const hitFlashMaterialCache = new Map(); // Original material -> Cloned hit flash material (emissive red)

// Helper to get or create sprinter material
function getSprinterMaterial(originalMaterial) {
  if (!sprinterMaterialCache.has(originalMaterial)) {
    const cloned = originalMaterial.clone();
    if (cloned.emissive) {
      cloned.emissive.setHex(0x00f2ff); // Neon blue emissive for sprinter
      cloned.emissiveIntensity = 2.0;   // Glowing blue sprite beat
    }
    sprinterMaterialCache.set(originalMaterial, cloned);
  }
  return sprinterMaterialCache.get(originalMaterial);
}

// Helper to get or create hit-flash material
function getHitFlashMaterial(originalMaterial) {
  if (!hitFlashMaterialCache.has(originalMaterial)) {
    const cloned = originalMaterial.clone();
    if (cloned.emissive) {
      cloned.emissive.setHex(0xff0000); // Glowing Red Flash
      cloned.emissiveIntensity = 4.0;   // Over-powered bright red flash
    } else if (cloned.color) {
      cloned.color.setHex(0xff0000);
    }
    hitFlashMaterialCache.set(originalMaterial, cloned);
  }
  return hitFlashMaterialCache.get(originalMaterial);
}

export class Enemy {
  constructor(scene, spawnPos, target, preloadedModel, preloadedAnims, type = 'standard') {
    this.scene = scene;
    this.target = target; 
    this.type = type;
    
    if (this.type === 'commissaire') {
      this.hp = 180; // High HP mini-boss
      this.moveSpeed = 4.0; // Slower, heavy zombie walk
      this.attackRange = 2.2; // Slightly shorter because scale is 1.75
      this.damage = 25; // Massive hit
      this.attackCooldown = 2.0; // Slower attack rate
    } else if (this.type === 'gign') {
      this.hp = 250; // Ultra-strong mini-boss (stronger than Commissaire)
      this.moveSpeed = 6.0; // Fast sprint speed
      this.attackRange = 2.2; // Uppercut attack range
      this.damage = 35; // Massive hit
      this.attackCooldown = 1.2; // Fast attack rate
    } else if (this.type === 'sprinter') {
      this.hp = 20; // Agile but fragile sprinter
      this.moveSpeed = 9.0; // Ultra-fast speed
      this.attackRange = 1.8;
      this.damage = 8;
      this.attackCooldown = 1.2;
    } else if (this.type === 'poule') {
      this.hp = 15; // Fragile chicken
      this.moveSpeed = 8.0; // Fast and erratic waddler
      this.attackRange = 1.2; // Short beak range
      this.damage = 4; // Light damage
      this.attackCooldown = 1.0; // Frantic peck rate
    } else {
      this.hp = 50;
      this.moveSpeed = 6.0; // Cops run faster (increased from 4.5 to 6.0)
      this.attackRange = 2;
      this.damage = 10;
      this.attackCooldown = 1.5; 
    }
    
    this.isDead = false;
    this.canAttack = true;
    this.lastAttackTime = 0;
    
    // Randomize horizontal target position slightly so they distribute along the sound system wall
    this.targetOffset = new THREE.Vector3((Math.random() - 0.5) * 20, 0, 8); 

    this.model = null;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.currentState = 'run'; // 'run', 'attack', 'die', 'hurt', 'idle'
    
    this.velocity = new THREE.Vector3();
    this.hitFlashTimer = 0.0;
    this.meshes = []; // Array of { mesh, normalMaterial, flashMaterial }

    // Stagger ground raycasts (0 to 5 frame offsets) to smooth CPU load
    this.raycastFrameOffset = Math.floor(Math.random() * 6);
    this.frameCounter = this.raycastFrameOffset;

    if (preloadedModel) {
      this.model = SkeletonUtils.clone(preloadedModel);
      
      // Fix height to prevent sinking. Avoid using Box3 because Mixamo skeletons often have huge bounds.
      let heightOffset = 1.92;
      if (this.type === 'commissaire') {
        heightOffset = 2.74; // Towering boss
        this.model.scale.set(2.4, 2.4, 2.4);
      } else if (this.type === 'gign') {
        heightOffset = 2.08;
        this.model.scale.set(1.8, 1.8, 1.8);
      } else if (this.type === 'sprinter') {
        heightOffset = 1.75;
        this.model.scale.set(1.5, 1.5, 1.5);
      } else if (this.type === 'poule') {
        heightOffset = 1.15; // Ground level adjusted for larger chickens (scale 1.35)
        this.model.scale.set(1.35, 1.35, 1.35); // Enlarge chickens
      } else {
        this.model.scale.set(1.65, 1.65, 1.65);
      }
      this.model.position.copy(spawnPos);
      this.model.position.y = heightOffset;
      this.lastGroundY = spawnPos.y;
      
      this.scene.add(this.model);
      
      this.model.traverse((child) => {
        if (child.isMesh && child.material) {
          // Clone the material to make it unique per enemy instance
          if (Array.isArray(child.material)) {
            child.material = child.material.map(mat => mat.clone());
          } else {
            child.material = child.material.clone();
          }

          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach(mat => {
            if (this.type === 'sprinter') {
              if (mat.emissive) {
                mat.emissive.setHex(0x00f2ff); // Neon blue emissive for sprinter
                mat.emissiveIntensity = 2.0;   // Glowing blue sprite beat
              }
            }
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
      
      this.mixer = new THREE.AnimationMixer(this.model);
      
      if (preloadedAnims) {
        // Prepare all actions
        for (const [name, animClip] of Object.entries(preloadedAnims)) {
          if (!animClip) continue;
          const clip = animClip.clone();
          clip.tracks.forEach(track => {
            track.name = track.name.replace(/[a-zA-Z0-9]+:/g, '');
          });
          const action = this.mixer.clipAction(clip);
          if (name.includes('die') || name === 'hurt') {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
          }
          this.actions[name] = action;
        }
        
        // Start running
        if (this.actions['run']) {
          this.currentAction = this.actions['run'];
          this.currentAction.play();
        }
      }
    }
  }

  playAnimation(name, crossfadeTime = 0.2) {
    if (!this.actions[name] || this.currentAction === this.actions[name]) return;
    
    const newAction = this.actions[name];
    newAction.reset();
    newAction.play();
    
    if (this.currentAction) {
      newAction.crossFadeFrom(this.currentAction, crossfadeTime, true);
    }
    this.currentAction = newAction;
  }

  takeDamage(amount, sourcePos) {
    if (this.isDead) return;
    
    // Knockback
    if (sourcePos) {
      const kbDir = new THREE.Vector3().subVectors(this.model.position, sourcePos).normalize();
      kbDir.y = 0; // horizontal only for velocity base
      this.velocity.copy(kbDir).multiplyScalar(20); // strong knockback
    } else {
      this.velocity.set(0, 0, 20).applyQuaternion(this.model.quaternion); // backward
    }
    
    // Hit flash using emissive parameters (no shader recompiles!)
    this.meshes.forEach(item => {
      if (item.material && item.material.emissive) {
        item.material.emissive.setHex(0xff0000);
        item.material.emissiveIntensity = 4.0;
      }
    });
    this.hitFlashTimer = 0.1; // Flash for 100ms
    
    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    } else {
      if (this.type === 'poule') {
        this.currentState = 'hurt';
        setTimeout(() => {
          if (!this.isDead) {
            this.currentState = 'run';
          }
        }, 300); // 300ms recovery for chickens
      } else if (this.actions['hurt']) {
        this.playAnimation('hurt', 0.05);
        this.currentState = 'hurt';
        setTimeout(() => {
          if (!this.isDead) {
            this.currentState = 'run';
            this.playAnimation('run', 0.2);
          }
        }, 500);
      }
    }
  }

  die() {
    this.isDead = true;
    this.currentState = 'die';
    
    if (this.type === 'poule') {
      // Chickens shrink and disappear quickly
      setTimeout(() => {
        if (this.model && this.scene) {
          this.scene.remove(this.model);
        }
      }, 1500);
      return;
    }
    
    // Pick death animation based on type
    let animName = 'die';
    if (this.type !== 'commissaire' && this.type !== 'gign') {
      const dieAnims = ['die_ko', 'die_sweep'];
      animName = dieAnims[Math.floor(Math.random() * dieAnims.length)];
    }
    
    if (this.actions[animName]) {
      this.actions[animName].setEffectiveTimeScale(2.5); // Fast but natural speed
      const startTime = (this.type === 'commissaire' || this.type === 'gign') ? 0.0 : 0.8; // Mini-boss dying animations start at 0
      
      // Override standard playAnimation to skip the staggering initial frames
      if (this.currentAction && this.currentAction !== this.actions[animName]) {
         this.actions[animName].reset();
         this.actions[animName].play();
         this.actions[animName].time = startTime;
         this.currentAction.crossFadeTo(this.actions[animName], 0.05, true);
         this.currentAction = this.actions[animName];
      } else {
         this.playAnimation(animName, 0.05);
         this.actions[animName].time = startTime;
      }
    }
    
    // Remove from scene after a short delay, keeping stage clean
    setTimeout(() => {
      if (this.model && this.scene) {
        this.scene.remove(this.model);
      }
    }, 3500); // Leave body for 3.5 seconds
  }

  update(delta, player, soundSystemPos, map = null, player2 = null, walkableMeshes = null, mapBounds = null) {
    if (this.isDead) {
      if (this.type === 'poule') {
        this.deathTimer = (this.deathTimer || 0) + delta;
        this.model.rotation.z += 12 * delta; // Rapid roll rotation
        this.model.rotation.x += 6 * delta;  // Pitch spin
        this.model.rotation.y += 3 * delta;  // Yaw spin
        
        // Apply remaining knockback velocity
        if (this.velocity.lengthSq() > 0.1) {
          this.model.position.addScaledVector(this.velocity, delta);
          this.velocity.lerp(new THREE.Vector3(0, 0, 0), delta * 8);
        }
        
        // Shrink scale to 0.01 over 1 second
        const scaleFactor = Math.max(0.01, 1.0 * (1 - this.deathTimer / 1.0));
        this.model.scale.set(scaleFactor, scaleFactor, scaleFactor);
        return;
      }
      
      this.deathTimer = (this.deathTimer || 0) + delta;
      if (this.deathTimer < 1.5) {
        if (this.mixer) this.mixer.update(delta);
        if (this.velocity.lengthSq() > 0.1) {
          this.model.position.addScaledVector(this.velocity, delta);
          this.velocity.lerp(new THREE.Vector3(0, 0, 0), delta * 8);
        }
      }
      return;
    }

    if (this.mixer) this.mixer.update(delta);
    if (!this.model) return;

    // --- Hit Flash Timer ---
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= delta;
      if (this.hitFlashTimer <= 0) {
        // Restore original emissive settings
        this.meshes.forEach(item => {
          if (item.material && item.material.emissive) {
            item.material.emissive.copy(item.originalEmissive);
            item.material.emissiveIntensity = item.originalIntensity;
          }
        });
      }
    }

    // --- APPLY KNOCKBACK VELOCITY ---
    if (this.velocity.lengthSq() > 0.1) {
      this.model.position.addScaledVector(this.velocity, delta);
      this.velocity.lerp(new THREE.Vector3(0, 0, 0), delta * 8); // heavy friction
    }

    // --- GROUND CLAMPING (Throttled & Staggered every 6 frames) ---
    this.frameCounter++;
    if (this.frameCounter % 6 === 0) {
      if (this.type === 'poule') {
        // Poules always walk on the flat main ground Y = 0! Skip expensive raycasting completely!
        this.model.position.y = 0 + 1.15;
        this.lastGroundY = 0;
      } else {
        const targetMapForGround = walkableMeshes || map;
        if (targetMapForGround) {
          const groundOrigin = new THREE.Vector3(this.model.position.x, 20, this.model.position.z);
          sharedGroundRaycaster.set(groundOrigin, new THREE.Vector3(0, -1, 0));
          const groundIntersects = Array.isArray(targetMapForGround) ? 
            sharedGroundRaycaster.intersectObjects(targetMapForGround, true) : 
            sharedGroundRaycaster.intersectObject(targetMapForGround, true);
          if (groundIntersects.length > 0) {
            // Find the ground intersection (must be below Y = 1.5 to prevent snapping onto tents/booths)
            const groundIntersect = groundIntersects.find(hit => hit.point.y < 1.5);
            if (groundIntersect) {
              // Adjust Y to ground based on size
              let offset = 1.92;
              if (this.type === 'commissaire') offset = 1.77;
              else if (this.type === 'gign') offset = 2.08;
              else if (this.type === 'sprinter') offset = 1.75;
              this.model.position.y = groundIntersect.point.y + offset; 
              this.lastGroundY = groundIntersect.point.y;
            }
          }
        }
      }
    }

    if (this.isDead || this.currentState === 'hurt') return;

    // --- Dynamic groove state during Ultimate Dance-Off (triggered by either player) ---
    const activeDancePlayer = (player && player.isDancing && this.model.position.distanceTo(player.model.position) < 15) ? player :
                             ((player2 && player2.isDancing && this.model.position.distanceTo(player2.model.position) < 15) ? player2 : null);

    if (activeDancePlayer) {
      this.currentState = 'groove';
      this.velocity.set(0, 0, 0); // cancel knockback
      
      const elapsed = Date.now() * 0.01;
      
      if (this.type === 'poule') {
        // High-energy procedural chicken groove
        this.model.position.y += Math.abs(Math.sin(elapsed * 12)) * 0.4;
        this.model.rotation.y = elapsed * 5; // Spin rapidly
        this.model.rotation.z = Math.sin(elapsed * 10) * 0.3; // High roll waddle
      } else {
        const grooveAnim = this.actions['dance'] || this.actions['run'] || this.actions['idle'];
        if (grooveAnim) {
          if (grooveAnim.getEffectiveTimeScale() !== 2.2) {
            grooveAnim.setEffectiveTimeScale(2.2);
          }
          const animName = grooveAnim === this.actions['dance'] ? 'dance' : (grooveAnim === this.actions['run'] ? 'run' : 'idle');
          this.playAnimation(animName);
        }
        
        this.model.rotation.y = Math.sin(elapsed * 2) * 0.5 + activeDancePlayer.model.rotation.y;
        
        const scaleOsc = 1.0 + Math.abs(Math.sin(elapsed * 3)) * 0.15;
        let baseScale = 1.65;
        if (this.type === 'commissaire') baseScale = 1.55;
        else if (this.type === 'gign') baseScale = 1.8;
        else if (this.type === 'sprinter') baseScale = 1.5;
        this.model.scale.set(baseScale * scaleOsc, baseScale * scaleOsc, baseScale * scaleOsc);
      }
      return;
    }

    if (this.currentState === 'groove') {
      let baseScale = 1.65;
      if (this.type === 'commissaire') baseScale = 1.55;
      else if (this.type === 'gign') baseScale = 1.8;
      else if (this.type === 'sprinter') baseScale = 1.5;
      else if (this.type === 'poule') baseScale = 1.35;
      this.model.scale.set(baseScale, baseScale, baseScale);
      
      if (this.actions['dance']) this.actions['dance'].setEffectiveTimeScale(1.0);
      if (this.actions['run']) this.actions['run'].setEffectiveTimeScale(1.0);
      if (this.actions['idle']) this.actions['idle'].setEffectiveTimeScale(1.0);
      
      this.currentState = 'run';
      this.playAnimation('run');
    }

    if (this.currentState === 'attack') {
      if (!this.canAttack) {
        this.lastAttackTime += delta;
        if (this.lastAttackTime >= this.attackCooldown) {
          this.canAttack = true;
          this.lastAttackTime = 0;
        }
      }
      return;
    }

    // Decide target: target the closest living player if within agro range, else target stage
    let currentTargetPos = soundSystemPos.clone().add(this.targetOffset);
    let targetPlayer = null;
    let minDist = 10; // Aggro range

    if (player && player.model && !player.isDead) {
      const dist = this.model.position.distanceTo(player.model.position);
      if (dist < minDist) {
        minDist = dist;
        targetPlayer = player;
      }
    }
    if (player2 && player2.model && !player2.isDead) {
      const dist = this.model.position.distanceTo(player2.model.position);
      if (dist < minDist) {
        minDist = dist;
        targetPlayer = player2;
      }
    }

    if (targetPlayer) {
      currentTargetPos = targetPlayer.model.position;
    }

    const distToTarget = this.model.position.distanceTo(currentTargetPos);
    
    // For the sound system, we use a larger attack range and also stop if we reach the target Z
    const isTargetingStage = !targetPlayer;
    const effectiveRange = isTargetingStage ? 6 : this.attackRange;
    
    let reachedTarget = distToTarget <= effectiveRange;
    if (isTargetingStage && this.model.position.z <= currentTargetPos.z) {
      reachedTarget = true;
    }

    if (!reachedTarget) {
      // Move towards target
      if (this.currentState !== 'run') {
        this.currentState = 'run';
        this.playAnimation('run');
      }
      const dir = new THREE.Vector3().subVectors(currentTargetPos, this.model.position).normalize();
      dir.y = 0; // Don't move vertically
      this.model.position.addScaledVector(dir, this.moveSpeed * delta);
      
      // Look at target
      const lookPos = currentTargetPos.clone();
      lookPos.y = this.model.position.y;
      this.model.lookAt(lookPos);
    } else {
      // Attack
      if (this.canAttack) {
        this.attack(targetPlayer ? targetPlayer : 'soundsystem');
      } else if (this.currentState !== 'attack') {
        this.currentState = 'idle';
        this.playAnimation('idle');
      }
    }
    
    // Manage attack cooldown
    if (!this.canAttack) {
      this.lastAttackTime += delta;
      if (this.lastAttackTime >= this.attackCooldown) {
        this.canAttack = true;
        this.lastAttackTime = 0;
      }
    }

    // --- Procedural Chicken Animations ---
    if (this.type === 'poule') {
      this.animTime = (this.animTime || 0) + delta;
      
      const groundY = this.lastGroundY !== undefined ? this.lastGroundY : 0;
      
      if (this.currentState === 'run') {
        // Bobbing vertical offset: bouncy walk around ground level
        const bobbing = Math.abs(Math.sin(this.animTime * 18)) * 0.35;
        this.model.position.y = groundY + 1.15 + bobbing; // Set directly using scale heightOffset
        
        // Head-bobbing (tangage): pitch oscillation
        this.model.rotation.x = Math.sin(this.animTime * 18) * 0.3; // Set directly!
        
        // Waddle (roulis): roll oscillation
        this.model.rotation.z = Math.sin(this.animTime * 9) * 0.15; // Set directly!
      }
      else if (this.currentState === 'idle') {
        // Gentle breathing bob
        const bobbing = Math.sin(this.animTime * 4) * 0.05;
        this.model.position.y = groundY + 1.15 + bobbing; // Set directly!
        this.model.rotation.x = Math.sin(this.animTime * 2) * 0.1; // Set directly!
        this.model.rotation.z = 0;
      }
      else if (this.currentState === 'attack') {
        this.attackTime = (this.attackTime || 0) + delta;
        const leapDuration = 0.8;
        if (this.attackTime < leapDuration) {
          const progress = this.attackTime / leapDuration;
          
          // Parabolic leap
          const leapHeight = Math.sin(progress * Math.PI) * 1.5; // leap higher!
          this.model.position.y = groundY + 1.15 + leapHeight; // Set directly!
          
          // Downward peck rotation
          this.model.rotation.x = Math.sin(progress * Math.PI) * 1.2; // steeper peck!
          
          // Frantic wing flapping rotation (roll)
          this.model.rotation.z = Math.sin(this.attackTime * 35) * 0.4;
          
          // Forward lunging translation
          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.model.quaternion);
          const lungeDist = Math.sin(progress * Math.PI) * 3.0; // lunges further!
          this.model.position.addScaledVector(forward, lungeDist * delta);
        } else {
          // Recovery: snap back to ground and reset pitch/roll rotation
          this.model.position.y = groundY + 1.15;
          this.model.rotation.x = 0;
          this.model.rotation.z = 0;
        }
      }
    }

    // Contain within map bounds if available to prevent escaping or getting stuck
    if (mapBounds && this.model) {
      const margin = 1.0;
      this.model.position.x = THREE.MathUtils.clamp(this.model.position.x, mapBounds.min.x + margin, mapBounds.max.x - margin);
      this.model.position.z = THREE.MathUtils.clamp(this.model.position.z, mapBounds.min.z + margin, mapBounds.max.z - margin);
    }

    // Prevent enemies from going behind the sound system wall and becoming invisible
    if (this.model && soundSystemPos) {
      const minZ = soundSystemPos.z + 4.0;
      if (this.model.position.z < minZ) {
        this.model.position.z = minZ;
      }
    }
  }

  attack(targetEntity) {
    this.canAttack = false;
    this.currentState = 'attack';
    
    if (targetEntity === 'soundsystem') {
      window.dispatchEvent(new CustomEvent('soundsystem-under-attack'));
    }
    
    if (this.type === 'poule') {
      this.attackTime = 0;
    }
    
    // Pick attack animation based on type
    let animName = 'attack';
    if (this.type !== 'commissaire' && this.type !== 'gign') {
      const attackAnims = ['attack_kick', 'attack_punch'];
      animName = attackAnims[Math.floor(Math.random() * attackAnims.length)];
    }
    
    if (this.actions[animName]) {
      this.actions[animName].setEffectiveTimeScale(0.6); // Slow down animation for impact
    }
    this.playAnimation(animName, 0.1);
    
    // Return to idle/run after attack finishes
    const cooldownTime = this.type === 'poule' ? 800 : 1500;
    setTimeout(() => {
      if (!this.isDead && this.currentState === 'attack') {
        this.currentState = 'idle';
        this.playAnimation('idle', 0.2);
      }
    }, cooldownTime);
    
    // Délai avant d'appliquer les dégâts (ex: le temps de lancer le poing)
    setTimeout(() => {
      if (this.isDead || this.currentState !== 'attack') return; // Annuler si le flic est tué ou interrompu
      
      if (targetEntity === 'soundsystem') {
        window.dispatchEvent(new CustomEvent('damage-soundsystem', { detail: this.damage }));
      } else if (targetEntity && targetEntity.takeDamage) {
        // Vérifier si la cible est toujours à portée
        if (this.model && targetEntity.model && this.model.position.distanceTo(targetEntity.model.position) <= this.attackRange + 1.5) {
          targetEntity.takeDamage(this.damage);
          window.dispatchEvent(new CustomEvent('update-player-hp'));
        }
      }
    }, 500); // 500ms de "wind-up" (préparation du coup)
  }
}

// Prewarm function to populate material caches before game startup
export function prewarmEnemyMaterials(preloadedModel, type = 'standard') {
  if (!preloadedModel) return;
  preloadedModel.traverse((child) => {
    if (child.isMesh && child.material) {
      let normalMat = child.material;
      if (type === 'sprinter') {
        normalMat = getSprinterMaterial(child.material);
      }
      getHitFlashMaterial(normalMat);
    }
  });
}
