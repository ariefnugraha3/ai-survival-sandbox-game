import * as THREE from 'three'
import { gradeGlsl, shared } from './materials.js'

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false })

// scene in hdr -> bloom chain -> one final pass with edge smoothing, haze blur, grading and grain
export class Post {
  constructor(renderer, quality) {
    this.renderer = renderer
    this.quality = quality
    const hdr = (depth, samples = 0) => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, depthBuffer: depth, samples, generateMipmaps: false })
    this.main = hdr(true, quality.samples)
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
    this.down = Array.from({ length: 5 }, () => hdr(false))
    this.up = Array.from({ length: 4 }, () => hdr(false))
    this.camera = new THREE.Camera()
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)))
    this.quad.frustumCulled = false
    this.stage = new THREE.Scene()
    this.stage.add(this.quad)

    this.shrink = pass(/* glsl */ `
    uniform sampler2D uSource;
    uniform vec2 uStep;
    uniform float uFirst;
    varying vec2 vUv;
    // weighting by brightness stops single hot pixels from flickering
    vec4 tap(vec2 o) {
      vec3 c = min(texture2D(uSource, vUv + o * uStep).rgb, vec3(24.0));
      return vec4(c, 1.0) * (uFirst > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0);
    }
    void main() {
      vec4 c = tap(vec2(0.0)) * 2.0 + tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
      gl_FragColor = vec4(c.rgb / c.a, 1.0);
    }`, { uSource: { value: null }, uStep: { value: new THREE.Vector2() }, uFirst: { value: 0 } })

    this.grow = pass(/* glsl */ `
    uniform sampler2D uSource, uBase;
    uniform vec2 uStep;
    varying vec2 vUv;
    void main() {
      vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) c += textureLod(uSource, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uStep * 0.75, 0.0).rgb;
      gl_FragColor = vec4(mix(texture2D(uBase, vUv).rgb, c * 0.25, 0.62), 1.0);
    }`, { uSource: { value: null }, uBase: { value: null }, uStep: { value: new THREE.Vector2() } })

    this.final = pass(/* glsl */ `
    #include <packing>
    uniform sampler2D uScene, uDepth, uSoft, uBloom;
    uniform vec2 uStep;
    uniform float uTime, uNear, uFar, uDim, uFogD;
    uniform vec4 uSunSpot;
    varying vec2 vUv;
    ${gradeGlsl}
    float luma(vec3 c) { return sqrt(dot(c / (1.0 + c), vec3(0.3, 0.59, 0.11))); }
    vec3 smoothEdges() {
      vec3 m = texture2D(uScene, vUv).rgb;
      #ifdef SMOOTH
        float lm = luma(m);
        float a = luma(texture2D(uScene, vUv + vec2(-0.5, -0.5) * uStep).rgb);
        float b = luma(texture2D(uScene, vUv + vec2(0.5, -0.5) * uStep).rgb);
        float c = luma(texture2D(uScene, vUv + vec2(-0.5, 0.5) * uStep).rgb);
        float d = luma(texture2D(uScene, vUv + vec2(0.5, 0.5) * uStep).rgb);
        float lo = min(lm, min(min(a, b), min(c, d)));
        float hi = max(lm, max(max(a, b), max(c, d)));
        if (hi - lo > max(0.03, hi * 0.11)) {
          vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
          float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * 0.03, 0.008));
          dir = clamp(dir * k, -7.0, 7.0) * uStep;
          vec3 near = 0.5 * (texture2D(uScene, vUv - dir / 6.0).rgb + texture2D(uScene, vUv + dir / 6.0).rgb);
          vec3 wide = near * 0.5 + 0.25 * (texture2D(uScene, vUv - dir * 0.5).rgb + texture2D(uScene, vUv + dir * 0.5).rgb);
          float lw = luma(wide);
          m = lw < lo || lw > hi ? near : wide;
        }
      #endif
      return m;
    }
    void main() {
      vec3 c = smoothEdges();
      float z = -perspectiveDepthToViewZ(texture2D(uDepth, vUv).r, uNear, uFar);
      // the distance goes slightly out of focus
      c = mix(c, texture2D(uSoft, vUv).rgb, smoothstep(45.0, 260.0, z) * 0.55);
      c = mix(c, texture2D(uBloom, vUv).rgb, 0.13);
      #ifdef SHAFTS
      if (uSunSpot.w > 0.0) {
        vec2 dir = (uSunSpot.xy - vUv) / 10.0;
        vec2 p = vUv + dir * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float open = 0.0;
        for (int i = 0; i < 10; i++, p += dir) open += step(0.99999, textureLod(uDepth, p, 0.0).r);
        vec2 away = (uSunSpot.xy - vUv) * vec2(uStep.y / uStep.x, 1.0);
        c += uSunSpot.z * vec3(1.0, 0.78, 0.52) * open * 0.1 * exp(-dot(away, away) * 3.2) * uSunSpot.w;
      }
      #endif
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.62;
      c = grade(c);
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(c + grain * 0.022, 1.0);
    }`, {
      uScene: { value: this.main.texture }, uDepth: { value: this.main.depthTexture }, uSoft: { value: this.down[0].texture }, uBloom: { value: this.up[0].texture },
      uStep: { value: new THREE.Vector2() }, uNear: { value: 0.05 }, uFar: { value: 900 }, uDim: { value: 0 }, uTime: shared.uTime, uFogD: shared.uFogD, uExposure: shared.uExposure, uSunSpot: { value: new THREE.Vector4() },
    }, { ...(quality.samples ? {} : { SMOOTH: 1 }), ...(quality.shafts ? { SHAFTS: 1 } : {}) })
  }

  resize(w, h) {
    this.main.setSize(w, h)
    this.down.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
    this.up.forEach((t, i) => t.setSize(this.down[i].width, this.down[i].height))
    this.final.uniforms.uStep.value.set(1 / w, 1 / h)
  }

  dispose() {
    for (const t of [this.main, ...this.down, ...this.up]) t.dispose()
    this.main.depthTexture.dispose()
  }

  draw(material, target) {
    this.quad.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.stage, this.camera)
  }

  render(scene, camera) {
    const { renderer, down, up, shrink, grow } = this
    renderer.setRenderTarget(this.main)
    renderer.render(scene, camera)
    let source = this.main
    down.forEach((target, i) => {
      shrink.uniforms.uSource.value = source.texture
      shrink.uniforms.uStep.value.set(1 / source.width, 1 / source.height)
      shrink.uniforms.uFirst.value = i === 0 ? 1 : 0
      this.draw(shrink, target)
      source = target
    })
    for (let i = up.length - 1; i >= 0; i--) {
      grow.uniforms.uSource.value = source.texture
      grow.uniforms.uBase.value = down[i].texture
      grow.uniforms.uStep.value.set(1 / source.width, 1 / source.height)
      this.draw(grow, up[i])
      source = up[i]
    }
    this.final.uniforms.uNear.value = camera.near
    this.final.uniforms.uFar.value = camera.far
    this.draw(this.final, null)
  }
}
