// The ink universe. Same interface as world.mjs (the pixel version): reset, jump, stumble, resize, frame.
// frame also takes the coming notes and shows them as drops of ink on the veins.
// The scene is first drawn as data (red = tone, green = which surface), then a last pass turns it into
// brush strokes: dry-brush shading, a wobbling contour, a loose second line, and a thin red/cyan fringe.
import * as THREE from '../vendor/three.module.js';
THREE.ColorManagement.enabled = false;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), HOLE = 5.2, DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const NOISE = `
  float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }`;

// ---- materials ---------------------------------------------------------------------------
// albedo 0 = always black, 1 = white in the light. facets = 1 draws a line at every fold.
const solid = (albedo, code, facets = 0, hero = 0, red = 0) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { albedo: { value: albedo }, code: { value: code }, facets: { value: facets }, hero: { value: hero }, red: { value: red } },
  vertexShader: 'varying vec3 o, v; void main(){ o = position; vec4 p = vec4(position,1.);\n#ifdef USE_INSTANCING\n p = instanceMatrix*p;\n#endif\n p = modelViewMatrix*p; v = p.xyz; gl_Position = projectionMatrix*p; }',
  fragmentShader: `varying vec3 o, v; uniform float albedo, code, facets, hero, red;
    void main(){
      vec3 n = normalize(cross(dFdx(v), dFdy(v))), f = normalize(cross(dFdx(o), dFdy(o)));
      float light = smoothstep(-.3, .62, dot(n, normalize(vec3(-.45,.75,.5))));
      float fold = fract(dot(f, vec3(3.1,5.7,9.3))*.37)*.5;
      gl_FragColor = vec4(light*albedo, code + fold*facets, hero, 1. - red*.5); }` });
// A drop of ink. hollow > 0 leaves a round white heart of that radius, facing the camera from every side.
const dropInk = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { hollow: { value: 0 } },
  vertexShader: 'varying vec3 v, c; varying float k; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); v = p.xyz; c = modelViewMatrix[3].xyz; k = length(modelViewMatrix[0].xyz); gl_Position = projectionMatrix*p; }',
  fragmentShader: `varying vec3 v, c; varying float k; uniform float hollow;
    void main(){ float off = length(cross(normalize(v), c)) / k; gl_FragColor = vec4(off < hollow ? 1. : 0., .9, 1., 1.); }` });
// Black with a few white scratches where the brush ran dry, following the stroke.
const brush = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { seed: { value: 0 } },
  vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 p; uniform float seed; ${NOISE}
    void main(){ float dry = noise(vec2(p.x*7. + seed, p.y*15.))*.6 + noise(vec2(p.x*22., p.y*34. + seed))*.4;
      gl_FragColor = vec4(dry > .74 ? 1. : 0., .5, 0., 1.); }` });
const core = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { seed: brush.uniforms.seed },
  vertexShader: 'varying vec3 o, n, v; void main(){ o = position; n = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.); v = -normalize(p.xyz); gl_Position = projectionMatrix*p; }',
  fragmentShader: `varying vec3 o, n, v; uniform float seed; ${NOISE}
    void main(){ float rim = abs(dot(normalize(n), normalize(v)));
      float a = atan(o.y, o.x), s = noise(vec2(a*3. + o.z*.5 + seed, length(o.xy)*4.5));
      float dry = gl_FrontFacing ? smoothstep(.62,.3,rim)*smoothstep(.1,.24,rim)*s : 0.;
      gl_FragColor = vec4(dry > .6 ? 1. : 0., .45, 0., 1.); }` });
const starDots = {
  vertexShader: `uniform vec3 eye; uniform float box, unit; attribute float size; varying float k;
    void main(){ vec3 q = mod(position - eye + box*.5, box) - box*.5 + eye; k = size;
      gl_Position = projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize = clamp(size*unit*90./gl_Position.w, unit*1.2, unit*14.); }`,
  fragmentShader: 'varying float k; void main(){ vec2 p = gl_PointCoord - .5; float a = atan(p.y,p.x); if (length(p) > .36 + .1*sin(a*3.+k*40.)) discard; gl_FragColor = vec4(0.,0.,0.,1.); }' };
// Each star also pulls a tapered brush stroke behind it when flying fast.
const starStrokes = {
  vertexShader: `uniform vec3 eye, pull; uniform float box, unit; uniform vec2 res; attribute float tail, side;
    void main(){ vec3 q = mod(position - eye + box*.5, box) - box*.5 + eye;
      vec4 a = projectionMatrix*viewMatrix*vec4(q,1.), b = projectionMatrix*viewMatrix*vec4(q+pull,1.);
      vec2 d = normalize((b.xy/b.w - a.xy/a.w)*res + 1e-4);
      gl_Position = tail > .5 ? b : a;
      if (a.w < 1. || b.w < 1.) gl_Position = vec4(2.,2.,2.,1.);
      gl_Position.xy += vec2(-d.y,d.x)*side*unit*clamp(160./a.w, 1., 5.)/res*2.*gl_Position.w; }`,
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.,0.,0.,1.); }' };
const INK = `
  varying vec2 p; uniform sampler2D map; uniform vec2 res, focus; uniform float seed, unit, invert, fringe, burst; ${NOISE}
  vec4 at(vec2 q){ return texture2D(map, clamp(q/res, 0., 1.)); }
  float fold(vec2 q, float w){ float c = at(q).g;
    return step(.035, max(max(abs(c-at(q+vec2(w,0.)).g), abs(c-at(q-vec2(w,0.)).g)), max(abs(c-at(q+vec2(0.,w)).g), abs(c-at(q-vec2(0.,w)).g)))); }
  float paper(vec2 px){
    vec2 u = px/unit;
    vec2 wob = vec2(noise(u/30. + seed*3.1), noise(u/30. + seed*5.3 + 40.)) - .5;
    vec2 q = px + wob*unit*4.5;
    vec4 c = at(q);
    float a = .9 + c.g*5.; vec2 d = vec2(cos(a), sin(a)), s = q/unit;
    float streak = noise(vec2(dot(s,d)/46., dot(s,vec2(-d.y,d.x))/2.3) + seed)*.7 + noise(vec2(dot(s,d)/18., dot(s,vec2(-d.y,d.x))/1.1) + seed*2.)*.3;
    float on = step(streak*.72 + .14, c.r);
    on *= 1. - fold(q, unit*(.7 + 1.1*noise(u/22. + seed)));                    // contour, thick and thin
    vec2 q2 = px + (vec2(noise(u/55. + seed*7.7), noise(u/55. + seed*9.1 + 80.)) - .5)*unit*17.;
    on *= 1. - fold(q2, unit*.55)*step(.46, noise(u/16. + seed*4.));            // loose second line
    // Blank paper around the ship, so it stays readable in front of a black hole.
    if (c.b < .5) for (int i = 0; i < 8; i++) { float k = float(i)*.785; if (at(q + vec2(cos(k),sin(k))*unit*3.6).b > .5) on = 1.; }
    vec2 f = px - focus; float r = length(f)/res.y;
    float ray = noise(normalize(f)*17. + seed*11.)*.65 + noise(normalize(f)*46. + seed*5.)*.35;
    if (ray > 1.02 - burst*.62*smoothstep(.1, .75, r)) on = 0.;                 // strokes bursting out of a jump
    return on;
  }
  void main(){
    vec2 px = p*res, off = vec2(unit*fringe, 0.);
    float l = paper(px - off), r = paper(px + off);
    if (invert > .5) { l = 1.-l; r = 1.-r; }
    vec3 ink = vec3(.035,.035,.04), sheet = vec3(.94,.935,.915);
    if (at(px).a < .75) sheet = vec3(.86,.13,.09);                              // red cloth, used in the fight
    gl_FragColor = vec4(mix(ink, sheet, vec3(l, r, r)), 1.); }`;

// ---- shapes ------------------------------------------------------------------------------
// A tube along any curve, with its own thickness at every point: the basic brush stroke.
function stroke(curve, thickness, segments, sides = 6) {
  const pos = [], uv = [], index = [];
  let normal = null;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, c = curve(u), t = curve(Math.min(1, u + 0.004)).sub(curve(Math.max(0, u - 0.004))).normalize();
    normal ??= V().crossVectors(t, Math.abs(t.y) < 0.9 ? UP : V(1, 0, 0));
    normal.addScaledVector(t, -normal.dot(t)).normalize();
    const side = V().crossVectors(t, normal), r = thickness(u);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, q = c.clone().addScaledVector(normal, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
      pos.push(q.x, q.y, q.z); uv.push(u, j / sides);
      if (i < segments && j < sides) { const k = i * (sides + 1) + j, m = k + sides + 1; index.push(k, m, k + 1, k + 1, m, m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); return g;
}
// A black hole seen from any side: a scribbled ball in the middle of a whirl that opens like a funnel.
// Local +z is the direction of flight.
function holeShapes() {
  const shapes = [];
  for (let v = 0; v < 4; v++) {
    const whirl = [], loops = [], arms = 3 + v % 2;
    for (let k = 0; k < arms; k++) {
      const a0 = k / arms * 6.283 + Math.random() * 0.5, turns = 0.85 + Math.random() * 0.5, far = 2.5 + Math.random() * 1.1;
      whirl.push(stroke(u => {
        const r = HOLE * (0.85 + (far - 0.85) * Math.pow(u, 1.25)), a = a0 + u * turns * 6.283;
        return V(Math.cos(a) * r, Math.sin(a) * r, -(r / HOLE - 0.9) * HOLE * 0.55 + Math.sin(u * 9 + k) * 0.3);
      }, u => 0.03 + 1.05 * Math.pow(1 - u, 1.5) * (0.8 + 0.3 * Math.sin(u * 23 + k)), 70));
    }
    for (let k = 0; k < 5; k++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)), s = Math.random() * 6, big = 1.03 + Math.random() * 0.24;
      loops.push(stroke(u => { const a = u * 6.283; const r = HOLE * (big + 0.07 * Math.sin(a * 2 + s) + 0.04 * Math.sin(a * 3 + s * 2));
        return V(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(q); }, u => 0.05 + 0.09 * Math.abs(Math.sin(u * 6.283 + s)), 60, 4));
    }
    shapes.push({ whirl, loops });
  }
  return shapes;
}

// The two veins between holes: how far they hang down and to the side, thickness, waviness.
const VEINS = [[-13, 7, 1.5, 1.6], [-7, -12, 0.5, 2.6]];
// A drop on a vein: round in the middle, drawn out along it. Local z is the way of the vein.
const DROP = new THREE.LatheGeometry(Array.from({ length: 33 }, (_, i) => { const z = (i / 32 - 0.5) * 9; return new THREE.Vector2(Math.max(0.02, Math.sqrt(Math.max(0, 1 - (z / 1.6) ** 2)) * 1.45, 0.95 * Math.exp(-((z / 2.1) ** 2))), z); }), 20).rotateX(Math.PI / 2);

// ---- the ship: a long-nosed fighter with swept wings, twin engines and wingtip guns -------
function buildShip() {
  const ship = new THREE.Group(), hull = solid(1, 0.16, 1, 1), smoothHull = solid(1, 0.3, 0, 1), grey = solid(0.62, 0.24, 1, 1), dark = solid(0.12, 0.72, 0, 1);
  const fire = solid(0, 0.72);
  const glass = solid(0.45, 0.6, 0.35, 1);
  const add = (geometry, material, x = 0, y = 0, z = 0, edit) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); edit?.(m); ship.add(m); return m; };
  const tube = (front, back, length, sides) => new THREE.CylinderGeometry(back, front, length, sides).rotateX(Math.PI / 2);   // front is towards -z
  const plate = (points, thick) => { const s = new THREE.Shape(points.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2); };
  const mirror = f => { f(1); f(-1); };

  add(tube(0.13, 0.62, 3.3, 6), hull, 0, 0, -1.75, m => m.scale.y = 0.72);                 // nose
  add(tube(0.62, 0.5, 1.9, 6), hull, 0, 0, 0.85, m => m.scale.y = 0.8);                    // body
  add(tube(0.14, 0.05, 0.5, 6), dark, 0, 0, -3.5);                                         // nose tip
  add(new THREE.SphereGeometry(0.44, 8, 6), glass, 0, 0.36, -0.55, m => m.scale.set(0.78, 0.72, 1.75));
  add(new THREE.BoxGeometry(0.3, 0.2, 1.5), grey, 0, 0.5, 0.95);                           // spine
  add(new THREE.SphereGeometry(0.2, 10, 8), smoothHull, 0, 0.52, 0.42);                    // dome behind the pilot
  mirror(s => {
    const wing = [[0.42 * s, 0.1], [3.2 * s, -1.25], [3.2 * s, -1.85], [2.3 * s, -1.95], [0.42 * s, -1.75]];
    add(plate(wing, 0.13), hull, 0, 0.06, 0, m => m.rotation.z = -0.09 * s);
    add(plate([[1.5 * s, -0.55], [1.95 * s, -0.77], [1.95 * s, -1.9], [1.5 * s, -1.86]], 0.05), dark, 0, 0.1, 0, m => m.rotation.z = -0.09 * s);   // stripe
    add(plate([[2.25 * s, -0.95], [2.45 * s, -1.05], [2.45 * s, -1.9], [2.25 * s, -1.9]], 0.05), dark, 0, 0.1, 0, m => m.rotation.z = -0.09 * s);
    add(plate([[0.55 * s, -0.55], [1.2 * s, -0.85], [1.2 * s, -1.4], [0.55 * s, -1.4]], 0.22), grey, 0, 0.17, 0);
    add(tube(0.36, 0.43, 2.1, 12), smoothHull, 0.92 * s, 0.24, 1.25);                      // engine
    add(new THREE.TorusGeometry(0.37, 0.08, 6, 14), dark, 0.92 * s, 0.24, 0.2);
    add(new THREE.TorusGeometry(0.43, 0.05, 6, 14), dark, 0.92 * s, 0.24, 1.55);
    add(tube(0.4, 0.27, 0.42, 12), dark, 0.92 * s, 0.24, 2.5);
    add(tube(0.045, 0.075, 2.7, 6), dark, 3.24 * s, -0.22, 0.35);                          // gun
    add(tube(0.13, 0.13, 0.75, 8), grey, 3.24 * s, -0.22, 1.45);
    add(tube(0.09, 0.09, 0.22, 8), dark, 3.24 * s, -0.22, -0.95);
    const fin = add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.15, 0], [1.5, 0.95], [1.05, 0.95]].map(p => new THREE.Vector2(...p))), { depth: 0.07, bevelEnabled: false }).rotateY(-Math.PI / 2), hull, 0.95 * s, 0.6, 1.05);
    fin.rotation.z = -0.28 * s;
    for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.14, 0.1, 0.16), k % 2 ? dark : grey, 0.36 * s, 0.4, 0.35 + k * 0.32);
  });
  const flames = [];
  mirror(s => { for (let k = 0; k < 6; k++) {
    const f = add(new THREE.ConeGeometry(0.1, 1, 4).translate(0, 0.5, 0).rotateX(Math.PI / 2), fire, (0.92 + Math.cos(k) * 0.17) * s, 0.24 + Math.sin(k) * 0.17, 2.6);
    flames.push(f);
  } });
  return { ship, flames };
}

export class World {
  constructor(canvas, look) {
    this.look = look;           // { back, spacing, softness, diveEvery, swing, far, boil, fringe }
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(1, 0, 0);          // tone 1, surface 0 = empty paper
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.2, 900);
    this.target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.ink = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.target.texture }, res: { value: new THREE.Vector2() }, focus: { value: new THREE.Vector2() },
        seed: { value: 0 }, unit: { value: 1 }, invert: { value: 0 }, fringe: { value: 0 }, burst: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: INK, depthTest: false });
    this.screen = new THREE.Scene(); this.screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink));
    this.flat = new THREE.Camera();
    this.shapes = holeShapes(); this.ball = new THREE.SphereGeometry(HOLE, 40, 28);
    this.planetInk = solid(1, 0.85);
    Object.assign(this, buildShip()); this.ship.scale.setScalar(1.25); this.scene.add(this.ship);
    this.approach = new THREE.Mesh(stroke(u => V(Math.cos(u * 6.283), Math.sin(u * 6.283), 0), u => 0.018 + 0.026 * Math.abs(Math.sin(u * 3.14 + 0.6)), 80, 4), brush);
    this.scene.add(this.approach);
    this.drops = Array.from({ length: 24 }, () => { const d = new THREE.Mesh(DROP, dropInk()); d.visible = false; this.scene.add(d); return d; });
    this.makeStars();
    this.rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), solid(1, 0.2, 1), 46);
    this.rocks.frustumCulled = false; this.scene.add(this.rocks);
    this.rockAt = Array.from({ length: 46 }, () => ({ at: V(Math.random(), Math.random(), Math.random()).multiplyScalar(190), size: 0.3 + Math.random() ** 3 * 2.4,
      shape: V(0.6 + Math.random(), 0.5 + Math.random() * 0.6, 0.6 + Math.random()), axis: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), turn: Math.random() * 1.2 }));
    this.reset();
  }

  makeStars() {
    const pos = [], size = [], sp = [], tail = [], side = [];
    for (let i = 0; i < 700; i++) {
      const p = [0, 1, 2].map(() => Math.random() * 300);
      pos.push(...p); size.push(0.5 + Math.random() ** 5 * 5);
      if (i < 330) { sp.push(...p, ...p, ...p); tail.push(0, 0, 1); side.push(-0.5, 0.5, 0); }
    }
    this.starUniforms = { eye: { value: V() }, pull: { value: V() }, box: { value: 300 }, unit: { value: 1 }, res: { value: new THREE.Vector2(1, 1) } };
    const make = (Kind, shader, attributes) => {
      const g = new THREE.BufferGeometry();
      for (const [name, data, n] of attributes) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
      const m = new Kind(g, new THREE.ShaderMaterial({ ...shader, uniforms: this.starUniforms, side: THREE.DoubleSide }));
      m.frustumCulled = false; this.scene.add(m); return m;
    };
    make(THREE.Points, starDots, [['position', pos, 3], ['size', size, 1]]);
    this.strokes = make(THREE.Mesh, starStrokes, [['position', sp, 3], ['tail', tail, 1], ['side', side, 1]]);
  }

  reset() {
    for (const h of this.holes ?? []) if (!h.gone) this.drop(h);
    this.holes = []; this.heading = { yaw: 0, pitch: 0 };
    this.progress = 0.4; this.leg = null; this.gulp = 0; this.invert = 0; this.flip = false;
    this.bump = this.speed = this.burst = this.idle = this.idleTurn = 0;
    this.lookAt = null; this.shown = V(); this.view = null; this.pace = 0.4;
    this.dives = [0, 1]; this.arcs = [this.newArc()];
    for (let i = 0; i < 7; i++) this.addHole(1);
  }
  drop(h) {
    this.scene.remove(h.group); if (h.planet) { this.scene.remove(h.planet); h.planet.geometry.dispose(); }
    for (const v of h.veins) { this.scene.remove(v); v.geometry.dispose(); }
    h.gone = true;
  }

  // beats = the time to the next note: more time, a longer way and a bigger turn.
  addHole(beats) {
    const last = this.holes.at(-1), h = { beats, index: this.holes.length, veins: [] };
    const turn = Math.min(1, 0.45 + beats * 0.28);
    if (last) {
      this.heading.yaw += (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.75) * turn;
      this.heading.pitch = clamp(this.heading.pitch * 0.5 + (Math.random() - 0.5) * 1.4 * turn, -0.65, 0.65);
    }
    const { yaw, pitch } = this.heading;
    h.dir = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    h.length = this.look.spacing * Math.pow(last?.beats ?? 1, 0.7);
    h.at = last ? last.at.clone().addScaledVector(last.dir.clone().add(h.dir).normalize(), h.length) : V();
    h.sum = last ? last.sum + h.length : 0;
    h.stunt = beats >= 1.5 ? (Math.random() < 0.5 ? 'loop' : 'spiral') : Math.random() < 0.3 ? 'roll' : null;
    h.spin = Math.random() < 0.5 ? -1 : 1;

    const shape = this.shapes[Math.floor(Math.random() * this.shapes.length)];
    h.group = new THREE.Group(); h.whirl = new THREE.Group(); h.scribble = new THREE.Group();
    h.group.add(new THREE.Mesh(this.ball, core), h.whirl, h.scribble);
    for (const g of shape.whirl) h.whirl.add(new THREE.Mesh(g, brush));
    for (const g of shape.loops) h.scribble.add(new THREE.Mesh(g, brush));
    h.whirl.scale.x = h.spin;
    h.group.position.copy(h.at); h.group.lookAt(h.at.clone().add(h.dir));
    this.scene.add(h.group);
    this.holes.push(h);
    if (last) this.addVeins(last, h);
    if (last && Math.random() < 0.4) {
      const r = 6 + Math.random() * 13, side = V().crossVectors(h.dir, UP).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      h.planet = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), this.planetInk);
      h.planet.position.copy(h.at).addScaledVector(side, r + 45 + Math.random() * 40).addScaledVector(UP, (Math.random() - 0.5) * 70);
      h.planetSize = r; this.scene.add(h.planet);
    }
  }
  // A point on one of the two veins that leave hole i, u = 0..1 on the way to the next hole.
  vein(k, i, u) {
    const a = this.holes[i], [down, out, , wave] = VEINS[k], bow = Math.sin(u * Math.PI), side = V().crossVectors(a.dir, UP).normalize();
    return this.path(i + clamp(u, 0, 0.9999)).addScaledVector(UP, bow * down + Math.sin(u * 11 + i) * wave * bow * 0.5)
      .addScaledVector(side, bow * out * a.spin + Math.sin(u * 8 + i * 2) * wave * bow);
  }
  // How far before the middle of hole n vein k enters its ball.
  rim(k, n) {
    const h = this.holes[n]; h.rims ??= [];
    if (h.rims[k] === undefined) {
      let lo = 0.5, hi = 1;
      for (let j = 0; j < 14; j++) { const u = (lo + hi) / 2; if (this.vein(k, n - 1, u).distanceTo(h.at) > HOLE) lo = u; else hi = u; }
      h.rims[k] = (1 - hi) * h.length;
    }
    return h.rims[k];
  }
  // The hole that the next jump goes through.
  get goal() { return this.leg ? Math.floor(this.leg.to) + 1 : Math.floor(this.progress) + 1; }
  // The rhythm: every coming hit is a drop of ink running along a vein, swallowed by a hole exactly on its moment.
  // notes: [{ t, vein, group }], vein 0 = the thick one, 1 = the thin one. A group is hits that follow each other fast: they
  // all run into the same hole, and only the last one opens it. The next group already waits on the next vein.
  flowDrops(now, beat, notes) {
    const groups = [...new Set(notes.map(n => n.group))];
    this.drops.forEach((d, n) => {
      const note = this.look.line ? null : notes[n], hole = note ? this.goal + groups.indexOf(note.group) : 0;
      d.visible = false;
      if (!note || hole >= this.holes.length) return;
      const wait = (note.t - now) / beat, long = this.holes[hole].length, way = long - this.rim(note.vein, hole) - wait * this.look.flow;
      if (wait < -0.3 || way < HOLE) return;
      d.visible = true;
      const u = way / long;
      d.position.copy(this.vein(note.vein, hole - 1, u)); d.lookAt(this.vein(note.vein, hole - 1, u + 0.02));
      d.material.uniforms.hollow.value = note.vein ? 0.92 : 0;       // the steady right hand: smaller and hollow
      d.scale.setScalar((note.vein ? 0.74 : 1) * this.look.drop * step(HOLE, HOLE * 2, way));
    });
  }
  // Ink veins from hole to hole: thick where they leave the ball, a hair in the middle.
  addVeins(a, b) {
    for (const [k, [, , thick]] of VEINS.entries()) {
      const m = new THREE.Mesh(stroke(u => this.vein(k, a.index, u), u => 0.09 + thick * Math.pow(Math.abs(2 * u - 1), 3.2), 60), brush);
      this.scene.add(m); b.veins.push(m);
    }
  }

  // Position on the plain path. Whole numbers are holes: 3.5 is halfway between holes 3 and 4.
  path(p) {
    const i = Math.max(0, Math.min(this.holes.length - 2, Math.floor(p))), u = p - i;
    const a = this.holes[i], b = this.holes[i + 1], k = b.length * 0.42;
    if (u < 0) return a.at.clone().addScaledVector(a.dir, u * b.length);
    const v = 1 - u;
    return a.at.clone().multiplyScalar(v * v * v)
      .addScaledVector(a.at.clone().addScaledVector(a.dir, k), 3 * v * v * u)
      .addScaledVector(b.at.clone().addScaledVector(b.dir, -k), 3 * v * u * u)
      .addScaledVector(b.at, u * u * u);
  }
  behind(p, distance) {
    let i = Math.max(0, Math.floor(p)), at = this.holes[i].sum + (p - i) * this.holes[i + 1].length - distance;
    while (i > 0 && this.holes[i].sum > at) i--;
    return i + (at - this.holes[i].sum) / this.holes[i + 1].length;
  }
  trick(p) {
    const i = Math.max(0, Math.floor(p)), u = p - i, h = this.holes[i], out = V(), w = step(0.14, 0.82, u);
    let roll = 0;
    if (h.stunt === 'roll') roll = w * Math.PI * 2 * h.spin;
    if (h.stunt === 'loop') out.addScaledVector(UP, (1 - Math.cos(w * Math.PI * 2)) * 4).addScaledVector(h.dir, Math.sin(w * Math.PI * 2) * 4.5);
    if (h.stunt === 'spiral') {
      const side = V().crossVectors(h.dir, UP).normalize(), a = w * Math.PI * 4 * h.spin, r = Math.sin(w * Math.PI) * 4.5;
      out.addScaledVector(side, Math.sin(a) * r).addScaledVector(UP, Math.cos(a) * r); roll = a;
    }
    return { out, roll };
  }

  // ---- the camera's journey --------------------------------------------------------------
  // Every few holes is a dive: the camera is right behind the ship and goes through the hole.
  // Between dives it swings around the ship, so holes are seen from the side, above and ahead.
  newArc() {
    const last = this.arcs?.at(-1);
    return { side: -(last?.side ?? 1), turn: 0.75 + Math.random() * 0.5, lift: (Math.random() < 0.3 ? -14 : 14 + Math.random() * 32) * DEG, roll: (Math.random() - 0.5) * 0.35 };
  }
  shot(p) {
    while (this.dives.at(-1) <= p) { this.dives.push(this.dives.at(-1) + this.look.diveEvery); this.arcs.push(this.newArc()); }
    const k = this.dives.findLastIndex(d => d <= p), from = this.dives[k], to = this.dives[k + 1], n = p - from, left = to - p;
    const w = to - from < 2 ? 0 : step(0.4, 1.9, n) * step(0.3, 1.8, left);
    // With drops the flight always goes the same way across the picture, seen from the side and a little above.
    if (!this.look.line) { const a = this.arcs[k]; return { w: to - from < 2 ? 0 : step(0.2, 1, n) * step(0.1, 0.9, left), side: 1, turn: 0.62 + a.turn * 0.2, lift: Math.abs(a.lift) * 0.6, roll: a.roll * 0.4 }; }
    return { w, ...this.arcs[k] };
  }

  // ---- called by the game ----------------------------------------------------------------
  jump(now, until, gaps, flip) {
    const hole = Math.floor(this.progress) + 1;
    while (this.holes.length < hole + 7) this.addHole(gaps[this.holes.length - hole] ?? 1);
    const h = this.holes[hole];
    if (gaps[0] >= 1.5 && !['loop', 'spiral'].includes(h.stunt)) h.stunt = Math.random() < 0.5 ? 'loop' : 'spiral';
    if (gaps[0] < 1.5 && ['loop', 'spiral'].includes(h.stunt)) h.stunt = null;
    this.leg = { from: this.progress, to: hole + 0.86, t0: now, t1: Math.max(now + 150, until) };
    this.burst = 1; this.burstAt = h.at;
    if (flip) this.flip = true;            // happens in the next dive, where the screen is all black
  }
  // A hit inside a fast group: the hole swallows the drop and swells, the ship stays on its way.
  swallow() { this.gulp = 1; this.burst = 0.3; this.burstAt = this.holes[this.goal].at; }
  stumble() { this.bump = 1; }

  resize(w, h) {
    const k = Math.min(devicePixelRatio, 1100 / h); this.px = 1 / k;
    this.w = Math.round(w * k); this.h = Math.round(h * k);
    this.renderer.setSize(this.w, this.h, false); this.target.setSize(this.w, this.h);
    this.unit = this.h / 760;
    this.ink.uniforms.res.value.set(this.w, this.h); this.ink.uniforms.unit.value = this.unit;
    this.starUniforms.unit.value = this.unit; this.starUniforms.res.value.set(this.w, this.h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  frame(now, dt, nextNote, beat, calm, notes = []) {
    let waiting = 0;
    if (this.leg) {
      const u = (now - this.leg.t0) / (this.leg.t1 - this.leg.t0);
      this.progress = this.leg.from + (this.leg.to - this.leg.from) * (1 - Math.pow(1 - clamp(u), 1.8));
      waiting = now - this.leg.t1 - 350;
    } else waiting = 1;
    const p = this.progress, i = Math.floor(p), ahead = this.holes[i + 1];
    const { out, roll } = calm ? { out: V(), roll: 0 } : this.trick(p);
    const plain = this.path(p), at = plain.clone().add(out);
    at.y += Math.sin(now / 420) * 0.18;
    this.speed += (Math.min(130, at.distanceTo(this.shown) / Math.max(dt, 1) * 1000) - this.speed) * Math.min(1, dt / 90);

    // Ship: nose along the way it moves, leaning into turns.
    const soon = Math.min(i + 0.999, p + 0.03), dir = this.path(soon).add(calm ? V() : this.trick(soon).out).sub(plain).sub(out);
    if (dir.length() < 0.01) dir.copy(ahead.dir);
    this.ship.position.copy(at);
    const before = this.ship.quaternion.clone();
    this.ship.lookAt(at.clone().add(dir)); this.ship.rotateY(Math.PI);        // the nose is at -z
    this.ship.rotateZ(roll + V().crossVectors(dir.clone().normalize(), ahead.dir).y * 1.1);
    before.slerp(this.ship.quaternion, Math.min(1, dt / 45)); this.ship.quaternion.copy(before);
    this.bump *= Math.exp(-dt / 160);
    if (this.bump > 0.02) this.ship.rotateZ(Math.sin(now / 18) * this.bump * 0.6);

    // Drawn again a few times a second, like animation on paper.
    const drawing = Math.floor(now / 1000 * this.look.boil);
    if (drawing !== this.drawing) {
      this.drawing = drawing; this.ink.uniforms.seed.value = drawing * 0.618 % 7; brush.uniforms.seed.value = drawing * 0.37 % 5;
      for (const f of this.flames) f.scale.set(0.6 + Math.random(), 0.6 + Math.random(), 0.3 + this.speed / 26 * (0.3 + Math.random()));
      for (const h of this.holes) if (!h.gone) h.scribble.rotation.set(Math.random() * 0.5, Math.random() * 0.5, now / 900 * h.spin);
    }

    // Camera. pace follows progress softly, so every hit pushes the universe around a little.
    this.pace += (p - this.pace) * (1 - Math.exp(-dt / 110));
    const shot = this.shot(calm ? this.dives[0] : this.pace);
    this.idle += ((waiting > 0 ? 1 : 0) - this.idle) * (1 - Math.exp(-dt / (waiting > 0 ? 1500 : 260)));
    this.idleTurn = waiting > 0 && this.look.line ? this.idleTurn + dt / 1000 * 16 * DEG : this.idleTurn * Math.exp(-dt / 260);
    const w = calm ? 0 : Math.max(shot.w, this.idle * 0.7);
    const around = (shot.w * shot.turn * this.look.swing * DEG + this.idleTurn * this.idle) * shot.side;
    const heading = this.path(Math.min(i + 0.999, p + 0.05)).sub(this.path(p - 0.05)).normalize();
    this.view = this.view ? this.view.lerp(heading, 1 - Math.exp(-dt / 160)).normalize() : heading.clone();
    const lift = 11 * DEG + w * shot.lift, tall = this.look.line ? 0 : clamp(1.4 - this.camera.aspect),    // drops: on a tall screen further away, and always looking more at the hole
      far = this.look.back + (this.look.far * (1 + tall * 0.45) - this.look.back) * w;
    const level = V(this.view.x, 0, this.view.z).normalize().applyAxisAngle(UP, around);
    const orbit = plain.clone().addScaledVector(level, -Math.cos(lift) * far).addScaledVector(UP, Math.sin(lift) * far);
    const cp = this.behind(p, this.look.back), chase = this.path(cp).addScaledVector(UP, 2.6);
    const eye = chase.lerp(orbit, step(0, 0.3, w));
    this.camera.position.copy(eye);
    const want = plain.clone().lerp(ahead.at, 0.35 + w * (this.look.line ? 0.1 : 0.2 + tall * 0.1)).addScaledVector(out, 0.35);
    this.lookAt = this.lookAt ? this.lookAt.lerp(want, 1 - Math.exp(-dt / this.look.softness)) : want;
    this.camera.up.copy(UP); this.camera.lookAt(this.lookAt); this.camera.rotateZ(shot.roll * w);
    this.camera.fov = 56 + (calm ? 0 : Math.min(22, this.speed * 0.17) * (1 - w * 0.6)); this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    // The universe flips while the camera is inside the ball of a hole.
    if (this.flip && this.holes.some(h => !h.gone && h.at.distanceTo(eye) < HOLE * 0.8)) { this.invert = 1 - this.invert; this.flip = false; }

    this.starUniforms.eye.value.copy(eye);
    this.starUniforms.pull.value.copy(plain).sub(this.path(p - 0.02)).normalize().multiplyScalar(this.speed * 0.13);
    this.strokes.visible = this.speed > 12;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V();
    this.rockAt.forEach((r, n) => {
      const at = V(...['x', 'y', 'z'].map(a => ((r.at[a] - eye[a] + 95) % 190 + 190) % 190 - 95 + eye[a]));
      s.copy(r.shape).multiplyScalar(at.distanceTo(eye) < 9 || at.distanceTo(plain) < 7 ? 0 : r.size);
      this.rocks.setMatrixAt(n, m.compose(at, q.setFromAxisAngle(r.axis, now / 1000 * r.turn), s));
    });
    this.rocks.instanceMatrix.needsUpdate = true;

    this.flowDrops(now, beat, notes);
    // A ring closes on the hole and touches its edge exactly on the note, from every angle.
    const wait = nextNote === null ? 0 : Math.max(0, nextNote - now) / beat;
    this.approach.visible = nextNote !== null && wait < 1.2;
    this.approach.position.copy(ahead.at); this.approach.quaternion.copy(this.camera.quaternion);
    this.approach.scale.setScalar(HOLE * (1.15 + wait * 1.7));
    const passed = Math.min(cp, i);
    this.holes.forEach((h, n) => {
      if (h.gone) return;
      if (n < passed - 3) return this.drop(h);
      h.whirl.rotation.z = now / 1000 * 1.5 * h.spin + (h.index === i + 1 ? 0 : 0);
      // Never let a hole we are not flying through black out the picture.
      const near = h.at.distanceTo(eye), through = Math.abs(cp - n) < 0.7 && w < 0.12;
      h.group.scale.setScalar((through ? 1 : clamp((near - 7) / 9, 0.01, 1)) * (n === this.goal ? 1 + this.gulp * 0.3 : 1));
      if (h.planet) h.planet.visible = h.planet.position.distanceTo(eye) > h.planetSize + 16;
    });
    this.shown.copy(at);

    this.burst *= Math.exp(-dt / 95); this.gulp *= Math.exp(-dt / 130);
    const U = this.ink.uniforms, focus = (this.burstAt ?? ahead.at).clone().project(this.camera);
    if (focus.z < 1) U.focus.value.set((clamp(focus.x, -1.2, 1.2) * 0.5 + 0.5) * this.w, (clamp(focus.y, -1.2, 1.2) * 0.5 + 0.5) * this.h);
    U.burst.value = calm ? 0 : this.burst; U.invert.value = this.invert;
    U.fringe.value = this.look.fringe * (1 + (calm ? 0 : this.burst * 4));
    this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null); this.renderer.render(this.screen, this.flat);
  }
}

// Shared with the fight game.
export { solid, brush, stroke, INK };
