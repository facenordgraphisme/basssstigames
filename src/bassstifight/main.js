import './style.css'
import { GameManager } from './core/GameManager'
import { ModelLoader } from './core/ModelLoader'

const config = {
    canvas: document.getElementById('game-canvas'),
    ui: {
        screens: {
            loading: document.getElementById('loading-screen'),
            menu: document.getElementById('main-menu'),
            selection: document.getElementById('char-select'),
            stageSelect: document.getElementById('stage-select'),
            battle: document.getElementById('battle-hud'),
            gameover: document.getElementById('game-over')
        },
        buttons: {
            modeSolo: document.getElementById('mode-solo-btn'),
            modeVersus: document.getElementById('mode-versus-btn'),
            restart: document.getElementById('restart-btn')
        }
    }
}

// Start Loading
const loader = new ModelLoader()
loader.loadAll().then(assets => {
    // Initialize Game
    const game = new GameManager(config, assets)

    // UI Event Listeners
    config.ui.buttons.modeSolo.addEventListener('click', () => {
        game.isCPUMode = true
        game.transitionTo('CHARACTER_SELECT')
    })

    config.ui.buttons.modeVersus.addEventListener('click', () => {
        game.isCPUMode = false
        game.transitionTo('CHARACTER_SELECT')
    })

    config.ui.buttons.restart.addEventListener('click', () => {
        game.transitionTo('MENU')
    })

    const backToLauncherBtn = document.getElementById('back-to-launcher-btn')
    if (backToLauncherBtn) {
        backToLauncherBtn.addEventListener('click', () => {
            window.location.href = './index.html'
        })
    }

    // Start the loop
    function animate(time) {
        requestAnimationFrame(animate)
        game.update(time)
    }
    animate()

    // Automatically go to menu
    setTimeout(() => {
        game.transitionTo('MENU')
    }, 500)
})
