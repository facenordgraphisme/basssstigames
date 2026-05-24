import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

export class ModelLoader {
  constructor(onProgress, onLoad) {
    this.manager = new THREE.LoadingManager()
    
    this.manager.onProgress = (url, itemsLoaded, itemsTotal) => {
      if (onProgress) onProgress(itemsLoaded / itemsTotal)
    }

    this.manager.onLoad = () => {
      // Construction des personnages une fois les modèles chargés
      this.buildCharacter('toons', this.rawModels.toons, 1.1)
      this.buildCharacter('tutur', this.rawModels.tutur, 1.2, 0.9) 
      this.buildCharacter('bru', this.rawModels.bru, 1.1)
      this.buildCharacter('bast', this.rawModels.bast, 1.1, 0.9)
      this.buildCharacter('piou', this.rawModels.piou, 1.1, 0.9)
      this.buildCharacter('mimo', this.rawModels.mimo, 1.1)
      this.buildCharacter('rocky', this.rawModels.rocky, 1.1)
      this.buildCharacter('tho', this.rawModels.tho, 1.1)
      this.buildCharacter('arno', this.rawModels.arno, 1.1)
      this.buildCharacter('jok', this.rawModels.jok, 1.1)
      this.buildCharacter('camille', this.rawModels.camille, 1.1)
      this.buildCharacter('anne so', this.rawModels['anne so'], 1.1)
      this.buildCharacter('fx', this.rawModels.fx, 1.1)
      
      if (onLoad) onLoad(this.assets)
    }

    this.loader = new GLTFLoader(this.manager)
    
    // Objets bruts stockés temporairement
    this.rawModels = {
      toons: { idle: null, run: null, fall: null, dance: null },
      bru: { idle: null, run: null, fall: null, dance: null },
      tutur: { idle: null, run: null, fall: null, dance: null },
      bast: { idle: null, run: null, fall: null, dance: null },
      piou: { idle: null, run: null, fall: null, dance: null },
      mimo: { idle: null, run: null, fall: null, dance: null },
      rocky: { idle: null, run: null, fall: null, dance: null },
      tho: { idle: null, run: null, fall: null, dance: null },
      arno: { idle: null, run: null, fall: null, dance: null },
      jok: { idle: null, run: null, fall: null, dance: null },
      camille: { idle: null, run: null, fall: null, dance: null },
      'anne so': { idle: null, run: null, fall: null, dance: null },
      fx: { idle: null, run: null, fall: null, dance: null }
    }

    // Assets finaux qui seront exposés
    this.assets = {
      characters: {
        toons: { model: null, animations: {} },
        bru: { model: null, animations: {} },
        tutur: { model: null, animations: {} },
        bast: { model: null, animations: {} },
        piou: { model: null, animations: {} },
        mimo: { model: null, animations: {} },
        rocky: { model: null, animations: {} },
        tho: { model: null, animations: {} },
        arno: { model: null, animations: {} },
        jok: { model: null, animations: {} },
        camille: { model: null, animations: {} },
        'anne so': { model: null, animations: {} },
        fx: { model: null, animations: {} }
      },
      obstacles: [],
      collectable: null,
      mandala: null,
      enemy: { model: null, animations: {} }
    }
  }

  load() {
    // 1. Personnages
    const charTypes = ['toons', 'bru', 'tutur', 'bast', 'piou', 'mimo', 'rocky', 'tho', 'arno', 'jok', 'camille', 'anne so', 'fx']
    const animTypes = ['idle', 'run', 'fall', 'dance']

    charTypes.forEach(char => {
      animTypes.forEach(anim => {
        let fileName = `${char} ${anim}.glb`
        if (char === 'tutur') {
          if (anim === 'idle') fileName = 'Idle.glb'
          if (anim === 'run') fileName = 'Run.glb'
          if (anim === 'fall') fileName = 'Fall.glb'
          if (anim === 'dance') fileName = 'Idle.glb' // Pas de danse spécifique
        } else if (char === 'toons') {
          if (anim === 'idle') fileName = 'Fighting Idle (2).glb'
          if (anim === 'dance') fileName = 'Breakdance Freeze Var 2.glb'
          if (anim === 'run') fileName = 'Running (1).glb'
          if (anim === 'fall') fileName = 'Falling Down.glb'
        } else if (char === 'bru') {
          if (anim === 'idle') fileName = 'Fighting Idle (2).glb'
          if (anim === 'dance') fileName = 'Thriller Part 4 (1).glb'
          if (anim === 'run') fileName = 'Fast Run.glb'
          if (anim === 'fall') fileName = 'Falling Down (1).glb'
        } else if (char === 'bast') {
          if (anim === 'idle') fileName = 'Silly Dancing (1).glb'
          if (anim === 'dance') fileName = 'Silly Dancing (1).glb'
          if (anim === 'run') fileName = 'Fast Run.glb'
          if (anim === 'fall') fileName = 'Sweep Fall (1).glb'
        } else if (char === 'piou') {
          if (anim === 'idle') fileName = 'Bouncing Fight Idle.glb'
          if (anim === 'dance') fileName = 'Hip Hop Dancing.glb'
          if (anim === 'run') fileName = 'Run Forward (1).glb'
          if (anim === 'fall') fileName = 'Standing Death Left 01.glb'
        } else if (char === 'mimo') {
          if (anim === 'idle') fileName = 'Fighting Idle.glb'
          if (anim === 'dance') fileName = 'Hokey Pokey.glb'
          if (anim === 'run') fileName = 'Zombie Running.glb'
          if (anim === 'fall') fileName = 'Knocked Down.glb'
        } else if (char === 'rocky') {
          if (anim === 'idle') fileName = 'Fighting Idle (1).glb'
          if (anim === 'dance') fileName = 'Northern Soul Floor Spin.glb'
          if (anim === 'run') fileName = 'Running.glb'
          if (anim === 'fall') fileName = 'Fall Flat.glb'
        } else if (char === 'tho') {
          if (anim === 'idle') fileName = 'Fighting Idle.glb'
          if (anim === 'dance') fileName = 'Brooklyn Uprock.glb'
          if (anim === 'run') fileName = 'Fast Run.glb'
          if (anim === 'fall') fileName = 'Slipping.glb'
        } else if (char === 'arno') {
          if (anim === 'idle') fileName = 'Fighting Idle (2).glb'
          if (anim === 'dance') fileName = 'Swing Dancing.glb'
          if (anim === 'run') fileName = 'Running (1).glb'
          if (anim === 'fall') fileName = 'Fall Over.glb'
        } else if (char === 'jok') {
          if (anim === 'idle') fileName = 'Fighting Idle (3).glb'
          if (anim === 'dance') fileName = 'Can Can.glb'
          if (anim === 'run') fileName = 'Run.glb'
          if (anim === 'fall') fileName = 'Knocked Out.glb'
        } else if (char === 'camille') {
          if (anim === 'idle') fileName = 'Fighting Idle (1).glb'
          if (anim === 'dance') fileName = 'Twist Dance.glb'
          if (anim === 'run') fileName = 'Running (1).glb'
          if (anim === 'fall') fileName = 'Falling Down.glb'
        } else if (char === 'anne so') {
          if (anim === 'idle') fileName = 'Fighting Idle (3).glb'
          if (anim === 'dance') fileName = 'Northern Soul Spin.glb'
          if (anim === 'run') fileName = 'Fast Run (1).glb'
          if (anim === 'fall') fileName = 'Falling Down (2).glb'
        } else if (char === 'fx') {
          if (anim === 'idle') fileName = 'Fighting Idle (4).glb'
          if (anim === 'dance') fileName = 'Dancing Running Man.glb'
          if (anim === 'run') fileName = 'Fast Run (2).glb'
          if (anim === 'fall') fileName = 'Slipping.glb'
        }

        this.loader.load(`/models/perso ${char}/${fileName}`, (gltf) => {
          this.rawModels[char][anim] = gltf
        })
      })
    })

    // 2. Obstacles
    this.loader.load('/models/arbre psyche.glb', (gltf) => {
      gltf.scene.scale.set(3.5, 3.5, 3.5) // Agrandissement
      this.assets.obstacles.push(gltf.scene)
    })
    this.loader.load('/models/glowing_tree.glb', (gltf) => {
      gltf.scene.scale.set(0.7, 0.7, 0.7) // Augmenté de 40% (0.5 * 1.4 = 0.7)
      this.assets.obstacles.push(gltf.scene)
    })
    this.loader.load('/models/stylized_hand_painted_tree.glb', (gltf) => {
      gltf.scene.scale.set(1.0, 1.0, 1.0) // Diminué de 50% (2.0 * 0.5 = 1.0)
      gltf.scene.traverse((child) => {
        if (child.isMesh && child.material) {
          // Corrige le rendu tout blanc en forçant la texture diffuse et désactivant l'emissive et la metalness
          child.material.metalness = 0.0
          child.material.roughness = 0.8
          child.material.emissive = new THREE.Color(0x000000)
          child.material.emissiveIntensity = 0.0
          if (child.material.map) {
            child.material.map.colorSpace = THREE.SRGBColorSpace
          }
        }
      })
      this.assets.obstacles.push(gltf.scene)
    })
    const addWrappedObstacle = (gltf, scale) => {
      const baseModel = gltf.scene
      baseModel.scale.setScalar(scale)
      baseModel.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(baseModel)
      const center = new THREE.Vector3()
      box.getCenter(center)
      // On centre sur X et Z, et on place le bas à Y=0
      baseModel.position.set(-center.x, -box.min.y, -center.z)
      
      const wrapperGroup = new THREE.Group()
      wrapperGroup.add(baseModel)
      this.assets.obstacles.push(wrapperGroup)
    }

    this.loader.load('/models/df9701694793_mushrooms_psychodelic.glb', (gltf) => {
      addWrappedObstacle(gltf, 6.4) // Diminué de 20% (8.0 * 0.8 = 6.4)
    })
    this.loader.load('/models/elusive_eye.glb', (gltf) => {
      addWrappedObstacle(gltf, 6.0) // Diminué de 25% (8.0 * 0.75 = 6.0)
    })
    this.loader.load('/models/3c57c539dc03_a_psychodelic_colorful_mushroom.glb', (gltf) => {
      addWrappedObstacle(gltf, 8.0)
    })
    this.loader.load('/models/retro-psychedelic-tv-3d-design/source/Retro-Television_sva39r8amhr9_Retopo.glb', (gltf) => {
      addWrappedObstacle(gltf, 2.5)
    })

    // 3. Collectable (Vinyl)
    this.loader.load('/models/cc0_-_10_inch_vinyl_record_sgt_holmes.glb', (gltf) => {
      gltf.scene.scale.set(10, 10, 10)
      this.assets.collectable = gltf.scene
      
      // Création du Vinyle d'Or (Clone + Matériau)
      const golden = SkeletonUtils.clone(gltf.scene)
      golden.traverse(c => {
        if (c.isMesh) {
          c.material = new THREE.MeshStandardMaterial({
            color: 0xffd700,
            metalness: 1.0,
            roughness: 0.1,
            emissive: 0xffaa00,
            emissiveIntensity: 0.5
          })
        }
      })
      this.assets.goldenVinyl = golden
    })

    // 4. Mandala (Background massif)
    this.loader.load('/models/psychedelic_mandala_with_beat.glb', (gltf) => {
      this.assets.mandala = { scene: gltf.scene, animations: gltf.animations }
    })

    // 5. Cops (FBX)
    this.fbxLoader = new FBXLoader(this.manager)
    const texLoader = new THREE.TextureLoader(this.manager)
    
    // Pre-load textures for the Flic
    const diffuseMap = texLoader.load('/models/Flic 3D/texture_diffuse.png')
    diffuseMap.colorSpace = THREE.SRGBColorSpace
    const normalMap = texLoader.load('/models/Flic 3D/texture_normal.png')

    this.fbxLoader.load('/models/Flic 3D/Dancing.fbx', (fbx) => {
      // Ajustement d'échelle du FBX (Le flic devient plus massif)
      fbx.scale.set(0.025, 0.025, 0.025)
      
      this.assets.enemy.model = fbx
      if (fbx.animations.length > 0) {
        this.assets.enemy.animations.dancing = fbx.animations[0]
      }

      // Appliquer les textures au mesh (FBX materials are usually a mess)
      fbx.traverse((child) => {
        if (child.isMesh && child.material) {
          const mat = new THREE.MeshStandardMaterial({
            map: diffuseMap,
            normalMap: normalMap,
            roughness: 0.8,
            metalness: 0.1
          })
          
          if (Array.isArray(child.material)) {
            child.material = child.material.map(() => mat)
          } else {
            child.material = mat
          }
        }
      })
    })
  }

  buildCharacter(name, rawData, extraOffset = 0, scaleMultiplier = 1.0) {
    if (!rawData.idle || !rawData.run || !rawData.fall) return

    // On utilise le modèle IDLE comme base
    const baseModel = rawData.idle.scene
    
    // Extraction des animations
    const animations = {}
    
    if (rawData.idle.animations.length > 0) animations.idle = rawData.idle.animations[0]
    if (rawData.dance && rawData.dance.animations.length > 0) animations.dance = rawData.dance.animations[0]
    if (rawData.run.animations.length > 0) animations.run = rawData.run.animations[0]
    if (rawData.fall.animations.length > 0) animations.fall = rawData.fall.animations[0]

    // Normalisation de l'échelle et de la position
    const box = new THREE.Box3().setFromObject(baseModel)
    const size = new THREE.Vector3()
    box.getSize(size)
    
    // On veut que le personnage fasse environ 2.8 unités de haut
    const targetHeight = 2.8 * scaleMultiplier
    const scaleFactor = targetHeight / size.y
    baseModel.scale.setScalar(scaleFactor)
    
    // Au lieu de toucher au positionnement qui sera écrasé, 
    // on l'ajoute dans un groupe conteneur
    const newBox = new THREE.Box3().setFromObject(baseModel)
    const center = new THREE.Vector3()
    newBox.getCenter(center)
    
    // Décaler le modèle à l'intérieur du conteneur pour que le groupe ait son origine au sol
    // On peut ajouter un extraOffset manuel si le calcul automatique de Box3 échoue sur certains modèles (ex: Tutur)
    baseModel.position.set(-center.x, -newBox.min.y + (extraOffset || 0), -center.z)

    // Correction très fréquente des matériaux GLTF (Textures noires/invisibles)
    baseModel.traverse((child) => {
      if (child.isMesh && child.material) {
        // Souvent les modèles externes ont une "metalness" à 1 sans avoir de map d'environnement
        // ce qui les rend complètement noirs. On adoucit ces valeurs.
        child.material.metalness = Math.min(child.material.metalness || 0, 0.2)
        child.material.roughness = Math.max(child.material.roughness || 0.5, 0.6)
        
        // S'assurer que la texture diffuse s'affiche dans le bon ColorSpace
        if (child.material.map) {
          child.material.map.colorSpace = THREE.SRGBColorSpace
        }
        
        // S'assurer que le personnage est bien OPAQUE (pas de transparence fantôme)
        child.material.transparent = false
        child.material.opacity = 1.0
        child.material.depthWrite = true
        
        child.material.needsUpdate = true
      }
    })

    const wrapperGroup = new THREE.Group()
    wrapperGroup.add(baseModel)

    this.assets.characters[name].model = wrapperGroup
    this.assets.characters[name].animations = animations
  }
}
