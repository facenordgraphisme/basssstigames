import './style.css'
import { GameManager } from './GameManager.js'

// Initialize the game when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  const gameManager = new GameManager()
  gameManager.init()
})
