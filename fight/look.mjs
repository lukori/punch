// The look of the fight: ink, paper and red, with real light, real shadows and depth.
// The scene is first drawn as data, then INK turns it into brush work, then SMOOTH cleans the edges and adds the red/cyan fringe.
//   red = how lit (0 black .. 1 paper), green = which surface (a line is drawn where it changes),
//   blue = a fighter, alpha = .5 for red cloth, otherwise 1 .. .76 = ink more and more diluted with distance.
import * as THREE from '../vendor/three.module.js';
import { brush } from '../space/ink.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NOISE = `
  float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`;

// Shared by every material. light = the main one, sun = the one from behind that draws a bright rim.
export const light = {
  light: { value: V(-.5, 1, .62).normalize() }, sun: { value: V(.55, .5, -.75).normalize() },
  shadowMap: { value: null }, shadowMatrix: { value: new THREE.Matrix4() }, time: { value: 0 },
};

// lit / dim: tone in the light and in the shade. rim: how strongly the sun behind catches the edge.
// far: 0 = full ink, 1 = nearly gone. mist: height under which a mountain melts into the paper.
export function matter({ lit = 1, dim = .2, rim = 0, code = .1, red = 0, hero = 0, far = 0, mist = 0, folds = 0 }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...light, lit: { value: lit }, dim: { value: dim }, rim: { value: rim }, code: { value: code }, red: { value: red }, hero: { value: hero }, far: { value: far }, mist: { value: mist }, folds: { value: folds } },
    vertexShader: `attribute float tag; varying vec3 n, w, o; varying float t;
      void main(){ vec4 p = vec4(position, 1.); vec3 m = normal; o = position; t = tag;
      #ifdef USE_INSTANCING
        p = instanceMatrix*p; m = mat3(instanceMatrix)*m;
      #endif
        w = (modelMatrix*p).xyz; n = (vec4(normalMatrix*m, 0.)*viewMatrix).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
    fragmentShader: `varying vec3 n, w, o; varying float t; uniform vec3 light, sun; uniform sampler2D shadowMap; uniform mat4 shadowMatrix;
      uniform float lit, dim, rim, code, red, hero, far, mist, folds;
      float shade(vec3 at){
        vec3 s = (shadowMatrix*vec4(at, 1.)).xyz; if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 0.;
        float d = 0.; for (int i = 0; i < 4; i++) { vec2 k = vec2(float(i & 1) - .5, float(i >> 1) - .5)*1.6/1024.; d += step(texture2D(shadowMap, s.xy + k).r + .0025, s.z); }
        return d*.25; }
      void main(){
        vec3 N = normalize(n), E = normalize(cameraPosition - w); if (dot(N, E) < 0.) N = -N;
        if (folds > 0.) N = normalize(N + folds*vec3(sin(w.y*46. + w.x*17.), 0., cos(w.y*39. + w.x*21.)));
        float day = smoothstep(-.06, .34, dot(N, light))*(1. - shade(w + N*.025));
        float side = 1. - dot(N, E), edge = smoothstep(.2, .36, side)*(1. - smoothstep(.5, .66, side))*smoothstep(.0, .4, dot(N, sun));     // a little inside the outline
        float tone = max(mix(dim, lit, day), rim*edge), thin = far;
        if (mist > 0.) { float up = smoothstep(0., mist, w.y); thin = mix(1., far, up); tone = mix(1., tone, up); }
        gl_FragColor = vec4(tone, code + t, hero, red > .5 ? .5 : 1. - thin*.24); }` });
}
// A brush line that can be diluted.
export const line = (far = 0) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { seed: brush.uniforms.seed, far: { value: far } }, vertexShader: brush.vertexShader,
  fragmentShader: brush.fragmentShader.replace('uniform float seed;', 'uniform float seed, far;').replace(/, 1\.\); \}\s*$/, ', 1. - far*.24); }') });
// Leaves: many at once, moving a little in the wind.
export const leaf = (far = 0) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { time: light.time, far: { value: far } },
  vertexShader: `uniform float time; void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position, 1.);
    float k = position.x; w.y += sin(time*1.9 + w.x*1.7 + w.z)*.05*k; w.x += sin(time*1.3 + w.y*.8)*.045*k; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: 'uniform float far; void main(){ gl_FragColor = vec4(0., .5, 0., 1. - far*.24); }' });

const FLAT = 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const INK = `
  varying vec2 p; uniform sampler2D map; uniform vec2 res, focus; uniform float seed, unit, invert, burst; ${NOISE}
  vec4 at(vec2 q){ return texture2D(map, clamp(q/res, 0., 1.)); }
  float thin(float a){ return a < .7 ? 0. : clamp((1. - a)/.24, 0., 1.); }
  // x = is there a line here, y = how diluted: a line belongs to the nearer, darker side.
  vec2 fold(vec2 q, float w, vec4 c){
    vec4 a = at(q + vec2(w,0.)), b = at(q - vec2(w,0.)), d = at(q + vec2(0.,w)), e = at(q - vec2(0.,w));
    float on = step(.03, max(max(abs(c.g-a.g), abs(c.g-b.g)), max(abs(c.g-d.g), abs(c.g-e.g))));
    return vec2(on, min(thin(c.a), min(min(thin(a.a), thin(b.a)), min(thin(d.a), thin(e.a))))); }
  vec3 paint(vec2 px){
    vec2 u = px/unit;
    vec2 wob = vec2(noise(u/34. + seed*3.1), noise(u/34. + seed*5.3 + 40.)) - .5;
    vec4 c = at(px); float body = step(.5, c.b);
    vec2 q = px + wob*unit*mix(3.8, 2.2, body);
    c = at(q); body = step(.5, c.b);
    vec3 ink = vec3(.035,.035,.04), sheet = vec3(.94,.935,.915)*(1. - .035*noise(u*.9)*noise(u*.13 + 7.)), col;
    float a = .9 + c.g*5.; vec2 d = vec2(cos(a), sin(a)), s = q/unit;
    float streak = noise(vec2(dot(s,d)/46., dot(s,vec2(-d.y,d.x))/2.3) + seed)*.7 + noise(vec2(dot(s,d)/18., dot(s,vec2(-d.y,d.x))/1.1) + seed*2.)*.3;
    if (c.a < .7) {                                                              // red cloth: light, a deeper red, then ink
      col = mix(vec3(.55,.055,.05), vec3(.88,.135,.095), smoothstep(-.05, .05, c.r - (streak*.34 + .42)));
      col = mix(ink, col, smoothstep(-.05, .05, c.r - (streak*.42 + .02)));
    } else col = mix(mix(ink, sheet, thin(c.a)*.86), sheet, smoothstep(-.05, .05, c.r - (streak*.72 + .14)));
    vec2 f1 = fold(q, unit*mix(.55 + .8*noise(u/22. + seed), .85 + 1.15*noise(u/26. + seed), body), c);
    col = mix(col, mix(ink, sheet, f1.y*.86), f1.x);                             // contour, thick and thin
    vec2 q2 = px + (vec2(noise(u/55. + seed*7.7), noise(u/55. + seed*9.1 + 80.)) - .5)*unit*13.;
    vec4 c2 = at(q2); vec2 f2 = fold(q2, unit*.5, c2);
    if (body < .5) col = mix(col, mix(ink, sheet, f2.y*.86), f2.x*step(.5, noise(u/16. + seed*4.))*(1. - step(.5, c2.b)));      // a loose second line, only behind the fighters
    if (body < .5) for (int i = 0; i < 8; i++) { float k = float(i)*.785; if (at(q + vec2(cos(k),sin(k))*unit*3.4).b > .5) col = sheet; }   // blank paper around a fighter
    vec2 f = px - focus; float r = length(f)/res.y;
    float ray = noise(normalize(f)*17. + seed*11.)*.65 + noise(normalize(f)*46. + seed*5.)*.35;
    if (body < .5) col = mix(col, ink, smoothstep(0., .03, ray - 1.02 + burst*.57*smoothstep(.14, .8, r)));      // rays of a hit pass behind the fighters
    return col;
  }
  void main(){
    vec3 c = paint(p*res);
    if (invert > .5 && c.r - c.g < .3) c = vec3(.975,.97,.955) - c;           // black and white change places, red stays red
    gl_FragColor = vec4(c, 1.); }`;
const SMOOTH = `
  varying vec2 p; uniform sampler2D map; uniform vec2 res; uniform float unit, fringe;
  float l(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
  vec3 clean(vec2 p){
    vec2 e = 1./res; vec3 m = texture2D(map, p).rgb;
    float a = l(texture2D(map, p + e*vec2(-1.,-1.)).rgb), b = l(texture2D(map, p + e*vec2(1.,-1.)).rgb), c = l(texture2D(map, p + e*vec2(-1.,1.)).rgb), d = l(texture2D(map, p + e).rgb), k = l(m);
    float lo = min(k, min(min(a,b), min(c,d))), hi = max(k, max(max(a,b), max(c,d)));
    vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d));
    dir = clamp(dir/(min(abs(dir.x), abs(dir.y)) + max((a+b+c+d)*.03125, .0078)), -8., 8.)*e;
    vec3 x = .5*(texture2D(map, p + dir*(-1./6.)).rgb + texture2D(map, p + dir*(1./6.)).rgb);
    vec3 y = x*.5 + .25*(texture2D(map, p - dir*.5).rgb + texture2D(map, p + dir*.5).rgb);
    float ly = l(y); return hi - lo < .05 ? m : (ly < lo || ly > hi) ? x : y; }
  void main(){ vec2 off = vec2(unit*fringe/res.x, 0.); gl_FragColor = vec4(clean(p - off).r, clean(p + off).gb, 1.); }`;

// Draws a scene in three steps. Everything on layer 1 also throws a shadow.
export class Painter {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); r.setPixelRatio(1);
    r.setClearColor(new THREE.Color(1.4, 0, 0), .76);                            // empty paper, fully diluted
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.data = new THREE.WebGLRenderTarget(4, 4, near); this.painted = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.shadow = new THREE.WebGLRenderTarget(1024, 1024, near); this.shadow.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
    light.shadowMap.value = this.shadow.depthTexture;
    this.eye = new THREE.OrthographicCamera(-3.1, 3.1, 3.1, -3.1, 1, 16); this.eye.layers.set(1);
    this.dark = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const quad = (fragmentShader, uniforms) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader, depthTest: false }))); return s; };
    this.uniforms = { map: { value: this.data.texture }, res: { value: new THREE.Vector2() }, focus: { value: new THREE.Vector2() }, seed: { value: 0 }, unit: { value: 1 }, invert: { value: 0 }, fringe: { value: 0 }, burst: { value: 0 } };
    this.ink = quad(INK, this.uniforms); this.smooth = quad(SMOOTH, { map: { value: this.painted.texture }, res: this.uniforms.res, unit: this.uniforms.unit, fringe: this.uniforms.fringe }); this.flat = new THREE.Camera();
  }
  resize(w, h) {
    this.size = [w, h]; this.quality ??= 1; const k = Math.min(devicePixelRatio, 1200 / h) * this.quality; this.w = Math.round(w * k); this.h = Math.round(h * k);
    this.renderer.setSize(this.w, this.h, false); this.data.setSize(this.w, this.h); this.painted.setSize(this.w, this.h);
    this.uniforms.res.value.set(this.w, this.h); this.uniforms.unit.value = this.h / 760;
  }
  // A slow device gets a smaller picture. It is checked every 90 frames and never goes back up.
  watch(dt) {
    if (dt >= 50 || dt < 1) return;                 // a hidden page or a pause, not a slow device
    this.spent = (this.spent ?? 0) + dt; this.frames = (this.frames ?? 0) + 1; if (this.frames < 90) return;
    if (this.spent / this.frames > 24 && this.quality > .5) { this.quality = Math.max(.5, this.quality - .17); this.resize(...this.size); }
    this.spent = this.frames = 0;
  }
  // middle: where the fighters are, so the shadow follows them.
  paint(scene, camera, middle) {
    const r = this.renderer, e = this.eye;
    e.position.copy(light.light.value).multiplyScalar(8).add(middle); e.lookAt(middle); e.updateMatrixWorld();
    light.shadowMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    scene.overrideMaterial = this.dark; r.setRenderTarget(this.shadow); r.render(scene, e); scene.overrideMaterial = null;
    r.setRenderTarget(this.data); r.render(scene, camera);
    r.setRenderTarget(this.painted); r.render(this.ink, this.flat);
    r.setRenderTarget(null); r.render(this.smooth, this.flat);
  }
}

// ---- building shapes ---------------------------------------------------------------------------
// A smooth body along y. keys: [y, front, back, side, shift]: how far it goes to +x, -x and to both sides, and its middle's x.
// fold(u, angle) pushes the surface in and out, for cloth.
export function loft(keys, { sides = 18, steps = 18, fold = null, open = false } = {}) {
  const at = u => {
    let i = 0; const y = keys[0][0] + (keys.at(-1)[0] - keys[0][0]) * u; while (i < keys.length - 2 && keys[i + 1][0] < y) i++;
    const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)], t = (y - b[0]) / (c[0] - b[0]);
    return [y, ...[1, 2, 3, 4].map(k => { const [p, q, r, s] = [a, b, c, d].map(v => v[k] ?? 0); return .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t); })];
  };
  const pos = [], index = [], ring = (y, f, b, s, x, u) => { for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, k = fold ? 1 + fold(u, a) : 1, c = Math.cos(a); pos.push(x + c * (c > 0 ? f : b) * k, y, Math.sin(a) * s * k); } };
  const first = at(0), last = at(1), cap = (k, dir) => { const [y, f, b, s, x] = k, r = Math.min(f, s) * .7; return [[y + dir * r, .001, .001, .001, x], [y + dir * r * .8, f * .55, b * .55, s * .55, x]]; };
  let n = 0; const go = (k, u) => { ring(...k, u); n++; };
  if (!open) for (const k of cap(first, -1)) go(k, 0);
  for (let i = 0; i <= steps; i++) go(at(i / steps), i / steps);
  if (!open) for (const k of cap(last, 1).reverse()) go(k, 1);
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; index.push(a, a + sides, b, b, a + sides, b + sides); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
// Several shapes as one. parts: [geometry, { at, turn, size, tag }]. A different tag draws a line between parts.
export function join(parts) {
  const pos = [], nor = [], tag = [], index = [], v = V(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), q = new THREE.Quaternion();
  for (const [g, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, tag: t = 0 } = {}] of parts) {
    const from = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, s = typeof size === 'number' ? [size, size, size] : size;
    m.compose(V(...at), q.setFromEuler(new THREE.Euler(...turn)), V(...s)); nm.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); tag.push(t);
    }
    if (g.index) for (const i of g.index.array) index.push(from + i); else for (let i = 0; i < P.count; i++) index.push(from + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tag', new THREE.Float32BufferAttribute(tag, 1));
  g.setIndex(index); return g;
}
