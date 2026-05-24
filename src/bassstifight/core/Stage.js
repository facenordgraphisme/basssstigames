import * as THREE from 'three'

export class Stage {
    constructor(scene) {
        this.scene = scene
        this.textureLoader = new THREE.TextureLoader()
        
        // Add atmosphere
        this.scene.fog = new THREE.FogExp2(0x000000, 0.05)
        
        this.createGround()
        this.createBackground()
        this.createDecor()
        this.createSubwoofers()
    }

    createGround() {
        const floorTex = this.textureLoader.load('/floor_realistic.png')
        floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping
        floorTex.repeat.set(4, 2)
        floorTex.colorSpace = THREE.SRGBColorSpace

        const geometry = new THREE.PlaneGeometry(50, 20)
        const material = new THREE.MeshStandardMaterial({ 
            map: floorTex,
            roughness: 0.8,
            metalness: 0.1,
            emissive: 0x000000
        })
        this.ground = new THREE.Mesh(geometry, material)
        this.ground.rotation.x = -Math.PI / 2
        this.scene.add(this.ground)
    }

    createBackground() {
        const bgTex = this.textureLoader.load('/stage_realistic.png')
        bgTex.colorSpace = THREE.SRGBColorSpace
        // 16:9 aspect ratio, larger size to appear less "zoomed"
        const geometry = new THREE.PlaneGeometry(120, 67.5)
        const material = new THREE.MeshBasicMaterial({ 
            map: bgTex,
            side: THREE.DoubleSide,
            fog: false // Prevent fog from washing out the background
        })
        this.background = new THREE.Mesh(geometry, material)
        // Pushed further back
        this.background.position.set(0, 25, -35)
        this.scene.add(this.background)
    }

    createDecor() {
        this.lasers = []
        const colors = [0xff00ff, 0x00ffff, 0xffff00, 0x00ff00]
        for (let i = 0; i < 8; i++) {
            const color = colors[i % colors.length]
            this.createLaser(i, color)
        }
    }

    createLaser(index, color) {
        const geometry = new THREE.CylinderGeometry(0.01, 0.05, 30)
        const material = new THREE.MeshBasicMaterial({ 
            color: color, 
            transparent: true, 
            opacity: 0.6 
        })
        const laser = new THREE.Mesh(geometry, material)
        laser.position.set(-15 + index * 4, 10, -14)
        laser.rotation.z = Math.PI / 4 + (Math.random() * 0.5)
        this.scene.add(laser)
        this.lasers.push(laser)
    }

    createSubwoofers() {
        this.speakers = []
        
        const speakerWidth = 2.5
        const speakerHeight = 5.0
        const speakerDepth = 2.0
        
        const cabinetGeom = new THREE.BoxGeometry(speakerWidth, speakerHeight, speakerDepth)
        const cabinetMat = new THREE.MeshStandardMaterial({ 
            color: 0x111115, 
            roughness: 0.7, 
            metalness: 0.4 
        })
        
        const positions = [
            new THREE.Vector3(-14, 2.5, -12),
            new THREE.Vector3(14, 2.5, -12)
        ]
        
        positions.forEach((pos) => {
            const cabinet = new THREE.Mesh(cabinetGeom, cabinetMat)
            cabinet.position.copy(pos)
            cabinet.castShadow = true
            cabinet.receiveShadow = true
            this.scene.add(cabinet)
            
            const cones = []
            
            const createCone = (offsetY, radius) => {
                const coneGeom = new THREE.CylinderGeometry(radius, radius * 0.9, 0.4, 16)
                const coneMat = new THREE.MeshStandardMaterial({
                    color: 0x222228,
                    roughness: 0.9,
                    metalness: 0.1,
                    emissive: 0x050505
                })
                const coneMesh = new THREE.Mesh(coneGeom, coneMat)
                coneMesh.rotation.x = Math.PI / 2
                coneMesh.position.set(0, offsetY, speakerDepth / 2 + 0.1)
                cabinet.add(coneMesh)
                
                const capGeom = new THREE.SphereGeometry(radius * 0.3, 16, 16)
                const capMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.4 })
                const capMesh = new THREE.Mesh(capGeom, capMat)
                capMesh.position.set(0, 0, 0.1)
                coneMesh.add(capMesh)
                
                return coneMesh
            }
            
            const topCone = createCone(1.2, 0.8)
            const bottomCone = createCone(-1.2, 1.0)
            
            cones.push(topCone, bottomCone)
            
            this.speakers.push({
                cabinet: cabinet,
                cones: cones,
                basePos: pos.clone()
            })
        })
    }

    update(time, beatValue = 0) {
        this.lasers.forEach((laser, i) => {
            const speedCoeff = 1.0 + beatValue * 3.0
            laser.rotation.z += Math.sin(time * 0.001 + i) * 0.005 * speedCoeff
            
            const baseOpacity = 0.4 + Math.sin(time * 0.005 + i) * 0.2
            laser.material.opacity = Math.min(1.0, baseOpacity + beatValue * 0.5)
            
            const thickness = 1.0 + beatValue * 2.5
            laser.scale.set(thickness, 1.0, thickness)
            
            if (beatValue > 0.6) {
                laser.material.color.setHex(0xffffff)
            } else {
                const colors = [0xff00ff, 0x00ffff, 0xffff00, 0x00ff00]
                laser.material.color.setHex(colors[i % colors.length])
            }
        })

        if (this.speakers) {
            this.speakers.forEach(speaker => {
                speaker.cones.forEach(cone => {
                    const pulseScale = 1.0 + beatValue * 0.25
                    cone.scale.set(pulseScale, 1.0, pulseScale)
                })
                const bounce = beatValue * 0.15
                speaker.cabinet.position.y = speaker.basePos.y + bounce
                const cabScale = 1.0 + beatValue * 0.03
                speaker.cabinet.scale.set(cabScale, cabScale, cabScale)
            })
        }
    }

    setTheme(type) {
        const floorImg = type === 'jour' ? '/floor_jour.png' : '/floor_nuit.png'
        const bgImg = type === 'jour' ? '/bg jour.jpg' : '/bg nuit.jpeg'
        
        this.textureLoader.load(floorImg, tex => {
            tex.wrapS = tex.wrapT = THREE.RepeatWrapping
            tex.repeat.set(4, 2)
            tex.colorSpace = THREE.SRGBColorSpace // Fix colors
            this.ground.material.map = tex
            this.ground.material.needsUpdate = true
        })

        this.textureLoader.load(bgImg, tex => {
            tex.colorSpace = THREE.SRGBColorSpace // Fix colors
            this.background.material.map = tex
            this.background.material.needsUpdate = true
        })
        
        if (this.scene.fog) {
            this.scene.fog.color.setHex(type === 'jour' ? 0xd0d0d0 : 0x000000)
            this.scene.fog.density = type === 'jour' ? 0.01 : 0.03
        }
    }
}
