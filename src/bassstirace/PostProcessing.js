import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { HueSaturationShader } from 'three/addons/shaders/HueSaturationShader.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

// ── SHADER ABERRATION CHROMATIQUE ─────────────────────────────────────────────
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    amount:   { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float amount;
    varying vec2 vUv;
    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);
      vec2 dir = normalize(center + vec2(0.0001));
      vec2 offset = dir * amount * dist * 2.5;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      gl_FragColor = vec4(r, g, b, 1.0);
    }
  `
}

export class PostProcessing {
  constructor(scene, camera, renderer) {
    this.composer = new EffectComposer(renderer)

    this.renderPass = new RenderPass(scene, camera)
    this.composer.addPass(this.renderPass)

    // ── Bloom ─────────────────────────────────────────────────────────────────
    this.baseIntensity = 0.5
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      this.baseIntensity, // strength
      0.4,               // radius
      0.8                // threshold
    )
    this.composer.addPass(this.bloomPass)

    // ── Hue / Saturation ──────────────────────────────────────────────────────
    this.huePass = new ShaderPass(HueSaturationShader)
    this.huePass.uniforms['hue'].value = 0
    this.huePass.uniforms['saturation'].value = 0
    this.composer.addPass(this.huePass)

    // ── Aberration Chromatique ─────────────────────────────────────────────────
    this.chromaPass = new ShaderPass(ChromaticAberrationShader)
    this.chromaPass.uniforms['amount'].value = 0
    this.composer.addPass(this.chromaPass)

    // ── Output (correction gamma) ─────────────────────────────────────────────
    this.outputPass = new OutputPass()
    this.composer.addPass(this.outputPass)

    this.targetIntensity  = this.baseIntensity
    this.intensityAddition = 0
    this.chromaTarget     = 0
    this.badTripMode      = false
  }

  reset() {
    this.intensityAddition = 0
    this.chromaTarget = 0
    this.chromaPass.uniforms['amount'].value = 0
    this.huePass.uniforms['hue'].value = 0
    this.huePass.uniforms['saturation'].value = 0
    this.badTripMode = false
  }

  startBadTrip() {
    this.badTripMode = true
    this.chromaTarget = 0.06 // Aberration chromatique intense au crash
  }

  update(dt, transe, state, feverMode, isDebuffed) {
    if (state === 'GAMEOVER') {
      // Désaturation et extinction du bloom
      if (this.huePass.uniforms['saturation'].value > -1.0) {
        this.huePass.uniforms['saturation'].value -= dt * 0.5
      }
      if (this.bloomPass.strength > 0) {
        this.bloomPass.strength -= dt * 2.0
      }
      // L'aberration chromatique se résorbe lentement
      this.chromaPass.uniforms['amount'].value += (this.chromaTarget - this.chromaPass.uniforms['amount'].value) * dt * 2
    } else {
      this.badTripMode = false

      // Bloom basé sur la transe
      const maxIntensityAddition = (transe - 1) * 0.3
      if (this.intensityAddition > maxIntensityAddition) {
        this.intensityAddition -= dt
      }
      this.bloomPass.strength = this.baseIntensity + this.intensityAddition

      // Hue shift et saturation
      const targetHue = ((transe - 1.0) % 10.0) * 0.2
      this.huePass.uniforms['hue'].value += (targetHue - this.huePass.uniforms['hue'].value) * dt
      this.huePass.uniforms['saturation'].value = Math.min((transe - 1) * 0.1, 0.8)

      // Aberration chromatique (effet psychédélique / malus de contravention)
      if (isDebuffed) {
        // Forte aberration pulsante pour le malus de la contravention !
        this.chromaTarget = 0.02 + Math.sin(Date.now() * 0.015) * 0.006
      } else if (feverMode) {
        this.chromaTarget = 0.008 + Math.sin(Date.now() * 0.003) * 0.004
      } else {
        this.chromaTarget = 0
      }
      this.chromaPass.uniforms['amount'].value += (this.chromaTarget - this.chromaPass.uniforms['amount'].value) * dt * 4
    }
  }

  addBloomIntensity(amount) {
    this.intensityAddition += amount
    if (this.intensityAddition > 3.0) this.intensityAddition = 3.0
  }

  render() {
    this.composer.render()
  }

  setSize(width, height) {
    this.composer.setSize(width, height)
    this.bloomPass.resolution.set(width, height)
  }
}
