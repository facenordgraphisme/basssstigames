import * as THREE from 'three'
import { Stage } from './Stage'
import { Fighter } from '../entities/Fighter'
import { PostProcessing } from './PostProcessing'
import { AudioManager } from './AudioManager'
import { VFXManager } from './VFXManager'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

export class GameManager {
    constructor(config, assets) {
        this.config = config
        this.assets = assets
        this.state = 'MENU'
        this.clock = new THREE.Clock()
        this.timeScale = 1.0
        this.isCPUMode = false
        this.shakeIntensity = 0.0

        // Systems
        this.audio = new AudioManager()
        
        // Three.js Setup
        this.scene = new THREE.Scene()
        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000)
        this.isPerfMode = localStorage.getItem('perf_mode') === 'true'
        this.renderer = new THREE.WebGLRenderer({
            canvas: config.canvas,
            antialias: !this.isPerfMode,
            alpha: true
        })
        this.renderer.setSize(window.innerWidth, window.innerHeight)
        this.renderer.setPixelRatio(this.isPerfMode ? 1 : Math.min(window.devicePixelRatio, 2))
        this.renderer.outputColorSpace = THREE.SRGBColorSpace
        this.renderer.shadowMap.enabled = !this.isPerfMode

        this.vfx = new VFXManager(this.scene)
        this.postProcessing = new PostProcessing(this.scene, this.camera, this.renderer)

        // Lighting
        this.scene.add(new THREE.AmbientLight(0xffffff, 1.2))
        const spot = new THREE.SpotLight(0xffffff, 1.5)
        spot.position.set(5, 10, 5)
        spot.castShadow = !this.isPerfMode
        this.scene.add(spot)

        this.stage = new Stage(this.scene)
        this.fighters = []
        this.previewFighters = { p1: null, p2: null }
        this.selectedChars = { p1: null, p2: null }
        this.previewDebounce = null
        this.currentPreviewIds = { p1: null, p2: null }
        this.previewCache = { p1: {}, p2: {} }
        this.initPreviewCache()
        
        this.keys = {}
        this.lastKeyTimes = { p1: {}, p2: {} }
        this.dashes = { p1: null, p2: null }
        this.hitStopTimer = 0.0
        this.cameraShakeOffset = new THREE.Vector3()

        window.addEventListener('keydown', (e) => {
            const now = performance.now()
            const code = e.code
            
            // Map keys to player and direction for double-tap dash
            let player = null
            let direction = null
            if (code === 'KeyA') { player = 'p1'; direction = 'left' }
            else if (code === 'KeyD') { player = 'p1'; direction = 'right' }
            else if (code === 'ArrowLeft') { player = 'p2'; direction = 'left' }
            else if (code === 'ArrowRight') { player = 'p2'; direction = 'right' }
            
            if (player && direction) {
                const prevTime = this.lastKeyTimes[player][direction] || 0
                if (now - prevTime < 250) {
                    this.dashes[player] = direction
                }
                this.lastKeyTimes[player][direction] = now
            }

            this.keys[code] = true
            this.audio.startMusic()
        })
        window.addEventListener('mousedown', () => {
            this.audio.startMusic()
        })
        window.addEventListener('keyup', (e) => this.keys[e.code] = false)
        window.addEventListener('resize', () => this.onResize())
        
        this.scores = { p1: 0, p2: 0 }
        this.currentRound = 1
        this.timeLeft = 60
        this.realClock = new THREE.Clock()

        this.prevGamepadMenu = { p1: {}, p2: {} }
        this.menuIndexes = { p1: 0, p2: 0 }
        this.selectedStage = 'nuit'
    }

    initPreviewCache() {
        console.log("Initializing Preview Cache...")
        Object.entries(this.assets).forEach(([id, asset]) => {
            if (!asset.model) return
            ['p1', 'p2'].forEach(side => {
                const pos = side === 'p1' ? new THREE.Vector3(-3.5, 0, -2) : new THREE.Vector3(3.5, 0, -2)
                const fighter = new Fighter(this.scene, {
                    id: `preview_${side}_${id}`,
                    position: pos,
                    model: SkeletonUtils.clone(asset.model),
                    animations: asset.animations
                })
                fighter.mesh.rotation.y = side === 'p1' ? Math.PI / 4 : -Math.PI / 4
                fighter.mesh.visible = false
                this.previewCache[side][id] = fighter
            })
        })
    }

    transitionTo(newState) {
        this.state = newState
        Object.values(this.config.ui.screens).forEach(s => s.classList.remove('active'))

        if (newState === 'MENU') {
            this.config.ui.screens.loading?.classList.remove('active')
            this.config.ui.screens.menu?.classList.add('active')
            this.camera.position.set(0, 2.5, 8.5)
            this.camera.lookAt(0, 1.2, 0)
        } else if (newState === 'CHARACTER_SELECT') {
            this.config.ui.screens.loading?.classList.remove('active')
            this.config.ui.screens.selection.classList.add('active')
            this.scores = { p1: 0, p2: 0 }
            this.currentRound = 1
            this.setupSelection()
        } else if (newState === 'STAGE_SELECT') {
            this.config.ui.screens.stageSelect.classList.add('active')
            this.setupStageSelection()
        } else if (newState === 'BATTLE_INIT') {
            this.config.ui.screens.battle.classList.add('active')
            this.startBattle()
        } else if (newState === 'GAMEOVER') {
            this.config.ui.screens.gameover.classList.add('active')
            this.timeScale = 1.0
        }
    }

    setupSelection() {
        // Reset
        if (this.previewFighters.p1) this.scene.remove(this.previewFighters.p1.mesh)
        if (this.previewFighters.p2) this.scene.remove(this.previewFighters.p2.mesh)
        this.previewFighters = { p1: null, p2: null }
        this.selectedChars = { p1: null, p2: null }
        this.currentPreviewIds = { p1: null, p2: null }

        const p1Status = document.getElementById('p1-status')
        const p2Status = document.getElementById('p2-status')
        const p1Name = document.getElementById('p1-char-name')
        const p2Name = document.getElementById('p2-char-name')

        p1Status.innerText = "J1 : EN ATTENTE"
        p2Status.innerText = "J2 : EN ATTENTE"
        p1Name.innerText = "???"
        p2Name.innerText = "???"

        p1Status.style.color = ''
        p2Status.style.color = ''

        this.camera.position.set(0, 2, 8)
        this.camera.lookAt(0, 1, 0)

        // Mouse hover and click events for character selection
        const cards = document.querySelectorAll('.char-card')
        cards.forEach((card, index) => {
            card.onmouseenter = () => {
                if (!this.selectedChars.p1) {
                    this.menuIndexes.p1 = index
                    this.updateCharSelectCursor()
                } else if (!this.selectedChars.p2) {
                    this.menuIndexes.p2 = index
                    this.updateCharSelectCursor()
                }
            }
            card.onclick = () => {
                if (!this.selectedChars.p1) {
                    const charId = card.dataset.char
                    this.selectedChars.p1 = charId
                    const statusElem = document.getElementById('p1-status')
                    statusElem.innerText = `J1 : PRÊT (${charId.toUpperCase()})`
                    statusElem.style.color = `var(--p1-color)`
                    this.audio.playImpact('PUNCH')
                    this.checkSelectionReady()
                } else if (!this.selectedChars.p2) {
                    const charId = card.dataset.char
                    this.selectedChars.p2 = charId
                    const statusElem = document.getElementById('p2-status')
                    statusElem.innerText = `J2 : PRÊT (${charId.toUpperCase()})`
                    statusElem.style.color = `var(--p2-color)`
                    this.audio.playImpact('KICK')
                    this.checkSelectionReady()
                }
            }
        })

        // Initial menu cursor
        this.menuIndexes = { p1: 0, p2: 13 }
        this.updateCharSelectCursor()
    }

    checkSelectionReady() {
        if (this.selectedChars.p1 && this.selectedChars.p2) {
            if (!this.isTransitioning) {
                this.isTransitioning = true
                setTimeout(() => {
                    this.transitionTo('STAGE_SELECT')
                    this.isTransitioning = false
                }, 1500)
            }
        }
    }

    updatePreview(side, charId) {
        Object.values(this.previewCache[side]).forEach(p => p.mesh.visible = false)
        const preview = this.previewCache[side][charId]
        if (preview) {
            preview.mesh.visible = true
            this.previewFighters[side] = preview
            document.getElementById(`${side}-char-name`).innerText = charId.toUpperCase()
        }
    }

    updateCharSelectCursor() {
        const cards = document.querySelectorAll('.char-card')
        
        // Reset all styles
        cards.forEach(c => {
            c.style.transform = ''
            c.style.borderWidth = '2px'
            c.style.borderColor = 'rgba(255,255,255,0.3)'
            c.style.boxShadow = 'none'
        })
        
        const styleSelected = (card, color) => {
            card.style.transform = 'scale(1.1)'
            card.style.borderColor = color
            card.style.borderWidth = '6px'
            card.style.boxShadow = `0 0 20px ${color}`
        }

        const p1Card = cards[this.menuIndexes.p1]
        const p2Card = cards[this.menuIndexes.p2]
        
        // P1 Cursor
        if (p1Card) {
            styleSelected(p1Card, 'var(--p1-color)')
            const charId = p1Card.dataset.char
            if (!this.selectedChars.p1 && charId !== this.currentPreviewIds.p1) {
                this.updatePreview('p1', charId)
                this.currentPreviewIds.p1 = charId
            }
        }
        
        // P2 Cursor
        if (p2Card) {
            if (this.menuIndexes.p1 === this.menuIndexes.p2) {
                p2Card.style.borderWidth = '6px'
                p2Card.style.borderColor = 'white'
                p2Card.style.boxShadow = `0 0 20px var(--p1-color), 0 0 20px var(--p2-color) inset`
            } else {
                styleSelected(p2Card, 'var(--p2-color)')
            }

            const charId = p2Card.dataset.char
            if (!this.selectedChars.p2 && charId !== this.currentPreviewIds.p2) {
                this.updatePreview('p2', charId)
                this.currentPreviewIds.p2 = charId
            }
        }
    }

    setupStageSelection() {
        this.menuIndexes.p1 = 0 // 0 for jour, 1 for nuit
        const cards = document.querySelectorAll('.stage-card')
        
        cards.forEach((card, index) => {
            card.onmouseenter = () => {
                this.menuIndexes.p1 = index
                cards.forEach(c => c.classList.remove('selected'))
                card.classList.add('selected')
            }
            card.onclick = () => {
                this.selectedStage = card.dataset.stage
                this.stage.setTheme(this.selectedStage)
                this.transitionTo('BATTLE_INIT')
            }
        })
    }

    startBattle() {
        this.fighters.forEach(f => this.scene.remove(f.mesh))
        if (this.previewFighters.p1) this.scene.remove(this.previewFighters.p1.mesh)
        if (this.previewFighters.p2) this.scene.remove(this.previewFighters.p2.mesh)
        
        this.fighters = []
        this.previewFighters = { p1: null, p2: null }
        // Hide all previews
        Object.values(this.previewCache.p1).forEach(p => p.mesh.visible = false)
        Object.values(this.previewCache.p2).forEach(p => p.mesh.visible = false)
        this.timeScale = 1.0

        document.querySelector('.left .player-name').innerText = `J1: ${this.selectedChars.p1.toUpperCase()}`
        document.querySelector('.right .player-name').innerText = `J2: ${this.selectedChars.p2.toUpperCase()}`
        this.updateScoreUI()

        const p1Port = document.getElementById('p1-portrait')
        const p2Port = document.getElementById('p2-portrait')
        if (p1Port) {
            p1Port.innerText = this.selectedChars.p1.substring(0, 2).toUpperCase()
            p1Port.style.borderColor = 'var(--p1-color)'
            p1Port.style.boxShadow = '0 0 15px var(--p1-color)'
        }
        if (p2Port) {
            p2Port.innerText = this.isCPUMode ? 'CPU' : this.selectedChars.p2.substring(0, 2).toUpperCase()
            p2Port.style.borderColor = 'var(--p2-color)'
            p2Port.style.boxShadow = '0 0 15px var(--p2-color)'
        }

        const createFighter = (id, side) => {
            const charId = this.selectedChars[side]
            const asset = this.assets[charId]
            const model = SkeletonUtils.clone(asset.model)
            model.traverse(c => { if (c.isMesh && c.material) c.material = c.material.clone() })
            
            const controls = side === 'p1' ? 
                { left: 'KeyA', right: 'KeyD', jump: 'KeyW', punch: 'KeyF', kick: 'KeyG', block: 'KeyS', special: 'KeyH' } :
                { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', punch: 'Numpad1', kick: 'Numpad2', block: 'ArrowDown', special: 'Numpad3' }

            return new Fighter(this.scene, {
                id: id,
                position: new THREE.Vector3(side === 'p1' ? -3 : 3, 0, 0),
                model: model,
                animations: asset.animations,
                controls: controls,
                isCPU: side === 'p2' && this.isCPUMode,
                onSpecial: () => {
                    this.timeScale = 0.3
                    
                    const opponent = this.fighters.find(f => f.id !== id)
                    if (opponent) opponent.isFrozen = true

                    setTimeout(() => {
                        if (this.state === 'BATTLE') this.timeScale = 1.0
                        if (opponent) opponent.isFrozen = false
                    }, 1500)
                }
            })
        }

        this.fighters.push(createFighter(1, 'p1'), createFighter(2, 'p2'))
        this.startRound()
    }

    updateScoreUI() {
        ['p1', 'p2'].forEach(side => {
            const dots = document.querySelectorAll(`#${side}-rounds .dot`)
            dots.forEach((dot, index) => {
                if (index < this.scores[side]) dot.classList.add('won')
                else dot.classList.remove('won')
            })
        })
    }

    startRound() {
        this.state = 'ROUND_START'
        this.timeLeft = 60
        this.roundStartTimer = 3.0
        this.shakeIntensity = 0.0
        this.winnerSide = null
        document.getElementById('battle-timer').innerText = this.timeLeft
        
        // Reset Fighters
        const [p1, p2] = this.fighters
        if (p1 && p2) {
            p1.reset()
            p2.reset()
            p1.mesh.position.set(-3, 0, 0)
            p2.mesh.position.set(3, 0, 0)
        }

        const ann = document.getElementById('round-announcement')
        ann.classList.remove('hidden')
        ann.innerText = `ROUND ${this.currentRound}`
        
        setTimeout(() => {
            ann.innerText = "READY ?"
            setTimeout(() => {
                ann.innerText = "FIGHT !"
                this.state = 'BATTLE'
                setTimeout(() => ann.classList.add('hidden'), 1000)
            }, 1500)
        }, 1500)
    }

    endRound(winnerSide, timeOver = false) {
        this.state = 'KO'
        this.timeScale = 0.2
        this.winnerSide = winnerSide
        
        if (!timeOver) this.audio.playKO()
        
        setTimeout(() => {
            this.timeScale = 1.0
            
            if (winnerSide) {
                this.scores[winnerSide]++
                this.updateScoreUI()
                const winnerText = winnerSide === 'p1' ? "JOUEUR 1" : "JOUEUR 2"
                
                const ann = document.getElementById('round-announcement')
                ann.classList.remove('hidden')
                ann.innerText = `${winnerText} GAGNE`
                
                const winnerFighter = winnerSide === 'p1' ? this.fighters[0] : this.fighters[1]
                winnerFighter.victoryDance()
            } else {
                const ann = document.getElementById('round-announcement')
                ann.classList.remove('hidden')
                ann.innerText = `ÉGALITÉ`
            }

            setTimeout(() => {
                document.getElementById('round-announcement').classList.add('hidden')
                if (this.scores.p1 >= 2 || this.scores.p2 >= 2) {
                    const grandWinner = this.scores.p1 >= 2 ? "JOUEUR 1" : "JOUEUR 2"
                    const winText = `${grandWinner} REMPORTE LE MATCH`
                    const wElem = document.getElementById('winner-text')
                    wElem.innerText = winText
                    wElem.setAttribute('data-text', winText)
                    this.transitionTo('GAMEOVER')
                } else {
                    this.currentRound++
                    this.startRound()
                }
            }, 4000)
        }, 1500)
    }

    updateGamepadInputs(activeKeys) {
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : []
        
        // Base menu inputs mapped from keyboard keys to ensure standalone keyboard works
        const menuInputs = {
            p1: {
                up: !!activeKeys['KeyW'],
                down: !!activeKeys['KeyS'],
                left: !!activeKeys['KeyA'],
                right: !!activeKeys['KeyD'],
                select: !!activeKeys['KeyF']
            },
            p2: {
                up: !!activeKeys['ArrowUp'],
                down: !!activeKeys['ArrowDown'],
                left: !!activeKeys['ArrowLeft'],
                right: !!activeKeys['ArrowRight'],
                select: !!activeKeys['Numpad1'] || !!activeKeys['Enter']
            }
        }

        for (let i = 0; i < 2; i++) {
            const gp = gamepads[i]
            if (!gp) continue
            
            const side = i === 0 ? 'p1' : 'p2'
            const controls = side === 'p1' ? 
                { left: 'KeyA', right: 'KeyD', jump: 'KeyW', punch: 'KeyF', kick: 'KeyG', block: 'KeyS', special: 'KeyH' } :
                { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', punch: 'Numpad1', kick: 'Numpad2', block: 'ArrowDown', special: 'Numpad3' }

            const isPressed = (b) => typeof b === "object" ? b.pressed : b === 1.0

            const up = (gp.buttons[12] && isPressed(gp.buttons[12])) || gp.axes[1] < -0.5
            const down = (gp.buttons[13] && isPressed(gp.buttons[13])) || gp.axes[1] > 0.5
            const left = (gp.buttons[14] && isPressed(gp.buttons[14])) || gp.axes[0] < -0.5
            const right = (gp.buttons[15] && isPressed(gp.buttons[15])) || gp.axes[0] > 0.5
            
            const btnA = gp.buttons[0] && isPressed(gp.buttons[0])
            const btnB = gp.buttons[1] && isPressed(gp.buttons[1])
            const btnX = gp.buttons[2] && isPressed(gp.buttons[2])
            const btnY = gp.buttons[3] && isPressed(gp.buttons[3])
            const lTrig = gp.buttons[6] && isPressed(gp.buttons[6])
            const rTrig = gp.buttons[7] && isPressed(gp.buttons[7])

            if (up) menuInputs[side].up = true
            if (down) menuInputs[side].down = true
            if (left) menuInputs[side].left = true
            if (right) menuInputs[side].right = true
            if (btnA || btnX) menuInputs[side].select = true

            // Gameplay Inputs (merged)
            if (left) activeKeys[controls.left] = true
            if (right) activeKeys[controls.right] = true
            if (up || btnA) activeKeys[controls.jump] = true
            if (btnX) activeKeys[controls.punch] = true
            if (btnB) activeKeys[controls.kick] = true
            if (btnY) activeKeys[controls.special] = true
            if (down || lTrig || rTrig) activeKeys[controls.block] = true
        }

        return menuInputs
    }

    handleMenus(menuInputs) {
        ['p1', 'p2'].forEach(side => {
            const inputs = menuInputs[side]
            const prev = this.prevGamepadMenu[side]
            
            const justPressed = (btn) => inputs[btn] && !prev[btn]

            if (this.state === 'CHARACTER_SELECT') {
                if (!this.selectedChars[side]) {
                    let move = 0
                    if (justPressed('left')) move = -1
                    if (justPressed('right')) move = 1
                    if (justPressed('up')) move = -7
                    if (justPressed('down')) move = 7
                    
                    if (move !== 0) {
                        this.menuIndexes[side] = (this.menuIndexes[side] + move + 14) % 14
                        this.updateCharSelectCursor()
                    }

                    if (justPressed('select')) {
                        const cards = document.querySelectorAll('.char-card')
                        const charId = cards[this.menuIndexes[side]].dataset.char
                        
                        this.selectedChars[side] = charId
                        const statusElem = document.getElementById(`${side}-status`)
                        statusElem.innerText = `J${side === 'p1' ? '1' : '2'} : PRÊT (${charId.toUpperCase()})`
                        statusElem.style.color = `var(--${side}-color)`
                        
                        this.audio.playImpact(side === 'p1' ? 'PUNCH' : 'KICK')
                        this.checkSelectionReady()
                    }
                }
            } else if (this.state === 'STAGE_SELECT' && side === 'p1') {
                let move = 0
                if (justPressed('left')) move = -1
                if (justPressed('right')) move = 1
                
                if (move !== 0) {
                    this.menuIndexes.p1 = (this.menuIndexes.p1 + move + 2) % 2
                    const cards = document.querySelectorAll('.stage-card')
                    cards[this.menuIndexes.p1].onmouseenter()
                }

                if (justPressed('select')) {
                    const cards = document.querySelectorAll('.stage-card')
                    cards[this.menuIndexes.p1].onclick()
                }
            }

            this.prevGamepadMenu[side] = inputs
        })
    }

    update(time) {
        const rawDt = this.clock.getDelta()
        const beatValue = this.audio ? this.audio.getBeatValue() : 0
        
        // Stage beat sync
        this.stage.update(time, beatValue)
        
        // Update particles smoothly independently of fighter hitstop
        this.vfx.update(rawDt * this.timeScale)

        let dt = rawDt * this.timeScale
        if (this.hitStopTimer > 0) {
            this.hitStopTimer -= rawDt
            dt = 0.001 // freeze/slow motion for fighters
        }

        const activeKeys = { ...this.keys }
        const menuInputs = this.updateGamepadInputs(activeKeys)

        if (['CHARACTER_SELECT', 'STAGE_SELECT'].includes(this.state)) {
            this.handleMenus(menuInputs)
        }

        if (this.state === 'CHARACTER_SELECT') {
            if (this.previewFighters.p1) this.previewFighters.p1.update(dt, {}, [])
            if (this.previewFighters.p2) this.previewFighters.p2.update(dt, {}, [])
        }

        if (['BATTLE', 'KO', 'ROUND_START', 'TIME_OVER', 'GAMEOVER'].includes(this.state)) {
            const realDt = this.realClock.getDelta()
            
            // Update timer
            if (this.state === 'BATTLE') {
                this.timeLeft -= realDt
                
                if (this.timeLeft <= 0) {
                    this.timeLeft = 0
                    this.handleTimeOver()
                }
                document.getElementById('battle-timer').innerText = Math.ceil(this.timeLeft)
            }

            const keysToPass = this.state === 'BATTLE' ? activeKeys : {}
            this.fighters.forEach(f => {
                const side = f.id === 1 ? 'p1' : 'p2'
                const dashDir = this.dashes[side]
                f.update(dt, keysToPass, this.fighters, this.vfx, dashDir)
            })
            // Reset dashes after passing them
            this.dashes = { p1: null, p2: null }
            
            if (this.state === 'BATTLE') {
                this.resolvePhysicalCollisions()
                this.checkCollisions()
            }
            
            if (this.fighters.length === 2) {
                const p1 = this.fighters[0].mesh.position
                const p2 = this.fighters[1].mesh.position
                const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5)
                
                if (this.state === 'ROUND_START') {
                    this.roundStartTimer -= realDt
                    const progress = 1.0 - Math.max(0, this.roundStartTimer) / 3.0
                    
                    // Cinematic pan: Sweeps to the front
                    const angle = (1.0 - Math.pow(progress, 0.5)) * Math.PI / 1.5
                    const radius = 9 - progress * 2 // Starts further, comes closer
                    
                    this.camera.position.x = Math.sin(angle) * radius
                    this.camera.position.z = Math.cos(angle) * radius
                    this.camera.position.y = 1.5 + Math.sin(progress * Math.PI) * 1.5
                    this.camera.lookAt(mid.x, mid.y + 1, mid.z)
                } else if (this.state === 'KO' || this.state === 'GAMEOVER' || this.state === 'TIME_OVER') {
                    // Zoom on winner
                    let target = mid
                    if (this.winnerSide) {
                        const winner = this.winnerSide === 'p1' ? this.fighters[0] : this.fighters[1]
                        target = winner.mesh.position.clone()
                    }
                    this.camera.position.x += (target.x + 1.5 - this.camera.position.x) * 0.05
                    this.camera.position.y += (target.y + 1.5 - this.camera.position.y) * 0.05
                    this.camera.position.z += (3.5 - this.camera.position.z) * 0.05
                    this.camera.lookAt(target.x, target.y + 1.2, target.z)
                } else {
                    // Normal Battle Camera
                    this.camera.position.x += (mid.x - this.camera.position.x) * 0.1
                    this.camera.position.y += (Math.max(2, mid.y + 1) - this.camera.position.y) * 0.1
                    
                    const dist = Math.abs(p1.x - p2.x)
                    const heightDist = Math.abs(p1.y - p2.y)
                    this.camera.position.z = Math.max(8, dist + 4 + heightDist * 0.5)
                    this.camera.lookAt(mid.x, mid.y + 1, mid.z)
                }
            }
        }

        // Apply directional camera shake with decay
        if (this.cameraShakeOffset.lengthSq() > 0.0001) {
            this.camera.position.add(this.cameraShakeOffset)
            this.cameraShakeOffset.multiplyScalar(0.85) // exponential decay
        }

        if (this.shakeIntensity > 0.0) {
            const shakeX = (Math.random() - 0.5) * this.shakeIntensity
            const shakeY = (Math.random() - 0.5) * this.shakeIntensity
            this.camera.position.x += shakeX
            this.camera.position.y += shakeY
            this.shakeIntensity *= 0.9
            if (this.shakeIntensity < 0.01) this.shakeIntensity = 0.0
        }

        if (this.isPerfMode) {
            this.renderer.render(this.scene, this.camera)
        } else {
            this.postProcessing.render()
        }
    }

    checkCollisions() {
        const [p1, p2] = this.fighters
        if (!p1 || !p2) return

        const checkHit = (attacker, victim) => {
            const horizontalDist = Math.abs(attacker.mesh.position.x - victim.mesh.position.x)
            const verticalDist = Math.abs(attacker.mesh.position.y - victim.mesh.position.y)
            
            if (attacker.isAttacking && attacker.canDealDamage && horizontalDist < 1.8 && verticalDist < 2.5) {
                const isSpecial = attacker.currentAttackDamage > 30
                const isLow = !!attacker.currentAttackLow
                
                // Deal damage and retrieve block status
                const hitResult = victim.takeDamage(attacker.currentAttackDamage, isSpecial, isLow)
                
                // Gain transe when dealing damage too
                attacker.transe += attacker.currentAttackDamage * 0.5
                attacker.transe = Math.min(attacker.maxTranse, attacker.transe)

                attacker.comboCount++
                attacker.comboTimer = 1.5
                attacker.updateComboUI()

                attacker.canDealDamage = false
                
                // Hit sparks
                this.vfx.createHitSpark(victim.mesh.position.clone().add(new THREE.Vector3(0, 1.5, 0)), isSpecial ? 0xff00ff : 0x00ffff)
                
                // Floating Text & Audio feedback based on results
                const txtPos = victim.mesh.position.clone().add(new THREE.Vector3(0, 2.2, 0))
                const textCol = attacker.id === 1 ? 'var(--p1-color)' : 'var(--p2-color)'
                
                if (hitResult === 'BREAK') {
                    this.vfx.createFloatingText(txtPos, 'BRISÉ !', '#ffff00')
                    this.audio.playImpact('KICK')
                    this.hitStopTimer = 0.16
                    
                    const dirX = Math.sign(victim.mesh.position.x - attacker.mesh.position.x)
                    this.cameraShakeOffset.set(dirX * 0.7, (Math.random() - 0.5) * 0.35, 0)
                } else if (hitResult === 'BLOCKED') {
                    this.vfx.createFloatingText(txtPos, 'BLOQUÉ', '#00ffcc')
                    this.audio.playImpact('BLOCK')
                    this.hitStopTimer = 0.03
                    
                    const dirX = Math.sign(victim.mesh.position.x - attacker.mesh.position.x)
                    this.cameraShakeOffset.set(dirX * 0.15, (Math.random() - 0.5) * 0.05, 0)
                } else {
                    const roundedDmg = Math.round(attacker.currentAttackDamage)
                    if (isSpecial) {
                        this.vfx.createFloatingText(txtPos, `SPÉCIAL: -${roundedDmg}`, '#ff00ff')
                    } else {
                        this.vfx.createFloatingText(txtPos, `-${roundedDmg} PV`, textCol)
                    }
                    this.audio.playImpact(attacker.currentAttackDamage > 12 ? 'KICK' : 'PUNCH')
                    this.hitStopTimer = isSpecial ? 0.15 : 0.05
                    
                    const dirX = Math.sign(victim.mesh.position.x - attacker.mesh.position.x)
                    const shakeAmt = isSpecial ? 0.8 : (attacker.currentAttackDamage > 12 ? 0.45 : 0.2)
                    this.cameraShakeOffset.set(dirX * shakeAmt, (Math.random() - 0.5) * shakeAmt * 0.4, 0)
                }
                
                if (victim.health <= 0) {
                    this.winnerSide = attacker.id === 1 ? 'p1' : 'p2'
                    this.endRound(this.winnerSide)
                }
            }
        }
        checkHit(p1, p2); checkHit(p2, p1)
    }

    handleTimeOver() {
        this.state = 'TIME_OVER'
        const ann = document.getElementById('round-announcement')
        ann.classList.remove('hidden')
        ann.innerText = "TIME OVER"
        
        const [p1, p2] = this.fighters
        let winnerSide = null
        if (p1.health > p2.health) winnerSide = 'p1'
        else if (p2.health > p1.health) winnerSide = 'p2'
        this.winnerSide = winnerSide
        
        setTimeout(() => this.endRound(winnerSide, true), 2000)
    }

    resolvePhysicalCollisions() {
        const [p1, p2] = this.fighters
        if (!p1 || !p2) return
        
        const distX = p1.mesh.position.x - p2.mesh.position.x
        const absDistX = Math.abs(distX)
        const distY = Math.abs(p1.mesh.position.y - p2.mesh.position.y)
        
        const MIN_DIST_X = 1.0
        const MAX_DIST_Y = 1.5
        
        if (absDistX < MIN_DIST_X && distY < MAX_DIST_Y) {
            const overlap = MIN_DIST_X - absDistX
            const pushAmount = overlap / 2
            
            // Determine who is on the left
            const p1IsLeft = p1.mesh.position.x < p2.mesh.position.x
            
            if (p1IsLeft) {
                p1.mesh.position.x -= pushAmount
                p2.mesh.position.x += pushAmount
            } else {
                p1.mesh.position.x += pushAmount
                p2.mesh.position.x -= pushAmount
            }
            
            // Re-apply stage bounds to both to avoid pushing out of bounds
            p1.mesh.position.x = Math.max(-10, Math.min(10, p1.mesh.position.x))
            p2.mesh.position.x = Math.max(-10, Math.min(10, p2.mesh.position.x))
            
            // If one was clamped by the wall, the distance might still be < MIN_DIST_X
            // In that case, we need to push the OTHER character away from the wall
            const newDistX = Math.abs(p1.mesh.position.x - p2.mesh.position.x)
            if (newDistX < MIN_DIST_X) {
                if (p1.mesh.position.x === -10) p2.mesh.position.x = -10 + MIN_DIST_X
                else if (p1.mesh.position.x === 10) p2.mesh.position.x = 10 - MIN_DIST_X
                else if (p2.mesh.position.x === -10) p1.mesh.position.x = -10 + MIN_DIST_X
                else if (p2.mesh.position.x === 10) p1.mesh.position.x = 10 - MIN_DIST_X
            }
        }
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight
        this.camera.updateProjectionMatrix()
        this.renderer.setSize(window.innerWidth, window.innerHeight)
        this.postProcessing.setSize(window.innerWidth, window.innerHeight)
    }
}
