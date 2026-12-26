import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* Сцена «Терраса 1200»: всё состояние зависит только от p (0…1), то есть от прокрутки */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash(X, Y), hash(X + 1, Y), u), mix(hash(X, Y + 1), hash(X + 1, Y + 1), u), v); };
const fbm = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= .5; } return s; };
const ridge = (x, y, o = 6) => { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * w; w = clamp(n * 1.6); s += a * n; x = x * 2.07 + 5; y = y * 2.07 + 9; a *= .5; } return s; };
/* склон: от равнины с городом до предгорий; под домами выровнен */
const H = (x, z) => { const u = clamp((170 - z) / 290), b0 = -70 + 145 * u * u * (3 - 2 * u), base = b0 > 27 ? 27 + (b0 - 27) * .3 : b0, away = ss(26, 70, Math.abs(x)) * .8 + ss(-45, -95, z) + ss(35, 80, z) * .5; return base + (fbm(x * .022 + 4, z * .022, 5) - .48) * 26 * away * ss(180, 120, z) + (fbm(x * .16, z * .16, 3) - .45) * 1.1; };

export function create(canvas, { small = false } = {}) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.localClippingEnabled = true;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, .5, 2400); S.fog = new T.FogExp2(0xffffff, .0018);
  const C = h => new T.Color(h), rnd = rng(77);

  /* небо */
  const sky = new T.Mesh(new T.SphereGeometry(1900, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: C(0) }, b: { value: C(0) }, g: { value: C(0) }, s: { value: new T.Vector3(0, 1, 0) }, n: { value: 0 } },
    vertexShader: "varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform vec3 a,b,g,s;uniform float n;varying vec3 v;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){vec3 d=normalize(v);float t=pow(clamp(d.y*1.7+.06,0.,1.),.62);vec3 c=mix(b,a,t);float k=max(dot(d,s),0.);c+=g*(pow(k,7.)*.5+pow(k,60.)*.7)*(1.-t*.4);
    vec3 q=floor(d*230.);float st=step(.9975,h(q))*smoothstep(.08,.35,d.y);c+=st*n*vec3(.75,.8,.9)*(.3+.7*h(q+3.));gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })); S.add(sky);

  /* отражения для стекла: маленькая сцена неба */
  { const e = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: "varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 v;void main(){float y=v.y;vec3 c=y>0.?mix(vec3(1.,.86,.72),vec3(.35,.52,.75),pow(y,.5)):vec3(.2,.19,.16);gl_FragColor=vec4(c,1.);}" })); e.add(m); const p = new T.PMREMGenerator(R); S.environment = p.fromScene(e, .02).texture; p.dispose(); }

  const sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1536 : 2048); Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 62, bottom: -52, near: 10, far: 420 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12; S.add(sun, sun.target); sun.target.position.set(0, 18, -4);
  const hemi = new T.HemisphereLight(0xffffff, 0x6b5a45, 1); S.add(hemi);

  /* земля и горы */
  const grain = (() => { const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"), d = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = 176 + rnd() * 79; d.data.set([v, v, v * .97, 255], i * 4); } x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(70, 52); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const HP = [[0, 0], [-50, -4], [50, -6], [100, -10]], floor0 = H(0, 13) + .6;
  const GH = (x, z) => { let y = H(x, z); for (const [hx, hz] of HP) { const lx = x - hx, lz = z - hz; if (Math.abs(lx) < 17.6 && lz < 19 && lz > -17) { const i = Math.max(0, Math.ceil((13 - 11 - lz - .2) / 5)); y = Math.min(y, H(hx, 13 + hz) - H(0, 13) + floor0 + i * 3.4 - 1.1); } } return y; };
  const ground = (w, d, nx, nz, cx, cz, fh, fc, warp) => { const g = new T.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { if (warp) { const x = p.getX(i) / (w / 2); p.setX(i, Math.sign(x) * (Math.abs(x) * .55 + Math.abs(x) ** 3 * .45) * w / 2); } p.setY(i, fh(p.getX(i), p.getZ(i))); } g.computeVertexNormals(); const n = g.attributes.normal, k = new T.Color(); let nat = null; if (warp) { nat = g.clone(); const q = nat.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, H(q.getX(i), q.getZ(i))); nat.computeVertexNormals(); const dp = q.array.map((v, i) => v - p.array[i]), dn = nat.attributes.normal.array.map((v, i) => v - n.array[i]); g.morphAttributes.position = [new T.BufferAttribute(dp, 3)]; g.morphAttributes.normal = [new T.BufferAttribute(dn, 3)]; g.morphTargetsRelative = true; } for (let i = 0; i < p.count; i++) { fc(k, p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); k.toArray(c, i * 3); } g.setAttribute("color", new T.BufferAttribute(c, 3)); const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .25, map: grain, flatShading: !warp })); m.receiveShadow = true; S.add(m); return m; };
  const g1 = C(0x6f7448), g2 = C(0x9c8a5a), g3 = C(0x55603c), rock = C(0x7d766c), rock2 = C(0x5c5a5a), snow = C(0xf3f5f8), tmp = new T.Color();
  const land = ground(520, 380, small ? 230 : 340, small ? 170 : 250, 0, 30, GH, (k, x, y, z, n) => { k.copy(g1).lerp(g2, clamp(fbm(x * .05, z * .05) * 1.9 - .5)).lerp(g3, clamp(fbm(x * .02 + 9, z * .03) * 2.4 - 1)); k.lerp(rock, ss(.8, .6, n) * .8); k.multiplyScalar(.95 + hash(x, z) * .3); }, 1);
  const MH = (x, z) => { const t = ss(-70, -560, z); return H(x, Math.max(z, -119)) - 14 + t * (6 + ridge(x * .0042 + 2.3, z * .0042 + 1.1) * 330) + ridge(x * .017, z * .017, 4) * 34 * ss(-120, -300, z); };
  ground(2200, 900, small ? 230 : 330, small ? 110 : 160, 0, -530, MH, (k, x, y, z, n) => { k.copy(g3).lerp(rock2, ss(52, 100, y + fbm(x * .03, z * .03) * 50)); k.lerp(tmp.copy(rock), clamp(fbm(x * .06, z * .06) - .2) * .6); k.lerp(snow, ss(105, 150, y + (fbm(x * .04, z * .04) - .5) * 90) * ss(.34, .62, n)); });
  const plain = new T.Mesh(new T.PlaneGeometry(4200, 2200), new T.MeshStandardMaterial({ color: 0x6d6c66, roughness: 1, envMapIntensity: .2 })); plain.rotation.x = -Math.PI / 2; plain.position.set(0, -72.5, 1200); S.add(plain);

  /* дом */
  const N = 5, W = 34, D = 11, F = 3.4, ST = 5, Z0 = 13, Y0 = H(0, Z0) + .6, OX = [0, 2.4, -1.4, 2.8, -.6];
  const cs = new T.Plane(new T.Vector3(0, -1, 0), 0), cg = new T.Plane(new T.Vector3(0, -1, 0), 0), cl = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const M = (o, pl) => new T.MeshStandardMaterial({ clippingPlanes: [pl], clipShadows: true, side: T.DoubleSide, ...o });
  const mat = { stone: M({ color: 0xd6ccbb, roughness: .85, envMapIntensity: .5 }, cs), base: M({ color: 0x8f8472, roughness: .95, envMapIntensity: .3 }, cs), wood: M({ color: 0x9a6236, roughness: .6, envMapIntensity: .5 }, cs), room: M({ color: 0xcdbb9f, roughness: .9, emissive: 0xffa04a, emissiveIntensity: 0, envMapIntensity: .35 }, cs), floor: M({ color: 0x8a5a34, roughness: .55, emissive: 0xc96a28, emissiveIntensity: 0, envMapIntensity: .4 }, cs), dark: M({ color: 0x23211f, roughness: .45, metalness: .4 }, cg), glass: M({ color: 0x9fb4bd, roughness: .04, metalness: .15, transparent: true, opacity: .3, depthWrite: false, envMapIntensity: 1.5 }, cg), curtain: M({ color: 0xefe6d6, roughness: 1, emissive: 0xffb060, emissiveIntensity: 0 }, cg), strip: M({ color: 0xffe2b0, emissive: 0xffb765, emissiveIntensity: 0 }, cg), soft: M({ color: 0xd9d2c4, roughness: 1 }, cg) };
  const parts = {}; const box = (m, w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); (parts[m] ||= []).push(g); };
  const green = [];
  for (let i = 0; i <= N; i++) { const y = Y0 + i * F, z = Z0 - i * ST, ox = OX[Math.min(i, N - 1)], px = OX[Math.max(i - 1, 0)];
    const x = i === N ? ox : ox, front = i === N ? z + 6.6 : z + ST + .5; // плита = пол этажа, терраса и крыша нижнего
    box("stone", W + 1.6, .42, front - (z - D), i ? (x + px) / 2 : x, y - .21, (front + z - D) / 2); if (i) box("wood", W - .6, .05, 2.2, px, y - .46, front - 1.6);
    if (i === N) { box("stone", W * .5, 1.1, 5, ox - 3, y + .5, z - 4); break; }
    if (!i) { box("base", W + 1, 7, D + ST - .4, x, y - 3.9, (front + z - D) / 2 - .2); }
    
    for (let k = 0; k <= 4; k++) { const X = x - W / 2 + k * W / 4; box("stone", .38, F - .42, D + (k % 4 ? 1.5 : 2.6), X, y + (F - .42) / 2, z - D / 2 + (k % 4 ? .75 : 1.3)); if (k && k < 4) box("stone", .22, 1.9, ST - .6, X, y + .95, z + ST / 2); }
    for (let k = 0; k < 4; k++) { const X = x - W / 2 + (k + .5) * W / 4, w = W / 4 - .4, rm = (i * 7 + k * 3) % 9 === 4 ? "stone" : "room", fl = rm === "room" ? "floor" : "wood"; box(rm, w, F - .45, .2, X, y + F / 2 - .2, z - 7.4); box(fl, w, .05, 7.3, X, y + .03, z - 3.75); box(rm, w, .05, 7.3, X, y + F - .47, z - 3.75); for (const s of [-1, 1]) box(rm, .05, F - .45, 7.2, X + s * (w / 2 - .02), y + F / 2 - .2, z - 3.75);
      box("glass", w, F - .5, .05, X, y + F / 2 - .2, z); box("strip", w - .3, .05, .1, X, y + F - .52, z + .5);
      for (let q = 0; q <= 4; q++) box("dark", .07, F - .45, .1, X - w / 2 + q * w / 4, y + F / 2 - .2, z); box("dark", w, .09, .1, X, y + F - .5, z); box("dark", w, .09, .1, X, y + .06, z);
      if (rnd() > .25) box("curtain", w * (.12 + rnd() * .2), F - .6, .08, X + (rnd() > .5 ? 1 : -1) * w * .36, y + F / 2 - .2, z - .35);
      box("wood", 2.4, .7, .9, X + rnd() * 2 - 1, y + .4, z - 4.6 - rnd()); box("strip", .5, .22, .5, X + rnd() * 2 - 1, y + F - 1.1, z - 3.4);
      box("glass", w, .95, .04, X, y + .5, z + ST + .3); box("dark", w, .05, .07, X, y + 1, z + ST + .3);
      box("base", w * .62, .55, .7, X - w * .16, y + .28, z + ST - .25); for (let q = 0; q < 7; q++) green.push([X - w * .16 + (q / 6 - .5) * w * .56, y + .72, z + ST - .25 + (rnd() - .5) * .3, .34 + rnd() * .3]);
      if ((k + i) % 2) { box("wood", 1.9, .08, .9, X + 1.6, y + .74, z + 2.4); box("dark", .08, .7, .08, X + 1.6, y + .36, z + 2.4); for (const s of [-1, 1]) { box("soft", .5, .44, .5, X + 1.6 + s * .55, y + .23, z + 3.2); box("soft", .5, .44, .5, X + 1.6 + s * .55, y + .23, z + 1.6); } } else { for (const s of [0, 1]) { box("soft", .75, .32, 1.9, X + .5 + s * 1.2, y + .3, z + 2.6); } for (let q = 0; q < 6; q++) green.push([X - w * .34 + (rnd() - .5) * .9, y + 1.7 + rnd() * .9, z + 1.6 + (rnd() - .5) * .9, .38 + rnd() * .22, 0]); box("dark", .1, 1.7, .1, X - w * .34, y + .9, z + 1.6); box("base", .8, .6, .8, X - w * .34, y + .3, z + 1.6); }
    } }
  const geo = {}; for (const k in parts) geo[k] = mergeGeometries(parts[k]);
  const edges = mergeGeometries([...parts.stone, ...(parts.base || [])].map(g => { const e = new T.EdgesGeometry(g); return e; })), lineM = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, clippingPlanes: [cl], fog: false, depthTest: false });
  const farM = lineM.clone(); farM.clippingPlanes = [cl]; farM.depthTest = true; const fine = mergeGeometries(parts.dark.map(g => new T.EdgesGeometry(g))), fineM = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22, clippingPlanes: [cl], fog: false });
  const houses = HP.map(([x, z]) => [x, z, 0]).map(([x, z, r], i) => { const g = new T.Group(); g.position.set(x, H(x, Z0 + z) - H(0, Z0), z); g.rotation.y = r; for (const k in geo) { if (i && k === "soft") continue; const m = new T.Mesh(geo[k], mat[k]); m.castShadow = k !== "glass" && k !== "strip"; m.receiveShadow = k !== "glass"; if (k === "glass") m.renderOrder = 3; g.add(m); } if (!i) { g.add(new T.LineSegments(edges, lineM), new T.LineSegments(fine, fineM)); } else { g.add(new T.LineSegments(edges, farM)); } S.add(g); return g; });

  /* зелень на террасах */
  const O = new T.Object3D(), leafM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: .3 }), leafG = new T.IcosahedronGeometry(1, 2); { const p = leafG.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + hash(p.getX(i) * 9.1, p.getY(i) * 7.7 + p.getZ(i)) * .4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } leafG.computeVertexNormals(); }
  const leaves = new T.InstancedMesh(leafG, leafM, green.length * houses.length); leaves.castShadow = leaves.receiveShadow = true; const LP = []; houses.forEach(h => { h.updateMatrixWorld(); green.forEach(g => LP.push([new T.Vector3(g[0], g[1], g[2]).applyMatrix4(h.matrixWorld), g[3], g[4]])); }); LP.forEach((_, i) => leaves.setColorAt(i, tmp.setHSL(.22 + rnd() * .08, .26 + rnd() * .14, .15 + rnd() * .11))); S.add(leaves);
  let lastG = -1; const grow = g => { if (Math.abs(g - lastG) < .002) return; lastG = g; LP.forEach((l, i) => { const k = ss(0, .45, g - (i % 37) / 37 * .55) || .0001; O.position.copy(l[0]); O.position.y -= (1 - k) * .5; O.rotation.set(0, i, 0); O.scale.set(l[1] * k, l[1] * k * (l[2] ? 1.5 : 1), l[1] * k); O.updateMatrix(); leaves.setMatrixAt(i, O.matrix); }); leaves.instanceMatrix.needsUpdate = true; };

  /* тянь-шаньские ели: узкие, группами */
  const cone = Array.from({ length: 9 }, (_, i) => { const t = i / 9, r = .17 * (1 - t) ** .85 + .012, c = new T.ConeGeometry(r, .2 * (1 - t * .45), 10, 1, true), q = c.attributes.position; for (let k = 0; k < q.count; k++) if (q.getY(k) < 0) { const m = k % 2 ? 1.12 : .72; q.setXYZ(k, q.getX(k) * m, q.getY(k) - (k % 2 ? .012 : 0), q.getZ(k) * m); } c.rotateY(i * 1.1); c.translate(0, t * .9 + .13, 0); c.computeVertexNormals(); return c; }), treeG = mergeGeometries(cone), spots = [];
  const near = (x, z) => houses.some(h => Math.abs(x - h.position.x) < 25 && z - h.position.z < 32 && z - h.position.z > -24); let guard = 0; const want = small ? 900 : 1700;
  while (spots.length < want && guard++ < 40000) { const x = (rnd() - .5) * 420, z = -165 + rnd() * 250; if (near(x, z) || (z > 22 && Math.abs(x) < 95) || (z < -14 && z > -58 && x > 2 && x < 44) || fbm(x * .024 + 3, z * .03 + 8) < .53 - ss(-20, -110, z) * .1 + ss(20, 80, z) * .1) continue; spots.push([x, z]); }
  const trees = new T.InstancedMesh(treeG, new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide, envMapIntensity: .2 }), spots.length); trees.castShadow = trees.receiveShadow = true; spots.forEach(([x, z], i) => { const h = 6 + rnd() * 9; O.position.set(x, (z < -119 ? Math.max(MH(x, z), H(x, -119) - 10) : H(x, z)) - .5, z); O.rotation.set(0, rnd() * 6, (rnd() - .5) * .04); O.scale.set(h * (.85 + rnd() * .4), h, h * (.85 + rnd() * .4)); O.updateMatrix(); trees.setMatrixAt(i, O.matrix); trees.setColorAt(i, tmp.setHSL(.3 + rnd() * .06, .2, .07 + rnd() * .06)); }); S.add(trees);

  /* город внизу и его огни */
  const cityM = new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: .3 }), nb = small ? 2400 : 4600, city = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), cityM, nb), lp = [], lc = []; for (let i = 0; i < nb; i++) { const x = Math.round((rnd() - .5) * 210) * 15 + (rnd() - .5) * 7, zz = 300 + Math.round(rnd() ** 1.3 * 74) * 15 + (rnd() - .5) * 7, h = rnd() > .94 ? 14 + rnd() * 24 : 3 + rnd() * 8, w = 5 + rnd() * 5, d = 5 + rnd() * 5; O.position.set(x, -72.5, zz); O.rotation.set(0, 0, 0); O.scale.set(w, h, d); O.updateMatrix(); city.setMatrixAt(i, O.matrix); city.setColorAt(i, tmp.setHSL(.09, .06, .42 + rnd() * .22)); const q = h > 20 ? 14 : 4; for (let k = 0; k < q; k++) { lp.push(x + (rnd() - .5) * w * 1.1, -70 + rnd() * h, zz - d * .56); tmp.setHSL(.07 + rnd() * .06, .9, .5 + rnd() * .22); lc.push(tmp.r, tmp.g, tmp.b); } } S.add(city);
  for (let x = -105; x <= 105; x += 5) for (let z = 0; z < 1150; z += 9) { lp.push(x * 15 + 7.5, -68, 290 + z); lc.push(.9, .42, .13); } for (let r = 0; r < 24; r++) for (let x = -1580; x < 1580; x += 11) { lp.push(x, -68, 307 + r * 45); lc.push(1, .52, .18); }
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#fff"); g.addColorStop(.35, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })();
  const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(lp, 3)); lg.setAttribute("color", new T.Float32BufferAttribute(lc, 3)); const lights = new T.Points(lg, new T.PointsMaterial({ size: 6.4, map: dot, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false })); lights.material.color.setScalar(1.9); S.add(lights);

  /* смог: слои с мягким краем между городом и склоном */
  const smT = (() => { const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"), d = x.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, e = ss(1, .45, Math.hypot(u, v)), a = clamp(fbm(i * .025, j * .04, 5) * 2.1 - .5) * e, q = (j * n + i) * 4; d.data[q] = d.data[q + 1] = d.data[q + 2] = 255; d.data[q + 3] = a * 255; } x.putImageData(d, 0, 0); return new T.CanvasTexture(c); })();
  const smogM = new T.MeshBasicMaterial({ map: smT, transparent: true, depthWrite: false, opacity: .5, fog: false, side: T.DoubleSide }); const smog = []; for (let i = 0; i < 6; i++) { const m = new T.Mesh(new T.PlaneGeometry(1900, 700), smogM); m.rotation.x = -Math.PI / 2; m.position.set((i % 3 - 1) * 260, -50 + i * 5, 440 + (i % 2) * 120 - i * 26); m.renderOrder = 4; S.add(m); smog.push(m); }
  const mistM = smogM.clone(), mist = [[-120, 34, -150, 620, 70], [160, 46, -215, 760, 90], [-60, 62, -330, 1000, 120]].map(([x, y, z, w, h]) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mistM); m.position.set(x, y, z); m.renderOrder = 2; S.add(m); return m; });
  const warm = [[-9, 1], [8, 2], [5.5, 4]].map(([x, i]) => { const l = new T.PointLight(0xffa654, 0, 26, 1.7); l.position.set(x, Y0 + i * F + 2.3, Z0 - i * ST + 2.2); S.add(l); return l; });

  /* время суток */
  const K = [[0, 0x57779f, 0xf0bfa0, 0xff9a5c, 0xffb387, 2.7, [120, 34, 60], 0xa9b9d6, .8, 0xd8b7a4, 1.02], [.2, 0x4d86bd, 0xe6d8c6, 0xffc58a, 0xffe0bd, 3, [105, 82, 80], 0xbfd0e2, .95, 0xd6cdc2, 1], [.48, 0x3f7fbe, 0xcfe0ea, 0xfff0d0, 0xfff3e0, 3, [20, 130, 90], 0xc9dbea, 1, 0xcfd8dc, .98], [.68, 0x5b79a8, 0xf4bd86, 0xff9440, 0xffb468, 3.5, [-120, 46, 62], 0xb4b8cf, .8, 0xe0ae88, 1.02], [.81, 0x1f3159, 0xc98273, 0xe0623a, 0xff9a70, .8, [-150, 26, 60], 0x7f97cf, 1.15, 0x8d7a8c, 1.12], [1, 0x0a1226, 0x3a3f5c, 0x33283a, 0x8fa8e0, .5, [-60, 90, 70], 0x5068a8, .95, 0x262a3e, 1.2]].map(k => ({ p: k[0], a: C(k[1]), b: C(k[2]), g: C(k[3]), s: C(k[4]), i: k[5], d: new T.Vector3(...k[6]), h: C(k[7]), hi: k[8], f: C(k[9]), e: k[10] }));
  /* камера: позиция, цель, сдвиг композиции (дом вправо, чтобы слева жил текст) */
  const P = [[0, -58, 25, 92, -2, 33, -20, 1], [.2, -30, 17, 72, 0, 24, -4, 1], [.4, 10, 22, 74, -3, 23, -4, 1], [.56, 25, 18, 52, -5, 22, -4, 1], [.69, -2, 25, 36, -7, 22, -5, 1], [.83, 34, 27, 70, 0, 27, -10, 1], [.91, 45, Y0 + 28, 30, -8, Y0 + 7, 10, 1], [1, 41, Y0 + 32, -8, -20, Y0 + 11, 33, .9]];
  const curve = c => new T.CatmullRomCurve3(P.map(k => new T.Vector3(k[c], k[c + 1], k[c + 2])), false, "catmullrom", .35), cp = curve(1), ct = curve(4), v1 = new T.Vector3(), v2 = new T.Vector3(); let W0 = 1, H0 = 1;
  const at = (A, p) => { let i = 0; while (i < A.length - 2 && p > (A[i + 1].p ?? A[i + 1][0])) i++; const a = A[i].p ?? A[i][0], b = A[i + 1].p ?? A[i + 1][0]; return [i, clamp((p - a) / (b - a))]; };

  function size(w, h, dpr) { W0 = w; H0 = h; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 36 : clamp(2 * Math.atan(Math.tan(.34) / cam.aspect) * 57.3, 36, 66); cam.updateProjectionMatrix(); }
  function draw(p) {
    p = clamp(p); let [i, t] = at(K, p); const a = K[i], b = K[i + 1], q = t * t * (3 - 2 * t), U = sky.material.uniforms, night = ss(.72, .86, p);
    U.a.value.copy(a.a).lerp(b.a, q); U.b.value.copy(a.b).lerp(b.b, q); U.g.value.copy(a.g).lerp(b.g, q); v1.copy(a.d).lerp(b.d, q); U.s.value.copy(v1).normalize(); U.n.value = ss(.86, 1, p);
    sun.position.copy(v1).normalize().multiplyScalar(190).add(sun.target.position); sun.color.copy(a.s).lerp(b.s, q); sun.intensity = mix(a.i, b.i, q); hemi.color.copy(a.h).lerp(b.h, q); hemi.intensity = mix(a.hi, b.hi, q); S.fog.color.copy(a.f).lerp(b.f, q); S.fog.density = mix(.0017, .0011, ss(.8, 1, p)); R.toneMappingExposure = mix(a.e, b.e, q); S.environmentIntensity = mix(1, .16, night);
    const top = Y0 + N * F + 3, lo = Y0 - 8; cs.constant = mix(lo, top, ss(.1, .4, p)) + ss(.38, .46, p) * 40; cg.constant = mix(lo, top, ss(.38, .56, p)) + ss(.54, .6, p) * 40; cl.constant = -cs.constant; land.morphTargetInfluences[0] = 1 - ss(.04, .15, p); farM.opacity = .3 * (1 - ss(.36, .44, p)); lineM.opacity = .95 * (1 - ss(.36, .44, p)); fineM.opacity = .2 * (1 - ss(.3, .4, p)); grow(ss(.54, .7, p));
    mat.room.emissiveIntensity = night * .95; mat.floor.emissiveIntensity = night * .55; mat.curtain.emissiveIntensity = night * .5; mat.strip.emissiveIntensity = night * 5; mat.glass.opacity = mix(.34, .12, night); warm.forEach(l => l.intensity = night * 38); lights.material.opacity = ss(.78, .92, p); smogM.color.copy(S.fog.color).multiplyScalar(1.08).lerp(tmp.set(0x7a5238), night * .8); smogM.opacity = mix(.62, .2, ss(.8, 1, p)); mistM.color.copy(S.fog.color).multiplyScalar(1.12); mistM.opacity = mix(.85, .4, ss(.1, .6, p)); mist.forEach((m, j) => m.rotation.y = Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z)); cityM.color.setScalar(mix(1, .3, night)); smog.forEach((m, j) => m.position.x = (j % 3 - 1) * 260 + p * (j % 2 ? 90 : -90));
    [i, t] = at(P, p); const u = (i + t) / (P.length - 1); cp.getPoint(u, cam.position); ct.getPoint(u, v2); cam.lookAt(v2); const k = mix(P[i][7], P[i + 1][7], t); W0 > H0 ? cam.setViewOffset(W0, H0, -W0 * .17 * k, H0 * .01, W0, H0) : cam.setViewOffset(W0, H0, 0, H0 * (.13 * Math.max(k, .5) + .21 * (1 - ss(.06, .16, p))), W0, H0);
    R.render(S, cam);
  }
  return { size, draw, renderer: R };
}
