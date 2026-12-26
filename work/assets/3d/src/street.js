import * as T from "three";
/* Улица: шесть витрин, вечер → ночь. Всё состояние зависит от p (0…1), то есть от прокрутки */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export function create(canvas, { small = false, shops, base = "" }) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); R.toneMapping = T.ACESFilmicToneMapping;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .5, 900), rnd = rng(41), C = h => new T.Color(h); S.fog = new T.FogExp2(0x1b2540, .0042);
  const W = 8.6, N = shops.length, X = i => (i - (N - 1) / 2) * W;

  const sky = new T.Mesh(new T.SphereGeometry(600, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: 0 } },
    vertexShader: "varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform float n;varying vec3 v;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
    void main(){vec3 d=normalize(v);float t=clamp(abs(d.y)*2.6,0.,1.);vec3 dusk=mix(vec3(.95,.42,.2),mix(vec3(.34,.24,.4),vec3(.05,.1,.26),smoothstep(.3,1.,t)),smoothstep(0.,.42,t));vec3 night=mix(vec3(.05,.07,.15),vec3(.012,.02,.055),t);
    vec3 c=mix(dusk,night,n);vec2 q=floor(vec2(atan(d.x,d.z)*420.,d.y*430.));c+=step(.9982,h(q))*n*step(.1,d.y)*.5*h(q+3.);gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` })); S.add(sky);

  /* всё, что отражается в мокром асфальте, лежит в группе G; отражение: её копия с обратным Y */
  const G = new T.Group(), hemi = new T.HemisphereLight(0x8fa3d8, 0x2a2530, 1.1); S.add(G, hemi);
  const std = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .85, ...o }), glow = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
  const bx = (g, m, w, h, d, x, y, z) => { const e = new T.Mesh(new T.BoxGeometry(w, h, d), m); e.position.set(x, y, z); g.add(e); return e; };
  const pl = (g, m, w, h, x, y, z) => { const e = new T.Mesh(new T.PlaneGeometry(w, h), m); e.position.set(x, y, z); g.add(e); return e; };
  const cv = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const halo = cv(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.3, "rgba(255,255,255,.36)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const add = (c, o) => new T.MeshBasicMaterial({ color: c, map: halo, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending, fog: false });

  /* горы: два силуэта */
  for (const [z, h, c, s] of [[-230, 62, 0x232c4d, 3], [-150, 30, 0x161d36, 9]]) { const sh = new T.Shape(); sh.moveTo(-320, -4); for (let i = 0; i <= 80; i++) { const x = -320 + i * 8, y = h * (.42 + .3 * Math.sin(i * .33 + s) * Math.sin(i * .13 + s) + .2 * Math.abs(Math.sin(i * .9 + s)) + .12 * rnd()); sh.lineTo(x, y); } sh.lineTo(320, -4); const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: c, fog: false })); m.position.z = z; G.add(m); }

  const frame = std(0x15171c, { roughness: .5, metalness: .4 }), stone = std(0x8b8780), winOn = glow(0xffc070), winOff = std(0x141a2a, { roughness: .2, metalness: .5 });
  const hs = [9.4, 7.2, 8.4, 7.4, 10.2, 7.6], L = new T.TextureLoader(), items = [], hits = [];
  shops.forEach((s, i) => {
    const g = new T.Group(); g.position.x = X(i); G.add(g); const H = hs[i % 6], wall = std(s.wall);
    /* фасад вокруг витрины 5.6 × 3.5 и двери */
    bx(g, wall, W, H - 4.55, 6, 0, 4.55 + (H - 4.55) / 2, -3); bx(g, wall, .55, 4.55, 6, -W / 2 + .275, 2.275, -3); bx(g, wall, .55, 4.55, 6, W / 2 - .275, 2.275, -3); bx(g, wall, .35, 4.55, .7, 1.95, 2.275, -.35); bx(g, wall, 5.6, .55, .7, -1.05, .275, -.35);
    bx(g, stone, W + .1, .22, 6.3, 0, H + .1, -3); bx(g, stone, W, .12, .22, 0, 4.62, .1);
    /* внутри: тёплая комната, экран с сайтом */
    const room = glow(s.glow), rm = pl(g, room, 7.5, 4.4, 0, 2.3, -2.6), floor = std(0x3a332c); bx(g, floor, 7.5, .1, 2.6, 0, .05, -1.3);
    const shot = new T.MeshBasicMaterial({ color: 0x223, toneMapped: false, fog: false }); if (s.img) L.load(base + s.img, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; shot.map = t; shot.color.set(0xffffff); shot.needsUpdate = true; api.dirty && api.dirty(); }); else shot.map = cv(1024, 640, (x, w, h) => { x.fillStyle = "#ffd257"; x.fillRect(0, 0, w, h); x.fillStyle = "#12182a"; x.font = "600 150px 'Fira Sans Extra Condensed',sans-serif"; x.fillText("Здесь может", 70, 250); x.fillText("быть ваш сайт", 70, 395); x.font = "500 44px 'Golos Text',sans-serif"; x.fillText("Попробовать на своём названии", 74, 510); }), shot.color.set(0xffffff);
    const scr = pl(g, shot, 5.28, 3.3, -1.05, 2.42, -.18); const hp = pl(S, new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }), W, 6.2, X(i), 3.1, .5); hp.userData.i = i; hits.push(hp); bx(g, frame, 5.5, 3.52, .1, -1.05, 2.42, -.26);
    for (const y of [.62, 4.3]) bx(g, frame, 5.7, .1, .16, -1.05, y, .02); for (const x of [-3.86, 1.76]) bx(g, frame, .1, 3.7, .16, x, 2.45, .02);
    /* дверь */
    bx(g, frame, 1.7, .1, .14, 2.95, 3.55, -.05); for (const x of [2.15, 3.75]) bx(g, frame, .1, 3.5, .14, x, 1.8, -.05); bx(g, frame, 1.6, .5, .1, 2.95, .3, -.05); bx(g, wall, 1.65, 1.0, .5, 2.95, 4.1, -.3); const door = pl(g, new T.MeshBasicMaterial({ color: s.glow, transparent: true, opacity: .55 }), 1.5, 3, 2.95, 2.0, -.08); bx(g, stone, .06, .7, .1, 2.35, 1.9, .08);
    const tag = t => cv(256, 128, (x, w, h) => { x.fillStyle = "#f3eee2"; x.fillRect(0, 0, w, h); x.fillStyle = "#14161c"; x.font = "600 78px 'Fira Sans Extra Condensed',sans-serif"; x.textAlign = "center"; x.fillText(t, w / 2, 92); }), t1 = tag("Открыто"), t2 = tag("Закрыто"), pm = new T.MeshBasicMaterial({ map: t1 }), plate = pl(g, pm, .86, .43, 3.02, 2.35, .04);
    /* вывеска */
    const st = cv(1024, 160, (x, w, h) => { x.fillStyle = s.sign; x.fillRect(0, 0, w, h); x.fillStyle = s.ink; x.font = s.font; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(s.name, w / 2, h / 2 + 4); }), sm = new T.MeshBasicMaterial({ map: st }); bx(g, frame, 6.5, 1.12, .3, 0, 5.36, .1); pl(g, sm, 6.4, 1, 0, 5.36, .262);
    /* окна наверху */
    const ups = []; if (H > 7.3) for (let r = 0; r < (H > 9 ? 2 : 1); r++) for (let k = 0; k < 4; k++) { const y = 6.95 + r * 1.75; if (y + .7 > H) continue; const on = rnd() > .45, w = pl(g, on ? winOn : winOff, 1.05, 1.2, -2.9 + k * 1.95, y, .02); bx(g, stone, 1.25, .08, .2, -2.9 + k * 1.95, y - .66, .08); on && ups.push(w); }
    const aw = add(s.glow, .5), sp = pl(g, aw, 11, 8, 0, 2.6, .5), sc = add(s.halo || s.glow, 0); pl(g, sc, 10, 7, -1.05, 2.4, .45);
    const pt = new T.PointLight(s.glow, 40, 16, 1.6); pt.position.set(0, 3.2, 2.4); if (!small || i % 2 === 0) S.add(pt); pt.position.x += X(i);
    items.push({ room, door, sm, aw, sc, pt, pm, t1, t2, g, shot, glow: C(s.glow) });
  });

  /* тротуар, фонари, деревья */
  const len = N * W + 60; bx(S, std(0x4a4a50), len, .16, 3.4, 0, -.04, 1.7); bx(S, std(0x6d6c6e), len, .2, .22, 0, -.04, 3.45);
  for (const x of [-len / 2 + 14.5, len / 2 - 14.5]) for (let k = 0; k < 2; k++) { const h = 8 + rnd() * 5, d = x < 0 ? -1 : 1; bx(G, std(0x2b3040), 9, h, 6, (N * W / 2 + 4.6 + k * 9.2) * d, h / 2, -3.2); for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) pl(G, rnd() > .5 ? winOn : winOff, 1.2, 1.3, (N * W / 2 + 4.6 + k * 9.2) * d - 2.6 + q * 2.6, 2.6 + r * 2.4, -.17); }
  const lampM = glow(0xffe2ae), lh = add(0xffb765, .8), trunk = std(0x231d1b); const crownG = new T.IcosahedronGeometry(1, 1), crownM = std(0x33443a, { flatShading: true });
  for (let i = 0; i <= N; i++) { const x = X(i) - W / 2; if (i % 2 === 0) { bx(G, frame, .1, 5.4, .1, x, 2.7, 3); bx(G, frame, .1, .1, 1.1, x, 5.4, 3.4); bx(G, lampM, .3, .08, .6, x, 5.32, 3.7); pl(G, lh, 4.6, 4.6, x, 5.3, 3.75); if (!small || i % 4 === 0) { const l = new T.PointLight(0xffb765, 34, 15, 1.7); l.position.set(x, 5, 3.6); S.add(l); } } else { bx(G, trunk, .16, 5.6, .16, x, 2.8, .9); for (let k = 0; k < 9; k++) { const c = new T.Mesh(crownG, crownM); const u = k / 8, r = (.62 - Math.abs(u - .4) * .55) * (.85 + rnd() * .3); c.position.set(x + (rnd() - .5) * .5, 5.7 + u * 3.6, .9 + (rnd() - .5) * .5); c.scale.set(r, r * 1.3, r); G.add(c); } } }

  /* мокрый асфальт: зеркальная копия под полупрозрачной дорогой */
  const M = G.clone(); M.scale.y = -1; M.position.y = -.3; S.add(M); M.traverse(o => { if (o.isMesh) { o.raycast = () => {}; o.material = o.material.clone ? o.material : o.material; } });
  const rt = cv(512, 512, (x, w, h) => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = rnd() * 26, q = Math.sin(i * .021) * Math.cos(j * .034 + Math.sin(i * .012) * 2), a = 176 + v + q * 34; d.data.set([26 + v * .5, 28 + v * .5, 36 + v * .5, a], (j * w + i) * 4); } x.putImageData(d, 0, 0); }); rt.wrapS = rt.wrapT = T.RepeatWrapping; rt.repeat.set(14, 5);
  const road = new T.Mesh(new T.PlaneGeometry(len + 120, 46), new T.MeshStandardMaterial({ map: rt, transparent: true, roughness: .55, metalness: .1 })); road.rotation.x = -Math.PI / 2; road.position.set(0, -.15, 26.5); road.renderOrder = 5; S.add(road);
  for (let i = -5; i <= 5; i++) { const m = pl(S, new T.MeshBasicMaterial({ color: 0x8d8f98, transparent: true, opacity: .35 }), 3, .16, i * 7, -.13, 10.5); m.rotation.x = -Math.PI / 2; m.renderOrder = 6; }

  let W0 = 1, H0 = 1, mx = 0, fi = -1, ft = 0; const v = new T.Vector3(), look = new T.Vector3(), ray = new T.Raycaster();
  const api = {
    renderer: R, dirty: null,
    size(w, h, d) { W0 = w; H0 = h; R.setPixelRatio(d); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); },
    pointer(x) { mx = x; },
    /* пролёт камеры в витрину i, t: 0…1 */
    fly(i, t) { fi = i; ft = t; },
    draw(p) {
      const wide = W0 > H0, n = ss(.12, .6, p); sky.material.uniforms.n.value = n; hemi.intensity = mix(1.5, .62, n); S.fog.color.set(0x4a3a4a).lerp(v3c, n); R.toneMappingExposure = mix(1.12, 1.05, n);
      items.forEach((s, i) => { const off = ss(.2 + i * .045, .24 + i * .045, p), k = 1 - off * .9; s.room.color.copy(s.glow).multiplyScalar(mix(.95, .05, off)); s.door.opacity = mix(.55, .08, off); s.sm.color.setScalar(mix(1, .3, off)); s.aw.opacity = .34 * k; s.sc.opacity = off * .3; s.pt.intensity = mix(46, 15, off); const t = off > .5 ? s.t2 : s.t1; if (s.pm.map !== t) s.pm.map = t; });
      /* камера: широкий план → ближе и вдоль витрин */
      const q = ss(0, 1, p); const a = 1 - ss(.1, .4, p); if (wide) { const far = clamp(1.78 / (W0 / H0), 1, 1.35); cam.fov = 30; cam.position.set(mix(-9, 9, q) + mx * 1.4, mix(3.6, 2.8, q), mix(41, 28, q) * far); look.set(mix(-6, 7, q) + mx * .4, 4.4, 0); cam.setViewOffset(W0, H0, 0, -H0 * mix(.02, .235, a), W0, H0); }
      else { cam.fov = 46; cam.position.set(mix(-13.6, 17.2, q), 2.9, mix(23, 19, q)); look.set(mix(-12.6, 18.6, q), 4.3, 0); cam.setViewOffset(W0, H0, 0, -H0 * mix(.03, .27, a), W0, H0); }
      if (fi >= 0) { const e = ft * ft * (3 - 2 * ft); cam.position.lerp(v.set(X(fi) - 1.05, 2.42, cam.aspect > 1.6 ? 6.2 : 6.6), e); look.lerp(v.set(X(fi) - 1.05, 2.42, -.2), Math.min(1, e * 1.4)); cam.view && cam.setViewOffset(W0, H0, 0, cam.view.offsetY * (1 - e), W0, H0); }
      cam.updateProjectionMatrix(); cam.lookAt(look); R.render(S, cam);
    },
    /* точка над витриной в пикселях, для подписей */
    at(i, y = 6.3) { v.set(X(i) - .6, y, .4).project(cam); return [(v.x + 1) / 2 * W0, (1 - v.y) / 2 * H0]; },
    hit(x, y) { ray.setFromCamera(new T.Vector2(x / W0 * 2 - 1, 1 - y / H0 * 2), cam); const h = ray.intersectObjects(hits)[0]; return h ? h.object.userData.i : -1; },
  };
  const v3c = C(0x0a1022);
  return api;
}
