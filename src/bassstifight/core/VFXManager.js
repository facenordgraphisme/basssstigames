import * as THREE from 'three'

export class VFXManager {
    constructor(scene) {
        this.scene = scene
        this.particles = []
    }

    createHitSpark(position, color = 0x00ffff) {
        const particleCount = 12
        const geometry = new THREE.SphereGeometry(0.05, 4, 4)
        
        for (let i = 0; i < particleCount; i++) {
            const material = new THREE.MeshBasicMaterial({ color: color })
            const p = new THREE.Mesh(geometry, material)
            p.position.copy(position)
            
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10
            )
            
            this.scene.add(p)
            this.particles.push({
                mesh: p,
                velocity: velocity,
                life: 1.0,
                type: 'spark'
            })
        }
    }

    createDust(position) {
        const particleCount = 3
        const geometry = new THREE.SphereGeometry(0.1, 4, 4)
        
        for (let i = 0; i < particleCount; i++) {
            const material = new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5 })
            const p = new THREE.Mesh(geometry, material)
            p.position.copy(position)
            p.position.y += Math.random() * 0.2
            p.position.x += (Math.random() - 0.5) * 0.5
            p.position.z += (Math.random() - 0.5) * 0.5
            
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 2,
                Math.random() * 2,
                (Math.random() - 0.5) * 2
            )
            
            this.scene.add(p)
            this.particles.push({
                mesh: p,
                velocity: velocity,
                life: 0.5 + Math.random() * 0.5,
                type: 'dust'
            })
        }
    }

    createAura(position, color = 0xff00ff) {
        const geometry = new THREE.SphereGeometry(0.05, 4, 4)
        const material = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.8 })
        const p = new THREE.Mesh(geometry, material)
        
        // Spawn randomly around the base
        p.position.copy(position)
        p.position.x += (Math.random() - 0.5) * 1.5
        p.position.z += (Math.random() - 0.5) * 1.5
        p.position.y += Math.random() * 0.5
        
        // Move straight up fast
        const velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.5,
            3 + Math.random() * 3,
            (Math.random() - 0.5) * 0.5
        )
        
        this.scene.add(p)
        this.particles.push({
            mesh: p,
            velocity: velocity,
            life: 0.4 + Math.random() * 0.3,
            type: 'aura'
        })
    }

    createFloatingText(position, text, color = '#ffffff') {
        const canvas = document.createElement('canvas')
        canvas.width = 256
        canvas.height = 128
        const ctx = canvas.getContext('2d')
        
        ctx.clearRect(0, 0, 256, 128)
        ctx.font = '900 42px Outfit, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        
        // Draw outline
        ctx.strokeStyle = '#000000'
        ctx.lineWidth = 8
        ctx.strokeText(text, 128, 64)
        
        // Draw fill with neon glow shadow
        ctx.fillStyle = color
        ctx.shadowColor = color
        ctx.shadowBlur = 12
        ctx.fillText(text, 128, 64)
        
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        
        const material = new THREE.SpriteMaterial({ 
            map: texture, 
            transparent: true,
            depthWrite: false
        })
        const sprite = new THREE.Sprite(material)
        sprite.position.copy(position)
        sprite.position.x += (Math.random() - 0.5) * 0.6
        sprite.position.y += Math.random() * 0.6
        sprite.scale.set(2.0, 1.0, 1.0)
        
        this.scene.add(sprite)
        
        this.particles.push({
            mesh: sprite,
            velocity: new THREE.Vector3(
                (Math.random() - 0.5) * 0.6,
                2.0 + Math.random() * 1.5,
                0
            ),
            life: 1.0,
            type: 'text'
        })
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i]
            p.mesh.position.addScaledVector(p.velocity, dt)
            
            if (p.type === 'spark') {
                p.life -= dt * 3
                p.mesh.scale.setScalar(p.life)
                p.mesh.material.opacity = p.life
            } else if (p.type === 'dust') {
                p.life -= dt * 2
                p.mesh.scale.setScalar(2 - p.life) // Grow as it fades
                p.mesh.material.opacity = p.life * 0.5
            } else if (p.type === 'aura') {
                p.life -= dt * 2
                p.mesh.material.opacity = p.life * 0.8
            } else if (p.type === 'text') {
                p.life -= dt * 1.4 // fades out over 0.7s
                p.mesh.position.x += Math.sin(p.life * 10) * dt * 0.3
                p.mesh.material.opacity = p.life
                p.mesh.scale.set(2 * Math.min(1.0, p.life * 2), Math.min(1.0, p.life * 2), 1.0)
            }
            
            if (p.life <= 0) {
                this.scene.remove(p.mesh)
                if (p.type === 'text') {
                    if (p.mesh.material.map) p.mesh.material.map.dispose()
                }
                p.mesh.material.dispose()
                this.particles.splice(i, 1)
            }
        }
    }
}
