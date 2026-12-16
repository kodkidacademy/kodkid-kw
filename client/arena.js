// Arena: ring, tali elastis, panggung, layar raksasa, lampu (selalu sama) + tema latar & penonton (gedung, pasar, mall, gunung).
import { MeshBuilder, Mesh, PBRMaterial, StandardMaterial, DynamicTexture, Color3, Color4, Vector3, Quaternion, HemisphericLight, DirectionalLight, SpotLight, ShadowGenerator, VertexBuffer, Matrix, TransformNode, VertexData } from './bjs.js';
import { RING, APRON, RING_H, BARRIER } from '../shared/moves.js';

const C = (h) => Color3.FromHexString(h).toLinearSpace();
const FONT = 'Lilita, Impact, sans-serif';
const PI = Math.PI;

// suasana tiap arena: warna langit/kabut, lampu, lantai luar pagar, tribun, baju & aksesori penonton
// gear: [jenis, peluang, warna...]
const THEME = {
  gedung: { clear: [0.012, 0.012, 0.02], fog: [0.02, 0.018, 0.035], dens: 0.021, hemi: [1.05, [0.86, 0.9, 1], [0.32, 0.27, 0.27]], key: [3.2, [1, 0.95, 0.86]], rim: [2.2, [0.5, 0.68, 1]], beam: 0.045, tribun: '#15161c',
    shirts: ['#c0392b', '#2471a3', '#1e8449', '#d4ac0d', '#e8e6df', '#2c3e50', '#af601a', '#7d3c98', '#17202a', '#d98880'], gear: [] },
  pasar: { clear: [0.42, 0.37, 0.3], fog: [0.4, 0.35, 0.28], dens: 0.03, hemi: [1.25, [1, 0.93, 0.82], [0.4, 0.33, 0.26]], key: [2.8, [1, 0.9, 0.75]], rim: [1.4, [1, 0.8, 0.6]], beam: 0.02, tribun: '#6b4a2c',
    shirts: ['#8e2b2b', '#c9a227', '#5d6b2f', '#2b7a78', '#7a4a2a', '#e8e2d0', '#a34a6b', '#3e5c8a', '#d2783a', '#4a4a4a'], gear: [['kerudung', 0.3, '#d14b6a', '#3a7bd5', '#e8c547', '#6b3fa0', '#2e8b57', '#f2efe6'], ['peci', 0.14, '#16161a'], ['caping', 0.12, '#dcbc72'], ['topi', 0.1, '#c0392b', '#1f3f8f', '#f2f2ee']] },
  mall: { clear: [0.8, 0.82, 0.86], fog: [0.78, 0.8, 0.84], dens: 0.016, hemi: [1.45, [1, 1, 1], [0.55, 0.52, 0.5]], key: [2.6, [1, 0.98, 0.94]], rim: [1.6, [0.85, 0.9, 1]], beam: 0.018, tribun: '#d8d8dc',
    shirts: ['#f06292', '#4dd0e1', '#ffffff', '#212121', '#ffd54f', '#7986cb', '#81c784', '#ff8a65', '#ba68c8', '#90a4ae'], gear: [['kerudung', 0.24, '#f8bbd0', '#b3e5fc', '#fff59d', '#d1c4e9', '#212121'], ['topi', 0.16, '#212121', '#ffffff', '#e53935', '#1e88e5'], ['balon', 0.08, '#e53935', '#fdd835', '#43a047', '#1e88e5', '#ec407a']] },
  gunung: { clear: [0.62, 0.76, 0.9], fog: [0.7, 0.8, 0.88], dens: 0.011, hemi: [1.3, [0.85, 0.92, 1], [0.35, 0.4, 0.28]], key: [3.4, [1, 0.96, 0.86]], rim: [1.6, [0.7, 0.82, 1]], beam: 0.012, tribun: '#b08a4a',
    shirts: ['#b71c1c', '#1565c0', '#2e7d32', '#f9a825', '#4e342e', '#37474f', '#ef6c00', '#6a1b9a', '#00838f', '#e0e0e0'], gear: [['kupluk', 0.28, '#c62828', '#1565c0', '#f9a825', '#2e7d32', '#ececec'], ['syal', 0.22, '#e53935', '#fdd835', '#1e88e5', '#8e24aa'], ['kerudung', 0.18, '#5d4037', '#283593', '#00695c', '#ad1457'], ['caping', 0.08, '#dcbc72']] },
};

export class Arena {
  constructor(scene, low) {
    this.scene = scene; this.low = low; this.t = 0; this.hype = 0.3; this.env = []; this.mats = []; this.anim = []; scene.fogMode = 2;
    this.lights(); this.ring(); this.floor(); this.stage(); this.theme('gedung');
  }
  pbr(name, col, rough = 0.8, metal = 0) { const m = new PBRMaterial(name, this.scene); m.albedoColor = typeof col === 'string' ? C(col) : col; m.roughness = rough; m.metallic = metal; m.maxSimultaneousLights = 4; return m; }
  tex(w, h, draw) { const t = new DynamicTexture('t', { width: w, height: h }, this.scene, true), g = t.getContext(); draw(g, w, h); t.update(); t.anisotropicFilteringLevel = 8; return t; }
  lights() {
    const s = this.scene, h = this.hemi = new HemisphericLight('h', new Vector3(0, 1, 0), s); h.intensity = 1.05; h.diffuse = new Color3(0.86, 0.9, 1); h.groundColor = new Color3(0.32, 0.27, 0.27); h.specular = Color3.Black();
    const k = this.key = new DirectionalLight('k', new Vector3(0.32, -1, 0.42), s); k.position = new Vector3(-4, 12, -5); k.intensity = 3.2; k.diffuse = new Color3(1, 0.95, 0.86); k.autoUpdateExtends = false; k.autoCalcShadowZBounds = false; k.orthoLeft = -7; k.orthoRight = 7; k.orthoTop = 7; k.orthoBottom = -7; k.shadowMinZ = 2; k.shadowMaxZ = 22;
    const b = this.rim = new DirectionalLight('b', new Vector3(-0.35, -0.55, -1), s); b.intensity = 2.2; b.diffuse = new Color3(0.5, 0.68, 1);
    const g = this.shadow = new ShadowGenerator(this.low ? 512 : 1024, k); g.usePercentageCloserFiltering = true; g.filteringQuality = this.low ? 2 : 1; g.bias = 0.0035; g.normalBias = 0.015; g.darkness = 0.15;
  }
  cast(m) { this.shadow.addShadowCaster(m); }
  ring() {
    const s = this.scene, logo = this.tex(1024, 1024, (g, w) => {
      g.fillStyle = '#d9dde2'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${90 + Math.random() * 50},${90 + Math.random() * 40},${Math.random() * 0.06})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * w, 4 + Math.random() * 46, 3 + Math.random() * 16, Math.random() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(30,40,60,.18)'; g.lineWidth = 2; for (const x of [w * 0.333, w * 0.666]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, w); g.stroke(); }
      g.translate(w / 2, w / 2); g.fillStyle = '#1f9d4a'; g.beginPath(); g.arc(0, 0, 262, 0, 7); g.fill(); g.fillStyle = '#f7d436'; g.beginPath(); g.arc(0, 0, 238, 0, 7); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.font = `310px ${FONT}`; g.lineWidth = 44; g.strokeStyle = '#fff'; g.strokeText('KW', 0, 0); g.lineWidth = 22; g.strokeStyle = '#16306f'; g.strokeText('KW', 0, 0); g.fillStyle = '#e2312d'; g.fillText('KW', 0, 0); g.font = `62px ${FONT}`; g.lineWidth = 14; g.strokeStyle = '#fff'; g.strokeText('KONOHA WRESTLING', 0, 168); g.fillStyle = '#16306f'; g.fillText('KONOHA WRESTLING', 0, 168);
    });
    const mat = this.pbr('kanvas', '#b4b6ba', 0.92); mat.albedoTexture = logo; const top = MeshBuilder.CreateGround('kanvas', { width: APRON * 2, height: APRON * 2, subdivisions: 24, updatable: true }, s); top.position.y = RING_H; top.material = mat; top.receiveShadows = true; this.top = top; this.topPos = top.getVerticesData(VertexBuffer.PositionKind).slice(); this.dents = [];
    const sk = this.tex(1024, 160, (g, w, h) => { g.fillStyle = '#14316e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7d436'; g.fillRect(0, 0, w, 12); g.fillStyle = '#e2312d'; g.fillRect(0, h - 16, w, 16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `92px ${FONT}`; g.fillStyle = '#fff'; g.fillText('KONOHA WRESTLING', w / 2, h / 2 + 4); }), skm = this.pbr('rok', '#ffffff', 0.85); skm.albedoTexture = sk;
    for (let i = 0; i < 4; i++) { const p = MeshBuilder.CreatePlane('rok', { width: APRON * 2, height: RING_H }, s), a = (i * Math.PI) / 2; p.position.set(-Math.sin(a) * APRON, RING_H / 2, -Math.cos(a) * APRON); p.rotation.y = a; p.material = skm; p.receiveShadows = true; }
    const post = this.pbr('tiang', '#3c4048', 0.35, 0.5), cols = ['#e2312d', '#f4f4ef', '#1d4fbf'], pads = cols.map((c) => this.pbr('bantal' + c, c, 0.6)); this.ropeMat = cols.map((c) => this.pbr('tali' + c, c, 0.45));
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = MeshBuilder.CreateCylinder('tiang', { height: 2.55, diameter: 0.15, tessellation: 12 }, s); p.position.set(x * (RING + 0.28), 1.27, z * (RING + 0.28)); p.material = post; this.cast(p); for (let k = 0; k < 3; k++) { const b = MeshBuilder.CreateBox('bantal', { width: 0.2, height: 0.3, depth: 0.12 }, s); b.position.set(x * (RING + 0.08), RING_H + 0.46 + k * 0.4, z * (RING + 0.08)); b.rotation.y = Math.atan2(x, z); b.material = pads[k]; } }
    this.ropes = []; const n = 20; // tali: tiap sisi 3 utas yang bisa melentur
    for (let side = 0; side < 4; side++) for (let k = 0; k < 3; k++) { const path = Array.from({ length: n + 1 }, () => new Vector3()), r = { side, k, n, path, push: 0, vel: 0, at: 0, wob: 0 }; this.ropePath(r); r.mesh = MeshBuilder.CreateTube('tali', { path, radius: 0.024, tessellation: 6, updatable: true }, s); r.mesh.material = this.ropeMat[k]; this.ropes.push(r); }
    const st = this.pbr('tangga', '#8b929b', 0.4, 0.4); for (const [x, z] of [[-1, 1], [1, -1]]) for (let i = 0; i < 3; i++) { const b = MeshBuilder.CreateBox('tangga', { width: 0.8, height: 0.28 * (3 - i), depth: 0.28 }, s); const d = APRON + 0.18 + i * 0.28; b.position.set(x * (d - 0.15) * 0.98, 0.14 * (3 - i), z * (d - 0.15) * 0.98); b.rotation.y = Math.atan2(x, z); b.material = st; b.receiveShadows = true; }
  }
  ropePath(r) { const R = RING + 0.02, y = RING_H + 0.46 + r.k * 0.4; for (let i = 0; i <= r.n; i++) { const u = (i / r.n) * 2 - 1, p = u * R, w = Math.exp(-(((p - r.at) / 1.15) ** 2)) * (1 - u ** 8), o = R + r.push * w, dy = -r.push * w * 0.2 * (r.k === 2 ? 1 : 0.3); const v = r.path[i]; if (r.side === 0) v.set(o, y + dy, p); else if (r.side === 1) v.set(-o, y + dy, p); else if (r.side === 2) v.set(p, y + dy, o); else v.set(p, y + dy, -o); } }
  hitRope(wx, wz, x, z, pow = 0.55) { const side = wx > 0 ? 0 : wx < 0 ? 1 : wz > 0 ? 2 : 3; for (const r of this.ropes) if (r.side === side) { r.at = side < 2 ? z : x; r.vel = pow * 9 * (0.75 + r.k * 0.15); } }
  dent(x, z, p) { if (Math.max(Math.abs(x), Math.abs(z)) < APRON) this.dents.push({ x, z, p: p * 0.085, t: 0 }); }
  floor() { // lantai di dalam pagar + pagar iklan (sama di semua arena)
    const s = this.scene, B = BARRIER, f = MeshBuilder.CreateGround('lantai', { width: B * 2, height: B * 2 }, s), t = this.tex(256, 256, (g) => this.concrete(g)); t.uScale = t.vScale = 5.2; const m = this.pbr('lantai', '#ffffff', 0.7); m.albedoTexture = t; f.material = m; f.receiveShadows = true;
    const bt = this.tex(1024, 128, (g, w, h) => { const c = ['#e2312d', '#1f9d4a', '#1d4fbf', '#f08a1d']; const a = ['PECEL LELE', 'SOTO AYAM', 'NASI UDUK', 'ES TEH 3000']; a.forEach((x, i) => { g.fillStyle = '#f3efe2'; g.fillRect(i * 256, 0, 256, h); g.fillStyle = c[i]; g.fillRect(i * 256, 0, 256, 10); g.fillRect(i * 256, h - 10, 256, 10); g.font = `44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(x, i * 256 + 128, h / 2 + 2, 236); }); }), bm = this.pbr('pagar', '#ffffff', 0.8); bm.albedoTexture = bt;
    const side = (x, z, w, ry) => { const b = MeshBuilder.CreatePlane('pagar', { width: w, height: 0.95, sideOrientation: Mesh.DOUBLESIDE }, s); b.position.set(x, 0.48, z); b.rotation.y = ry; b.material = bm; b.receiveShadows = true; };
    side(-B, 0, B * 2, -Math.PI / 2); side(B, 0, B * 2, Math.PI / 2); side(0, -B, B * 2, Math.PI); const w = B - 1.7; side(-(B + 1.7) / 2, B, w, 0); side((B + 1.7) / 2, B, w, 0);
  }
  concrete(g) { g.fillStyle = '#23242b'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#1a1b21'; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); } }
  stage() {
    const s = this.scene, m = this.pbr('ramp', '#2a2c38', 0.45), r = MeshBuilder.CreateBox('ramp', { width: 3.2, height: 0.1, depth: 9 }, s); r.position.set(0, 0.0, 11.4); r.material = m; r.receiveShadows = true; const st = MeshBuilder.CreateBox('panggung', { width: 12, height: 0.12, depth: 4 }, s); st.position.set(0, 0, 17); st.material = m; st.receiveShadows = true;
    const led = new StandardMaterial('led', s); led.disableLighting = true; led.emissiveColor = new Color3(0.95, 0.32, 0.12); this.led = led; for (const x of [-1.62, 1.62]) { const b = MeshBuilder.CreateBox('led', { width: 0.06, height: 0.07, depth: 9 }, s); b.position.set(x, 0.07, 11.4); b.material = led; }
    this.tronTex = new DynamicTexture('tron', { width: 1024, height: 512 }, s, true); const tm = new StandardMaterial('tron', s); tm.disableLighting = true; tm.emissiveTexture = this.tronTex; tm.emissiveColor = Color3.Black(); tm.fogEnabled = false; const tr = MeshBuilder.CreatePlane('tron', { width: 8.4, height: 4.2 }, s); tr.position.set(0, 3.9, 18.4); tr.material = tm; const fr = MeshBuilder.CreateBox('bingkai', { width: 8.9, height: 4.7, depth: 0.3 }, s); fr.position.set(0, 3.9, 18.62); fr.material = m; this.tron('KW', 'KONOHA WRESTLING', '#e2312d');
    // rangka lampu + berkas cahaya
    const tr2 = this.pbr('rangka', '#22242c', 0.5, 0.5); for (const [w, d, x, z] of [[9, 0.16, 0, -4.2], [9, 0.16, 0, 4.2], [0.16, 8.4, -4.4, 0], [0.16, 8.4, 4.4, 0]]) { const b = MeshBuilder.CreateBox('rangka', { width: w, height: 0.16, depth: d }, s); b.position.set(x, 7.6, z); b.material = tr2; }
    const bm = this.beamMat = new StandardMaterial('berkas', s); bm.disableLighting = true; bm.emissiveColor = new Color3(0.55, 0.62, 0.8); bm.alpha = 0.045; bm.alphaMode = 1; bm.backFaceCulling = false; bm.disableDepthWrite = true; bm.fogEnabled = false; this.beams = []; const lamp = new StandardMaterial('lampu', s); lamp.disableLighting = true; lamp.emissiveColor = new Color3(1, 0.97, 0.88);
    for (const [x, z] of [[-3.6, -4.1], [3.6, -4.1], [-3.6, 4.1], [3.6, 4.1], [0, 4.1]]) { const c = MeshBuilder.CreateCylinder('berkas', { height: 8, diameterTop: 0.25, diameterBottom: 2.8, tessellation: 18, cap: 0 }, s); c.setPivotPoint(new Vector3(0, 4, 0)); c.position.set(x, 3.5, z); c.material = bm; c.isPickable = false; c.rotation.set(-z * 0.085, 0, x * 0.085); this.beams.push(c); const l = MeshBuilder.CreateSphere('lampu', { diameter: 0.26, segments: 6 }, s); l.position.set(x, 7.45, z); l.material = lamp; }
  }
  tron(big, small, col) { const t = this.tronTex, g = t.getContext(), w = 1024, h = 512; const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0d1330'); gr.addColorStop(1, '#2a0d1c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, 350); g.lineTo(w, 290); g.lineTo(w, 430); g.lineTo(0, 490); g.fill(); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let px = 250; g.font = `${px}px ${FONT}`; px = Math.min(250, (px * 930) / g.measureText(big).width); g.font = `${px}px ${FONT}`; g.lineWidth = 26; g.strokeStyle = '#fff'; g.strokeText(big, w / 2, 190); g.lineWidth = 10; g.strokeStyle = '#111'; g.strokeText(big, w / 2, 190); g.fillStyle = '#f7d436'; g.fillText(big, w / 2, 190); px = 72; g.font = `${px}px ${FONT}`; px = Math.min(72, (px * 900) / g.measureText(small).width); g.font = `${px}px ${FONT}`; g.save(); g.translate(w / 2, 392); g.rotate(-0.058); g.fillStyle = '#fff'; g.fillText(small, 0, 0); g.restore(); t.update(); this.led.emissiveColor = C(col); }

  // ---------- tema: buang latar & penonton lama, bangun yang baru
  theme(id) {
    if (!THEME[id]) id = 'gedung'; if (this.id === id) return; this.id = id; const T = THEME[id], s = this.scene;
    const mats = new Set(this.mats); for (const m of this.env) { if (m.material) mats.add(m.material); m.dispose(false, false); } for (const m of mats) m.dispose(false, true); this.env = []; this.mats = []; this.anim = [];
    s.clearColor = new Color4(...T.clear, 1); s.fogDensity = T.dens; s.fogColor = new Color3(...T.fog);
    this.hemi.intensity = T.hemi[0]; this.hemi.diffuse = new Color3(...T.hemi[1]); this.hemi.groundColor = new Color3(...T.hemi[2]);
    this.key.intensity = T.key[0]; this.key.diffuse = new Color3(...T.key[1]); this.rim.intensity = T.rim[0]; this.rim.diffuse = new Color3(...T.rim[1]); this.beamMat.alpha = T.beam;
    const em = (this.em = new StandardMaterial('latar', s)); em.specularColor = Color3.Black(); em.maxSimultaneousLights = 3; this.own(em);
    this.ground(id); this[id](); this.crowd(T);
  }
  own(x) { (x.getActiveTextures ? this.mats : this.env).push(x); return x; } // material dibuang terpisah supaya tidak dua kali
  // gabungkan banyak bentuk sederhana berwarna jadi satu mesh. [bentuk, ukuran, posisi, rotasi, warna]
  kit(name, parts, mat) {
    const s = this.scene, ms = parts.map(([k, d, p = [0, 0, 0], r = [0, 0, 0], c = '#888888']) => {
      const m = k === 'box' ? MeshBuilder.CreateBox('', { width: d[0], height: d[1], depth: d[2] }, s)
        : k === 'cyl' ? MeshBuilder.CreateCylinder('', { height: d[0], diameterBottom: d[1], diameterTop: d[2] ?? d[1], tessellation: d[3] ?? 10 }, s)
          : k === 'tor' ? MeshBuilder.CreateTorus('', { diameter: d[0], thickness: d[1], tessellation: 14 }, s) : MeshBuilder.CreateSphere('', { diameterX: d[0], diameterY: d[1] ?? d[0], diameterZ: d[2] ?? d[0], segments: d[3] ?? 6 }, s);
      m.position.set(...p); m.rotation.set(...r); return paint(m, C(c));
    });
    const out = Mesh.MergeMeshes(ms, true, true); out.name = name; out.material = mat ?? this.em; out.isPickable = false; return out;
  }
  still(name, parts, mat) { const m = this.own(this.kit(name, parts, mat)); m.freezeWorldMatrix(); return m; }
  // banyak salinan satu bentuk (pohon, lapak) lewat thin instance: [x, y, z, putar, skala]
  many(name, parts, list) { const m = this.own(this.kit(name, parts)), M = new Float32Array(list.length * 16); list.forEach(([x, y, z, ry = 0, k = 1], i) => Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationYawPitchRoll(ry, 0, 0), new Vector3(x, y, z)).copyToArray(M, i * 16)); m.thinInstanceSetBuffer('matrix', M, 16, true); m.alwaysSelectAsActiveMesh = true; return m; }
  sign(text, w, h, x, y, z, ry, bg, fg, glow = 0.35) {
    const s = this.scene, t = this.tex(512, Math.max(32, Math.round((512 * h) / w)), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = Math.max(4, H * 0.06); g.strokeRect(g.lineWidth, g.lineWidth, W - g.lineWidth * 2, H - g.lineWidth * 2); g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = H * 0.6; g.font = `${px}px ${FONT}`; px = Math.min(px, (px * W * 0.86) / g.measureText(text).width); g.font = `${px}px ${FONT}`; g.fillText(text, W / 2, H / 2 + px * 0.06); });
    const p = this.own(MeshBuilder.CreatePlane('papan', { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, s)), m = new StandardMaterial('papan', s); m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new Color3(glow, glow, glow); m.specularColor = Color3.Black(); p.material = m; p.position.set(x, y, z); p.rotation.y = ry ?? Math.atan2(x, z); p.isPickable = false; return p;
  }
  ground(id) { // lantai di luar pagar
    const s = this.scene, big = id === 'gunung' ? 112 : 70, f = this.own(MeshBuilder.CreateGround('tanah', { width: big, height: big }, s)); f.position.y = -0.02; f.isPickable = false;
    const draw = {
      gedung: (g) => this.concrete(g),
      pasar: (g) => { g.fillStyle = '#5f574c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,30,20,${0.05 + Math.random() * 0.12})`; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 30, 5 + Math.random() * 18, Math.random() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(30,25,20,.45)'; g.lineWidth = 3; for (const v of [0, 128]) { g.strokeRect(v, 0, 128, 256); g.strokeRect(0, v, 256, 128); } },
      mall: (g) => { g.fillStyle = '#ece4d4'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(150,130,100,${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 4, 4); } g.fillStyle = '#c9bea8'; for (const v of [0, 128]) { g.fillRect(v, 0, 3, 256); g.fillRect(0, v, 256, 3); } g.fillStyle = '#b8a27a'; g.fillRect(124, 124, 10, 10); },
      gunung: (g) => { g.fillStyle = '#4f7d34'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { const v = Math.random(); g.strokeStyle = v < 0.5 ? 'rgba(40,80,25,.5)' : v < 0.85 ? 'rgba(110,160,60,.45)' : 'rgba(170,190,80,.4)'; g.lineWidth = 2; const x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y - 5 - Math.random() * 6); g.stroke(); } },
    }[id];
    const t = this.tex(256, 256, draw); t.uScale = t.vScale = { gedung: 70 / 2.5, pasar: 24, mall: 35, gunung: 40 }[id]; const m = this.pbr('tanah', '#ffffff', id === 'mall' ? 0.22 : 0.8); m.albedoTexture = t; f.material = m;
  }

  // ---------- latar tiap arena (semua di luar penonton: lebih dari ~14 m dari tengah)
  gedung() {}
  pasar() {
    const R = this.rand(11), low = this.low, wood = '#7a5230', pole = '#5a5f66', tarps = ['#2f6fb8', '#e0662a', '#2f9a5a', '#c43a3a', '#e5b72e'], fruit = ['#d8342a', '#3f9a3a', '#f08c1a', '#e8c23a', '#7a3fa0', '#8a5a2a'];
    // lapak: meja, dagangan bertumpuk, terpal miring di atas 4 tiang
    const stall = (x, z, ry, i) => { const tc = tarps[i % tarps.length], p = [], cx = Math.cos(ry), sx = Math.sin(ry), at = (u, v, y) => [x + u * cx + v * sx, y, z - u * sx + v * cx];
      p.push(['box', [2.4, 0.08, 1.3], at(0, 0, 0.85), [0, ry, 0], wood], ['box', [2.3, 0.8, 1.2], at(0, 0, 0.42), [0, ry, 0], '#5c3c1e']);
      for (const [u, v] of [[-1.15, -0.6], [1.15, -0.6], [-1.15, 0.6], [1.15, 0.6]]) p.push(['cyl', [2.6, 0.07], at(u, v, 1.3), [0, 0, 0], pole]);
      p.push(['box', [2.7, 0.05, 1.8], at(0, -0.05, 2.55), [0.18, ry, 0], tc]);
      for (let k = 0; k < 14; k++) { const u = -0.95 + (k % 7) * 0.32, v = -0.3 + Math.floor(k / 7) * 0.45; p.push(['sph', [0.34, 0.24, 0.34, 4], at(u, v, 0.98), [0, 0, 0], fruit[(i * 3 + k) % fruit.length]]); }
      return p; };
    const parts = []; let i = 0; const ring = [];
    for (let u = -18; u <= 22; u += 3.4) { ring.push([-16.5, u, PI / 2], [16.5, u, -PI / 2]); }
    for (let u = -13; u <= 13; u += 3.4) { ring.push([u, -18, 0]); if (Math.abs(u) > 7) ring.push([u, 23, PI]); }
    for (const [x, z, ry] of ring) { if (low && i % 2) { i++; continue; } parts.push(...stall(x, z, ry, i++)); }
    this.still('lapak', parts);
    // atap los pasar, tiang & balok
    const roof = []; for (let x = -24; x <= 24; x += 8) for (let z = -22; z <= 30; z += 8) if (Math.abs(x) >= 19 || z >= 25 || z <= -20) roof.push(['cyl', [11, 0.3, 0.3, 8], [x, 5.5, z], [0, 0, 0], '#4a4e55']);
    for (let z = -22; z <= 30; z += 4) roof.push(['box', [52, 0.25, 0.25], [0, 11.1, z], [0, 0, 0], '#3a2a1c']);
    roof.push(['box', [56, 0.1, 58], [0, 11.4, 4], [0, 0, 0], '#5a4632']); this.still('atap', roof);
    // lampu bohlam bergantung & papan nama
    const bulb = new StandardMaterial('bohlam', this.scene); bulb.disableLighting = true; bulb.emissiveColor = new Color3(1, 0.85, 0.5); this.own(bulb); const bl = [];
    for (let x = -20; x <= 20; x += 5) for (let z = -16; z <= 26; z += 6) if (Math.max(Math.abs(x), Math.abs(z)) > 14.5) bl.push(['sph', [0.22, 0.26, 0.22, 5], [x + R() * 1.5, 7 + R() * 1.5, z], [0, 0, 0], '#ffffff']);
    this.still('bohlam', bl, bulb);
    const names = [['SAYUR SEGAR', '#2f9a5a'], ['IKAN ASIN', '#2f6fb8'], ['BUMBU DAPUR', '#c43a3a'], ['BERAS 12RB', '#e0662a'], ['AYAM POTONG', '#8a3fa0'], ['BUAH MANIS', '#e5b72e'], ['TAHU TEMPE', '#5c3c1e'], ['KELONTONG', '#3a3f4a']];
    names.forEach(([t, c], k) => { const side = k % 2 ? 1 : -1, z = -12 + Math.floor(k / 2) * 9; this.sign(t, 3.2, 0.7, side * 16.3, 3.6, z, null, c, '#ffffff'); });
    this.sign('PASAR KW · BUKA SUBUH', 9, 1.4, 0, 9.2, 22.5, null, '#f2c230', '#7a1c14', 0.45);
    this.sign('AWAS COPET!', 4, 0.9, -9, 6.5, -17.5, null, '#c43a3a', '#ffffff');
  }
  mall() {
    const low = this.low, A = 17, Z0 = -17, Z1 = 23, F = [5.2, 10.4], slab = '#e8e6e1', edge = '#c9ccd2', glass = new StandardMaterial('kaca', this.scene); glass.diffuseColor = new Color3(0.7, 0.85, 0.95); glass.alpha = 0.28; glass.specularColor = new Color3(0.6, 0.6, 0.6); this.own(glass);
    // lantai-lantai mall mengelilingi atrium: pelat, list, pagar kaca
    const parts = [], rails = [];
    for (const y of F) {
      parts.push(['box', [12, 0.45, Z1 - Z0 + 24], [-(A + 6), y - 0.22, (Z0 + Z1) / 2], [0, 0, 0], slab], ['box', [12, 0.45, Z1 - Z0 + 24], [A + 6, y - 0.22, (Z0 + Z1) / 2], [0, 0, 0], slab]);
      parts.push(['box', [A * 2, 0.45, 12], [0, y - 0.22, Z1 + 6], [0, 0, 0], slab], ['box', [A * 2, 0.45, 12], [0, y - 0.22, Z0 - 6], [0, 0, 0], slab]);
      for (const x of [-A, A]) parts.push(['box', [0.12, 0.5, Z1 - Z0], [x, y - 0.2, (Z0 + Z1) / 2], [0, 0, 0], edge]); for (const z of [Z0, Z1]) parts.push(['box', [A * 2, 0.5, 0.12], [0, y - 0.2, z], [0, 0, 0], edge]);
      for (const x of [-A, A]) { rails.push(['box', [0.04, 1.0, Z1 - Z0], [x, y + 0.5, (Z0 + Z1) / 2], [0, 0, 0], '#ffffff']); parts.push(['box', [0.08, 0.06, Z1 - Z0], [x, y + 1.02, (Z0 + Z1) / 2], [0, 0, 0], '#9aa0a8']); }
      for (const z of [Z0, Z1]) { rails.push(['box', [A * 2, 1.0, 0.04], [0, y + 0.5, z], [0, 0, 0], '#ffffff']); parts.push(['box', [A * 2, 0.06, 0.08], [0, y + 1.02, z], [0, 0, 0], '#9aa0a8']); }
    }
    for (const x of [-A - 0.6, A + 0.6]) for (let z = Z0; z <= Z1; z += 8) parts.push(['cyl', [15.6, 0.7, 0.7, 12], [x, 7.8, z], [0, 0, 0], '#f2f1ee']);
    // eskalator di kedua sisi
    for (const x of [-A - 3, A + 3]) parts.push(['box', [1.3, 0.3, 9], [x, 2.6, -4], [-0.52, 0, 0], '#9aa0a8'], ['box', [0.1, 1.0, 9], [x - 0.65, 3.1, -4], [-0.52, 0, 0], '#3a3f4a'], ['box', [0.1, 1.0, 9], [x + 0.65, 3.1, -4], [-0.52, 0, 0], '#3a3f4a']);
    // atap kaca di atas atrium
    parts.push(['box', [A * 2 + 24, 0.4, Z1 - Z0 + 24], [0, 15.8, (Z0 + Z1) / 2], [0, 0, 0], '#f4f4f2']); for (let x = -A; x <= A; x += 4) parts.push(['box', [0.18, 0.3, Z1 - Z0], [x, 15.5, (Z0 + Z1) / 2], [0, 0, 0], '#cfd3d8']);
    this.still('mall', parts); this.still('kacapagar', rails, glass);
    const sky = new StandardMaterial('skylight', this.scene); sky.disableLighting = true; sky.emissiveColor = new Color3(0.9, 0.95, 1); this.own(sky); this.still('skylight', [['box', [A * 2 - 1, 0.05, Z1 - Z0 - 1], [0, 15.55, (Z0 + Z1) / 2], [0, 0, 0], '#ffffff']], sky);
    // etalase toko di tiap lantai
    const shops = [['KW MART', '#e53935'], ['BOBA KW', '#8d6e63'], ['SEPATU', '#212121'], ['DISKON 70%', '#fdd835'], ['GADGET', '#1e88e5'], ['FOOD COURT', '#43a047'], ['SALON', '#ec407a'], ['BIOSKOP', '#5e35b1'], ['MAINAN', '#fb8c00'], ['APOTEK', '#00897b']];
    let k = 0; for (const y of [0, ...F]) { if (low && y > 6) break; for (const [x, z, n] of [[-A - 9, 0, 3], [A + 9, 0, 3], [0, Z1 + 9, 2]]) for (let j = 0; j < n; j++) {
      const off = (j - (n - 1) / 2) * 9, px = x === 0 ? off : x, pz = x === 0 ? z : off, [t, c] = shops[k++ % shops.length];
      this.still('toko', [['box', x === 0 ? [7.4, 3.8, 0.2] : [0.2, 3.8, 7.4], [px, y + 1.95, pz], [0, 0, 0], '#f6f4f0'], ['box', x === 0 ? [6.4, 2.6, 0.22] : [0.22, 2.6, 6.4], [px, y + 1.4, pz], [0, 0, 0], '#9ec9e2']]);
      const r = Math.atan2(px, pz); this.sign(t, 4.2, 0.8, px - Math.sin(r) * 0.15, y + 3.25, pz - Math.cos(r) * 0.15, r, c, c === '#fdd835' ? '#b71c1c' : '#ffffff', 0.55);
    } }
    this.sign('MEGA SALE', 6, 1.6, -9, 9, Z0 + 0.4, null, '#e53935', '#ffffff', 0.5); this.sign('GRAND OPENING', 7, 1.4, 9, 9, Z0 + 0.4, null, '#1e88e5', '#ffffff', 0.5);
    // pengunjung di pagar lantai atas ikut menonton
    this.balcony = []; for (const y of F) { if (low && y > 6) break; for (let u = Z0 + 1; u < Z1; u += 0.75) { this.balcony.push([-A - 0.5, y, u], [A + 0.5, y, u]); } for (let u = -A + 1; u < A; u += 0.75) this.balcony.push([u, y, Z0 - 0.5]); }
  }
  gunung() {
    const R = this.rand(5), low = this.low, s = this.scene;
    // kubah langit bergradasi + awan
    const sk = this.tex(32, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5f9fe0'); gr.addColorStop(0.45, '#9cc8ee'); gr.addColorStop(0.5, '#d6e8f2'); gr.addColorStop(1, '#d6e8f2'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const dome = this.own(MeshBuilder.CreateSphere('langit', { diameter: 110, segments: 16, sideOrientation: Mesh.BACKSIDE }, s)), dm = new StandardMaterial('langit', s); dm.disableLighting = true; dm.emissiveTexture = sk; dm.fogEnabled = false; dome.material = dm; dome.isPickable = false; dome.infiniteDistance = false;
    const cm = new StandardMaterial('awan', s); cm.disableLighting = true; cm.emissiveColor = new Color3(1, 1, 1); cm.alpha = 0.82; cm.fogEnabled = false; this.own(cm); const cl = [];
    for (let i = 0; i < 12; i++) { const a = R() * PI * 2, d = 26 + R() * 14, x = Math.sin(a) * d, z = Math.cos(a) * d, y = 20 + R() * 9; for (let j = 0; j < 3; j++) cl.push(['sph', [7 + R() * 5, 2 + R() * 1.4, 4 + R() * 3, 6], [x + (j - 1) * 3.4, y + R(), z + (R() - 0.5) * 2], [0, 0, 0], '#ffffff']); }
    const clouds = this.own(this.kit('awan', cl, cm)); this.anim.push((dt) => { clouds.rotation.y += dt * 0.004; });
    // gunung jauh, bukit, kebun teh bertingkat
    const mt = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + R() * 0.3, d = 36 + R() * 6, h = 14 + R() * 12, D = 22 + R() * 12, ry = R() * 3; mt.push(['cyl', [h, D, 0.6, 7], [Math.sin(a) * d, h / 2 - 1, Math.cos(a) * d], [0, ry, 0], i % 2 ? '#4f6f7a' : '#5b7d6a']); mt.push(['cyl', [h * 0.3, D * 0.3 + 0.5, 0.55, 7], [Math.sin(a) * d, h * 0.85 - 1.02, Math.cos(a) * d], [0, ry, 0], '#e4eef2']); }
    this.still('gunung', mt);
    const hill = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + 0.3, d = 31 + R() * 6; hill.push(['sph', [14 + R() * 8, 6 + R() * 4, 12 + R() * 8, 8], [Math.sin(a) * d, -0.8, Math.cos(a) * d], [0, a, 0], i % 2 ? '#5e9440' : '#6ea64a']); }
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const x = sx * (17 + i * 2.2), y = 0.35 + i * 0.85; hill.push(['box', [2.4, y * 2, 34], [x, 0, 2], [0, 0, 0], '#6b5236']); for (let r = 0; r < 2; r++) hill.push(['cyl', [34, 0.9, 0.9, 7], [x + (r - 0.5) * 1.05, y + 0.3, 2], [PI / 2, 0, 0], r ? '#2f7a3a' : '#3d8a45']); }
    this.still('bukit', hill);
    // pinus
    const pine = [['cyl', [0.9, 0.22, 0.2, 5], [0, 0.45, 0], [0, 0, 0], '#5a3e26'], ['cyl', [2.4, 2.2, 0.05, 7], [0, 1.9, 0], [0, 0, 0], '#2c5a34'], ['cyl', [1.9, 1.6, 0.05, 7], [0, 3.0, 0], [0, 0, 0], '#336a3c'], ['cyl', [1.4, 1.0, 0.02, 7], [0, 3.9, 0], [0, 0, 0], '#3c7844']], pts = [];
    for (let i = 0; i < (low ? 50 : 130); i++) { const a = R() * PI * 2, d = 15.5 + R() * 20, x = Math.sin(a) * d, z = Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 15.5 || (Math.abs(x) < 8 && z > 13 && z < 26)) continue; if (Math.abs(x) > 15.5 && Math.abs(x) < 28 && Math.abs(z - 2) < 17) continue; pts.push([x, 0, z, R() * 6, 0.8 + R() * 0.9]); }
    this.many('pinus', pine, pts);
    // vila kayu & papan nama
    const villa = (x, z, ry) => [['box', [3.4, 2.2, 2.8], [x, 1.1, z], [0, ry, 0], '#8a5a34'], ['cyl', [3.8, 2.6, 2.6, 3], [x, 2.75, z], [0, ry, PI / 2], '#b23a2a'], ['box', [0.8, 1.5, 0.05], [x + Math.sin(ry) * 1.42, 0.75, z + Math.cos(ry) * 1.42], [0, ry, 0], '#4a2e18']];
    this.still('vila', [...villa(-12, 26, PI), ...villa(13, 27, PI - 0.3), ...villa(-22, -23, PI / 4)]);
    this.sign('PUNCAK KW · 1.500 MDPL', 6.4, 1.1, 8.5, 2.2, 21.5, null, '#5a3e26', '#f6e7c1', 0.3);
    this.sign('AWAS LICIN!', 2.6, 0.7, -9, 1.4, -16, null, '#f2c230', '#3a2a1a', 0.3);
  }
  rand(seed) { let r = seed; return () => ((r = (r * 16807) % 2147483647) / 2147483647); }

  // ---------- penonton: thin instance dibagi beberapa kelompok yang melompat bergantian; aksesori ikut kelompoknya
  crowd(T) {
    const s = this.scene, W = [1, 1, 1], K = [0.5, 0.3, 0.18];
    // tiap kelompok punya geometri sendiri (bukan clone): buffer thin instance menempel di geometri, kalau dibagi kelompok saling menimpa
    // dan saat ganti arena buffer yang masih dipakai ikut terbuang -> serpihan segitiga raksasa
    const person = (arms) => { const body = MeshBuilder.CreateCylinder('b', { height: 0.62, diameterBottom: 0.4, diameterTop: 0.3, tessellation: 6 }, s), sh = MeshBuilder.CreateSphere('s', { diameterX: 0.46, diameterY: 0.24, diameterZ: 0.26, segments: 3 }, s), hd = MeshBuilder.CreateSphere('k', { diameterX: 0.2, diameterY: 0.25, diameterZ: 0.22, segments: 4 }, s); body.position.y = 0.3; sh.position.y = 0.6; hd.position.y = 0.86;
      const ms = [paint(body, W), paint(sh, W), paint(hd, K)]; if (arms) for (const x of [-1, 1]) { const a = MeshBuilder.CreateCylinder('t', { height: 0.5, diameter: 0.08, tessellation: 5 }, s); a.position.set(x * 0.24, 0.8, 0.04); a.rotation.z = -x * 0.25; ms.push(paint(a, K)); }
      return Mesh.MergeMeshes(ms, true); };
    const mat = new StandardMaterial('penonton', s); mat.specularColor = Color3.Black(); mat.maxSimultaneousLights = 3; mat.emissiveColor = new Color3(0.05, 0.05, 0.07); const shirts = T.shirts.map((h) => C(h)); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const seats = [], rows = this.low ? 4 : 7; const add = (x, y, z) => seats.push([x + (rnd() - 0.5) * 0.16, y, z + (rnd() - 0.5) * 0.14]);
    for (let q = 0; q < rows; q++) { const d = BARRIER + 0.75 + q * 0.82, y = 0.05 + q * 0.36; for (let u = -d; u <= d; u += 0.62) { add(-d, y, u); add(d, y, u); if (Math.abs(u) > 2.3) add(u, y, d); } if (q >= 3) for (let u = -d; u <= d; u += 0.62) add(u, y, -d - 1.4); }
    for (const [x, y, z] of this.balcony ?? []) add(x, y, z); this.balcony = null;
    const std = this.own(this.pbr('tribun', T.tribun, 0.9)), tb = []; for (let q = 1; q < rows; q++) { const d = BARRIER + 0.35 + q * 0.82, h = 0.05 + q * 0.36; for (const sx of [-1, 1]) { const b = MeshBuilder.CreateBox('tribun', { width: 0.82, height: h, depth: d * 2 }, s); b.position.set(sx * (d + 0.41), h / 2, 0); tb.push(b); const c = MeshBuilder.CreateBox('tribun', { width: d - 2, height: h, depth: 0.82 }, s); c.position.set((sx * (d + 2)) / 2, h / 2, d + 0.41); tb.push(c); } }
    const trib = this.own(Mesh.MergeMeshes(tb, true)); trib.material = std; trib.isPickable = false; this.own(mat);
    // aksesori kepala: bentuk lokal orang (kepala di y 0.86, depan = +z)
    const GEAR = {
      kerudung: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.26, diameterY: 0.3, diameterZ: 0.27, segments: 4 }, s), MeshBuilder.CreateCylinder('', { height: 0.2, diameterTop: 0.22, diameterBottom: 0.44, tessellation: 7 }, s)].map((m, i) => { m.position.set(0, i ? 0.68 : 0.87, i ? -0.01 : -0.04); return m; }), true),
      peci: () => { const m = MeshBuilder.CreateCylinder('', { height: 0.09, diameter: 0.2, tessellation: 8 }, s); m.position.y = 0.97; return m; },
      caping: () => { const m = MeshBuilder.CreateCylinder('', { height: 0.14, diameterTop: 0.02, diameterBottom: 0.52, tessellation: 9 }, s); m.position.y = 1.0; return m; },
      topi: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.21, diameterY: 0.14, diameterZ: 0.23, segments: 4 }, s), MeshBuilder.CreateBox('', { width: 0.17, height: 0.015, depth: 0.13 }, s)].map((m, i) => { m.position.set(0, i ? 0.93 : 0.95, i ? 0.12 : 0); return m; }), true),
      kupluk: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.22, diameterY: 0.17, diameterZ: 0.24, segments: 4 }, s), MeshBuilder.CreateSphere('', { diameter: 0.07, segments: 3 }, s)].map((m, i) => { m.position.set(0, i ? 1.04 : 0.95, 0); return m; }), true),
      syal: () => { const m = MeshBuilder.CreateTorus('', { diameter: 0.26, thickness: 0.08, tessellation: 10 }, s); m.position.y = 0.72; return m; },
      balon: () => Mesh.MergeMeshes([MeshBuilder.CreateSphere('', { diameterX: 0.26, diameterY: 0.32, diameterZ: 0.26, segments: 5 }, s), MeshBuilder.CreateCylinder('', { height: 0.55, diameter: 0.012, tessellation: 3 }, s)].map((m, i) => { m.position.set(0.28, i ? 1.3 : 1.72, 0.05); return m; }), true),
    };
    const gm = new StandardMaterial('aksesori', s); gm.specularColor = Color3.Black(); gm.maxSimultaneousLights = 3; this.own(gm);
    const tpl = T.gear.map(([k, p, ...cols]) => { const m = GEAR[k](); m.bakeCurrentTransformIntoVertices(); const v = { p: m.getVerticesData(VertexBuffer.PositionKind), n: m.getVerticesData(VertexBuffer.NormalKind), i: m.getIndices() }; m.dispose(); return { k, p, v, cols: cols.map(C) }; });
    this.groups = Array.from({ length: 8 }, (_, i) => { const m = this.own(person(i % 2)); m.name = 'penonton' + i; m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return { m, ph: rnd() * 6, sp: 5 + rnd() * 3, l: [], acc: tpl.map(() => []) }; });
    seats.forEach((p) => { const g = this.groups[Math.floor(rnd() * 8)]; g.l.push(p); let u = rnd(); for (let j = 0; j < tpl.length; j++) { if (u < tpl[j].p) { g.acc[j].push(g.l.length - 1); break; } u -= tpl[j].p; } });
    for (const g of this.groups) {
      const M = new Float32Array(g.l.length * 16), col = new Float32Array(g.l.length * 4);
      g.l.forEach(([x, y, z], i) => { const k = 0.9 + rnd() * 0.2; Matrix.Compose(new Vector3(k, k, k), Quaternion.RotationYawPitchRoll(Math.atan2(-x, -z), 0, 0), new Vector3(x, y, z)).copyToArray(M, i * 16); const c = shirts[Math.floor(rnd() * shirts.length)], v = 0.75 + rnd() * 0.4; col.set([c.r * v + 0.05, c.g * v + 0.05, c.b * v + 0.05, 1], i * 4); });
      g.m.thinInstanceSetBuffer('matrix', M, 16, true); g.m.thinInstanceSetBuffer('color', col, 4, true);
      // aksesori: bentuknya dipanggang ke posisi tiap orang jadi satu mesh per kelompok (anak mesh kelompok supaya ikut melompat).
      // sengaja bukan thin instance: thin instance yang menempel di induk thin instance memunculkan serpihan segitiga di sebagian GPU.
      const P = [], N = [], I = [], CO = [], mx = new Matrix(), tv = new Vector3();
      tpl.forEach((t, j) => { for (const q of g.acc[j]) {
        Matrix.FromArrayToRef(M, q * 16, mx); const c = t.cols[Math.floor(rnd() * t.cols.length)], b = P.length / 3, { p, n, i } = t.v;
        for (let v = 0; v < p.length; v += 3) { Vector3.TransformCoordinatesFromFloatsToRef(p[v], p[v + 1], p[v + 2], mx, tv); P.push(tv.x, tv.y, tv.z); Vector3.TransformNormalFromFloatsToRef(n[v], n[v + 1], n[v + 2], mx, tv); tv.normalize(); N.push(tv.x, tv.y, tv.z); CO.push(c.r, c.g, c.b, 1); }
        for (const x of i) I.push(x + b);
      } });
      if (I.length) { const m = this.own(new Mesh('aksesori', s)), vd = new VertexData(); Object.assign(vd, { positions: P, normals: N, indices: I, colors: CO }); vd.applyToMesh(m); m.material = gm; m.isPickable = false; m.parent = g.m; }
    }
    // kilatan kamera penonton
    const fm = this.own(new StandardMaterial('blitz', s)); fm.disableLighting = true; fm.emissiveColor = new Color3(1, 1, 1); fm.fogEnabled = false; this.seats = seats; this.flash = Array.from({ length: 5 }, () => { const p = this.own(MeshBuilder.CreateSphere('blitz', { diameter: 0.16, segments: 4 }, s)); p.material = fm; p.setEnabled(false); return { p, t: Math.random() * 2 }; });
  }
  update(dt) {
    this.t += dt; this.hype += (0.25 - this.hype) * Math.min(1, dt * 0.45);
    for (const r of this.ropes) { if (Math.abs(r.push) < 0.001 && Math.abs(r.vel) < 0.01) { if (r.push) { r.push = 0; this.ropePath(r); MeshBuilder.CreateTube('tali', { path: r.path, instance: r.mesh, radius: 0.024 }); } continue; } r.vel += (-210 * r.push - 8.5 * r.vel) * dt; r.push = Math.max(-0.25, Math.min(0.62, r.push + r.vel * dt)); this.ropePath(r); MeshBuilder.CreateTube('tali', { path: r.path, instance: r.mesh, radius: 0.024 }); }
    if (this.dents.length) { const p = this.topPos.slice(); this.dents = this.dents.filter((d) => (d.t += dt) < 0.7); for (const d of this.dents) { const a = -d.p * Math.cos(d.t * 24) * Math.exp(-d.t * 6.5); for (let i = 0; i < p.length; i += 3) { const q = (p[i] - d.x) ** 2 + (p[i + 2] - d.z) ** 2; if (q < 6) p[i + 1] += a * Math.exp(-q * 0.9); } } this.top.updateVerticesData(VertexBuffer.PositionKind, p); }
    for (const g of this.groups) { const a = Math.max(0, Math.sin(this.t * g.sp + g.ph)); g.m.position.y = a * (0.02 + Math.min(1, this.hype) * 0.2); }
    for (const f of this.flash) { f.t -= dt * (0.5 + this.hype * 2.5); if (f.t < 0) { if (f.p.isEnabled()) { f.p.setEnabled(false); f.t = Math.random() * 2; } else { const q = this.seats[Math.floor(Math.random() * this.seats.length)]; f.p.position.set(q[0], q[1] + 0.95, q[2]); f.p.setEnabled(true); f.t = 0.09; } } }
    this.beams.forEach((b, i) => { b.rotation.x += Math.sin(this.t * 0.6 + i * 1.7) * 0.0006; });
    for (const f of this.anim) f(dt);
  }
}
const paint = (m, c) => { const col = c.r !== undefined ? [c.r, c.g, c.b] : c, n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...col, 1], i * 4); m.setVerticesData(VertexBuffer.ColorKind, a); return m; };
export { TransformNode, SpotLight, VertexData };
