// The fight has two looks on the same figures and the same motion, switched at any moment by light.ink:
//   ink    paper, black and red, dry brush. The data is: red = tone, blue = a fighter, alpha .5 = red cloth, else 1 .. .76 = diluted.
//   color  painted animation, described here:
// Painted animation. Flat colour in two tones, thin dark lines, and a sky of flowing layers,
// warm behind the player and cold behind the rival, so each of them stands out.
// The scene is first drawn as data, then PAINT gives it colour, lines and sky, then FINISH cleans the edges.
//   red = how lit (0 shade .. .8 light, 1 = the bright edge), green = which surface (a line is drawn where it changes),
//   blue = the colour (a number in COLORS, + 128 for a fighter), alpha = 1 near .. .76 melted into the sky.
import * as THREE from '../vendor/three.module.js';
import { brush } from '../space/ink.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NOISE = `
  float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`;

// Every colour in the light and in the shade. This is the place to change colours.
export const COLORS = {
  ink: ['#f7e6c4', '#10151b'], suit: ['#22586a', '#0f2c39'], pants: ['#27413f', '#10211f'], cloak: ['#47605a', '#1d302f'], cream: ['#f8e9cf', '#b79f91'], sky: ['#7fd4e6', '#2f7f9c'],
  skin: ['#f3bd92', '#b8705c'], pale: ['#f6cda6', '#bb7a68'], dark: ['#3a2a2c', '#170f14'], red: ['#df3322', '#8a1420'], wine: ['#a8242a', '#5a0f1e'], straw: ['#a5683c', '#4c2620'],
  eye: ['#5fd8ff', '#5fd8ff'], stone: ['#e9b87c', '#7d4a52'], step: ['#b9714e', '#43303f'], leaf: ['#2f7a72', '#123f48'], cane: ['#7fae7c', '#2c6564'], moss: ['#2f6e62', '#123c42'],
  hillWarm: ['#e8653a', '#8e2030'], hillCool: ['#3d9c9c', '#12495a'], hillGold: ['#f3a64c', '#c04a35'], tower: ['#a03a35', '#4a1f33'], disc: ['#ffe9a8', '#ffe9a8'], flash: ['#fff3d6', '#fff3d6'], blood: ['#c81e1c', '#c81e1c'],
};
// The same materials in ink: tone in the light, in the shade, bright edge, red cloth.
const BLACK = [.3, .02, .66], WHITE = [1, .5], CLOTH = [1, .3, 0, 1], INKS = {
  suit: BLACK, pants: BLACK, cloak: BLACK, skin: BLACK, cream: WHITE, sky: WHITE, pale: WHITE, red: CLOTH, wine: CLOTH, dark: [.12, 0, .5], straw: [1, .1], eye: [1, 1],
  stone: [1, .13], step: [1, .3], moss: [.05, 0], hillWarm: [.84, .06], hillCool: [.84, .06], hillGold: [.84, .06], tower: [.8, .1], cane: [.95, .1], flash: [1, 1],
};
const NAMES = Object.keys(COLORS), rgb = h => V(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), COUNT = NAMES.length;
const index = name => { const i = NAMES.indexOf(name); if (i < 0) throw new Error('no colour ' + name); return i / 255; };
// Three skies, one for each rival: warm deep, warm bright, cold deep, cold bright, gold.
export const SKIES = [
  ['#c4161c', '#ff5a2c', '#06404b', '#2fa5a6', '#ffc957'],
  ['#7a2a6a', '#f0708a', '#10275a', '#4f94cf', '#ffd9b0'],
  ['#8f0f18', '#ff7a1c', '#1a2430', '#3f7f86', '#ffb02e'],
].map(s => s.map(rgb));

// Shared by every material. light = the main one, sun = the one from behind that draws a bright rim.
export const light = {
  light: { value: V(-.5, 1, .62).normalize() }, sun: { value: V(.55, .5, -.75).normalize() },
  shadowMap: { value: null }, shadowMatrix: { value: new THREE.Matrix4() }, time: { value: 0 }, ink: { value: 1 },
};

// color: a name in COLORS. glow: 1 = always lit. rim: how strongly the sun behind catches the edge. grain: flowing layers, for stone and hills.
// far: 0 = full ink, 1 = nearly gone. mist: height under which a mountain melts into the paper.
export function matter({ color = 'ink', glow = 0, rim = 0, code = .1, hero = 0, far = 0, mist = 0, folds = 0, grain = 0, ink = INKS[color] ?? [1, .2], inkFar = far }) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...light, paint: { value: index(color) + hero * 128 / 255 }, glow: { value: glow }, grain: { value: grain }, tones: { value: new THREE.Vector4(ink[0], ink[1], ink[2] ?? 0, ink[3] ?? 0) }, inkFar: { value: inkFar }, hero: { value: hero }, rim: { value: rim }, code: { value: code }, far: { value: far }, mist: { value: mist }, folds: { value: folds } },
    vertexShader: `attribute float tag; varying vec3 n, w, o; varying float t;
      void main(){ vec4 p = vec4(position, 1.); vec3 m = normal; o = position; t = tag;
      #ifdef USE_INSTANCING
        p = instanceMatrix*p; m = mat3(instanceMatrix)*m;
      #endif
        w = (modelMatrix*p).xyz; n = (vec4(normalMatrix*m, 0.)*viewMatrix).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
    fragmentShader: `varying vec3 n, w, o; varying float t; uniform vec3 light, sun; uniform sampler2D shadowMap; uniform mat4 shadowMatrix;
      uniform vec4 tones; uniform float ink, inkFar, hero, paint, glow, grain, rim, code, far, mist, folds; ${NOISE}
      float shade(vec3 at){
        vec3 s = (shadowMatrix*vec4(at, 1.)).xyz; if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 0.;
        float d = 0.; for (int i = 0; i < 4; i++) { vec2 k = vec2(float(i & 1) - .5, float(i >> 1) - .5)*1.6/1024.; d += step(texture2D(shadowMap, s.xy + k).r + .0025, s.z); }
        return d*.25; }
      void main(){
        vec3 N = normalize(n), E = normalize(cameraPosition - w); if (dot(N, E) < 0.) N = -N;
        if (folds > 0.) N = normalize(N + folds*vec3(sin(w.y*46. + w.x*17.), 0., cos(w.y*39. + w.x*21.)));
        float day = smoothstep(-.06, .34, dot(N, light))*(1. - shade(w + N*.025));
        float side = 1. - dot(N, E), edge = smoothstep(.2, .36, side)*(1. - smoothstep(.5, .66, side))*smoothstep(.0, .4, dot(N, sun));     // a little inside the outline
        if (ink > .5) {
          float a = max(mix(tones.y, tones.x, day), tones.z*edge), b = inkFar;
          if (mist > 0.) { float up = smoothstep(0., mist, w.y); b = mix(1., inkFar, up); a = mix(1., a, up); }
          gl_FragColor = vec4(a, code + t, hero, tones.w > .5 ? .5 : 1. - b*.24); return; }
        float tone = max(day, glow)*.8, thin = far; if (rim*edge > .3) tone = 1.;
        if (mist > 0.) { float up = smoothstep(0., mist, w.y); thin = mix(1., far, up); }
        if (grain > 0.) { vec2 q = w.xz*.55 + vec2(0., w.y*.9); q += vec2(noise(q*.9), noise(q*.9 + 9.))*1.7;
          float f = noise(q*vec2(.7, 1.1))*7.; tone = clamp(tone - grain*(.5 + .5*sin(f*9.))*(.35 + .65*noise(q*2.3)), 0., .8); }
        gl_FragColor = vec4(tone, code + t, paint, 1. - thin*.24); }` });
}
// A brush line that can be diluted.
export const line = (far = 0) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { seed: brush.uniforms.seed, far: { value: far } }, vertexShader: brush.vertexShader,
  fragmentShader: brush.fragmentShader.replace('uniform float seed;', 'uniform float seed, far;').replace(/, 1\.\); \}\s*$/, ', 1. - far*.24); }') });
// Leaves: many at once, moving a little in the wind.
export const leaf = (far = 0, color = 'leaf', inkFar = far) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { time: light.time, ink: light.ink, inkFar: { value: inkFar }, far: { value: far }, paint: { value: index(color) } },
  vertexShader: `uniform float time; varying float k0; void main(){ k0 = fract(instanceMatrix[3].x*7.3 + instanceMatrix[3].y*3.1); vec4 w = modelMatrix*instanceMatrix*vec4(position, 1.);
    float k = position.x; w.y += sin(time*1.9 + w.x*1.7 + w.z)*.05*k; w.x += sin(time*1.3 + w.y*.8)*.045*k; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: 'uniform float far, paint, ink, inkFar; varying float k0; void main(){ gl_FragColor = ink > .5 ? vec4(0., .5, 0., 1. - inkFar*.24) : vec4(k0*.8, .5, paint, 1. - far*.24); }' });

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
const PAINT = `
  varying vec2 p; uniform sampler2D map; uniform vec2 res, focus; uniform float seed, unit, invert, burst, time, surge; uniform mat4 look;
  uniform vec3 lights[${COUNT}], shades[${COUNT}], heaven[5]; ${NOISE}
  vec4 at(vec2 q){ return texture2D(map, clamp(q/res, 0., 1.)); }
  float thin(float a){ return clamp((1. - a)/.24, 0., 1.); }
  // Layers that flow like wood or marble. side: -1 behind the player, 1 behind the rival.
  vec3 sky(vec2 px){
    vec2 n = px/res*2. - 1.; vec4 far = look*vec4(n, 1., 1.); vec3 d = normalize(far.xyz/far.w - cameraPosition);
    vec2 s = vec2(atan(d.x, -d.z)*1.7, d.y*2.6), q = s + vec2(time*.012, 0.);
    q += (vec2(noise(q*1.1 + time*.03), noise(q*1.1 + 9.3 - time*.025)) - .5)*1.9;
    q += (vec2(noise(q*2.6 + 3.), noise(q*2.6 + 17.)) - .5)*(.55 + surge*.5);
    float f = noise(q*vec2(.8, 1.25) + 4.)*1.3 + q.y*.35, fine = pow(.5 + .5*sin(f*96. + noise(q*3.)*5.), 1.6)*(.35 + .65*noise(q*1.7 + 50.)), hair = .5 + .5*sin(f*230. + noise(q*7.)*3.), wide = .5 + .5*sin(f*17.);
    float side = n.x*1.05 + (noise(q*.95 + 31.) - .5)*2.1 + .12, cold = smoothstep(-.035, .035, side), low = smoothstep(.75, -.05, s.y + (wide - .5)*.22);
    vec3 warm = mix(heaven[0], heaven[1], clamp(wide*.55 + low*.6, 0., 1.)), cool = mix(heaven[2], heaven[3], clamp(wide*.6 + low*.45, 0., 1.));
    vec3 c = mix(warm, cool, cold); c = mix(c, heaven[4], smoothstep(.45, 1.05, low + (wide - .5)*.4)*(1. - cold*.45)*.9);
    c = mix(c, heaven[4], exp(-abs(side)*26.)*.75);                             // a bright seam where warm meets cold
    return c*(.79 + .5*fine + .09*hair) + vec3(.09, .05, .0)*fine*wide; }
  // x = is there a line here, y = how far: a line belongs to the nearer side.
  vec2 fold(vec2 q, float w, vec4 c){
    vec4 a = at(q + vec2(w,0.)), b = at(q - vec2(w,0.)), d = at(q + vec2(0.,w)), e = at(q - vec2(0.,w));
    float on = step(.03, max(max(abs(c.g-a.g), abs(c.g-b.g)), max(abs(c.g-d.g), abs(c.g-e.g))));
    return vec2(on, min(thin(c.a), min(min(thin(a.a), thin(b.a)), min(thin(d.a), thin(e.a))))); }
  void main(){
    vec2 px = p*res, u = px/unit;
    vec2 q = px + (vec2(noise(u/30.), noise(u/30. + 40.)) - .5)*unit*1.5;        // a hand that is steady, but still a hand
    vec4 c = at(q); float who = floor(c.b*255. + .5), body = step(127.5, who); int k = int(who - body*128. + .5);
    vec3 bright = lights[k], shade = shades[k], col; float wash = noise(u*.013 + c.g*30.)*.5 + noise(u*vec2(.05, .09) + 7.)*.3 + noise(u*vec2(.21, .5))*.2, dab = noise(u*vec2(.16, .5) + c.g*50.);
    float lit = body > .5 ? smoothstep(-.035, .035, c.r - .36 - (dab - .5)*.14) : clamp(c.r/.8, 0., 1.);
    if (k == 0) lit = step(.5, c.r);
    col = mix(shade, bright, lit)*(.90 + .19*wash);
    if (body > .5 && c.r > .9) col = mix(bright, vec3(1., .87, .62), .55);       // the sun behind catches the edge
    float t = pow(thin(c.a), 1.25); vec3 air = vec3(0.); vec2 line = fold(q, unit*mix(.5 + .45*noise(u/24.), .6 + .55*noise(u/20.), body), c);
    if (t > .02 || line.y > .02) { air = sky(px); col = mix(col, air, t); }
    vec3 ink = body > .5 ? vec3(.055, .04, .055) : mix(vec3(.10, .07, .10), air*.62, pow(line.y, .8));
    col = mix(col, ink, line.x*mix(.8, .95, body));
    vec2 f = px - focus; float r = length(f)/res.y;
    float ray = noise(normalize(f)*17. + seed*11.)*.65 + noise(normalize(f)*46. + seed*5.)*.35;
    if (body < .5) col = mix(col, vec3(.09, .035, .06), smoothstep(0., .03, ray - 1.02 + burst*.5*smoothstep(.14, .8, r)));      // rays of a hit pass behind the fighters
    // The great blow: for a moment only two shadows on red.
    if (invert > .5) col = body > .5 ? mix(vec3(.05, .02, .04), vec3(1., .9, .7), max(step(.9, c.r), line.x*.9)) : mix(vec3(.80, .07, .06), vec3(1., .82, .55), smoothstep(.35, .95, dot(col, vec3(.3, .59, .11)))*.55);
    vec2 v = p - .5; col = mix(col, col*vec3(.30, .42, .50), smoothstep(.34, .95, length(v*vec2(1., 1.1)))*.8);     // darker, colder corners
    gl_FragColor = vec4(col + (h2(floor(px/max(1., unit))) - .5)*.022, 1.); }`;
const FINISH = `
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
    r.setClearColor(new THREE.Color(1.4, 0, 0), .76);                            // nothing here: only sky
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.data = new THREE.WebGLRenderTarget(4, 4, near); this.painted = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.shadow = new THREE.WebGLRenderTarget(1024, 1024, near); this.shadow.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
    light.shadowMap.value = this.shadow.depthTexture;
    this.eye = new THREE.OrthographicCamera(-3.1, 3.1, 3.1, -3.1, 1, 16); this.eye.layers.set(1);
    this.dark = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const quad = (fragmentShader, uniforms) => { const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader, depthTest: false })); m.frustumCulled = false; s.add(m); return s; };
    this.uniforms = { map: { value: this.data.texture }, time: light.time, surge: { value: 0 }, look: { value: new THREE.Matrix4() }, heaven: { value: SKIES[0] },
      lights: { value: NAMES.map(n => rgb(COLORS[n][0])) }, shades: { value: NAMES.map(n => rgb(COLORS[n][1])) }, res: { value: new THREE.Vector2() }, focus: { value: new THREE.Vector2() }, seed: { value: 0 }, unit: { value: 1 }, invert: { value: 0 }, fringe: { value: 0 }, burst: { value: 0 } };
    this.ink = quad(INK, this.uniforms); this.color = quad(PAINT, this.uniforms); this.smooth = quad(FINISH, { map: { value: this.painted.texture }, res: this.uniforms.res, unit: this.uniforms.unit, fringe: this.uniforms.fringe }); this.flat = new THREE.Camera();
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
    this.uniforms.look.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); this.flat.position.copy(camera.position);
    r.setRenderTarget(this.painted); r.render(light.ink.value ? this.ink : this.color, this.flat);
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
