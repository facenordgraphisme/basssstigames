import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

export class PostProcessing {
    constructor(scene, camera, renderer) {
        this.composer = new EffectComposer(renderer)
        this.composer.addPass(new RenderPass(scene, camera))

        const bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2),
            1.5, // Strength
            0.4, // Radius
            0.85 // Threshold
        )
        this.composer.addPass(bloomPass)
    }

    render() {
        this.composer.render()
    }

    setSize(width, height) {
        this.composer.setSize(width, height)
    }
}
