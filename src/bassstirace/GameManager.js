import * as THREE from 'three'
import { Player } from './Player.js'
import { World } from './World.js'
import { PostProcessing } from './PostProcessing.js'
import { ModelLoader } from './ModelLoader.js'
import { AudioManager } from './AudioManager.js'
import { IntroScene } from './IntroScene.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

// ── SEUILS DE MÉDAILLES ────────────────────────────────────────────────────────
const MEDAL_BRONZE = 1000
const MEDAL_SILVER = 2500
const MEDAL_GOLD   = 5000

// ── NOMS DE ZONES ─────────────────────────────────────────────────────────────
const ZONE_NAMES = [
  '⚡ ZONE 1 : PIRALAKA ⚡',
  '🌀 ZONE 2 : LES BRUMES 🌀',
  '🔮 ZONE 3 : NEXUS TRANSE 🔮',
  '🌑 ZONE 4 : LE VIDE TOTAL 🌑'
]

export class GameManager {
  constructor() {
    this.state = 'LOADING'
    this.distance = 0
    this.transe   = 0
    this.feverMode  = false
    this.feverTimer = 0
    this.highScore = Number(localStorage.getItem('voyage_highscore')) || 0
    this.baseSpeed = 20
    this.speed     = this.baseSpeed
    this.clock     = new THREE.Clock()

    this.audioManager    = new AudioManager()
    this.cameraShakeTime = 0

    // Power-ups actifs
    this.shieldActive  = false
    this.magnetActive  = false
    this.magnetTimer   = 0
    this.speedDebuffTimer = 0

    // Combo streak
    this.comboStreak = 0
    this.comboTimer  = 0

    // Personnage en cours
    this.currentCharKey = null

    this.canvas = document.getElementById('game-canvas')

    // ── UI Elements ────────────────────────────────────────────────────────────
    this.uiLoadingScreen  = document.getElementById('loading-screen')
    this.uiProgressBar    = document.getElementById('progress-bar')
    this.uiSelectionScreen = document.getElementById('selection-screen')
    this.uiGameOverScreen = document.getElementById('gameover-screen')
    this.uiHud            = document.getElementById('hud')

    this.uiDistance    = document.getElementById('distance')
    this.uiTranseFill  = document.getElementById('transe-bar-fill')
    this.uiTranseBg    = document.querySelector('.transe-bar-bg')
    this.uiFinalScore  = document.getElementById('final-score')
    this.uiHighScore   = document.getElementById('high-score')

    this.uiSelectedCharName = document.getElementById('selected-char-name')
    this.portraitCards      = document.querySelectorAll('.portrait-card')
    this.btnRetry           = document.getElementById('retry-btn')

    this.selectionIndex       = 0
    this.targetCameraPos      = new THREE.Vector3(0, 1.6, -6)
    this.targetCameraLookAt   = new THREE.Vector3(0, 1.2, 0)
    this.currentCameraLookAt  = new THREE.Vector3(0, 1, 0)

    this.charConfigs = [
      { key: 'toons',    name: 'TOONS',    color: '0, 255, 255' },
      { key: 'tutur',    name: 'TUTUR',    color: '255, 255, 0' },
      { key: 'bru',      name: 'BRU',      color: '255, 0, 255' },
      { key: 'bast',     name: 'BAST',     color: '0, 255, 0' },
      { key: 'piou',     name: 'PIOU',     color: '255, 200, 0' },
      { key: 'mimo',     name: 'MIMO',     color: '160, 32, 240' },
      { key: 'rocky',    name: 'ROCKY',    color: '255, 0, 0' },
      { key: 'tho',      name: 'THO',      color: '0, 100, 255' },
      { key: 'arno',     name: 'ARNO',     color: '100, 255, 0' },
      { key: 'jok',      name: 'JOK',      color: '255, 0, 100' },
      { key: 'camille',  name: 'CAMILLE',  color: '255, 165, 0' },
      { key: 'anne so',  name: 'ANNE SO',  color: '255, 105, 180' },
      { key: 'fx',       name: 'FX',       color: '255, 140, 0' }
    ]

    this.gridMixers  = []
    this.mixers      = []
    this.handleSelectionInputBound = this.handleSelectionInput.bind(this)

    // Baseline Top 10 High Scores
    this.leaderboard = JSON.parse(localStorage.getItem('voyage_top_10')) || [
      { name: 'BAS', score: 4000, char: 'tutur' },
      { name: 'STI', score: 3000, char: 'toons' },
      { name: 'FXS', score: 2500, char: 'fx' },
      { name: 'BRU', score: 2000, char: 'bru' },
      { name: 'BOS', score: 1500, char: 'rocky' },
      { name: 'PIU', score: 1200, char: 'piou' },
      { name: 'MIM', score: 1000, char: 'mimo' },
      { name: 'ARN', score: 800,  char: 'arno' },
      { name: 'JOK', score: 600,  char: 'jok' },
      { name: 'CAM', score: 400,  char: 'camille' }
    ]
    this.uiLeaderboardList = document.getElementById('leaderboard-list')
    this.uiVirtualKeyboard = document.getElementById('virtual-keyboard-screen')
    this.uiKbScoreVal = document.getElementById('kb-score-val')

    this.kbInitials = ['_', '_', '_']
    this.kbCharIndex = 0
    this.kbSelectionIndex = 0
    this.prevGpButtons = null
  }

  // ── INIT ───────────────────────────────────────────────────────────────────

  init() {
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(0x2b053c, 0.012)

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1000)

    this.isPerfMode = localStorage.getItem('perf_mode') === 'true'
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.isPerfMode, alpha: true })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(this.isPerfMode ? 1 : Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping      = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.3

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.0)
    this.scene.add(ambientLight)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5)
    this.scene.add(hemiLight)
    const dirLight = new THREE.DirectionalLight(0xffffff, 4.0)
    dirLight.position.set(10, 20, 10)
    this.scene.add(dirLight)

    this.postProcessing = new PostProcessing(this.scene, this.camera, this.renderer)

    window.addEventListener('resize', this.onWindowResize.bind(this))

    // ── Écoute des events Player ──────────────────────────────────────────────
    window.addEventListener('player:jump', (e) => {
      this.audioManager.playSound(e.detail.type)
    })
    window.addEventListener('player:slide', () => {
      // Petit feedback visuel sur le HUD
      if (this.uiHud) this.uiHud.classList.add('slide-flash')
      setTimeout(() => this.uiHud && this.uiHud.classList.remove('slide-flash'), 300)
    })

    this.loadAssets()
    this.tick()
  }

  // ── CHARGEMENT ─────────────────────────────────────────────────────────────

  loadAssets() {
    this.uiLoadingScreen.classList.remove('hidden')
    this.uiSelectionScreen.classList.add('hidden')
    this.uiHud.classList.add('hidden')

    this.audioManager.loadAudio('/musique.mp3')

    this.loader = new ModelLoader(
      (progress) => { this.uiProgressBar.style.width = `${progress * 100}%` },
      (assets)   => { this.assets = assets; this.completeLoading() }
    )
    this.loader.load()
  }

  // ── SÉLECTION ──────────────────────────────────────────────────────────────

  completeLoading() {
    this.uiLoadingScreen.classList.add('hidden')
    this.uiSelectionScreen.classList.remove('hidden')
    this.state = 'SELECTION'

    this.camera.position.set(0, 2, -10)
    this.camera.lookAt(0, 1, 0)
    this.selectionDummy = null

    this.selectionSpot = new THREE.SpotLight(0xffffff, 80)
    this.selectionSpot.position.set(3, 6, -6)
    this.selectionSpot.angle   = Math.PI / 6
    this.selectionSpot.penumbra = 0.5
    this.scene.add(this.selectionSpot)

    this.selectionFill = new THREE.DirectionalLight(0xffffff, 1.0)
    this.selectionFill.position.set(-5, 2, -5)
    this.scene.add(this.selectionFill)

    // Grille de sélection 3D
    this.gridScene  = new THREE.Scene()
    this.gridCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
    this.gridCamera.position.set(0, 2.0, -8.5)
    this.gridCamera.lookAt(0, 1.5, 0)
    this.gridScene.add(new THREE.AmbientLight(0xffffff, 2.0))
    const gridDirLight = new THREE.DirectionalLight(0xffffff, 2.0)
    gridDirLight.position.set(5, 5, -5)
    this.gridScene.add(gridDirLight)

    this.gridModels = []
    this.charConfigs.forEach((config) => {
      const original = this.assets.characters[config.key].model
      if (!original) {
        this.gridModels.push(new THREE.Group())
        return
      }
      const clone = SkeletonUtils.clone(original)
      clone.position.set(0, -1.2, 0)
      clone.rotation.y = Math.PI

      const group = new THREE.Group()
      group.add(clone)
      group.visible = false
      this.gridScene.add(group)
      this.gridModels.push(group)

      const animToPlay = this.assets.characters[config.key].animations.dance
        || this.assets.characters[config.key].animations.idle
      if (animToPlay) {
        const mixer = new THREE.AnimationMixer(clone)
        mixer.clipAction(animToPlay).play()
        this.gridMixers.push(mixer)
      }
    })

    // ── Mise à jour des médailles sur les portraits ────────────────────────────
    this._refreshMedalsOnPortraits()
    this.refreshLeaderboardUI()

    // Listeners portraits
    this.portraitCards.forEach((card, index) => {
      card.onmouseenter = () => {
        this.selectionIndex = index
        this.updateSelectionUI()
      }
      card.onclick = () => {
        if (!this.assets.characters[this.charConfigs[index].key].model) return
        this.startGame(this.charConfigs[index].key)
      }
    })

    this.btnRetry.onclick = () => this.resetToSelection()
    
    const backToLauncherBtn = document.getElementById('back-to-launcher-btn')
    if (backToLauncherBtn) {
      backToLauncherBtn.onclick = () => {
        window.location.href = './index.html'
      }
    }

    window.addEventListener('keydown', this.handleSelectionInputBound)

    this.scene.fog = null
    this.selectionIndex = 0
    this.updateSelectionUI()
    if (this.postProcessing) this.postProcessing.reset()
  }

  // ── MÉDAILLES ──────────────────────────────────────────────────────────────

  _getMedal(distance) {
    if (distance >= MEDAL_GOLD)   return 'gold'
    if (distance >= MEDAL_SILVER) return 'silver'
    if (distance >= MEDAL_BRONZE) return 'bronze'
    return null
  }

  _refreshMedalsOnPortraits() {
    this.portraitCards.forEach((card, i) => {
      const config   = this.charConfigs[i]
      const best     = Number(localStorage.getItem(`voyage_highscore_${config.key}`)) || 0
      const medal    = this._getMedal(best)

      // Supprimer l'ancienne médaille
      const old = card.querySelector('.medal-badge')
      if (old) old.remove()

      if (medal) {
        const badge = document.createElement('div')
        badge.className = `medal-badge medal-${medal}`
        badge.title = `Record : ${best}m`
        const icons = { gold: '🥇', silver: '🥈', bronze: '🥉' }
        badge.textContent = icons[medal]
        card.appendChild(badge)
      }

      // Score record sous le label
      let scoreEl = card.querySelector('.portrait-record')
      if (!scoreEl) {
        scoreEl = document.createElement('div')
        scoreEl.className = 'portrait-record'
        card.appendChild(scoreEl)
      }
      scoreEl.textContent = best > 0 ? `${best}m` : ''
    })
  }

  // ── SÉLECTION INPUT ────────────────────────────────────────────────────────

  handleSelectionInput(e) {
    if (this.state === 'SELECTION') {
      if (e.key === 'ArrowLeft') {
        this.selectionIndex = (this.selectionIndex - 1 + this.charConfigs.length) % this.charConfigs.length
        this.updateSelectionUI()
      } else if (e.key === 'ArrowRight') {
        this.selectionIndex = (this.selectionIndex + 1) % this.charConfigs.length
        this.updateSelectionUI()
      } else if (e.key === 'Enter') {
        if (this.assets.characters[this.charConfigs[this.selectionIndex].key].model) {
          this.startGame(this.charConfigs[this.selectionIndex].key)
        }
      }
    } else if (this.state === 'INPUT_SCORE') {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        this.kbSelectionIndex = (this.kbSelectionIndex - 1 + 28) % 28
        this.updateVirtualKeyboardUI()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        this.kbSelectionIndex = (this.kbSelectionIndex + 1) % 28
        this.updateVirtualKeyboardUI()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        this.kbSelectionIndex = (this.kbSelectionIndex - 7 + 28) % 28
        this.updateVirtualKeyboardUI()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        this.kbSelectionIndex = (this.kbSelectionIndex + 7) % 28
        this.updateVirtualKeyboardUI()
      } else if (e.key === 'Enter') {
        e.preventDefault()
        this.triggerVirtualKeyboardSelect()
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        this.triggerVirtualKeyboardDelete()
      }
    } else if (this.state === 'GAMEOVER') {
      if (e.key === 'Enter') {
        this.resetToSelection()
      }
    }
  }

  updateSelectionUI() {
    const config = this.charConfigs[this.selectionIndex]

    this.portraitCards.forEach((card, i) => {
      if (i === this.selectionIndex) card.classList.add('selected')
      else card.classList.remove('selected')
    })

    this.uiSelectionScreen.style.setProperty('--accent-rgb', config.color)
    if (this.uiSelectedCharName) this.uiSelectedCharName.innerText = config.name

    if (this.selectionDummy) this.scene.remove(this.selectionDummy)
    this.mixers.forEach(m => m.stopAllAction())
    this.mixers = []

    const originalModel = this.assets.characters[config.key].model
    if (!originalModel) return
    this.selectionDummy = SkeletonUtils.clone(originalModel)
    this.selectionDummy.position.set(0, -0.6, 0)
    this.selectionDummy.rotation.y = Math.PI
    this.selectionDummy.scale.setScalar(0)
    this.scene.add(this.selectionDummy)

    const animToPlay = this.assets.characters[config.key].animations.dance
      || this.assets.characters[config.key].animations.idle
    if (animToPlay) {
      const mixer = new THREE.AnimationMixer(this.selectionDummy)
      mixer.clipAction(animToPlay).play()
      this.mixers.push(mixer)
    }

    if (this.selectionSpot) this.selectionSpot.target = this.selectionDummy
  }

  // ── DÉMARRAGE ──────────────────────────────────────────────────────────────

  startGame(characterKey) {
    this.state = 'INTRO'
    this.currentCharKey = characterKey
    this.distance   = 0
    this.transe     = 0
    this.feverMode  = false
    this.feverTimer = 0
    this.speed      = this.baseSpeed
    this.nextCopDistance  = 500
    this.nextBossDistance = 1000
    this.shieldActive = false
    this.magnetActive = false
    this.magnetTimer  = 0
    this.speedDebuffTimer = 0
    this.comboStreak  = 0
    this.comboTimer   = 0
    this.currentLevel = 0
    this.uiDistance.innerText = '0'

    if (this.uiTranseFill) this.uiTranseFill.style.width = '0%'
    if (this.uiTranseBg)   this.uiTranseBg.classList.remove('fever')

    this.uiSelectionScreen.classList.add('hidden')
    this.uiGameOverScreen.classList.add('hidden')

    window.removeEventListener('keydown', this.handleSelectionInputBound)

    if (this.mixers) this.mixers.forEach(m => m.stopAllAction())
    this.mixers = []

    if (this.selectionDummy) { this.scene.remove(this.selectionDummy); this.selectionDummy = null }
    if (this.selectionSpot)  { this.scene.remove(this.selectionSpot);  this.selectionSpot  = null }
    if (this.selectionFill)  { this.scene.remove(this.selectionFill);  this.selectionFill  = null }

    this.gridMixers = []
    this.gridModels = []

    this.cameraBasePos = new THREE.Vector3(0, 3.2, 9.5)
    this.camera.position.copy(this.cameraBasePos)
    this.camera.lookAt(0, 0.4, -15)

    this.audioManager.init(this.camera)

    if (!this.player) {
      this.player = new Player(this.scene, this.assets.characters[characterKey])
      this.world  = new World(this.scene, this.assets)
    } else {
      this.player.setCharacter(this.assets.characters[characterKey])
      this.player.reset()
      this.world.reset()
    }

    this.postProcessing.reset()
    this.scene.fog = new THREE.FogExp2(0x2b053c, 0.012)

    this.introScene = new IntroScene(this, this.audioManager, () => {
      this.state = 'PLAYING'
      this.uiHud.classList.remove('hidden')
    })
    this.introScene.start()
  }

  // ── RESET VERS SÉLECTION ───────────────────────────────────────────────────

  resetToSelection() {
    this.uiGameOverScreen.classList.add('hidden')
    if (this.uiVirtualKeyboard) this.uiVirtualKeyboard.classList.add('hidden')
    this.audioManager.stop()
    this.audioManager.setPlaybackRate(1.0)
 
    if (this.player) this.scene.remove(this.player.mesh)
    if (this.world)  this.world.reset()
 
    this.completeLoading()
  }

  // ── GAME OVER ──────────────────────────────────────────────────────────────

  gameOver() {
    this.player.playFall()
 
    this.musicSlowdownTimer = 1.2
    this.initialFailRate    = this.audioManager.getPlaybackRate()
 
    const score = Math.floor(this.distance)
 
    // ── High score global ─────────────────────────────────────────────────────
    if (score > this.highScore) {
      this.highScore = score
      localStorage.setItem('voyage_highscore', this.highScore.toString())
    }
 
    // ── High score par personnage ──────────────────────────────────────────────
    if (this.currentCharKey) {
      const charKey    = `voyage_highscore_${this.currentCharKey}`
      const charBest   = Number(localStorage.getItem(charKey)) || 0
      if (score > charBest) {
        localStorage.setItem(charKey, score.toString())
      }
    }
 
    // Re-register keydown listener for keyboard entries
    window.addEventListener('keydown', this.handleSelectionInputBound)
 
    const qualifies = this.checkScoreQualification(score)
    if (qualifies) {
      this.state = 'INPUT_SCORE'
      this.openVirtualKeyboard(score)
    } else {
      this.showGameOverScreen(score)
    }
  }
 
  checkScoreQualification(score) {
    if (score <= 0) return false
    if (this.leaderboard.length < 10) return true
    return score > this.leaderboard[this.leaderboard.length - 1].score
  }
 
  openVirtualKeyboard(score) {
    this.kbScore = score
    this.uiHud.classList.add('hidden')
    if (this.uiVirtualKeyboard) {
      this.uiVirtualKeyboard.classList.remove('hidden')
      
      const keys = this.uiVirtualKeyboard.querySelectorAll('.kb-key')
      keys.forEach((keyEl, index) => {
        keyEl.onclick = (e) => {
          e.stopPropagation()
          this.kbSelectionIndex = index
          this.triggerVirtualKeyboardSelect()
        }
      })
    }
    if (this.uiKbScoreVal) {
      this.uiKbScoreVal.innerText = score
    }
    
    this.kbInitials = ['_', '_', '_']
    this.kbCharIndex = 0
    this.kbSelectionIndex = 0
    
    this.updateVirtualKeyboardUI()
  }
 
  updateVirtualKeyboardUI() {
    for (let i = 0; i < 3; i++) {
      const letterEl = document.getElementById(`letter-${i}`)
      if (letterEl) {
        letterEl.innerText = this.kbInitials[i]
        letterEl.className = 'name-letter'
        if (i === this.kbCharIndex) {
          letterEl.classList.add('active-letter')
        } else if (this.kbInitials[i] !== '_') {
          letterEl.classList.add('filled')
        }
      }
    }
 
    if (this.uiVirtualKeyboard) {
      const keys = this.uiVirtualKeyboard.querySelectorAll('.kb-key')
      keys.forEach((keyEl, index) => {
        if (index === this.kbSelectionIndex) {
          keyEl.classList.add('selected')
        } else {
          keyEl.classList.remove('selected')
        }
      })
    }
  }
 
  triggerVirtualKeyboardSelect() {
    const keys = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z','DEL','END']
    const selectedKey = keys[this.kbSelectionIndex]
 
    if (selectedKey === 'DEL') {
      this.triggerVirtualKeyboardDelete()
    } else if (selectedKey === 'END') {
      this.submitScore()
    } else {
      if (this.kbCharIndex < 3) {
        this.kbInitials[this.kbCharIndex] = selectedKey
        if (this.kbCharIndex < 2) {
          this.kbCharIndex++
        }
        this.audioManager.playSound('collect')
        this.updateVirtualKeyboardUI()
      }
    }
  }
 
  triggerVirtualKeyboardDelete() {
    if (this.kbCharIndex > 0 && this.kbInitials[this.kbCharIndex] === '_') {
      this.kbCharIndex--
      this.kbInitials[this.kbCharIndex] = '_'
    } else {
      this.kbInitials[this.kbCharIndex] = '_'
    }
    this.audioManager.playSound('jump')
    this.updateVirtualKeyboardUI()
  }
 
  submitScore() {
    let name = this.kbInitials.join('').replace(/_/g, '').trim()
    if (name.length === 0) name = 'AAA'
 
    const entry = {
      name: name,
      score: this.kbScore,
      char: this.currentCharKey || 'unknown',
      date: new Date().toLocaleDateString()
    }
 
    this.leaderboard.push(entry)
    this.leaderboard.sort((a, b) => b.score - a.score)
    this.leaderboard = this.leaderboard.slice(0, 10)
 
    localStorage.setItem('voyage_top_10', JSON.stringify(this.leaderboard))
 
    if (this.uiVirtualKeyboard) {
      this.uiVirtualKeyboard.classList.add('hidden')
    }
 
    this.showGameOverScreen(this.kbScore)
  }
 
  showGameOverScreen(score) {
    this.state = 'GAMEOVER'
    this.uiHud.classList.add('hidden')
    this.uiGameOverScreen.classList.remove('hidden')
    this.uiFinalScore.innerText = score
    this.uiHighScore.innerText  = this.highScore
 
    const medal = this._getMedal(score)
    const medalEl = document.getElementById('gameover-medal')
    if (medalEl) {
      const icons = { gold: '🥇 GOLD !', silver: '🥈 SILVER !', bronze: '🥉 BRONZE !' }
      medalEl.textContent = medal ? icons[medal] : ''
      medalEl.className   = `gameover-medal ${medal ? `medal-${medal}` : ''}`
    }
  }
 
  refreshLeaderboardUI() {
    if (!this.uiLeaderboardList) return
    this.uiLeaderboardList.innerHTML = ''
    
    this.leaderboard.forEach((entry, idx) => {
      const li = document.createElement('li')
      li.className = `rank-${idx}`
      
      const charName = entry.char ? entry.char.toUpperCase() : 'UNKNOWN'
      li.innerHTML = `
        <span>${idx + 1}. <span class="leaderboard-name">${entry.name}</span> (${charName})</span>
        <span class="leaderboard-score">${entry.score}m</span>
      `
      this.uiLeaderboardList.appendChild(li)
    })
  }

  // ── POPUP FLOTTANT ─────────────────────────────────────────────────────────

  showPopup(text, type = 'default') {
    const container = document.getElementById('score-popup-container')
    if (!container) return
    const popup = document.createElement('div')
    popup.className = `score-popup popup-${type}`
    popup.textContent = text
    popup.style.left  = `${35 + Math.random() * 30}%`
    container.appendChild(popup)
    setTimeout(() => popup.remove(), 1200)
  }

  // ── TRANSITION DE ZONE ─────────────────────────────────────────────────────

  showLevelTransition(levelIndex) {
    const overlay = document.getElementById('level-transition')
    const text    = document.getElementById('level-transition-text')
    if (!overlay || !text) return
    text.textContent = ZONE_NAMES[levelIndex] || `ZONE ${levelIndex + 1}`
    overlay.classList.remove('hidden', 'lt-fadeout')
    overlay.classList.add('lt-visible')
    this.postProcessing.addBloomIntensity(1.0)
    this.cameraShakeTime = 0.5

    setTimeout(() => {
      overlay.classList.add('lt-fadeout')
      setTimeout(() => {
        overlay.classList.remove('lt-visible', 'lt-fadeout')
        overlay.classList.add('hidden')
      }, 800)
    }, 1800)
  }

  // ── TRANSE & FEVER ─────────────────────────────────────────────────────────

  addTranse() {
    if (this.feverMode) return
    this.transe += 25
    this.postProcessing.addBloomIntensity(0.1)
    this.audioManager.playSound('collect')
    this.showPopup('+25 TRANSE', 'transe')
    if (this.transe >= 100) {
      this.transe = 100
      this.startFeverMode()
    }
  }

  setShield(active) {
    this.shieldActive = active
    if (this.player && this.player.mesh) {
      this.player.mesh.traverse(c => {
        if (c.isMesh && c.material) {
          c.material.emissive = new THREE.Color(active ? 0x00aaff : 0x000000)
          c.material.emissiveIntensity = active ? 1.0 : 0
        }
      })
    }
  }

  triggerShockwave() {
    this.cameraShakeTime = 0.8
    this.postProcessing.addBloomIntensity(2.0)
    this.audioManager.playSound('goldenvinyl')
    this.showPopup('💥 SHOCKWAVE !', 'golden')
    if (this.world) {
      this.world.obstacles.forEach(o => this.scene.remove(o.mesh))
      this.world.obstacles = []
      this.world.enemies.forEach(e => this.scene.remove(e.mesh))
      this.world.enemies = []
    }
  }

  startFeverMode() {
    this.feverMode  = true
    this.feverTimer = 8.0
    this.speed += 20
    this.cameraShakeTime = 0.5
    this.postProcessing.addBloomIntensity(0.6)
    this.audioManager.setPlaybackRate(1.15)
    this.audioManager.playSound('fever')
    this.uiTranseBg.classList.add('fever')
    if (this.player) this.player.setFeverMode(true)
    this.showPopup('🔥 FEVER MODE !', 'fever')
  }

  // ── UPDATE PRINCIPAL ───────────────────────────────────────────────────────

  update(dt) {
    this.pollGamepad()

    this.mixers.forEach(m => m.update(dt))
    this.gridMixers.forEach(m => m.update(dt))
    if (this.player && this.player.mixer) this.player.mixer.update(dt)
    if (this.world  && this.world.mandalaMixer) this.world.mandalaMixer.update(dt)

    // ── SÉLECTION ─────────────────────────────────────────────────────────────
    if (this.state === 'SELECTION') {
      this.camera.position.lerp(this.targetCameraPos, dt * 5)
      this.currentCameraLookAt.lerp(this.targetCameraLookAt, dt * 5)
      this.camera.lookAt(this.currentCameraLookAt)

      if (this.selectionDummy && this.selectionDummy.scale.x < 1) {
        this.selectionDummy.scale.setScalar(Math.min(1, this.selectionDummy.scale.x + dt * 4))
      }
      const time = this.clock.getElapsedTime()
      if (this.selectionDummy) {
        this.selectionDummy.rotation.y = Math.PI + Math.sin(time * 0.8) * 0.15
      }
    }
    // ── JEU ───────────────────────────────────────────────────────────────────
    if (this.state === 'PLAYING') {
      // Vitesse progressive
      this.speed += dt * 0.4
 
      // Gestion du malus de vitesse (contravention)
      let currentEffectiveSpeed = this.speed
      if (this.speedDebuffTimer > 0) {
        this.speedDebuffTimer -= dt
        // Réduit la vitesse de 10 unités pour donner l'impression d'être ralenti/lourd
        currentEffectiveSpeed = Math.max(10, this.speed - 10)
        // Ralentissement dynamique de la musique (effet audio déformé)
        if (!this.feverMode) {
          const ratio = 0.80 + (1 - (this.speedDebuffTimer / 3.0)) * 0.20
          this.audioManager.setPlaybackRate(ratio)
        }
        if (this.speedDebuffTimer <= 0) {
          if (!this.feverMode) this.audioManager.setPlaybackRate(1.0)
          this.showPopup('Vitesse rétablie !', 'info')
        }
      }
 
      this.distance += currentEffectiveSpeed * dt
      this.uiDistance.innerText = Math.floor(this.distance)

      // FOV dynamique modéré pour éviter la distorsion de perspective des lignes
      const targetFOV = 58 + Math.min(12, (this.distance / 200))
      this.camera.fov += (targetFOV - this.camera.fov) * dt * 2
      this.camera.updateProjectionMatrix()

      // ── Progression de niveau ──────────────────────────────────────────────
      const calculatedLevel = Math.floor(this.distance / 2500)
      if (calculatedLevel !== this.currentLevel && calculatedLevel < 4) {
        this.currentLevel = calculatedLevel
        this.world.setLevel(this.currentLevel)
        this.showLevelTransition(this.currentLevel)
      }

      // ── Spawn Cops & Boss ──────────────────────────────────────────────────
      if (this.distance > this.nextCopDistance) {
        this.world.spawnEnemy()
        this.nextCopDistance += 1200
      }
      if (this.distance > this.nextBossDistance) {
        this.world.spawnBoss(this.distance)
        this.nextBossDistance += 1500
      }

      // ── Transe & Fever ────────────────────────────────────────────────────
      if (this.feverMode) {
        this.feverTimer -= dt
        this.transe = (this.feverTimer / 8.0) * 100
        if (this.feverTimer <= 0) {
          this.feverMode = false
          this.transe    = 0
          this.uiTranseBg.classList.remove('fever')
          this.speed -= 20
          this.audioManager.setPlaybackRate(1.0)
          if (this.player) this.player.setFeverMode(false)
        }
      } else {
        if (this.transe > 0) {
          this.transe -= dt * 2
          if (this.transe < 0) this.transe = 0
        }
      }
      this.uiTranseFill.style.width = this.transe + '%'

      // ── Combo timer ───────────────────────────────────────────────────────
      if (this.comboTimer > 0) {
        this.comboTimer -= dt
        if (this.comboTimer <= 0) this.comboStreak = 0
      }

      // ── Données audio ─────────────────────────────────────────────────────
      const bassData = this.audioManager.getBassData() / 255.0
      const midData  = this.audioManager.getMidData()  / 255.0
      const highData = this.audioManager.getHighData() / 255.0

      // On passe les données mid/high au player comme propriétés (World les lira)
      if (this.player) {
        this.player._midData  = midData
        this.player._highData = highData
      }

      this.player.update(dt)
      this.world.update(dt, currentEffectiveSpeed, this.player, bassData, this.distance, this.feverMode)

      // ── Traîne Fever ──────────────────────────────────────────────────────
      if (this.world) {
        this.world.updateFeverTrail(this.player.mesh.position, this.feverMode, dt)
      }

      this.postProcessing.update(dt, this.transe, this.state, this.feverMode, this.speedDebuffTimer > 0)

      // ── Power-up Magnétique ───────────────────────────────────────────────
      if (this.magnetActive) {
        this.magnetTimer -= dt
        if (this.magnetTimer <= 0) {
          this.magnetActive = false
          this.uiHud.classList.remove('magnet-active')
          this.showPopup('Aimant terminé', 'info')
        } else {
          // Attire les collectables vers le joueur
          const playerPos = this.player.mesh.position
          this.world.collectables.forEach(c => {
            const dx   = playerPos.x - c.mesh.position.x
            const dz   = playerPos.z - c.mesh.position.z
            const dist = Math.sqrt(dx * dx + dz * dz)
            if (dist < 10 && dist > 0.1) {
              c.mesh.position.x += (dx / dist) * dt * 8
              c.mesh.position.z += (dz / dist) * dt * 8
            }
          })
        }
      }

      // ── Camera Shake ──────────────────────────────────────────────────────
      if (this.cameraShakeTime > 0) {
        this.cameraShakeTime -= dt
        const amp = this.cameraShakeTime * 2.0
        this.camera.position.x = this.cameraBasePos.x + (Math.random() - 0.5) * amp
        this.camera.position.y = this.cameraBasePos.y + (Math.random() - 0.5) * amp
      } else {
        this.camera.position.lerp(this.cameraBasePos, dt * 10)
      }

      // ── Collisions ────────────────────────────────────────────────────────
      const playerBox       = this.player.getBoundingBox()
      const collisionResult = this.world.checkCollisions(playerBox)

      if (collisionResult && collisionResult.type === 'obstacle') {
        if (collisionResult.isTicket) {
          // Contravention ! Pas d'élimination, mais un gros malus de vitesse + perte de transe
          this.world.destroyEntity(collisionResult.index, collisionResult.arrayName || 'obstacles')
          this.cameraShakeTime = 0.5
          this.audioManager.playSound('destroy')
          
          // Malus : perte de 45% de la barre de transe
          this.transe = Math.max(0, this.transe - 45)
          
          // Malus de vitesse de 3 secondes
          this.speedDebuffTimer = 3.0
          
          this.showPopup('💸 CONTRAVENTION : -45 TRANSE !', 'fever')
        } else if (this.feverMode || this.shieldActive) {
          this.world.destroyEntity(collisionResult.index, collisionResult.arrayName || 'obstacles')
          this.cameraShakeTime = 0.2
          this.audioManager.playSound('destroy')
          this.showPopup('💥 DÉTRUIT !', 'destroy')
          if (this.shieldActive) this.setShield(false)
        } else {
          this.gameOver()
          this.postProcessing.startBadTrip()
        }

      } else if (collisionResult && collisionResult.type === 'nearMiss') {
        this.comboStreak++
        this.comboTimer = 3.0 // 3s pour enchaîner
        const bonus = Math.min(10, 2 + this.comboStreak)
        this.transe = Math.min(100, this.transe + bonus)
        this.cameraShakeTime = 0.1

        if (this.comboStreak >= 2) {
          this.showPopup(`⚡ COMBO x${this.comboStreak} !`, 'combo')
        } else {
          this.showPopup('PRÈS !', 'nearmiss')
        }
        if (this.comboStreak >= 3) {
          this.audioManager.playSound('combo')
        }

      } else if (collisionResult && collisionResult.type === 'jumpPad') {
        this.player.jump()
        this.cameraShakeTime = 0.1
        this.audioManager.playSound('jump')

      } else if (collisionResult && collisionResult.type === 'collectable') {
        this.addTranse()

      } else if (collisionResult && collisionResult.type === 'gourd') {
        this.setShield(true)
        this.audioManager.playSound('shield')
        this.showPopup('🛡 BOUCLIER !', 'shield')

      } else if (collisionResult && collisionResult.type === 'goldenVinyl') {
        this.triggerShockwave()

      } else if (collisionResult && collisionResult.type === 'magnet') {
        this.magnetActive = true
        this.magnetTimer  = 6.0
        this.audioManager.playSound('magnet')
        this.showPopup('🧲 MAGNETO !', 'magnet')
        this.uiHud.classList.add('magnet-active')
      }
    }

    // ── GAME OVER ─────────────────────────────────────────────────────────────
    if (this.state === 'GAMEOVER') {
      if (this.musicSlowdownTimer > 0) {
        this.musicSlowdownTimer -= dt
        const progress = Math.max(0, this.musicSlowdownTimer / 1.2)
        this.audioManager.setPlaybackRate(this.initialFailRate * progress)
        if (progress <= 0) this.audioManager.stop()
      }
      this.postProcessing.update(dt, this.transe, this.state, false, false)
    }
  }

  // ── TICK ───────────────────────────────────────────────────────────────────

  tick() {
    requestAnimationFrame(this.tick.bind(this))
    const dt = Math.min(this.clock.getDelta(), 0.05) // Cap dt pour éviter les sauts

    try {
      this.update(dt)

      if (this.state === 'SELECTION') {
        this.renderer.setScissorTest(false)
        this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight)
        if (this.isPerfMode) {
          this.renderer.render(this.scene, this.camera)
        } else {
          this.postProcessing.render()
        }

        this.renderer.setScissorTest(true)
        const pixelRatio = this.renderer.getPixelRatio()
        this.portraitCards.forEach((card, i) => {
          const rect   = card.getBoundingClientRect()
          const width  = (rect.right - rect.left) * pixelRatio
          const height = (rect.bottom - rect.top) * pixelRatio
          const left   = rect.left * pixelRatio
          const bottom = (window.innerHeight - rect.bottom) * pixelRatio

          this.renderer.setViewport(left, bottom, width, height)
          this.renderer.setScissor(left, bottom, width, height)
          this.gridCamera.aspect = width / height
          this.gridCamera.updateProjectionMatrix()
          this.gridModels.forEach((m, idx) => m.visible = (idx === i))
          this.renderer.render(this.gridScene, this.gridCamera)
        })
        this.renderer.setScissorTest(false)
        this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight)

      } else {
        this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight)
        if (this.isPerfMode) {
          this.renderer.render(this.scene, this.camera)
        } else {
          this.postProcessing.render()
        }
      }
    } catch (e) {
      if (!this.hasLoggedError) {
        this.hasLoggedError = true
        console.error('FATAL ERROR IN TICK:', e)
        const errDiv = document.createElement('div')
        errDiv.style = 'position:absolute;top:0;left:0;color:white;z-index:9999;background:red;padding:10px;'
        errDiv.innerHTML = 'CRASH: ' + e.message + '<br><pre>' + e.stack + '</pre>'
        document.body.appendChild(errDiv)
      }
    }
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.postProcessing.setSize(window.innerWidth, window.innerHeight)
  }

  // ── GAMEPAD POLLING & ARCADE MAPPINGS ──────────────────────────────────────
  pollGamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return
    const gamepads = navigator.getGamepads()
    const gp = gamepads[0]
    if (!gp) {
      this.prevGpButtons = null
      return
    }

    const isPressed = (b) => typeof b === 'object' ? b.pressed : b === 1.0

    const axisX = gp.axes[0]
    const axisY = gp.axes[1]
    const dpadLeft = gp.buttons[14] && isPressed(gp.buttons[14])
    const dpadRight = gp.buttons[15] && isPressed(gp.buttons[15])
    const dpadUp = gp.buttons[12] && isPressed(gp.buttons[12])
    const dpadDown = gp.buttons[13] && isPressed(gp.buttons[13])

    const btnA = gp.buttons[0] && isPressed(gp.buttons[0])
    const btnB = gp.buttons[1] && isPressed(gp.buttons[1])
    const btnStart = gp.buttons[9] && isPressed(gp.buttons[9])

    const controls = {
      left: axisX < -0.5 || dpadLeft,
      right: axisX > 0.5 || dpadRight,
      up: axisY < -0.5 || dpadUp,
      down: axisY > 0.5 || dpadDown,
      a: btnA,
      b: btnB,
      start: btnStart
    }

    if (!this.prevGpButtons) {
      this.prevGpButtons = { left: false, right: false, up: false, down: false, a: false, b: false, start: false }
    }

    const justPressed = (key) => controls[key] && !this.prevGpButtons[key]

    if (this.state === 'SELECTION') {
      if (justPressed('left')) {
        this.selectionIndex = (this.selectionIndex - 1 + this.charConfigs.length) % this.charConfigs.length
        this.updateSelectionUI()
      } else if (justPressed('right')) {
        this.selectionIndex = (this.selectionIndex + 1) % this.charConfigs.length
        this.updateSelectionUI()
      } else if (justPressed('a') || justPressed('start')) {
        if (this.assets.characters[this.charConfigs[this.selectionIndex].key].model) {
          this.startGame(this.charConfigs[this.selectionIndex].key)
        }
      }
    } else if (this.state === 'INPUT_SCORE') {
      if (justPressed('left')) {
        this.kbSelectionIndex = (this.kbSelectionIndex - 1 + 28) % 28
        this.updateVirtualKeyboardUI()
      } else if (justPressed('right')) {
        this.kbSelectionIndex = (this.kbSelectionIndex + 1) % 28
        this.updateVirtualKeyboardUI()
      } else if (justPressed('up')) {
        this.kbSelectionIndex = (this.kbSelectionIndex - 7 + 28) % 28
        this.updateVirtualKeyboardUI()
      } else if (justPressed('down')) {
        this.kbSelectionIndex = (this.kbSelectionIndex + 7) % 28
        this.updateVirtualKeyboardUI()
      } else if (justPressed('a')) {
        this.triggerVirtualKeyboardSelect()
      } else if (justPressed('b')) {
        this.triggerVirtualKeyboardDelete()
      } else if (justPressed('start')) {
        this.submitScore()
      }
    } else if (this.state === 'PLAYING') {
      if (justPressed('left')) {
        if (this.player) this.player.currentLane = Math.max(-2, this.player.currentLane - 1)
      } else if (justPressed('right')) {
        if (this.player) this.player.currentLane = Math.min(2, this.player.currentLane + 1)
      }

      // (Jump controls completely removed to keep gameplay simple)

      // Slide can be triggered by D-pad Down, Stick Down, or action buttons B / X
      const slideBtn = controls.down || btnB || (gp.buttons[2] && isPressed(gp.buttons[2]))
      if (slideBtn && this.player) {
        this.player.slide()
      }
    } else if (this.state === 'GAMEOVER') {
      if (justPressed('a') || justPressed('start')) {
        this.resetToSelection()
      }
    }

    this.prevGpButtons = controls
  }
}
