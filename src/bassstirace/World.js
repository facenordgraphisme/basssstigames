import * as THREE from 'three'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

export class World {
  constructor(scene, assets) {
    this.scene = scene
    this.assets = assets

    // Arrays for collision
    this.obstacles   = []
    this.collectables = []
    this.enemies     = []
    this.enemyMixers = []

    // Particles éphémères (fever trail + burst)
    this.ephemeralParticles = []

    // Lanes
    this.laneWidth = 2.5
    this.lanes = [-2, -1, 0, 1, 2]

    // Timers formations
    this.spawnTimer      = 0
    this.formationTimer  = 0
    this.formationCooldown = 10 // Secondes entre formations
    this.feverTrailTimer = 0
    this.speed = 20

    // ── SKY SPHERE ─────────────────────────────────────────────────────────────
    const skyGeom = new THREE.SphereGeometry(300, 32, 32)
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x110033, side: THREE.BackSide, fog: false })
    this.skysphere = new THREE.Mesh(skyGeom, skyMat)
    this.scene.add(this.skysphere)

    // ── TEXTURES SOL ───────────────────────────────────────────────────────────
    const textureLoader = new THREE.TextureLoader()
    const textureFiles = [
      '/floor_texture.png',
      '/floor_texture_lvl2.png',
      '/floor_texture_lvl3.png',
      '/floor_texture_lvl4.png'
    ]
    this.levelTextures = []
    textureFiles.forEach(file => {
      const tex = textureLoader.load(file)
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      tex.repeat.set(4, 20)
      tex.colorSpace = THREE.SRGBColorSpace
      this.levelTextures.push(tex)
    })

    // ── FLOOR ──────────────────────────────────────────────────────────────────
    const floorGeom = new THREE.PlaneGeometry(30, 200)
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.levelTextures[0],
      roughness: 0.1,
      metalness: 0.9,
      emissive: 0x00ffff,
      emissiveIntensity: 0.2
    })
    this.floor = new THREE.Mesh(floorGeom, floorMat)
    this.floor.rotation.x = -Math.PI / 2
    this.floor.position.z = -50
    this.scene.add(this.floor)

    // ── MONTAGNES LOW POLY ─────────────────────────────────────────────────────
    this.mountains = new THREE.Group()
    const mountainGeom = new THREE.ConeGeometry(8, 20, 4)
    this.mountainMat = new THREE.MeshStandardMaterial({ color: 0x0a001a, flatShading: true })
    for (let i = 0; i < 10; i++) {
      const mLeft = new THREE.Mesh(mountainGeom, this.mountainMat)
      mLeft.position.set(-20, 0, -i * 20)
      mLeft.rotation.y = Math.random() * Math.PI
      this.mountains.add(mLeft)

      const mRight = new THREE.Mesh(mountainGeom, this.mountainMat)
      mRight.position.set(20, 0, -i * 20 - 10)
      mRight.rotation.y = Math.random() * Math.PI
      this.mountains.add(mRight)
    }
    this.scene.add(this.mountains)

    // ── PARTICULES DE BASE ─────────────────────────────────────────────────────
    const partGeom = new THREE.BufferGeometry()
    const partCount = 800
    const posArr = new Float32Array(partCount * 3)
    for (let i = 0; i < partCount * 3; i++) posArr[i] = (Math.random() - 0.5) * 100
    partGeom.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
    this.partMat = new THREE.PointsMaterial({
      color: 0x00ffff,
      size: 0.4,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending
    })
    this.particles = new THREE.Points(partGeom, this.partMat)
    this.scene.add(this.particles)

    // ── MANDALA ────────────────────────────────────────────────────────────────
    if (this.assets.mandala) {
      this.mandala = SkeletonUtils.clone(this.assets.mandala.scene)
      this.mandala.position.set(0, 50, -150)
      this.mandala.scale.set(50, 50, 50)
      this.scene.add(this.mandala)

      if (this.assets.mandala.animations && this.assets.mandala.animations.length > 0) {
        this.mandalaMixer = new THREE.AnimationMixer(this.mandala)
        this.mandalaMixer.clipAction(this.assets.mandala.animations[0]).play()
      }
    }
  }

  // ── RESET ──────────────────────────────────────────────────────────────────

  reset() {
    this.obstacles.forEach(o => this.scene.remove(o.mesh))
    this.collectables.forEach(c => this.scene.remove(c.mesh))
    this.enemies.forEach(e => this.scene.remove(e.mesh))

    // Nettoyer les particules éphémères
    this.ephemeralParticles.forEach(p => this.scene.remove(p.points))
    this.ephemeralParticles = []

    if (this.boss) {
      this.scene.remove(this.boss)
      this.boss = null
    }
    this.enemyMixers.forEach(m => m.stopAllAction())

    this.obstacles    = []
    this.collectables = []
    this.enemies      = []
    this.enemyMixers  = []
    this.spawnTimer   = 0
    this.formationTimer = 0
    this.setLevel(0)
  }

  setLevel(levelIndex) {
    if (this.levelTextures && this.levelTextures[levelIndex]) {
      const currentOffset = this.floor.material.map ? this.floor.material.map.offset.y : 0
      this.floor.material.map = this.levelTextures[levelIndex]
      this.floor.material.map.offset.y = currentOffset
      this.floor.material.needsUpdate = true
    }
  }

  // ── SPAWN ENTITÉS NORMALES ─────────────────────────────────────────────────

  spawnEntities() {
    const lane = this.lanes[Math.floor(Math.random() * this.lanes.length)]
    const rand = Math.random()

    // Évite que deux collectables n'apparaissent trop rapprochés en Z
    const tooClose = this.collectables.length > 0 && this.collectables[this.collectables.length - 1].mesh.position.z < -80

    if (rand > 0.95 && this.assets.goldenVinyl && !tooClose) {
      // VINYLE D'OR (ultra rare)
      const mesh = SkeletonUtils.clone(this.assets.goldenVinyl)
      mesh.position.set(lane * this.laneWidth, 1.1, -100)
      mesh.userData = { type: 'goldenVinyl' }
      this.collectables.push({ mesh, box: new THREE.Box3().setFromObject(mesh) })
      this.scene.add(mesh)

    } else if (rand > 0.92 && !tooClose) {
      // GOURDE (rare)
      const group = new THREE.Group()
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x00aaff, emissive: 0x0044ff, emissiveIntensity: 0.6 })
      )
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x333333 })
      )
      cap.position.y = 0.7
      group.add(body, cap)
      group.position.set(lane * this.laneWidth, 0.9, -100)
      group.userData = { type: 'gourd' }
      this.collectables.push({ mesh: group, box: new THREE.Box3().setFromObject(group) })
      this.scene.add(group)

    } else if (rand > 0.88 && !tooClose) {
      // AIMANT MAGNÉTIQUE (rare)
      this._spawnMagnet(lane)

    } else if (rand > 0.66 && this.assets.collectable && !tooClose) {
      // VINYLE CLASSIQUE
      const mesh = SkeletonUtils.clone(this.assets.collectable)
      mesh.position.set(lane * this.laneWidth, 0.9, -100)
      mesh.userData = { type: 'collectable' }
      this.collectables.push({ mesh, box: new THREE.Box3().setFromObject(mesh) })
      this.scene.add(mesh)

    } else if (this.assets.obstacles.length > 0) {
      // OBSTACLE
      const isRuin = Math.random() > 0.5
      let mesh

      if (isRuin) {
        const colGeom = new THREE.CylinderGeometry(0.8, 0.8, Math.random() * 3 + 2, 8)
        const colMat = new THREE.MeshStandardMaterial({ color: 0x444455, roughness: 0.9 })
        mesh = new THREE.Mesh(colGeom, colMat)
        mesh.position.set(lane * this.laneWidth, colGeom.parameters.height / 2, -100)
      } else {
        const baseObstacle = this.assets.obstacles[Math.floor(Math.random() * this.assets.obstacles.length)]
        mesh = SkeletonUtils.clone(baseObstacle)
        mesh.position.set(lane * this.laneWidth, 0.0, -100)
        mesh.rotation.y = Math.random() * Math.PI * 2
        mesh.userData.baseScale = mesh.scale.x * 0.8
      }

      mesh.userData = { ...mesh.userData, type: 'obstacle', isRuin }
      this.scene.add(mesh)

      const box = new THREE.Box3().setFromObject(mesh)
      const center = new THREE.Vector3()
      box.getCenter(center)
      box.setFromCenterAndSize(center, isRuin
        ? new THREE.Vector3(1.6, 3.5, 1.6)
        : new THREE.Vector3(1.6, 15.0, 1.6)
      )
      this.obstacles.push({ mesh, box })
    }
  }

  // ── AIMANT ──────────────────────────────────────────────────────────────────

  _spawnMagnet(lane) {
    const group = new THREE.Group()
    // Corps en U du fer à cheval
    const arcGeo = new THREE.TorusGeometry(0.45, 0.18, 8, 16, Math.PI)
    const arcMat = new THREE.MeshStandardMaterial({ color: 0xff2200, emissive: 0xff1100, emissiveIntensity: 0.7 })
    const arc = new THREE.Mesh(arcGeo, arcMat)
    arc.rotation.z = Math.PI
    group.add(arc)
    // Pôles
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaaaaff, emissiveIntensity: 0.5 })
    const poleLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8), poleMat)
    poleLeft.position.set(-0.45, -0.2, 0)
    const poleRight = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 8), poleMat)
    poleRight.position.set(0.45, -0.2, 0)
    group.add(poleLeft, poleRight)

    group.position.set(lane * this.laneWidth, 0.9, -100)
    group.userData = { type: 'magnet' }
    this.collectables.push({ mesh: group, box: new THREE.Box3().setFromObject(group) })
    this.scene.add(group)
  }

  // ── FORMATIONS D'OBSTACLES ─────────────────────────────────────────────────

  spawnFormation() {
    const formationType = Math.floor(Math.random() * 3)

    if (formationType === 0) {
      // "GAUNTLET MODÉRÉ" — maximum 2 lanes bloquées au lieu de 4, pour rester simple
      const blockedLanes = this._pickRandom(this.lanes, 2)
      this.lanes.forEach(lane => {
        if (blockedLanes.includes(lane)) {
          this._spawnObstacleOnLane(lane)
        } else {
          // Collectable dans un des couloirs libres (50% de chance)
          if (this.assets.collectable && Math.random() > 0.5) {
            const mesh = SkeletonUtils.clone(this.assets.collectable)
            mesh.position.set(lane * this.laneWidth, 0.9, -100)
            mesh.userData = { type: 'collectable' }
            this.collectables.push({ mesh, box: new THREE.Box3().setFromObject(mesh) })
            this.scene.add(mesh)
          }
        }
      })

    } else if (formationType === 1) {
      // "TUNNEL" — obstacles sur lanes extérieures, centre libre avec 1 seul collectable au milieu (pas d'encombrement)
      [-2, 2].forEach(lane => this._spawnObstacleOnLane(lane))
      if (this.assets.collectable) {
        const centerLanes = [-1, 0, 1]
        const spawnLane = centerLanes[Math.floor(Math.random() * centerLanes.length)]
        const mesh = SkeletonUtils.clone(this.assets.collectable)
        mesh.position.set(spawnLane * this.laneWidth, 0.9, -100)
        mesh.userData = { type: 'collectable' }
        this.collectables.push({ mesh, box: new THREE.Box3().setFromObject(mesh) })
        this.scene.add(mesh)
      }

    } else {
      // "DOUBLE MENACE" — 2 obstacles côte à côte sur lanes aléatoires (maximum 2 !)
      const blockedLanes = this._pickRandom(this.lanes, 2)
      blockedLanes.forEach(lane => this._spawnObstacleOnLane(lane))
    }
  }

  _pickRandom(arr, count) {
    const shuffled = [...arr].sort(() => Math.random() - 0.5)
    return shuffled.slice(0, count)
  }

  _spawnObstacleOnLane(lane) {
    if (this.assets.obstacles.length === 0) return
    const baseObstacle = this.assets.obstacles[Math.floor(Math.random() * this.assets.obstacles.length)]
    const mesh = SkeletonUtils.clone(baseObstacle)
    mesh.position.set(lane * this.laneWidth, 0.0, -100)
    mesh.rotation.y = Math.random() * Math.PI * 2
    mesh.userData = { type: 'obstacle', baseScale: mesh.scale.x * 0.8 }
    this.scene.add(mesh)
    const box = new THREE.Box3().setFromObject(mesh)
    const center = new THREE.Vector3()
    box.getCenter(center)
    box.setFromCenterAndSize(center, new THREE.Vector3(1.6, 15.0, 1.6))
    this.obstacles.push({ mesh, box })
  }

  // ── BOSS ───────────────────────────────────────────────────────────────────

  spawnBoss(currentDistance) {
    if (!this.assets.enemy || !this.assets.enemy.model || this.boss) return

    const mesh = SkeletonUtils.clone(this.assets.enemy.model)
    mesh.scale.set(0.15, 0.15, 0.15)
    mesh.position.set(0, 0, -150)
    mesh.userData = { type: 'boss' }

    if (this.assets.enemy.animations.dancing) {
      const mixer = new THREE.AnimationMixer(mesh)
      mixer.clipAction(this.assets.enemy.animations.dancing).play()
      this.enemyMixers.push(mixer)
      mesh.userData.mixer = mixer
    }

    this.boss = mesh
    this.scene.add(this.boss)
    this.bossTimer = 0
    this.bossStartDistance = currentDistance || 0
  }

  spawnTicket() {
    const lane = this.lanes[Math.floor(Math.random() * this.lanes.length)]
    const geom = new THREE.BoxGeometry(1.2, 0.64, 0.12)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff0000, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geom, mat)
    mesh.position.set(0, 4, this.boss.position.z)
    mesh.rotation.x = Math.PI / 2
    mesh.userData = { type: 'obstacle', isTicket: true, targetLane: lane }
    this.scene.add(mesh)
    this.obstacles.push({ mesh, box: new THREE.Box3().setFromObject(mesh) })
  }

  spawnEnemy() {
    if (!this.assets.enemy || !this.assets.enemy.model) return
    const lane = this.lanes[Math.floor(Math.random() * this.lanes.length)]
    const mesh = SkeletonUtils.clone(this.assets.enemy.model)
    mesh.position.set(lane * this.laneWidth, 0, -120)
    mesh.userData = { type: 'obstacle', isEnemy: true }

    if (this.assets.enemy.animations.dancing) {
      const mixer = new THREE.AnimationMixer(mesh)
      mixer.clipAction(this.assets.enemy.animations.dancing).play()
      this.enemyMixers.push(mixer)
      mesh.userData.mixer = mixer
    }

    this.scene.add(mesh)
    const box = new THREE.Box3().setFromObject(mesh)
    const center = new THREE.Vector3()
    box.getCenter(center)
    box.setFromCenterAndSize(center, new THREE.Vector3(2.5, 4.0, 2.5))
    this.enemies.push({ mesh, box })
  }

  // ── PARTICULES ÉPHÉMÈRES : EXPLOSION AU DESTROY ───────────────────────────

  spawnDestroyParticles(position) {
    const count = 30
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)
    const velocities = []

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi   = Math.random() * Math.PI
      const speed = 3 + Math.random() * 5
      velocities.push(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.6 + 2,
        Math.sin(phi) * Math.sin(theta) * speed
      )
      positions[i * 3]     = position.x
      positions[i * 3 + 1] = position.y + 1
      positions[i * 3 + 2] = position.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const hue = Math.random()
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color().setHSL(hue, 1, 0.6),
      size: 0.6,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    const points = new THREE.Points(geometry, mat)
    this.scene.add(points)
    this.ephemeralParticles.push({ points, velocities, life: 0.6 })
  }

  // ── TRAÎNE FEVER ──────────────────────────────────────────────────────────

  updateFeverTrail(playerPos, isFeverMode, dt) {
    this.feverTrailTimer -= dt

    if (isFeverMode && this.feverTrailTimer <= 0) {
      this.feverTrailTimer = 0.05 // Toutes les 50ms

      const count = 8
      const geometry = new THREE.BufferGeometry()
      const positions = new Float32Array(count * 3)
      const velocities = []

      for (let i = 0; i < count; i++) {
        positions[i * 3]     = playerPos.x + (Math.random() - 0.5) * 0.8
        positions[i * 3 + 1] = playerPos.y + Math.random() * 2.5
        positions[i * 3 + 2] = playerPos.z + (Math.random() - 0.5) * 0.5
        velocities.push(
          (Math.random() - 0.5) * 2,
          Math.random() * 1.5,
          Math.random() * 2 + 1
        )
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      const hue = (Date.now() * 0.001) % 1
      const mat = new THREE.PointsMaterial({
        color: new THREE.Color().setHSL(hue, 1, 0.7),
        size: 0.35,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
      const points = new THREE.Points(geometry, mat)
      this.scene.add(points)
      this.ephemeralParticles.push({ points, velocities, life: 0.25 })
    }
  }

  // ── UPDATE ─────────────────────────────────────────────────────────────────

  update(dt, currentSpeed, player, bassData, currentDistance, feverMode) {
    this.speed = currentSpeed
    const offset = this.speed * dt

    // ── Spawn logic ──────────────────────────────────────────────────────────
    this.spawnTimer += dt
    const spawnRate = Math.max(0.3, 1.2 - (this.speed / 100))
    if (this.spawnTimer > spawnRate) {
      this.spawnTimer = 0
      this.spawnEntities()
    }

    // ── Formations (tous les ~10 secondes) ───────────────────────────────────
    this.formationTimer += dt
    if (this.formationTimer > this.formationCooldown) {
      this.formationTimer = 0
      this.formationCooldown = 8 + Math.random() * 6
      this.spawnFormation()
    }

    // ── Boss logic ───────────────────────────────────────────────────────────
    if (this.boss) {
      const distanceActive = (currentDistance || 0) - this.bossStartDistance
      if (distanceActive < 500) {
        if (this.boss.position.z < -80) {
          this.boss.position.z += offset * 0.8
        } else {
          this.bossAttackTimer = (this.bossAttackTimer || 0) + dt
          if (this.bossAttackTimer > 0.5) {
            this.bossAttackTimer = 0
            this.spawnTicket()
          }
        }
      } else {
        this.boss.rotation.y += dt * 15
        this.boss.position.y += dt * 30
        this.boss.scale.multiplyScalar(0.95)
        if (this.boss.scale.x < 0.01) {
          this.scene.remove(this.boss)
          this.boss = null
        }
      }
    }

    this.enemyMixers.forEach(m => m.update(dt))

    // ── Réactivité musicale ──────────────────────────────────────────────────
    const time = Date.now() / 1000
    const bpmPulse  = (Math.sin(time * Math.PI * 2.416) + 1) / 2
    const bassPulse = bassData || 0
    const midPulse  = player._midData  || 0   // transmis depuis GameManager
    const highPulse = player._highData || 0

    // Ciel réactif aux basses
    this.skysphere.material.color.setHSL(0.7 + (bassPulse * 0.2), 0.8, 0.1 + (bassPulse * 0.2))

    // Sol réactif aux basses
    if (this.floor.material) {
      this.floor.material.emissiveIntensity = 0.1 + (bassPulse * 1.5)
      this.floor.material.emissive.setHSL(0.5 + (bassPulse * 0.2), 1.0, 0.5)
    }

    // Montagnes réactives aux mids
    if (this.mountainMat) {
      this.mountainMat.color.setHSL(0.75 - midPulse * 0.15, 0.6, 0.04 + midPulse * 0.12)
    }

    // Particules réactives aux aigus
    if (this.partMat) {
      this.partMat.color.setHSL((highPulse * 0.5 + 0.5) % 1, 1, 0.6)
      this.partMat.size = 0.4 + highPulse * 0.5
    }

    // ── Entités ──────────────────────────────────────────────────────────────
    const updateEntity = (arr) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const item = arr[i]
        item.mesh.position.z += offset

        if (item.mesh.position.z > 10) {
          this.scene.remove(item.mesh)
          arr.splice(i, 1)
          continue
        }

        if (item.mesh.userData.type === 'collectable') {
          item.mesh.rotation.y += dt * 4
        } else if (item.mesh.userData.type === 'magnet') {
          // L'aimant tourne et pulse
          item.mesh.rotation.y += dt * 6
          item.mesh.rotation.x = Math.sin(time * 4) * 0.3
        } else if (item.mesh.userData.isTicket) {
          const targetX = item.mesh.userData.targetLane * this.laneWidth
          item.mesh.position.x += (targetX - item.mesh.position.x) * dt * 3
          item.mesh.position.y += (-0.6 + 1.0 - item.mesh.position.y) * dt * 2
          item.mesh.rotation.x += dt * 5
          item.mesh.rotation.y += dt * 8
          item.mesh.rotation.z += dt * 10
        } else if (item.mesh.userData.type === 'obstacle' && !item.mesh.userData.isRuin) {
          // Scale au BPM basé sur l'échelle de base
          const baseScale = item.mesh.userData.baseScale || 1.0
          const s = baseScale * (1.0 + (bassPulse * 0.4))
          item.mesh.scale.set(s, s, s)
        }

        // Recalcul box
        const center = new THREE.Vector3()
        new THREE.Box3().setFromObject(item.mesh).getCenter(center)
        const isRuin   = item.mesh.userData.isRuin
        const isTicket = item.mesh.userData.isTicket
        let boxSize = new THREE.Vector3(1.6, 15.0, 1.6)
        if (item.mesh.userData.type === 'collectable' || item.mesh.userData.type === 'magnet') boxSize = new THREE.Vector3(1.2, 1.2, 1.2)
        else if (isRuin)   boxSize = new THREE.Vector3(1.6, 3.5, 1.6)
        else if (isTicket) boxSize = new THREE.Vector3(1.6, 1.0, 1.6)
        item.box.setFromCenterAndSize(center, boxSize)
      }
    }

    const updateEnemyEntity = (arr) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const item = arr[i]
        item.mesh.position.z += offset * 0.6
        if (item.mesh.position.z > 10) {
          this.scene.remove(item.mesh)
          if (item.mesh.userData.mixer) {
            const mIndex = this.enemyMixers.indexOf(item.mesh.userData.mixer)
            if (mIndex !== -1) this.enemyMixers.splice(mIndex, 1)
          }
          arr.splice(i, 1)
        } else {
          item.box.setFromCenterAndSize(
            new THREE.Vector3(item.mesh.position.x, 2.0, item.mesh.position.z),
            new THREE.Vector3(1.6, 3.2, 1.6)
          )
        }
      }
    }

    updateEntity(this.obstacles)
    updateEntity(this.collectables)
    updateEnemyEntity(this.enemies)

    // ── Montagnes ─────────────────────────────────────────────────────────────
    this.mountains.children.forEach(m => {
      m.position.z += offset
      if (m.position.z > 20) m.position.z -= 200
    })

    // ── Texture sol ───────────────────────────────────────────────────────────
    if (this.floor.material.map) {
      this.floor.material.map.offset.y -= (offset / 10)
    }

    // ── Particules de base ────────────────────────────────────────────────────
    const positions = this.particles.geometry.attributes.position.array
    for (let i = 0; i < positions.length; i += 3) {
      positions[i + 2] += offset
      if (positions[i + 2] > 50) positions[i + 2] = -50
    }
    this.particles.geometry.attributes.position.needsUpdate = true

    // ── Particules éphémères (burst + fever trail) ─────────────────────────────
    for (let i = this.ephemeralParticles.length - 1; i >= 0; i--) {
      const ep = this.ephemeralParticles[i]
      ep.life -= dt
      if (ep.life <= 0) {
        this.scene.remove(ep.points)
        ep.points.geometry.dispose()
        ep.points.material.dispose()
        this.ephemeralParticles.splice(i, 1)
        continue
      }

      const pos = ep.points.geometry.attributes.position.array
      const lifeRatio = ep.life / 0.6
      ep.points.material.opacity = lifeRatio * 0.9
      for (let j = 0; j < pos.length / 3; j++) {
        pos[j * 3]     += ep.velocities[j * 3]     * dt
        pos[j * 3 + 1] += ep.velocities[j * 3 + 1] * dt
        pos[j * 3 + 2] += (ep.velocities[j * 3 + 2] + offset) * dt
        ep.velocities[j * 3 + 1] -= 8 * dt // gravité
      }
      ep.points.geometry.attributes.position.needsUpdate = true
    }
  }

  // ── COLLISIONS ─────────────────────────────────────────────────────────────

  checkCollisions(playerBox) {
    for (let i = 0; i < this.obstacles.length; i++) {
      const obstacle = this.obstacles[i]
      if (playerBox.intersectsBox(obstacle.box)) {
        return { 
          type: obstacle.mesh.userData.type || 'obstacle', 
          index: i, 
          arrayName: 'obstacles',
          isTicket: obstacle.mesh.userData.isTicket || false
        }
      }

      if (!obstacle.nearMissed) {
        const expandedBox = obstacle.box.clone().expandByScalar(1.5)
        if (playerBox.intersectsBox(expandedBox)) {
          obstacle.nearMissed = true
          return { type: 'nearMiss' }
        }
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      if (playerBox.intersectsBox(this.enemies[i].box)) {
        return { type: 'obstacle', index: i, arrayName: 'enemies' }
      }
    }

    for (let i = this.collectables.length - 1; i >= 0; i--) {
      if (playerBox.intersectsBox(this.collectables[i].box)) {
        const item = this.collectables[i]
        const itemType = item.mesh.userData.type
        this.scene.remove(item.mesh)
        this.collectables.splice(i, 1)
        return { type: itemType || 'collectable', index: i }
      }
    }

    return null
  }

  destroyEntity(index, arrName) {
    if (this[arrName] && this[arrName][index]) {
      const item = this[arrName][index]
      // Éclat de particules à la destruction
      this.spawnDestroyParticles(item.mesh.position)
      this.scene.remove(item.mesh)
      this[arrName].splice(index, 1)
    }
  }
}
