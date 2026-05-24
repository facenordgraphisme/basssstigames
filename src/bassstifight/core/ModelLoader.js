import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export class ModelLoader {
    constructor() {
        this.loader = new GLTFLoader()
        this.assets = {
            arno: { model: null, animations: {} },
            bast: { model: null, animations: {} },
            jok: { model: null, animations: {} },
            mimo: { model: null, animations: {} },
            piou: { model: null, animations: {} },
            rocky: { model: null, animations: {} },
            tho: { model: null, animations: {} },
            tutur: { model: null, animations: {} },
            'anne so': { model: null, animations: {} },
            camille: { model: null, animations: {} },
            fx: { model: null, animations: {} },
            bru: { model: null, animations: {} },
            yona: { model: null, animations: {} },
            toons: { model: null, animations: {} }
        }
    }

    async loadAll() {
        const promises = [
            this.loadCharacter('arno', {
                idle: 'Fighting Idle (2).glb',
                run: 'Running (1).glb',
                fall: 'Fall Over.glb',
                punch: 'Zombie Punching.glb',
                kick: 'Mma Kick (3).glb',
                dance: 'Swing Dancing.glb',
                special: 'Mma Kick (3).glb'
            }),
            this.loadCharacter('bast', {
                idle: 'Silly Dancing (1).glb',
                run: 'Fast Run.glb',
                fall: 'Sweep Fall (1).glb',
                punch: 'Hook.glb',
                kick: 'Mma Kick.glb',
                dance: 'Silly Dancing (1).glb',
                special: 'Mma Kick.glb'
            }),
            this.loadCharacter('jok', {
                idle: 'Fighting Idle (3).glb',
                run: 'Run.glb',
                fall: 'Knocked Out.glb',
                punch: 'Uppercut.glb',
                kick: 'Roundhouse Kick.glb',
                dance: 'Butterfly Twirl.glb',
                special: 'Roundhouse Kick.glb',
                jump: 'Jumping.glb',
                hit: 'Receive Punch To The Face.glb'
            }),
            this.loadCharacter('mimo', {
                idle: 'Fighting Idle.glb',
                run: 'Zombie Running.glb',
                fall: 'Knocked Down.glb',
                punch: 'Punching.glb',
                kick: 'Mma Kick.glb',
                dance: 'Hokey Pokey.glb',
                special: 'Mma Kick.glb'
            }),
            this.loadCharacter('piou', {
                idle: 'Bouncing Fight Idle.glb',
                run: 'Run Forward (1).glb',
                fall: 'Standing Death Left 01.glb',
                punch: 'Punching.glb',
                kick: 'Martelo 2.glb',
                dance: 'Hip Hop Dancing.glb',
                special: 'Martelo 2.glb'
            }),
            this.loadCharacter('rocky', {
                idle: 'Fighting Idle (1).glb',
                run: 'Running.glb',
                fall: 'Fall Flat.glb',
                punch: 'Punching.glb',
                kick: 'Mma Kick.glb',
                dance: 'Northern Soul Floor Spin.glb',
                special: 'Mma Kick.glb'
            }),
            this.loadCharacter('tho', {
                idle: 'Fighting Idle.glb',
                run: 'Fast Run.glb',
                fall: 'Slipping.glb',
                punch: 'Uppercut.glb',
                kick: 'Mma Kick (2).glb',
                dance: 'Brooklyn Uprock.glb',
                special: 'Mma Kick (2).glb'
            }),
            this.loadCharacter('tutur', {
                idle: 'Idle.glb',
                run: 'Run.glb',
                fall: 'Fall.glb',
                punch: 'Uppercut.glb',
                kick: 'Roundhouse Kick.glb',
                dance: 'Idle.glb',
                special: 'Roundhouse Kick.glb'
            }),
            this.loadCharacter('anne so', {
                idle: 'Fighting Idle (3).glb',
                run: 'Fast Run (1).glb',
                fall: 'Falling Down (2).glb',
                punch: 'Punching (3).glb',
                kick: 'Mma Kick (3).glb',
                dance: 'Northern Soul Spin.glb',
                special: 'Spin Flip Kick (2).glb',
                jump: 'Jumping (3).glb',
                hit: 'Receive Punch To The Face (4).glb'
            }),
            this.loadCharacter('camille', {
                idle: 'Fighting Idle (1).glb',
                run: 'Running (1).glb',
                fall: 'Falling Down.glb',
                punch: 'Punching (1).glb',
                kick: 'Mma Kick (1).glb',
                dance: 'Twist Dance.glb',
                special: 'Hurricane Kick.glb',
                jump: 'Jumping (1).glb',
                hit: 'Receive Punch To The Face (2).glb'
            }),
            this.loadCharacter('fx', {
                idle: 'Fighting Idle (4).glb',
                run: 'Fast Run (2).glb',
                fall: 'Slipping.glb',
                punch: 'Punching (4).glb',
                kick: 'Chapa 2.glb',
                dance: 'Dancing Running Man.glb',
                special: 'Flying Kick.glb',
                jump: 'Jumping (4).glb',
                hit: 'Receive Punch To The Face (5).glb'
            }),
            this.loadCharacter('bru', {
                idle: 'Fighting Idle (2).glb',
                run: 'Fast Run.glb',
                fall: 'Falling Down (1).glb',
                punch: 'Punching (2).glb',
                kick: 'Mma Kick (2).glb',
                dance: 'Thriller Part 4 (1).glb',
                special: 'Spin Flip Kick (1).glb',
                jump: 'Jumping (2).glb',
                hit: 'Receive Punch To The Face (3).glb'
            }),
            this.loadCharacter('yona', {
                idle: 'Fighting Idle.glb',
                run: 'Running.glb',
                fall: 'Sweep Fall.glb',
                punch: 'Punching.glb',
                kick: 'Mma Kick.glb',
                dance: 'House Dancing.glb',
                special: 'Armada.glb',
                jump: 'Jumping.glb'
            }),
            this.loadCharacter('toons', {
                idle: 'Fighting Idle (2).glb',
                run: 'Running (1).glb',
                fall: 'Falling Down.glb',
                punch: 'Hook.glb',
                kick: 'Mma Kick (1).glb',
                dance: 'Breakdance Freeze Var 2.glb',
                special: 'Spin Flip Kick.glb',
                jump: 'Jumping (1).glb',
                hit: 'Receive Punch To The Face.glb'
            })
        ]

        await Promise.all(promises)
        return this.assets
    }

    async loadCharacter(name, files) {
        const characterData = { model: null, animations: {} }
        
        // Load each file and extract the first animation
        for (const [key, filename] of Object.entries(files)) {
            const path = `/models/perso ${name}/${filename}`
            console.log(`Loading ${name} - ${key}: ${path}`)
            const gltf = await this.loadGLTF(path)
            
            if (key === 'idle') {
                characterData.model = gltf.scene
                // Normalize model based on real height
                this.normalizeModel(characterData.model, name)
            }
            
            if (gltf.animations.length > 0) {
                characterData.animations[key] = gltf.animations[0]
            }
        }

        this.assets[name] = characterData
    }

    loadGLTF(path) {
        return new Promise((resolve, reject) => {
            this.loader.load(path, resolve, undefined, reject)
        })
    }

    normalizeModel(model, name) {
        // Fix for dark/black models
        model.traverse(child => {
            if (child.isMesh) {
                child.material.metalness = 0.2
                child.material.roughness = 0.8
                if (child.material.map) child.material.map.colorSpace = THREE.SRGBColorSpace
            }
        })

        // Scale and center
        const box = new THREE.Box3().setFromObject(model)
        const size = new THREE.Vector3()
        box.getSize(size)
        
        const realHeights = {
            'anne so': 1.65,
            'arno': 1.75,
            'bast': 1.85,
            'bru': 1.75,
            'camille': 1.65,
            'fx': 1.95,
            'jok': 1.90,
            'mimo': 1.70,
            'piou': 1.60,
            'rocky': 1.70,
            'tho': 1.65,
            'toons': 1.80,
            'tutur': 1.75,
            'yona': 1.75
        }
        
        // Base ratio: 1.75m real height = 3.5 in-game units
        const realHeight = realHeights[name] || 1.75
        
        // Global reduction: 40% for everyone (0.6), except Piou who gets reduced even more (0.55)
        const globalScale = name === 'piou' ? 0.55 : 0.6
        let targetHeight = realHeight * 2.0 * globalScale

        // Extra visual tweaks (e.g., making certain characters visually more imposing)
        const heightCorrections = {
            'bast': 1.1,
            'jok': 1.1,
            'fx': 1.1
        }

        if (heightCorrections[name]) {
            targetHeight *= heightCorrections[name]
        }
        
        const scaleFactor = targetHeight / size.y
        model.scale.setScalar(scaleFactor)
        
        // Offset so origin is at feet
        const newBox = new THREE.Box3().setFromObject(model)
        model.position.y -= newBox.min.y
    }
}
