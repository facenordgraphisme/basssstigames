import * as THREE from 'three'

export class AudioManager {
  constructor() {
    this.audioLoader = new THREE.AudioLoader()
    this.sound = null
    this.analyser = null
    this.isLoaded = false
    this.buffer = null
    this.dataArray = new Uint8Array(64)
  }

  loadAudio(url) {
    return new Promise((resolve) => {
      this.audioLoader.load(url, (buffer) => {
        this.buffer = buffer
        this.isLoaded = true
        resolve()
      })
    })
  }

  init(camera) {
    if (!this.sound) {
      const listener = new THREE.AudioListener()
      camera.add(listener)
      this.sound = new THREE.Audio(listener)
      this.analyser = new THREE.AudioAnalyser(this.sound, 128)
      if (this.buffer) {
        this.sound.setBuffer(this.buffer)
        this.sound.setLoop(true)
        this.sound.setVolume(0.5)
      }
    }
  }

  play() {
    if (this.sound && !this.sound.isPlaying && this.isLoaded) {
      this.sound.play()
    }
  }

  stop() {
    if (this.sound && this.sound.isPlaying) {
      this.sound.stop()
    }
  }

  setPlaybackRate(rate) {
    if (this.sound) {
      if (rate <= 0) rate = 0.001
      this.sound.setPlaybackRate(rate)
    }
  }

  getPlaybackRate() {
    return (this.sound && this.sound.isPlaying) ? this.sound.playbackRate : 1.0
  }

  // ── ANALYSE FRÉQUENTIELLE ──────────────────────────────────────────────────

  getBassData() {
    if (this.analyser) {
      const data = this.analyser.getFrequencyData()
      let sum = 0
      for (let i = 0; i < 5; i++) sum += data[i]
      return sum / 5
    }
    return 0
  }

  getMidData() {
    if (this.analyser) {
      const data = this.analyser.getFrequencyData()
      let sum = 0
      for (let i = 8; i < 24; i++) sum += data[i]
      return sum / 16
    }
    return 0
  }

  getHighData() {
    if (this.analyser) {
      const data = this.analyser.getFrequencyData()
      let sum = 0
      for (let i = 24; i < 48; i++) sum += data[i]
      return sum / 24
    }
    return 0
  }

  // ── EFFETS SONORES PROCÉDURAUX ─────────────────────────────────────────────

  playSound(type) {
    if (!this.sound || !this.sound.context) return
    const ctx = this.sound.context
    const t = ctx.currentTime

    switch (type) {

      case 'collect': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain); gain.connect(ctx.destination)
        osc.frequency.setValueAtTime(800, t)
        osc.frequency.exponentialRampToValueAtTime(1400, t + 0.12)
        gain.gain.setValueAtTime(0.25, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25)
        osc.start(t); osc.stop(t + 0.25)
        break
      }

      case 'shield': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sawtooth'
        osc.connect(gain); gain.connect(ctx.destination)
        osc.frequency.setValueAtTime(150, t)
        osc.frequency.exponentialRampToValueAtTime(500, t + 0.3)
        gain.gain.setValueAtTime(0.2, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4)
        osc.start(t); osc.stop(t + 0.4)
        break
      }

      case 'fever': {
        [300, 420, 540, 680, 850].forEach((freq, i) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.connect(gain); gain.connect(ctx.destination)
          osc.frequency.value = freq
          const st = t + i * 0.07
          gain.gain.setValueAtTime(0.18, st)
          gain.gain.exponentialRampToValueAtTime(0.001, st + 0.45)
          osc.start(st); osc.stop(st + 0.45)
        })
        break
      }

      case 'destroy': {
        const bufSize = Math.floor(ctx.sampleRate * 0.25)
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
        const bufData = buf.getChannelData(0)
        for (let i = 0; i < bufSize; i++) bufData[i] = (Math.random() * 2 - 1) * (1 - i / bufSize)
        const source = ctx.createBufferSource()
        source.buffer = buf
        const gain = ctx.createGain()
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'; filter.frequency.value = 400
        source.connect(filter); filter.connect(gain); gain.connect(ctx.destination)
        gain.gain.setValueAtTime(0.6, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25)
        source.start(t); source.stop(t + 0.25)
        break
      }

      case 'jump': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain); gain.connect(ctx.destination)
        osc.frequency.setValueAtTime(280, t)
        osc.frequency.exponentialRampToValueAtTime(560, t + 0.12)
        gain.gain.setValueAtTime(0.18, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
        osc.start(t); osc.stop(t + 0.18)
        break
      }

      case 'doublejump': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain); gain.connect(ctx.destination)
        osc.frequency.setValueAtTime(460, t)
        osc.frequency.exponentialRampToValueAtTime(920, t + 0.14)
        gain.gain.setValueAtTime(0.22, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
        osc.start(t); osc.stop(t + 0.22)
        break
      }

      case 'combo': {
        [420, 530, 670, 840].forEach((freq, i) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.connect(gain); gain.connect(ctx.destination)
          osc.frequency.value = freq
          const st = t + i * 0.08
          gain.gain.setValueAtTime(0.22, st)
          gain.gain.exponentialRampToValueAtTime(0.001, st + 0.13)
          osc.start(st); osc.stop(st + 0.13)
        })
        break
      }

      case 'magnet': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'square'
        osc.connect(gain); gain.connect(ctx.destination)
        osc.frequency.setValueAtTime(200, t)
        osc.frequency.exponentialRampToValueAtTime(800, t + 0.2)
        gain.gain.setValueAtTime(0.15, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
        osc.start(t); osc.stop(t + 0.3)
        break
      }

      case 'goldenvinyl': {
        [600, 800, 1000, 1250].forEach((freq, i) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.connect(gain); gain.connect(ctx.destination)
          osc.frequency.value = freq
          const st = t + i * 0.07
          gain.gain.setValueAtTime(0.22, st)
          gain.gain.exponentialRampToValueAtTime(0.001, st + 0.35)
          osc.start(st); osc.stop(st + 0.35)
        })
        break
      }
    }
  }

  // ── BATTEMENT DE CŒUR (Intro) ──────────────────────────────────────────────

  startHeartbeat() {
    if (!this.sound || !this.sound.context) return
    if (this.heartbeatInterval) return
    const audioCtx = this.sound.context
    this.heartbeatInterval = setInterval(() => {
      this.playKick(audioCtx)
    }, 750)
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
  }

  playKick(audioCtx) {
    const t = audioCtx.currentTime
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.frequency.setValueAtTime(150, t)
    osc.frequency.exponentialRampToValueAtTime(0.001, t + 0.5)
    gain.gain.setValueAtTime(1.0, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    osc.start(t)
    osc.stop(t + 0.5)
  }
}
