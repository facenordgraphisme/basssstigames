export class IntroScene {
  constructor(gameManager, audioManager, onComplete) {
    this.gameManager = gameManager
    this.audioManager = audioManager
    this.onComplete = onComplete

    this.uiScreen = document.getElementById('intro-screen')
    this.uiFlash = document.getElementById('intro-bg-flash')
    this.uiArtwork = document.getElementById('intro-artwork')
    this.uiPortrait = document.getElementById('intro-portrait')
    this.uiDialogueBox = document.getElementById('intro-dialogue-container')
    this.uiSpeaker = document.getElementById('intro-speaker')
    this.uiText = document.getElementById('intro-text')
    this.uiFinalText = document.getElementById('intro-final-text')

    this.script = [
      { speaker: null, text: "Hautes-Alpes. Quelque part entre le Grand Mont à Tête Plate et le Mont Cassé...", artwork: null, portrait: null },
      { speaker: "LA PIERRE PLATE", text: "... Entends-tu ce que le silence essaie de te dire ?", artwork: "/pierre.png", portrait: null },
      { trigger: 'flash', speaker: "LE FESTIVALIER", text: "Oula... Je savais qu'on ne devait pas goûter à cette sève de Risagna avant le set de BASSS... Les montagnes... elles bougent ?", portrait: "/festivalier.png" },
      { speaker: "LE GENDARME", text: "Halte-là ! Vos vibrations perturbent l'ordre préfectoral ! La fête est finie, petit cueilleur de baies. Rendez-nous la Pierre !", artwork: "/gendarme.png", portrait: null },
      { speaker: "LE FESTIVALIER", text: "Jamais ! Si la Pierre s'arrête de vibrer, c'est l'Année des Crânes qui recommence ! Je dois courir... courir jusqu'au cœur du Sound System !", artwork: "/gendarme.png", portrait: "/festivalier.png" },
      { speaker: "LA PIERRE PLATE", text: "Cours, fils de Piralaka. Absorbe les notes, évite les mauvaises ondes. Si tu t'arrêtes, le monde s'éteint.", artwork: "/pierre.png", portrait: null },
      { trigger: 'end_text' }
    ]

    this.currentStep = 0
    this.isFinished = false
    
    this.handleInputBound = this.handleInput.bind(this)
  }

  start() {
    this.uiScreen.classList.remove('hidden')
    this.uiDialogueBox.classList.remove('hidden')
    this.audioManager.startHeartbeat()
    
    window.addEventListener('keydown', this.handleInputBound)
    this.uiScreen.addEventListener('click', this.handleInputBound)

    this.renderStep()
  }

  handleInput(e) {
    if (this.isFinished) {
      if (e.type === 'click' || e.key === 'Enter') {
        this.finish()
      }
      return
    }

    if (e.type === 'click' || e.key === 'Enter') {
      this.currentStep++
      
      if (this.currentStep < this.script.length) {
        this.renderStep()
      } else {
        this.showFinalText()
      }
    }
  }

  renderStep() {
    const step = this.script[this.currentStep]

    if (step.trigger === 'flash') {
      this.uiFlash.classList.remove('hidden')
      
      // Lancer la vraie musique psytrance à fond
      this.audioManager.stopHeartbeat()
      this.audioManager.play()
      
      // Remasquer le flash apres anim
      setTimeout(() => {
        this.uiFlash.classList.add('hidden')
      }, 800)
    } else if (step.trigger === 'end_text') {
      this.showFinalText()
      return
    }

    if (step.artwork) {
      this.uiArtwork.src = step.artwork
      this.uiArtwork.classList.remove('hidden')
    } else {
      this.uiArtwork.classList.add('hidden')
    }

    if (step.portrait) {
      // Re-trigger CSS animation
      this.uiPortrait.style.animation = 'none'
      this.uiPortrait.offsetHeight // Force reflow
      this.uiPortrait.style.animation = null
      
      this.uiPortrait.src = step.portrait
      this.uiPortrait.classList.remove('hidden')
    } else {
      this.uiPortrait.classList.add('hidden')
    }

    if (step.speaker) {
      this.uiSpeaker.innerText = step.speaker
      this.uiSpeaker.style.display = 'block'
    } else {
      this.uiSpeaker.style.display = 'none'
    }

    this.uiText.innerHTML = ''
    this.typewrite(step.text, 0, this.currentStep)
  }

  typewrite(text, index, stepId) {
    // Si l'utilisateur a cliqué pour passer à la suite, on arrête ce typewrite
    if (stepId !== this.currentStep) return

    if (index < text.length) {
      this.uiText.innerHTML += text.charAt(index)
      setTimeout(() => this.typewrite(text, index + 1, stepId), 25)
    }
  }

  showFinalText() {
    this.isFinished = true
    this.uiDialogueBox.classList.add('hidden')
    this.uiArtwork.classList.add('hidden')
    this.uiPortrait.classList.add('hidden')
    
    this.uiFinalText.classList.remove('hidden')
  }

  finish() {
    window.removeEventListener('keydown', this.handleInputBound)
    this.uiScreen.removeEventListener('click', this.handleInputBound)
    
    this.uiScreen.classList.add('hidden')
    this.uiFinalText.classList.add('hidden')
    
    this.onComplete()
  }
}
