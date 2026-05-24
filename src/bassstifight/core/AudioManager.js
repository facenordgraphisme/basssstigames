export class AudioManager {
    constructor() {
        this.bgm = new Audio('/01-perception_and_sonic_massala-boogudah.mp3')
        this.bgm.loop = true
        this.bgm.volume = 0.5
        this.bgm.crossOrigin = "anonymous"
        
        this.ctx = new (window.AudioContext || window.webkitAudioContext)()
        this.analyser = this.ctx.createAnalyser()
        this.analyser.fftSize = 64
        this.dataArray = new Uint8Array(this.analyser.frequencyBinCount)
        this.sourceConnected = false
    }

    startMusic() {
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        if (!this.sourceConnected) {
            try {
                const source = this.ctx.createMediaElementSource(this.bgm)
                source.connect(this.analyser)
                this.analyser.connect(this.ctx.destination)
                this.sourceConnected = true
            } catch (e) {
                console.warn("Audio node connection failed:", e)
            }
        }
        console.log("Attempting to play music:", this.bgm.src)
        this.bgm.play().then(() => {
            console.log("Music playing successfully")
        }).catch(e => {
            console.warn("Audio play blocked:", e)
        })
    }

    getBeatValue() {
        if (!this.sourceConnected) return 0
        this.analyser.getByteFrequencyData(this.dataArray)
        // Focus on low/bass frequencies (indices 0 to 6)
        let sum = 0
        const bassBins = 6
        for (let i = 0; i < bassBins; i++) {
            sum += this.dataArray[i]
        }
        const avg = sum / bassBins
        return avg / 255 // Return normalized value 0-1
    }

    stopMusic() {
        this.bgm.pause()
    }

    // Synthesize impact sounds using Web Audio API
    playImpact(type) {
        const osc = this.ctx.createOscillator()
        const gain = this.ctx.createGain()

        if (type === 'PUNCH') {
            osc.type = 'sine'
            osc.frequency.setValueAtTime(150, this.ctx.currentTime)
            osc.frequency.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1)
            gain.gain.setValueAtTime(0.5, this.ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1)
        } else if (type === 'KICK') {
            osc.type = 'square'
            osc.frequency.setValueAtTime(100, this.ctx.currentTime)
            osc.frequency.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2)
            gain.gain.setValueAtTime(0.4, this.ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2)
        } else if (type === 'BLOCK') {
            osc.type = 'triangle'
            osc.frequency.setValueAtTime(400, this.ctx.currentTime)
            gain.gain.setValueAtTime(0.2, this.ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05)
        }

        osc.connect(gain)
        gain.connect(this.ctx.destination)
        
        osc.start()
        osc.stop(this.ctx.currentTime + 0.2)
    }

    playKO() {
        const osc = this.ctx.createOscillator()
        const gain = this.ctx.createGain()
        osc.frequency.setValueAtTime(200, this.ctx.currentTime)
        osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 1)
        gain.gain.setValueAtTime(0.5, this.ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 1)
        
        osc.connect(gain)
        gain.connect(this.ctx.destination)
        osc.start()
        osc.stop(this.ctx.currentTime + 1)
    }
}
