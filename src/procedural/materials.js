import * as THREE from 'three'
import { LIGHT_RANGE } from './GeoBuilder.js'

export const MAX_POINTS = 6

// one set of uniform objects shared by every material, so lights are uploaded once per frame
export const shared = {
  uMap: { value: null },
  uTime: { value: 0 },
  uSky: { value: new THREE.Color() },
  uGround: { value: new THREE.Color() },
  uFog: { value: new THREE.Color() },
  uFogD: { value: 0.02 },
  uAlarm: { value: new THREE.Color(0, 0, 0) },
  uBake: { value: 1 },
  uFlashPos: { value: new THREE.Vector3() },
  uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
  uFlashColor: { value: new THREE.Color(0, 0, 0) },
  uPointPos: { value: Array.from({ length: MAX_POINTS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uPointColor: { value: Array.from({ length: MAX_POINTS }, () => new THREE.Vector3()) },
}

const solidVertex = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aMat;
attribute vec4 aLight;
uniform vec3 uSelf;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vL;
flat varying vec3 vM;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  vL = aLight.rgb * aLight.rgb * ${LIGHT_RANGE.toFixed(1)} + uSelf;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vL += instanceColor;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  vUv = uv;
  vC = aColor;
  vM = vec3(aMat.x, aMat.y / 16.0, aMat.z / 255.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const solidFragment = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uMap;
uniform vec3 uSky, uGround, uFog, uAlarm, uFlashPos, uFlashDir, uFlashColor;
uniform float uFogD, uBake;
#if POINTS > 0
uniform vec4 uPointPos[${MAX_POINTS}];
uniform vec3 uPointColor[${MAX_POINTS}];
#endif
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vL;
flat varying vec3 vM;
void main() {
  vec4 tex = texture(uMap, vec3(vUv, vM.x));
  vec3 albedo = tex.rgb * vC.rgb;
  vec3 N = normalize(vN);
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  #ifdef BUMP
    float fade = 1.0 - smoothstep(9.0, 22.0, dist);
    if (fade > 0.0) {
      vec3 dx = dFdx(vW), dy = dFdy(vW);
      vec3 r1 = cross(dy, N), r2 = cross(N, dx);
      float det = dot(dx, r1);
      vec3 grad = sign(det) * (dFdx(tex.a) * r1 + dFdy(tex.a) * r2);
      N = normalize(abs(det) * N - grad * 0.035 * fade);
    }
  #endif
  float gloss = vM.z * (0.3 + 0.9 * tex.a);
  vec3 baked = vL * uBake;
  vec3 light = (mix(uGround, uSky, N.y * 0.5 + 0.5) + baked + uAlarm) * vC.a;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 spec = (uFog * 1.6 + baked * 0.4) * rim * gloss;

  #ifndef HELD
  vec3 L = uFlashPos - vW;
  float d = length(L);
  L /= d;
  float cone = dot(-L, uFlashDir);
  if (cone > 0.8) {
    float beam = smoothstep(0.8, 0.95, cone) * 0.45 + smoothstep(0.93, 0.995, cone) * 0.75;
    beam *= (1.0 - smoothstep(26.0, 48.0, d)) / (1.0 + d * d * 0.009);
    float nl = max(dot(N, L), 0.0);
    light += uFlashColor * beam * nl;
    spec += uFlashColor * beam * pow(max(dot(N, normalize(L + V)), 0.0), 26.0) * gloss * 0.7;
  }
  #endif
  #if POINTS > 0
  for (int i = 0; i < POINTS; i++) {
    vec3 pl = uPointPos[i].xyz - vW;
    float r = uPointPos[i].w;
    float pd = dot(pl, pl);
    if (pd < r * r) {
      float a = 1.0 - pd / (r * r);
      pl *= inversesqrt(pd + 0.0001);
      light += uPointColor[i] * a * a * (0.25 + 0.75 * max(dot(N, pl), 0.0));
      spec += uPointColor[i] * a * a * pow(max(dot(N, normalize(pl + V)), 0.0), 18.0) * gloss * 0.5;
    }
  }
  #endif

  vec3 col = albedo * light + spec * (0.35 + 0.65 * tex.rgb) + albedo * vM.y;
  float fog = dist * uFogD * mix(1.12, 0.72, clamp(vW.y / 26.0, 0.0, 1.0));
  col = mix(uFog, col, exp(-fog * fog));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createSolidMaterial(quality, self = null) {
  const defines = { POINTS: quality.points }
  if (self) defines.HELD = 1
  else if (quality.bump) defines.BUMP = 1
  return new THREE.ShaderMaterial({
    defines,
    uniforms: { ...shared, uSelf: { value: self ?? new THREE.Vector3() } },
    vertexShader: solidVertex,
    fragmentShader: solidFragment,
  })
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }

export function createGlowMaterial() {
  return new THREE.ShaderMaterial({
    ...additive,
    side: THREE.DoubleSide,
    uniforms: shared,
    vertexShader: /* glsl */ `
    attribute vec2 aOff;
    attribute vec4 aGlow;
    uniform float uTime, uFogD;
    varying vec2 vUv;
    varying vec3 vC;
    varying float vK;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vec3 to = cameraPosition - w.xyz;
      float dist = length(to);
      vK = floor(aGlow.w / 10.0);
      float seed = fract(aGlow.w);
      float flick = seed > 0.86 ? step(0.25, fract(sin(floor(uTime * 11.0) * 12.9 + seed * 78.2) * 43758.5)) : 0.93 + 0.07 * sin(uTime * 3.0 + seed * 40.0);
      vUv = uv;
      vec4 mv;
      if (vK > 0.5) {
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), to));
        w.xyz += side * aOff.x + vec3(0.0, aOff.y, 0.0);
        mv = viewMatrix * w;
        flick *= 1.0 - smoothstep(0.35, 0.85, abs(to.y / dist));
        flick *= smoothstep(1.5, 5.0, dist);
      } else {
        mv = viewMatrix * w;
        mv.xy += aOff * (0.8 + dist * 0.012);
        mv.z += 0.3;
      }
      float f = dist * uFogD * 0.8;
      vC = aGlow.rgb * flick * exp(-f * f);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vC;
    varying float vK;
    void main() {
      float a;
      if (vK > 0.5) a = (1.0 - vUv.x * vUv.x) * vUv.y * vUv.y;
      else { float r = max(0.0, 1.0 - length(vUv)); a = r * r * r + r * r * 0.25; }
      gl_FragColor = vec4(vC * a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

export function createSkyMaterial(map) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { ...shared, uSkyline: { value: map } },
    vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: /* glsl */ `
    uniform sampler2D uSkyline;
    uniform vec3 uFog, uAlarm;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec4 t = texture2D(uSkyline, vec2(vUv.x * 2.0, vUv.y));
      vec3 haze = uFog * (1.35 - vUv.y * 1.1) + uAlarm * 0.12;
      vec3 col = mix(haze, uFog * 0.35, t.r * 2.6 * smoothstep(0.02, 0.3, vUv.y));
      col += t.g * mix(vec3(1.0, 0.62, 0.3), vec3(0.6, 0.85, 1.0), step(0.6, fract(vUv.x * 37.0))) * 0.42 * smoothstep(0.03, 0.22, vUv.y);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

// dust wraps around the camera on the gpu and only shows inside light
export function createDustMaterial() {
  return new THREE.ShaderMaterial({
    ...additive,
    uniforms: shared,
    vertexShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uFlashPos, uFlashDir, uFlashColor, uSky;
    varying vec3 vC;
    void main() {
      vec3 drift = vec3(sin(uTime * 0.21 + position.y * 9.0), -uTime * 0.12, cos(uTime * 0.17 + position.x * 9.0));
      vec3 p = position * 18.0 + drift;
      vec3 w = cameraPosition + mod(p - cameraPosition, 18.0) - 9.0;
      vec3 L = w - uFlashPos;
      float d = length(L);
      float beam = smoothstep(0.86, 0.99, dot(L / d, uFlashDir)) / (1.0 + d * d * 0.03);
      vC = uFlashColor * beam * 0.32 + uSky * 0.5;
      vC *= smoothstep(0.4, 1.4, d) * (1.0 - smoothstep(6.0, 9.0, d));
      vec4 mv = viewMatrix * vec4(w, 1.0);
      gl_PointSize = clamp(26.0 / -mv.z, 1.0, 5.0);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec3 vC;
    void main() {
      float r = 1.0 - length(gl_PointCoord * 2.0 - 1.0);
      if (r <= 0.0) discard;
      gl_FragColor = vec4(vC * r, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

export function createParticleMaterial(isAdditive) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { ...shared, uScale: { value: 500 } },
    vertexShader: /* glsl */ `
    attribute vec4 aColor;
    attribute float aSize;
    uniform float uScale;
    varying vec4 vC;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vC = aColor;
      gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 220.0);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec4 vC;
    void main() {
      float r = max(0.0, 1.0 - length(gl_PointCoord * 2.0 - 1.0));
      gl_FragColor = vec4(vC.rgb, vC.a * ${isAdditive ? 'r * r' : 'smoothstep(0.0, 0.7, r)'});
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

// unlit instanced quads and cones: tracers, lasers, search lights
export function createBeamMaterial(soft = false) {
  return new THREE.ShaderMaterial({
    ...additive,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
    varying vec3 vC;
    varying float vT;
    void main() {
      vC = vec3(1.0);
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
      vT = uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: /* glsl */ `
    varying vec3 vC;
    varying float vT;
    void main() {
      gl_FragColor = vec4(vC${soft ? ' * vT * vT' : ''}, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

export function createShadowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.2, length(vUv)) * 0.6);
    }`,
  })
}

const LAYOUT = [['pos', 'position', 3, false], ['nor', 'normal', 4, true], ['uv', 'uv', 2, false], ['col', 'aColor', 4, true], ['mat', 'aMat', 4, false], ['light', 'aLight', 4, true]]

export function toGeometry(packed) {
  const g = new THREE.BufferGeometry()
  for (const [key, name, size, norm] of LAYOUT) if (packed[key]) g.setAttribute(name, new THREE.BufferAttribute(packed[key], size, norm))
  g.setIndex(new THREE.BufferAttribute(packed.idx, 1))
  return g
}

export function toGlowGeometry(packed) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(packed.pos, 3))
  g.setAttribute('aOff', new THREE.BufferAttribute(packed.off, 2))
  g.setAttribute('uv', new THREE.BufferAttribute(packed.uv, 2))
  g.setAttribute('aGlow', new THREE.BufferAttribute(packed.col, 4))
  g.setIndex(new THREE.BufferAttribute(packed.idx, 1))
  return g
}
