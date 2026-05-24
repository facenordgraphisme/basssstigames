import * as THREE from 'three'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

export class Player {
  constructor(scene, characterData) {
    this.scene = scene
    this.laneWidth = 2.5
    this.currentLane = 0

    // Bounding Box for collision
    this.box = new THREE.Box3()

    this.setCharacter(characterData)
    this.bindControls()

    this.isFever = false
    this.velocityY = 0
    this.jumpsLeft = 2       // Double-jump
    this.isSliding = false
    this.slideTimer = 0
    this.reset()
  }

  setCharacter(characterData) {
    if (this.mesh) {
      this.scene.remove(this.mesh)
    }

    this.mesh = SkeletonUtils.clone(characterData.model)
    this.animations = characterData.animations

    this.scene.add(this.mesh)
    this.mesh.position.set(0, -0.6, 2.5)
    this.mesh.rotation.set(0, Math.PI, 0)

    this.mixer = new THREE.AnimationMixer(this.mesh)

    this.actions = {}
    if (this.animations.idle) this.actions.idle = this.mixer.clipAction(this.animations.idle)
    if (this.animations.run)  this.actions.run  = this.mixer.clipAction(this.animations.run)
    if (this.animations.fall) {
      this.actions.fall = this.mixer.clipAction(this.animations.fall)
      this.actions.fall.setLoop(THREE.LoopOnce)
      this.actions.fall.clampWhenFinished = true
    }
    if (this.animations.dance) this.actions.dance = this.mixer.clipAction(this.animations.dance)

    this.currentAction = null
  }

  bindControls() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'q' || e.key === 'Q') {
        this.currentLane = Math.max(-2, this.currentLane - 1)
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.currentLane = Math.min(2, this.currentLane + 1)
 
      // ── SLIDE (ArrowDown, S, Ctrl) ─────────────────────────────────────────
      } else if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === 'Control') && !e.repeat) {
        this.slide()
      }
    })
  }

  // Saut manuel (Space/Up) — gère le double-saut
  manualJump() {
    if (this.isSliding) return null
    if (this.jumpsLeft > 0) {
      const isDouble = this.jumpsLeft === 1
      this.velocityY = isDouble ? 12 : 15 // Double-saut légèrement moins puissant
      this.jumpsLeft--
      return isDouble ? 'doublejump' : 'jump'
    }
    return null
  }

  // Slide — accroupissement bref
  slide() {
    if (!this.isSliding && this.mesh.position.y <= -0.6 + 0.05) {
      this.isSliding = true
      this.slideTimer = 0.75
      window.dispatchEvent(new CustomEvent('player:slide'))
    }
  }

  setFeverMode(enabled) {
    this.isFever = enabled
    if (this.isFever) {
      this.playDance()
    } else {
      this.playRun()
    }
  }

  // ── ANIMATIONS ─────────────────────────────────────────────────────────────

  playIdle() {
    if (this.currentAction !== this.actions.idle && this.actions.idle) {
      const prev = this.currentAction
      this.currentAction = this.actions.idle
      if (prev) {
        this.currentAction.reset().play().crossFadeFrom(prev, 0.4, true)
      } else {
        this.currentAction.reset().play()
      }
    }
  }

  playDance() {
    const action = this.actions.dance || this.actions.idle
    if (this.currentAction !== action && action) {
      const prev = this.currentAction
      this.currentAction = action
      if (prev) {
        this.currentAction.reset().play().crossFadeFrom(prev, 0.4, true)
      } else {
        this.currentAction.reset().play()
      }
    }
  }

  playRun() {
    if (this.currentAction !== this.actions.run && this.actions.run) {
      const prev = this.currentAction
      this.currentAction = this.actions.run
      if (prev) {
        this.currentAction.reset().play().crossFadeFrom(prev, 0.2, true)
      } else {
        this.currentAction.reset().play()
      }
    }
  }

  playFall() {
    if (this.currentAction !== this.actions.fall && this.actions.fall) {
      const prev = this.currentAction
      this.currentAction = this.actions.fall
      if (prev) {
        this.currentAction.reset().play().crossFadeFrom(prev, 0.2, false)
      } else {
        this.currentAction.reset().play()
      }
    }
  }

  // ── RESET ──────────────────────────────────────────────────────────────────

  reset() {
    this.isFever = false
    this.currentLane = 0
    this.jumpsLeft = 2
    this.isSliding = false
    this.slideTimer = 0
    this.mesh.position.set(0, -0.6, 2.5)
    this.mesh.rotation.set(0, Math.PI, 0)
    this.currentAction = null
    this.playRun()
    this.updateBoundingBox()
  }

  // ── BOUNDING BOX ───────────────────────────────────────────────────────────

  updateBoundingBox() {
    const posX = this.mesh.position.x
    const posY = this.mesh.position.y // -0.6 at ground
    const posZ = this.mesh.position.z // 2.5
 
    if (this.isSliding) {
      // Bounding box plus basse et centrée pour le slide
      this.box.setFromCenterAndSize(
        new THREE.Vector3(posX, posY + 0.45, posZ),
        new THREE.Vector3(1.2, 0.9, 1.2)
      )
    } else {
      // Bounding box standard debout
      this.box.setFromCenterAndSize(
        new THREE.Vector3(posX, posY + 1.0, posZ),
        new THREE.Vector3(1.0, 2.0, 1.0)
      )
    }
  }

  getBoundingBox() {
    return this.box
  }

  // Saut déclenché par un JumpPad (GameManager)
  jump() {
    // On force le saut même si jumpsLeft = 0 (le jumpPad est généreux)
    this.velocityY = 16
    this.jumpsLeft = Math.max(0, this.jumpsLeft - 1)
  }

  // ── UPDATE ─────────────────────────────────────────────────────────────────

  update(dt) {
    // Physique du saut
    if (this.mesh.position.y > -0.6 || this.velocityY > 0) {
      this.mesh.position.y += this.velocityY * dt
      this.velocityY -= 40 * dt

      if (this.mesh.position.y < -0.6) {
        this.mesh.position.y = -0.6
        this.velocityY = 0
        this.jumpsLeft = 2  // Réinitialise le double-saut à l'atterrissage
        this.isSliding = false
      }
    }

    // Timer du slide
    if (this.isSliding) {
      this.slideTimer -= dt
      if (this.slideTimer <= 0) {
        this.isSliding = false
        this.slideTimer = 0
      }
    }

    // Déplacement de lane
    const targetX = this.currentLane * this.laneWidth
    this.mesh.position.x += (targetX - this.mesh.position.x) * 30 * dt

    // Lean sur les côtés
    const leanAmount = (this.mesh.position.x - targetX) * -0.8
    this.mesh.rotation.z += (leanAmount - this.mesh.rotation.z) * 10 * dt

    // Pitch en saut + inclinaison en slide
    let targetPitch = -this.velocityY * 0.02
    if (this.isSliding) {
      const slideProgress = this.slideTimer / 0.75
      // Animation "plongeon avant" pendant le slide
      targetPitch = -1.0 * Math.sin(Math.PI * (1 - slideProgress))
    }
    this.mesh.rotation.x += (targetPitch - this.mesh.rotation.x) * 12 * dt

    // Rotation Y (fever = face caméra, normal = face forward)
    const targetRotY = this.isFever ? 0 : Math.PI
    let diff = targetRotY - this.mesh.rotation.y
    while (diff < -Math.PI) diff += Math.PI * 2
    while (diff > Math.PI) diff -= Math.PI * 2
    this.mesh.rotation.y += diff * 10 * dt

    this.updateBoundingBox()
  }
}
