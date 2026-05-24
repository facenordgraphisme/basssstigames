import * as THREE from 'three'

export class Fighter {
    constructor(scene, config) {
        this.scene = scene
        this.id = config.id
        this.controls = config.controls || {}
        
        // Stats
        this.maxHealth = 250
        this.health = 250
        this.speed = 5
        this.jumpForce = 15
        this.gravity = -45
        
        // Transe Gauge
        this.transe = 0
        this.maxTranse = 100
        
        // State
        this.velocity = new THREE.Vector3()
        this.isGrounded = true
        this.isAttacking = false
        this.isAirAttacking = false
        this.isBlocking = false
        this.isHit = false
        this.isFrozen = false
        this.canDealDamage = false
        this.currentAttackDamage = 0
        this.currentAttackLow = false
        this.terminalVelocity = -40
        this.onSpecial = config.onSpecial
        this.isCPU = config.isCPU || false
        
        // Dashing & Stun Stats
        this.dashTimer = 0.0
        this.dashCooldown = 0.0
        this.dashDirection = 0 // -1 or 1
        this.isInvulnerable = false
        this.isStunned = false
        this.stunTimer = 0.0
        
        this.timers = {
            attack: 0,
            hitReg: 0,
            hitAnim: 0
        }
        
        this.comboCount = 0
        this.comboTimer = 0
        this.cpuDecisionTimer = 0.0
        
        // Model & Animations
        this.mesh = config.model
        this.mesh.position.copy(config.position)
        this.baseScale = this.mesh.scale.x || 1.0 // Store the base scale calculated by ModelLoader
        this.scene.add(this.mesh)

        this.mixer = new THREE.AnimationMixer(this.mesh)
        this.actions = {}
        
        if (config.animations) {
            for (const [key, clip] of Object.entries(config.animations)) {
                this.actions[key] = this.mixer.clipAction(clip)
                if (key === 'punch' || key === 'kick' || key === 'special' || key === 'hit' || key === 'jump') {
                    this.actions[key].setLoop(THREE.LoopOnce)
                    this.actions[key].clampWhenFinished = true
                } else if (key === 'fall') {
                    this.actions[key].setLoop(THREE.LoopOnce)
                    this.actions[key].clampWhenFinished = true
                }
            }
        }

        this.currentAction = null
        this.playAction('dance')
    }

    playAction(name, force = false) {
        if (!this.actions[name]) return
        if (!force && this.currentAction === this.actions[name]) return

        const prevAction = this.currentAction
        this.currentAction = this.actions[name]
        
        if (prevAction && prevAction !== this.currentAction) {
            prevAction.fadeOut(0.05)
        }
        
        this.currentAction.reset().fadeIn(0.05).play()
    }

    update(dt, keys, others, vfx, dashDir = null) {
        if (this.health <= 0) {
            this.playAction('fall')
            this.mixer.update(dt)
            return
        }

        // Tick Dash and Stun Timers
        if (this.dashCooldown > 0) this.dashCooldown -= dt
        if (this.dashTimer > 0) {
            this.dashTimer -= dt
            if (this.dashTimer <= 0) {
                this.isInvulnerable = false
                this.velocity.x = 0
            } else {
                this.velocity.x = this.dashDirection * this.speed * 2.8
                if (vfx && Math.random() < 0.4) vfx.createDust(this.mesh.position)
            }
        }

        if (this.stunTimer > 0) {
            this.stunTimer -= dt
            if (this.stunTimer <= 0) {
                this.isStunned = false
            }
        }

        // Apply double-tap dash trigger (input-driven)
        if (dashDir && this.dashTimer <= 0 && this.dashCooldown <= 0 && !this.isHit && !this.isStunned && !this.isFrozen) {
            this.dashTimer = 0.20
            this.dashCooldown = 0.6
            this.dashDirection = dashDir === 'left' ? -1 : 1
            this.isInvulnerable = true
            this.isAttacking = false
            this.canDealDamage = false
            this.timers.attack = 0
            if (vfx) vfx.createDust(this.mesh.position)
        }

        // Update standard combat timers
        if (this.timers.attack > 0) {
            this.timers.attack -= dt
            if (this.timers.attack <= 0) {
                this.isAttacking = false
                this.isAirAttacking = false
                this.canDealDamage = false
                this.currentAttackLow = false
            }
        }
        if (this.timers.hitReg > 0) {
            this.timers.hitReg -= dt
            if (this.timers.hitReg <= 0 && this.isAttacking) {
                this.canDealDamage = true
            }
        }
        if (this.timers.hitAnim > 0) {
            this.timers.hitAnim -= dt
            if (this.timers.hitAnim <= 0) {
                this.isHit = false
            }
        }
        
        if (this.comboTimer > 0) {
            this.comboTimer -= dt
            if (this.comboTimer <= 0) {
                this.comboCount = 0
                this.updateComboUI()
            }
        }

        // Handle states
        if (this.isStunned) {
            this.playAction('hit')
            this.applyPhysics(dt, vfx)
            this.updateUI()
            this.mixer.update(dt)
            return
        }

        this.handleInput(keys, others, dt)
        this.applyPhysics(dt, vfx)
        this.updateUI()
        
        // Face opponent or movement direction
        const opponent = others.find(f => f.id !== this.id && String(f.id).indexOf('preview') === -1)
        if (opponent && !this.isAttacking && this.dashTimer <= 0) {
            if (Math.abs(this.velocity.x) > 0.1) {
                this.mesh.rotation.y = this.velocity.x > 0 ? Math.PI / 2 : -Math.PI / 2
            } else {
                const dir = opponent.mesh.position.x - this.mesh.position.x
                if (Math.abs(dir) > 0.1) {
                    this.mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2
                }
            }
        }

        // Visual Scales (Stretching on Dash, Squashing on Blocks and Low sweeps)
        if (this.dashTimer > 0) {
            // Fast dash horizontal stretch
            this.mesh.scale.set(1.4 * this.baseScale, 0.7 * this.baseScale, 1.0 * this.baseScale)
            this.playAction('run')
        } else if (this.isAttacking && this.currentAttackLow) {
            // Squash for low sweep attack
            this.mesh.scale.set(1.3 * this.baseScale, 0.45 * this.baseScale, 1.3 * this.baseScale)
        } else if (this.isBlocking) {
            this.playAction('idle') 
            this.mesh.scale.set(0.9 * this.baseScale, 1.1 * this.baseScale, 0.9 * this.baseScale)
        } else {
            this.mesh.scale.setScalar(this.baseScale)
        }

        // Animations updates
        if (this.isAttacking || this.isHit || this.dashTimer > 0) {
            // Specialized animation running
        } else if (!this.isGrounded) {
            this.playAction(this.actions.jump ? 'jump' : 'dance')
        } else if (Math.abs(this.velocity.x) > 0.1) {
            this.playAction('run')
            if (vfx && Math.random() < 0.2) vfx.createDust(this.mesh.position)
        } else {
            this.playAction('dance')
        }

        this.mixer.update(dt)
        
        // Aura when Transe is full
        if (this.transe >= this.maxTranse && vfx && Math.random() < 0.2) {
            vfx.createAura(this.mesh.position, this.id === 1 ? 0xff00ff : 0x00ffff)
        }
    }

    handleCPU(others, dt) {
        if (this.isFrozen || this.isStunned || this.isHit) return

        const opponent = others.find(f => f.id !== this.id)
        if (!opponent) return

        const distX = Math.abs(opponent.mesh.position.x - this.mesh.position.x)
        const dirToOpponent = Math.sign(opponent.mesh.position.x - this.mesh.position.x)

        this.cpuDecisionTimer -= dt
        const ctrl = this.controls
        if (!this.cpuKeys) this.cpuKeys = {}

        if (this.cpuDecisionTimer <= 0) {
            this.cpuDecisionTimer = 0.08 + Math.random() * 0.06 // react dynamically
            
            // reset virtual keys
            Object.keys(this.cpuKeys).forEach(k => this.cpuKeys[k] = false)
            
            // 1. Trigger dash away when pressed and low health
            if (opponent.isAttacking && distX < 2.2 && this.health < 100 && Math.random() < 0.4 && this.dashCooldown <= 0) {
                this.dashTimer = 0.20
                this.dashCooldown = 0.8
                this.dashDirection = -dirToOpponent
                this.isInvulnerable = true
                return
            }

            // 2. Special Attack
            if (this.transe >= 100 && Math.random() < 0.25) {
                this.cpuKeys[ctrl.special] = true
            }
            // 3. Anti-Air: if player jumps and is close, launch sweep or vertical kick
            else if (!opponent.isGrounded && distX < 2.5 && Math.random() < 0.7) {
                this.cpuKeys[ctrl.kick] = true
            }
            // 4. Guard Mixups: if player is blocking, do a sweep
            else if (opponent.isBlocking && distX < 1.8 && Math.random() < 0.6) {
                this.cpuKeys[ctrl.block] = true // hold block to sweeps
                if (Math.random() < 0.7) this.cpuKeys[ctrl.kick] = true
                else this.cpuKeys[ctrl.punch] = true
            }
            // 5. Intelligent Combos close range
            else if (distX <= 1.8) {
                if (Math.random() < 0.25) {
                    this.cpuKeys[ctrl.block] = true
                } else {
                    if (this.comboCount > 0 && Math.random() < 0.8) {
                        this.cpuKeys[Math.random() < 0.5 ? ctrl.punch : ctrl.kick] = true
                    } else {
                        this.cpuKeys[ctrl.punch] = true
                    }
                }
            }
            // 6. Keep distance / close distance
            else {
                if (dirToOpponent > 0) this.cpuKeys[ctrl.right] = true
                else this.cpuKeys[ctrl.left] = true
                
                if (Math.random() < 0.04 && this.isGrounded) {
                    this.cpuKeys[ctrl.jump] = true
                }
            }
        }

        // Apply movement
        let moveX = 0
        if (this.cpuKeys[ctrl.left]) moveX -= 1
        if (this.cpuKeys[ctrl.right]) moveX += 1

        if (this.isGrounded) {
            this.isBlocking = !!this.cpuKeys[ctrl.block] && !this.isAttacking
            if (this.isBlocking) {
                this.velocity.x = 0
            } else {
                this.velocity.x = moveX * this.speed
            }

            if (this.cpuKeys[ctrl.jump] && !this.isBlocking) {
                this.velocity.y = this.jumpForce
                this.velocity.x = moveX * this.speed * 1.2
                this.isGrounded = false
                this.playAction('dance')
            }
        } else {
            if (moveX !== 0) {
                this.velocity.x += moveX * this.speed * 0.1
                this.velocity.x = Math.max(-this.speed * 1.2, Math.min(this.speed * 1.2, this.velocity.x))
            }
        }

        // Attacks trigger
        if (!this.isAttacking) {
            let attacked = false
            if (this.transe >= 100 && this.cpuKeys[ctrl.special]) {
                if (this.onSpecial) this.onSpecial()
                this.attack('special', 40, 1.0)
                this.transe = 0
                attacked = true
            } else {
                const isBlockHeld = !!this.cpuKeys[ctrl.block]
                if (this.cpuKeys[ctrl.punch] && !this.punchPressed) {
                    this.attack('punch', isBlockHeld ? 8 : 10, isBlockHeld ? 0.35 : 0.4, isBlockHeld)
                    this.punchPressed = true
                    attacked = true
                }
                if (this.cpuKeys[ctrl.kick] && !this.kickPressed) {
                    this.attack('kick', isBlockHeld ? 12 : 15, isBlockHeld ? 0.45 : 0.5, isBlockHeld)
                    this.kickPressed = true
                    attacked = true
                }
            }

            if (attacked && dirToOpponent !== 0) {
                this.mesh.rotation.y = dirToOpponent > 0 ? Math.PI / 2 : -Math.PI / 2
            }
        }

        if (!this.cpuKeys[ctrl.punch]) this.punchPressed = false
        if (!this.cpuKeys[ctrl.kick]) this.kickPressed = false
    }

    handleInput(keys, others, dt) {
        if (this.isCPU) {
            this.handleCPU(others, dt)
            return
        }
        if (!keys) return
        if (this.isFrozen) keys = {}

        const opponent = others.find(f => f.id !== this.id)
        const dirToOpponent = opponent ? Math.sign(opponent.mesh.position.x - this.mesh.position.x) : 0

        // Block & Movement keys
        let moveX = 0
        if (keys[this.controls.left]) moveX -= 1
        if (keys[this.controls.right]) moveX += 1

        const isBlockHeld = !!keys[this.controls.block]

        if (this.isGrounded && this.dashTimer <= 0) {
            // Block (If no sweep attack is being executed)
            this.isBlocking = isBlockHeld && !this.isAttacking
            
            if (this.isBlocking) {
                this.velocity.x = 0
            } else {
                this.velocity.x = moveX * this.speed
            }

            // Jump
            if (keys[this.controls.jump] && !this.isBlocking) {
                this.velocity.y = this.jumpForce
                this.velocity.x = moveX * this.speed * 1.2
                this.isGrounded = false
                this.playAction('dance')
            }
        } else if (this.dashTimer <= 0) {
            // Mid-air drift
            if (moveX !== 0) {
                this.velocity.x += moveX * this.speed * 0.1
                this.velocity.x = Math.max(-this.speed * 1.2, Math.min(this.speed * 1.2, this.velocity.x))
            }
        }

        // Attacks triggers
        if (!this.isAttacking) {
            let attacked = false
            
            if (this.transe >= 100 && keys[this.controls.special]) {
                if (this.onSpecial) this.onSpecial()
                this.attack('special', 40, 1.0)
                this.transe = 0
                attacked = true
            } else {
                if (keys[this.controls.punch] && !this.punchPressed) {
                    if (isBlockHeld && this.isGrounded) {
                        this.attack('punch', 8, 0.35, true) // Crouch low punch
                    } else {
                        this.attack('punch', 10, 0.4)
                    }
                    this.punchPressed = true
                    attacked = true
                }
                if (keys[this.controls.kick] && !this.kickPressed) {
                    if (isBlockHeld && this.isGrounded) {
                        this.attack('kick', 12, 0.45, true) // Crouch low kick sweep
                    } else {
                        this.attack('kick', 15, 0.5)
                    }
                    this.kickPressed = true
                    attacked = true
                }
            }
            
            if (attacked && dirToOpponent !== 0) {
                this.mesh.rotation.y = dirToOpponent > 0 ? Math.PI / 2 : -Math.PI / 2
            }
        }

        if (!keys[this.controls.punch]) this.punchPressed = false
        if (!keys[this.controls.kick]) this.kickPressed = false
    }

    attack(type, damage, duration, isLow = false) {
        if (this.isAttacking) return
        
        const actionName = type === 'special' && !this.actions.special ? 'kick' : type
        const action = this.actions[actionName]
        if (!action) return

        this.isAttacking = true
        this.currentAttackDamage = damage
        this.currentAttackLow = isLow
        
        const clipDuration = action.getClip().duration
        action.setEffectiveTimeScale(clipDuration / duration)
        
        if (!this.isGrounded) {
            this.isAirAttacking = true
            this.velocity.y = Math.max(0, this.velocity.y * 0.5)
        }

        this.playAction(actionName, true)
        
        this.timers.attack = duration
        this.timers.hitReg = duration * 0.4
    }

    applyPhysics(dt, vfx) {
        if (!this.isGrounded) {
            this.velocity.y += this.gravity * dt
            this.velocity.y = Math.max(this.terminalVelocity, this.velocity.y)
        }
        
        this.mesh.position.addScaledVector(this.velocity, dt)

        if (this.mesh.position.y <= 0) {
            this.mesh.position.y = 0
            if (!this.isGrounded) {
                if (vfx) vfx.createDust(this.mesh.position)
                this.isGrounded = true
                this.velocity.y = 0
                this.velocity.x *= 0.5 // Friction
                if (!this.isAttacking) this.playAction('dance')
            }
        }

        if (String(this.id).indexOf('preview') === -1) {
            this.mesh.position.x = Math.max(-10, Math.min(10, this.mesh.position.x))
        }
    }

    takeDamage(amount, isSpecial = false, isLow = false) {
        if (this.isInvulnerable) {
            return 'MISS'
        }

        // Low sweep breaks high guard!
        if (this.isBlocking && isLow) {
            this.isBlocking = false
            this.isStunned = true
            this.stunTimer = 0.8
            this.isAttacking = false
            this.isAirAttacking = false
            this.canDealDamage = false
            this.timers.attack = 0
            this.playAction('hit', true)
            this.velocity.x = (this.mesh.rotation.y > 0 ? -1 : 1) * 3
            
            this.health -= amount * 0.15 // small chip damage on break
            this.health = Math.max(0, this.health)
            this.updateUI()
            return 'BREAK'
        }

        const isBlocked = this.isBlocking && !isSpecial
        const actualDamage = isBlocked ? amount * 0.15 : amount
        this.health -= actualDamage
        this.health = Math.max(0, this.health)
        
        this.transe += actualDamage * 1.0
        this.transe = Math.min(this.maxTranse, this.transe)

        if (!isBlocked) {
            this.isAttacking = false
            this.isAirAttacking = false
            this.canDealDamage = false
            this.timers.attack = 0

            if (this.actions.hit) {
                this.isHit = true
                this.playAction('hit', true)
                this.timers.hitAnim = 0.5
            } else {
                let flashes = 0
                const interval = setInterval(() => {
                    this.mesh.visible = !this.mesh.visible
                    flashes++
                    if (flashes >= 6) { clearInterval(interval); this.mesh.visible = true }
                }, 50)
            }

            this.velocity.x = (this.mesh.rotation.y > 0 ? -1 : 1) * (actualDamage > 20 ? 8 : 4)
            
            if (!this.isGrounded || isSpecial) {
                this.velocity.y = actualDamage > 15 ? 10 : 5
                this.isGrounded = false
            }
            this.updateUI()
            return 'HIT'
        } else {
            this.velocity.x = (this.mesh.rotation.y > 0 ? -1 : 1) * 1.5
            this.updateUI()
            return 'BLOCKED'
        }
    }

    victoryDance() {
        const actionName = this.actions.dance ? 'dance' : (this.actions.special ? 'special' : 'kick')
        const action = this.actions[actionName]
        if (!action) return
        
        this.isAttacking = true
        action.setLoop(THREE.LoopRepeat)
        action.clampWhenFinished = false
        action.setEffectiveTimeScale(1.0) 
        
        this.playAction(actionName, true)
    }

    updateUI() {
        const bar = document.getElementById(`p${this.id}-health`)
        if (bar) bar.style.width = `${(this.health / this.maxHealth) * 100}%`
        
        const redBar = document.getElementById(`p${this.id}-health-red`)
        if (redBar) {
            setTimeout(() => {
                redBar.style.width = `${(this.health / this.maxHealth) * 100}%`
            }, 500)
        }
        
        const tBar = document.getElementById(`p${this.id}-transe`)
        if (tBar) {
            tBar.style.width = `${(this.transe / this.maxTranse) * 100}%`
            tBar.style.background = this.transe >= 100 ? 'var(--accent)' : 'var(--secondary)'
        }

        const port = document.getElementById(`p${this.id}-portrait`)
        if (port) {
            if (this.transe >= 100) {
                port.classList.add('transe-active')
            } else {
                port.classList.remove('transe-active')
            }
        }
    }

    updateComboUI() {
        const side = this.id === 1 ? 'p1' : 'p2'
        const container = document.getElementById(`${side}-combo-container`)
        if (!container) return

        if (this.comboCount >= 2) {
            container.classList.remove('hidden')
            const countElem = document.getElementById(`${side}-combo-count`)
            countElem.innerText = this.comboCount
            
            container.style.transform = 'scale(1.5)'
            setTimeout(() => {
                if (container) container.style.transform = 'scale(1)'
            }, 50)
        } else {
            container.classList.add('hidden')
        }
    }

    reset() {
        this.health = this.maxHealth
        this.transe = 0
        this.velocity.set(0, 0, 0)
        this.isAttacking = false
        this.isAirAttacking = false
        this.isBlocking = false
        this.isHit = false
        this.isFrozen = false
        this.canDealDamage = false
        this.punchPressed = false
        this.kickPressed = false
        this.dashTimer = 0.0
        this.dashCooldown = 0.0
        this.isInvulnerable = false
        this.isStunned = false
        this.stunTimer = 0.0
        this.timers = { attack: 0, hitReg: 0, hitAnim: 0 }
        this.comboCount = 0
        this.comboTimer = 0
        this.cpuDecisionTimer = 0.0
        this.playAction('dance', true)
        this.mesh.scale.setScalar(this.baseScale)
        this.mesh.visible = true
        this.updateUI()
        this.updateComboUI()
    }
}
