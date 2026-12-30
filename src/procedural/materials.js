import * as THREE from 'three'
import { FACADE, LIGHT_RANGE, TEX } from './GeoBuilder.js'

export const MAX_POINTS = 6
export const MAX_LAMPS = 8

const vec = () => new THREE.Vector3()
const colour = () => new THREE.Color(0, 0, 0)

// one set of uniform objects shared by every material, so lights are uploaded once per frame
export const shared = {
  uMap: { value: null },
  uCity: { value: null },
  uNorm: { value: null },
  uNoise: { value: null },
  uShadow: { value: null },
  uSunMat: { value: new THREE.Matrix4() },
  uMoving: { value: null },
  uMoveMat: { value: new THREE.Matrix4() },
  uMoves: { value: 0 },
  uTexel: { value: 0.1 },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: colour() },
  uSky: { value: colour() },
  uGround: { value: colour() },
  uZenith: { value: colour() },
  uHorizon: { value: colour() },
  uGlow: { value: colour() },
  uGas: { value: new THREE.Vector4() },
  uFogD: { value: 0.005 },
  uAlarm: { value: colour() },
  uBake: { value: 1 },
  uLit: { value: 0.3 },
  uWet: { value: 0.6 },
  uStars: { value: 0 },
  uExposure: { value: 1 },
  uFlashPos: { value: vec() },
  uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
  uFlashColor: { value: colour() },
  uPointPos: { value: Array.from({ length: MAX_POINTS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uPointColor: { value: Array.from({ length: MAX_POINTS }, vec) },
  uLampPos: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLampColor: { value: Array.from({ length: MAX_LAMPS }, vec) },
}

export const gradeGlsl = /* glsl */ `
uniform float uExposure;
// filmic curve, then the washed look: less colour, cool shadows, yellow highlights
vec3 grade(vec3 c) {
  c *= uExposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.8);
  c *= mix(vec3(0.94, 0.99, 1.07), vec3(1.05, 1.0, 0.9), smoothstep(0.02, 0.7, l));
  c = clamp(c, 0.0, 1.0) * 0.975 + vec3(0.004, 0.005, 0.005);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}`

const outputGlsl = /* glsl */ `
#ifdef DIRECT
${gradeGlsl}
vec4 finish(vec3 c, float a) { return vec4(grade(c), a); }
#else
vec4 finish(vec3 c, float a) { return vec4(min(c, vec3(48.0)), a); }
#endif`

const skyGlsl = /* glsl */ `
uniform vec3 uSunDir, uZenith, uHorizon, uGlow;
uniform vec4 uGas;
vec3 skyAt(vec3 d) {
  float haze = exp(-max(d.y, 0.0) * 4.6);
  float s = max(dot(d, uSunDir), 0.0);
  float s4 = s * s * s * s;
  vec3 c = mix(uZenith, uHorizon, haze) + uGlow * (s4 * (0.1 + 0.26 * haze) + s4 * s4 * s4 * 0.32);
  return mix(c, uGas.rgb, uGas.a);
}`

const config = { defines: {} }
const made = []

// also reaches materials that exist already, so the preset can change while playing
export function setupMaterials(quality) {
  config.defines = { POINTS: quality.points, LAMPS: quality.lamps, TAPS: quality.taps }
  if (!quality.post) config.defines.DIRECT = 1
  if (quality.detail) config.defines.DETAIL = 1
  for (const { m, own } of made) {
    m.defines = { ...config.defines, ...own }
    m.needsUpdate = true
  }
}

const material = ({ defines: own, uniforms, ...rest }) => {
  const m = new THREE.ShaderMaterial({ defines: { ...config.defines, ...own }, uniforms: { ...shared, ...uniforms }, ...rest })
  made.push({ m, own })
  return m
}

const solidVertex = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aMat;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec4 vL;
flat varying vec4 vM;
#ifndef FAR
attribute vec4 aLight;
uniform vec3 uSelf;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef FAR
    vL = vec4(0.0, 0.0, 0.0, 0.35 + 0.65 * smoothstep(0.0, 26.0, position.y));
  #else
    vL = vec4(aLight.rgb * aLight.rgb * ${LIGHT_RANGE.toFixed(1)} + uSelf, aLight.a);
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    // props standing indoors carry an offset of 16 in the red channel
    float inside = step(8.0, instanceColor.r);
    vL.rgb += instanceColor - vec3(16.0 * inside, 0.0, 0.0);
    vL.a = mix(1.0, 0.06, inside);
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  vUv = uv;
  vC = aColor;
  vM = vec4(aMat.x, aMat.y / 16.0, aMat.zw / 255.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const solidFragment = /* glsl */ `
precision highp sampler2DArray;
precision highp sampler2DShadow;
uniform sampler2DArray uMap;
uniform vec3 uSunColor, uSky, uGround, uAlarm;
uniform float uFogD, uBake, uLit, uWet;
#ifdef DETAIL
uniform sampler2DArray uNorm;
uniform sampler2D uNoise;
#endif
#ifndef FAR
uniform vec3 uFlashPos, uFlashDir, uFlashColor;
#if TAPS > 0
uniform sampler2DShadow uShadow, uMoving;
uniform mat4 uSunMat, uMoveMat;
uniform float uTexel, uMoves;
#endif
#if POINTS > 0
uniform vec4 uPointPos[${MAX_POINTS}];
uniform vec3 uPointColor[${MAX_POINTS}];
#endif
#if LAMPS > 0
uniform vec4 uLampPos[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
#endif
#endif
#ifdef FAR
uniform sampler2D uCity;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec4 vL;
flat varying vec4 vM;
${skyGlsl}
${outputGlsl}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// sky with a made-up row of rooftops in front, for windows, cars and puddles
vec3 mirror(vec3 r, float gloss) {
  float turn = r.x / (abs(r.x) + abs(r.z) + 0.001) * 5.0 + step(0.0, r.z) * 13.0;
  float roof = 0.1 + 0.3 * hash(vec2(floor(turn), 3.0));
  float open = smoothstep(roof, roof + 0.03 + (1.0 - gloss) * 0.6, r.y);
  return mix(uGround * 0.9 + uHorizon * 0.12, skyAt(r), open);
}

#if TAPS > 0 && !defined(FAR)
float softly(sampler2DShadow map, vec3 p) {
  vec2 t = 1.0 / vec2(textureSize(map, 0));
  #if TAPS == 1
    return textureLod(map, p, 0.0);
  #elif TAPS == 4
    return 0.25 * (textureLod(map, p + vec3(-0.85, -0.35, 0.0) * t.xyx, 0.0) + textureLod(map, p + vec3(0.35, -0.85, 0.0) * t.xyx, 0.0)
      + textureLod(map, p + vec3(0.85, 0.35, 0.0) * t.xyx, 0.0) + textureLod(map, p + vec3(-0.35, 0.85, 0.0) * t.xyx, 0.0));
  #else
    #define TAP(x, y) textureLod(map, p + vec3(vec2(x, y) * 1.25 * t, 0.0), 0.0)
    return (TAP(-1, -1) + TAP(0, -1) + TAP(1, -1) + TAP(-1, 0) + TAP(0, 0) + TAP(1, 0) + TAP(-1, 1) + TAP(0, 1) + TAP(1, 1)) / 9.0;
  #endif
}

float sunAt(vec3 n, float nl) {
  vec4 w = vec4(vW + n * uTexel * (1.2 + 2.2 * (1.0 - nl)), 1.0);
  vec3 p = (uSunMat * w).xyz;
  vec2 e = abs(p.xy - 0.5);
  float edge = smoothstep(0.42, 0.495, max(e.x, e.y));
  float far = smoothstep(0.35, 0.8, vL.a);
  if (edge >= 1.0 || p.z >= 1.0) return far;
  float s = mix(softly(uShadow, p), far, edge);
  if (uMoves > 0.0 && s > 0.0) {
    p = (uMoveMat * w).xyz;
    e = abs(p.xy - 0.5);
    if (max(e.x, e.y) < 0.49 && p.z < 1.0) s *= softly(uMoving, p);
  }
  return s;
}
#endif

void main() {
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  #ifdef DIRECT
    vec4 tex = texture(uMap, vec3(vUv, vM.x));
  #else
    // the distance goes slightly out of focus
    vec4 tex = texture(uMap, vec3(vUv, vM.x), smoothstep(45.0, 260.0, dist) * 1.4);
  #endif
  #ifdef FAR
    // the ground of the whole city is one picture
    vec4 city = texture(uCity, vUv);
    bool plan = vM.x > 199.5;
    if (plan) tex = vec4(city.rgb, 0.5);
  #endif
  vec3 N = normalize(vN);
  vec3 up = N;

  bool masonry = vM.x > ${(FACADE - 0.5).toFixed(1)} && vM.x < 99.0;
  float metal = masonry ? 0.0 : vM.w;
  float glass = 0.0;
  float gloss = vM.z * tex.a * 1.1;
  vec3 tint = vC.rgb;
  if (masonry) {
    // magenta stands for the paint of the wall
    float coat = clamp((min(tex.r, tex.b) - tex.g) / (tex.r + 0.001) * 2.4, 0.0, 1.0);
    tex.rgb = mix(tex.rgb, vec3(max(tex.r, tex.b)), coat);
    tint = mix(vec3(1.0), tint, coat);
    glass = clamp((tex.a - 0.2) * 1.25, 0.0, 1.0);
    gloss = mix(0.12, 0.97, glass);
  }
  vec3 albedo = tex.rgb * tint;

  #ifdef DETAIL
    vec2 bump = texture(uNorm, vec3(vUv, vM.x)).rg * 2.0 - 1.004;
    #ifdef FAR
      if (plan) bump = vec2(0.0);
    #endif
    vec3 dx = dFdx(vW), dy = dFdy(vW);
    vec2 ux = dFdx(vUv), uy = dFdy(vUv);
    vec3 r1 = cross(dy, N), r2 = cross(N, dx);
    vec3 T = r1 * ux.x + r2 * uy.x;
    vec3 B = r1 * ux.y + r2 * uy.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
    N = normalize(N + (T * bump.x + B * bump.y) * inv);
    #ifndef HELD
      vec2 grime = texture(uNoise, (vW.xz + vW.y * vec2(0.6, 0.35)) * 0.017).rg;
      albedo *= 0.8 + 0.4 * grime.r;
      // damp patches on open streets
      if (up.y > 0.9 && vM.x > ${(TEX.ASPHALT - 0.5).toFixed(1)} && vM.x < ${(TEX.ROOF + 0.5).toFixed(1)}) {
        float pool = smoothstep(0.56, 0.66, grime.g + (0.5 - tex.a) * 0.12) * uWet * smoothstep(0.2, 0.5, vL.a);
        float damp = smoothstep(0.38, 0.62, grime.g) * uWet;
        albedo *= 1.0 - 0.45 * max(damp * 0.8, pool);
        gloss = mix(max(gloss, damp * 0.55), 0.96, pool);
        N = normalize(mix(N, up, pool * 0.94));
      }
    #endif
  #endif

  float emit = 0.0;
  vec3 room = vec3(0.0);
  if (glass > 0.02) {
    vec2 grid = vM.x > ${(TEX.SHOP - 0.5).toFixed(1)} ? vec2(2.0, 1.0) : vec2(2.0);
    vec2 cell = floor(vUv * grid);
    float h = hash(cell + vM.w * 97.0 + floor(vN.xz * 2.0 + 0.5) * 5.0);
    float h2 = fract(h * 17.31);
    if (grid.y > 1.5) {
      float blind = step(1.0 - h2 * 0.62, fract(vUv.y * 2.0)) * step(0.35, h2);
      albedo = mix(albedo, mix(vec3(0.42, 0.38, 0.31), vec3(0.24, 0.27, 0.28), fract(h * 7.7)), blind * glass * 0.75);
    }
    float on = step(h, uLit * (grid.y < 1.5 ? 1.7 : 1.0)) * glass;
    room = mix(vec3(1.0, 0.63, 0.3), vec3(0.74, 0.9, 1.0), step(0.82, fract(h * 53.7))) * on * (0.35 + 0.65 * fract(h * 91.3)) * (grid.y < 1.5 ? 0.1 + albedo * 3.4 : 0.35 + albedo * 5.0);
  }

  vec3 baked = vL.rgb * max(uBake, smoothstep(0.16, 0.08, vL.a));
  float nv = max(dot(N, V), 0.0);
  vec3 light = mix(uGround, uSky, N.y * 0.5 + 0.5) * vL.a + baked + uAlarm;
  light *= vC.a;

  float nl = dot(N, uSunDir);
  float sun = 0.0;
  if (nl > 0.0) {
    #if TAPS > 0 && !defined(FAR)
      sun = sunAt(up, max(dot(up, uSunDir), 0.0));
    #else
      sun = smoothstep(0.45, 0.8, vL.a);
    #endif
    light += uSunColor * nl * sun;
  }
  // sunlight thrown back by the street and the opposite walls
  light += uSunColor * 0.075 * vL.a * (1.0 - 0.5 * N.y) * vC.a;

  vec3 f0 = mix(vec3(0.04), albedo, metal);
  float fres = 1.0 - nv;
  fres *= fres * fres * fres;
  vec3 spec = baked * (0.15 + fres) * gloss * 0.35;
  #ifdef FAR
    spec += mirror(reflect(-V, N), 0.9) * glass * (0.1 + 0.6 * fres);
  #else
    if (gloss > 0.2) {
      vec3 R = reflect(-V, N);
      vec3 mirrored = mix(uSky * 0.8, mirror(R, gloss), smoothstep(0.2, 0.7, gloss));
      spec += mirrored * (f0 + glass * 0.07 + (max(vec3(gloss), f0) - f0) * fres) * smoothstep(0.1, 0.7, vL.a) * vC.a * smoothstep(0.2, 0.6, gloss);
    }
    float shine = exp2(gloss * 9.5 + 1.0);
    float peak = (shine + 8.0) * 0.04;
    if (sun > 0.0) {
      vec3 H = normalize(uSunDir + V);
      spec += uSunColor * sun * nl * pow(max(dot(N, H), 0.0), shine) * peak * (f0 + 0.06 * glass);
    }
    #if LAMPS > 0
      if (gloss > 0.3 && uBake > 0.02) {
        for (int i = 0; i < LAMPS; i++) {
          vec3 pl = uLampPos[i].xyz - vW;
          float pd = dot(pl, pl);
          float a = max(0.0, 1.0 - pd * uLampPos[i].w);
          vec3 H = normalize(pl * inversesqrt(pd) + V);
          spec += uLampColor[i] * a * pow(max(dot(N, H), 0.0), shine * 0.5) * gloss * gloss * 0.9;
        }
      }
    #endif

    #ifndef HELD
    vec3 L = uFlashPos - vW;
    if (uFlashColor.r > 0.0 && dot(-L, uFlashDir) > 0.8 * length(L)) {
      float d = length(L);
      L /= d;
      float cone = dot(-L, uFlashDir);
      float beam = smoothstep(0.8, 0.95, cone) * 0.45 + smoothstep(0.93, 0.995, cone) * 0.75;
      beam *= (1.0 - smoothstep(26.0, 48.0, d)) / (1.0 + d * d * 0.009);
      light += uFlashColor * beam * max(dot(N, L), 0.0);
      spec += uFlashColor * beam * pow(max(dot(N, normalize(L + V)), 0.0), 26.0) * gloss * 0.5;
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
  #endif

  vec3 col = albedo * light * (1.0 - metal * 0.75) + spec + tex.rgb * vC.rgb * vM.y + room;
  float fog = dist * uFogD * mix(1.1, 0.6, clamp(vW.y / 60.0, 0.0, 1.0));
  col = mix(col, skyAt(normalize(vec3(-V.x, max(-V.y, 0.0) * 0.4 + 0.015, -V.z))), 1.0 - exp(-fog * fog));
  gl_FragColor = finish(col, 1.0);
}`

export function createSolidMaterial(self = null) {
  return material({ defines: self ? { HELD: 1 } : {}, uniforms: { uSelf: { value: self ?? vec() } }, vertexShader: solidVertex, fragmentShader: solidFragment })
}

// the rest of the city as plain boxes
export const createFarMaterial = () => material({ defines: { FAR: 1 }, vertexShader: solidVertex, fragmentShader: solidFragment })

export function createCasterMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
    void main() {
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p;
    }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    side: THREE.DoubleSide,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 3,
  })
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }

export function createGlowMaterial() {
  return material({
    ...additive,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
    attribute vec2 aOff;
    attribute vec4 aGlow;
    uniform float uTime, uFogD, uBake;
    varying vec2 vUv;
    varying vec3 vC;
    varying float vK;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vec3 to = cameraPosition - w.xyz;
      float dist = length(to);
      float kind = floor(aGlow.w / 10.0);
      vK = kind == 1.0 ? 1.0 : 0.0;
      float seed = fract(aGlow.w);
      float flick = seed > 0.9 ? step(0.25, fract(sin(floor(uTime * 11.0) * 12.9 + seed * 78.2) * 43758.5)) : 0.95 + 0.05 * sin(uTime * 3.0 + seed * 40.0);
      // street lamps follow the evening, indoor ones always burn
      flick *= kind == 2.0 ? 0.6 : uBake;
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
      float f = dist * uFogD * 0.7;
      vC = aGlow.rgb * flick * exp(-f * f);
      gl_Position = flick < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vC;
    varying float vK;
    ${outputGlsl}
    void main() {
      float a;
      if (vK > 0.5) a = (1.0 - vUv.x * vUv.x) * vUv.y * vUv.y;
      else { float r = max(0.0, 1.0 - length(vUv)); a = r * r * r * r * 1.6 + r * r * 0.16; }
      gl_FragColor = finish(vC * a, 1.0);
      #ifdef DIRECT
        gl_FragColor.rgb = max(gl_FragColor.rgb - 0.06, 0.0);
      #endif
    }`,
  })
}

export function createSkyMaterial(map) {
  return material({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSkyline: { value: map } },
    vertexShader: /* glsl */ `
    varying vec3 vD;
    void main() {
      vD = position;
      vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
      gl_Position = p.xyww;
    }`,
    fragmentShader: /* glsl */ `
    uniform sampler2D uSkyline, uNoise;
    uniform vec3 uSunColor, uSky, uAlarm;
    uniform float uTime, uLit, uStars;
    varying vec3 vD;
    ${skyGlsl}
    ${outputGlsl}
    void main() {
      vec3 d = normalize(vD);
      vec3 col = skyAt(d);
      float s = max(dot(d, uSunDir), 0.0);
      float clear = 1.0 - uGas.a;
      if (d.y > 0.0) {
        vec2 p = d.xz / (d.y + 0.14);
        vec2 star = floor(d.xz / (d.y + 0.3) * 320.0);
        col += vec3(0.8, 0.9, 1.0) * step(0.9975, fract(sin(dot(star, vec2(12.9898, 78.233))) * 43758.5453)) * uStars * smoothstep(0.1, 0.5, d.y);
        float n = texture2D(uNoise, p * vec2(0.09, 0.15) + uTime * 0.0006).r * 0.68 + texture2D(uNoise, p * vec2(0.31, 0.47) - uTime * 0.0009).g * 0.32;
        float edge = smoothstep(0.47, 0.72, n);
        vec3 lit = uSunColor * (0.2 + 0.5 * s * s * s) + uSky * 1.1;
        vec3 cloud = mix(lit, uSky * 0.62 + uHorizon * 0.12, smoothstep(0.55, 0.85, n));
        col = mix(col, cloud, edge * 0.82 * smoothstep(0.03, 0.26, d.y) * clear);
        col += uSunColor * (smoothstep(0.9992, 0.9997, s) * 9.0 * (1.0 - edge * 0.8)) * clear;
      }
      float az = atan(d.z, d.x) * 0.15915494;
      vec4 t = texture2D(uSkyline, vec2(az * 3.0, d.y * 5.2 + 0.012));
      if (d.y < 0.185 && d.y > -0.004 && t.r > 0.05) {
        vec3 wall = vec3(0.3, 0.27, 0.24) * (uSky * 0.8 + uSunColor * 0.42 * t.b) + step(1.0 - uLit * 0.9, t.g) * vec3(1.0, 0.7, 0.4) * 1.6 * uStars * step(0.001, t.g);
        vec3 air = skyAt(normalize(vec3(d.x, 0.03, d.z)));
        col = mix(col, mix(air, wall, t.r * t.r * 0.5), smoothstep(0.05, 0.2, t.r) * clear);
      }
      gl_FragColor = finish(col + uAlarm * 0.1, 1.0);
    }`,
  })
}

// dust wraps around the camera on the gpu and only shows inside light
export function createDustMaterial() {
  return material({
    ...additive,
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
      vC = uFlashColor * beam * 0.32 + uSky * 0.16;
      vC *= smoothstep(0.4, 1.4, d) * (1.0 - smoothstep(6.0, 9.0, d));
      vec4 mv = viewMatrix * vec4(w, 1.0);
      gl_PointSize = clamp(26.0 / -mv.z, 1.0, 5.0);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec3 vC;
    ${outputGlsl}
    void main() {
      float r = 1.0 - length(gl_PointCoord * 2.0 - 1.0);
      if (r <= 0.0) discard;
      gl_FragColor = finish(vC * r, 1.0);
    }`,
  })
}

export function createParticleMaterial(isAdditive) {
  return material({
    transparent: true,
    depthWrite: false,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 500 } },
    vertexShader: /* glsl */ `
    attribute vec4 aColor;
    attribute float aSize;
    uniform float uScale, uBake;
    uniform vec3 uSky, uSunColor;
    varying vec4 vC;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vC = aColor;
      ${isAdditive ? '' : 'vC.rgb *= uSky * 1.5 + uSunColor * 0.45 + 0.4 * uBake;'}
      gl_PointSize = min(aSize * uScale / max(0.1, -mv.z), 220.0);
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    varying vec4 vC;
    ${outputGlsl}
    void main() {
      float r = max(0.0, 1.0 - length(gl_PointCoord * 2.0 - 1.0));
      gl_FragColor = finish(vC.rgb, vC.a * ${isAdditive ? 'r * r' : 'smoothstep(0.0, 0.7, r)'});
    }`,
  })
}

// unlit instanced quads and cones: tracers, lasers, search lights
export function createBeamMaterial(soft = false) {
  return material({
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
    ${outputGlsl}
    void main() {
      gl_FragColor = finish(vC${soft ? ' * vT * vT' : ''}, 1.0);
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
      gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.2, length(vUv)) * 0.5);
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
