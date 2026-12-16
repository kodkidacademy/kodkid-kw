// Barang: senjata, alat jurus spesial, motor, gerobak. Semua digabung jadi satu mesh berwarna per barang.
import { MeshBuilder, Mesh, PBRMaterial, VertexBuffer, Vector3, Quaternion, TransformNode, DynamicTexture, StandardMaterial, Color3 } from './bjs.js';
const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const PI = Math.PI;

export class Props {
  constructor(scene, onMake) {
    this.scene = scene; this.tpl = {}; this.onMake = onMake; const m = this.mat = new PBRMaterial('barang', scene); m.metallic = 0.1; m.roughness = 0.5; m.maxSimultaneousLights = 4;
    const g = this.metal = new PBRMaterial('logam', scene); g.metallic = 0.35; g.roughness = 0.3; g.maxSimultaneousLights = 4;
  }
  // [bentuk, ukuran, posisi, rotasi, warna]
  build(name, parts, metal) {
    if (this.tpl[name]) return this.tpl[name]; const s = this.scene;
    const ms = parts.map(([k, d, p = [0, 0, 0], r = [0, 0, 0], c = '#888888']) => {
      const m = k === 'box' ? MeshBuilder.CreateBox('', { width: d[0], height: d[1], depth: d[2] }, s) : k === 'cyl' ? MeshBuilder.CreateCylinder('', { height: d[0], diameterBottom: d[1], diameterTop: d[2] ?? d[1], tessellation: d[3] ?? 14 }, s)
        : k === 'sph' ? MeshBuilder.CreateSphere('', { diameterX: d[0], diameterY: d[1] ?? d[0], diameterZ: d[2] ?? d[0], segments: 10 }, s) : k === 'tor' ? MeshBuilder.CreateTorus('', { diameter: d[0], thickness: d[1], tessellation: 20 }, s) : MeshBuilder.CreateLathe('', { shape: d.map(([x, y]) => new Vector3(x, y, 0)), tessellation: 18, sideOrientation: Mesh.DOUBLESIDE }, s);
      m.position.set(...p); m.rotation.set(...r); const col = lin(c), n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...col, 1], i * 4); m.setVerticesData(VertexBuffer.ColorKind, a); return m;
    });
    const out = ms.length > 1 ? Mesh.MergeMeshes(ms, true, true) : ms[0]; if (ms.length === 1) out.bakeCurrentTransformIntoVertices(); out.name = name; out.material = metal ? this.metal : this.mat; out.setEnabled(false); out.isPickable = false; return (this.tpl[name] = out);
  }
  clone(t) { const m = t.clone(t.name); m.setEnabled(true); m.rotationQuaternion = new Quaternion(); this.onMake?.(m); return m; }
  label(text, w, h, bg, fg) { const t = new DynamicTexture('lb', { width: 256, height: 128 }, this.scene, true), g = t.getContext(); g.fillStyle = bg; g.fillRect(0, 0, 256, 128); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 90; g.font = `${px}px Lilita, Impact`; px = Math.min(90, (px * 236) / g.measureText(text).width); g.font = `${px}px Lilita, Impact`; g.fillText(text, 128, 70); t.update(); const p = MeshBuilder.CreatePlane('lb', { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, this.scene), m = new StandardMaterial('lb', this.scene); m.diffuseTexture = t; m.specularColor = Color3.Black(); m.emissiveColor = new Color3(0.25, 0.25, 0.25); p.material = m; return p; }

  // senjata rahasia: daftar mesh + tempat menempel (R/L tangan, gun, bahu, head). s = skala badan
  gear(k, s) {
    const hs = s * 1.17, mk = (name, at, sc = s) => { const m = this.clone(GEAR[name](this)); m.scaling.setAll(sc); return { m, at }; };
    switch (k) {
      case 'ak47': return [mk('ak47', 'gun', 1)];
      case 'bazoka': return [mk('bazoka', 'bahu', 1)];
      case 'katana': return [mk('katana', 'R', 1)];
      case 'tbesi': case 'tlaba': case 'tkalong': return [mk(k, 'head', hs)];
      case 'gijo': return [mk('gijo', 'R'), mk('gijo', 'L')];
      case 'gcakar': return [mk('gcakar', 'R'), mk('gcakar', 'L')];
    }
    return [];
  }
  make(n) { const f = PROP[n]; if (!f) { const t = new TransformNode(n, this.scene); t.rotationQuaternion = new Quaternion(); return t; } return f(this); }
  // senjata di arena: bentuk dipegang + bentuk tergeletak
  item(type) {
    const root = new TransformNode('it-' + type, this.scene); root.rotationQuaternion = new Quaternion(); const held = this.clone(ITEM[type](this, 1)), rest = this.clone(ITEM[type](this, 0)); held.parent = rest.parent = root; held.setEnabled(false);
    return { type, mesh: root, held, rest, mode(h) { held.setEnabled(h); rest.setEnabled(!h); }, dispose() { held.dispose(); rest.dispose(); root.dispose(); } };
  }
}

const tube = (a, b, d, c) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v), rx = Math.acos(v[1] / l), ry = Math.atan2(v[0], v[2]); return ['cyl', [l, d], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [rx, ry, 0], c]; };
const ABU = '#9aa3ad', MERAH = '#b3271f', KAYU = '#9a6a3c', HITAM = '#17181b';
const ITEM = {
  kursi: (P, h) => h ? P.build('kursi1', [tube([-0.21, 0, 0], [-0.21, 0.86, 0], 0.028, ABU), tube([0.21, 0, 0], [0.21, 0.86, 0], 0.028, ABU), tube([-0.21, 0.86, 0], [0.21, 0.86, 0], 0.028, ABU), tube([-0.21, 0.02, 0], [0.21, 0.02, 0], 0.028, ABU), ['box', [0.4, 0.2, 0.025], [0, 0.72, 0], [0, 0, 0], MERAH], ['box', [0.4, 0.38, 0.03], [0, 0.3, 0.03], [0, 0, 0], MERAH]], 1)
    : P.build('kursi0', [tube([-0.21, 0, 0.2], [-0.21, 0.86, -0.2], 0.028, ABU), tube([0.21, 0, 0.2], [0.21, 0.86, -0.2], 0.028, ABU), tube([-0.19, 0, -0.24], [-0.19, 0.46, 0.14], 0.026, ABU), tube([0.19, 0, -0.24], [0.19, 0.46, 0.14], 0.026, ABU), tube([-0.21, 0.86, -0.2], [0.21, 0.86, -0.2], 0.028, ABU), ['box', [0.4, 0.2, 0.025], [0, 0.73, -0.14], [-0.43, 0, 0], MERAH], ['box', [0.41, 0.03, 0.38], [0, 0.45, 0.02], [0.05, 0, 0], MERAH]], 1),
  meja: (P, h) => h ? P.build('meja1', [['box', [1.35, 0.66, 0.04], [0, 0.33, 0], [0, 0, 0], KAYU], ['box', [1.37, 0.04, 0.05], [0, 0.02, 0], [0, 0, 0], '#5c3c1e'], ['box', [1.37, 0.04, 0.05], [0, 0.65, 0], [0, 0, 0], '#5c3c1e'], tube([-0.5, 0.05, 0.04], [-0.5, 0.6, 0.04], 0.03, ABU), tube([0.5, 0.05, 0.04], [0.5, 0.6, 0.04], 0.03, ABU)])
    : P.build('meja0', [['box', [1.35, 0.04, 0.66], [0, 0.72, 0], [0, 0, 0], KAYU], ['box', [1.37, 0.05, 0.04], [0, 0.715, 0.33], [0, 0, 0], '#5c3c1e'], ['box', [1.37, 0.05, 0.04], [0, 0.715, -0.33], [0, 0, 0], '#5c3c1e'], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => tube([x * 0.55, 0.7, z * 0.22], [x * 0.6, 0, z * 0.28], 0.032, ABU)), tube([-0.58, 0.2, -0.27], [-0.58, 0.2, 0.27], 0.022, ABU), tube([0.58, 0.2, -0.27], [0.58, 0.2, 0.27], 0.022, ABU)]),
  gas: (P) => P.build('gas', [['lat', [[0, 0.02], [0.1, 0.02], [0.135, 0.07], [0.145, 0.16], [0.135, 0.25], [0.09, 0.31], [0.03, 0.33], [0, 0.33]], [0, 0, 0], [0, 0, 0], '#54b835'], ['tor', [0.19, 0.022], [0, 0.4, 0], [0, 0, 0], '#4aa62e'], ['cyl', [0.09, 0.03], [0, 0.36, 0], [0, 0, 0], '#c9a43c'], ['tor', [0.22, 0.025], [0, 0.015, 0], [0, 0, 0], '#4aa62e'], ...[0, 2.1, 4.2].map((a) => tube([Math.cos(a) * 0.085, 0.31, Math.sin(a) * 0.085], [Math.cos(a) * 0.095, 0.4, Math.sin(a) * 0.095], 0.018, '#4aa62e'))], 1),
  panci: (P, h) => { const o = h ? 0.3 : 0.2; return P.build('panci' + h, [['cyl', [0.16, 0.26, 0.28, 18], h ? [0.02, 0, o + 0.12] : [0, 0.08, 0], h ? [0, 0, PI / 2] : [0, 0, 0], '#b9c0c6'], ['tor', [0.28, 0.014], h ? [-0.06, 0, o + 0.12] : [0, 0.16, 0], h ? [0, 0, PI / 2] : [0, 0, 0], '#d7dce0'], h ? tube([0, 0, -0.08], [0, 0, o], 0.032, HITAM) : tube([0, 0.13, 0.13], [0, 0.14, 0.42], 0.03, HITAM)], 1); },
  bambu: (P, h) => P.build('bambu' + h, [h ? tube([0, 0, -0.3], [0, 0, 1.15], 0.05, '#c7a24e') : tube([0, 0.03, -0.72], [0, 0.03, 0.72], 0.05, '#c7a24e'), ...[-0.2, 0.12, 0.44, 0.76, 1.05].map((z) => ['cyl', [0.02, 0.058], h ? [0, 0, z] : [0, 0.03, z - 0.43], [PI / 2, 0, 0], '#8d6f2c'])]),
  tv: (P) => P.build('tv', [['box', [0.5, 0.42, 0.3], [0, 0.22, 0], [0, 0, 0], '#4a3524'], ['box', [0.36, 0.26, 0.16], [0, 0.22, -0.2], [0, 0, 0], '#241a12'], ['box', [0.35, 0.3, 0.02], [-0.055, 0.23, 0.15], [0, 0, 0], '#6f8d86'], ['cyl', [0.03, 0.05], [0.19, 0.31, 0.155], [PI / 2, 0, 0], '#c8b48a'], ['cyl', [0.03, 0.05], [0.19, 0.22, 0.155], [PI / 2, 0, 0], '#c8b48a'], tube([0, 0.43, 0], [-0.17, 0.74, 0], 0.01, ABU), tube([0, 0.43, 0], [0.17, 0.74, 0], 0.01, ABU)]),
};

// ---------- senjata rahasia (koordinat tangan: +z menembus kepalan, -y arah buku jari; kepala: satuan meter skala 1)
const sym = (fn) => [fn(1), fn(-1)];
const GEAR = {
  ak47: (P) => P.build('ak47', [['box', [0.06, 0.1, 0.42], [0, 0.02, 0.12], [0, 0, 0], '#2a2c30'], tube([0, 0.04, 0.32], [0, 0.04, 0.62], 0.028, '#1c1d20'), tube([0, 0.08, 0.3], [0, 0.08, 0.5], 0.03, '#8a5a2b'), ['box', [0.04, 0.2, 0.07], [0, -0.1, 0.2], [0.35, 0, 0], '#1f2023'], ['box', [0.045, 0.13, 0.05], [0, -0.07, 0.0], [-0.25, 0, 0], '#8a5a2b'], ['box', [0.05, 0.11, 0.26], [0, 0.0, -0.18], [0.12, 0, 0], '#8a5a2b'], ['box', [0.012, 0.05, 0.012], [0, 0.1, 0.58], [0, 0, 0], '#1c1d20']], 1),
  bazoka: (P) => P.build('bazoka', [tube([0, 0, -0.55], [0, 0, 0.6], 0.15, '#4f5b32'), tube([0, 0, 0.55], [0, 0, 0.68], 0.19, '#3a4426'), tube([0, 0, -0.6], [0, 0, -0.5], 0.18, '#3a4426'), ['box', [0.05, 0.07, 0.14], [0.08, 0.06, 0.1], [0, 0, 0], '#1c1d20'], ['box', [0.04, 0.16, 0.06], [0, -0.13, 0.05], [0, 0, 0], '#1c1d20'], ['box', [0.03, 0.04, 0.03], [0, 0.1, 0.4], [0, 0, 0], '#c9a43c']]),
  katana: (P) => P.build('katana', [['box', [0.008, 0.036, 0.74], [0, 0, 0.5], [0, 0, 0], '#e6eaee'], ['box', [0.01, 0.012, 0.74], [0, 0.02, 0.5], [0, 0, 0], '#b9c0c6'], ['cyl', [0.02, 0.1], [0, 0, 0.12], [PI / 2, 0, 0], '#c9a43c'], tube([0, 0, -0.14], [0, 0, 0.11], 0.034, '#141416'), ...[-0.1, -0.04, 0.02, 0.08].map((z) => ['tor', [0.036, 0.008], [0, 0, z], [PI / 2, 0, 0], '#b3271f'])], 1),
  tbesi: (P) => P.build('tbesi', [['sph', [0.188, 0.252, 0.24], [0, 0.088, 0.008], [0, 0, 0], '#a3161c'], ['sph', [0.15, 0.19, 0.07], [0, 0.07, 0.108], [0, 0, 0], '#d9a83a'], ...sym((x) => ['box', [0.034, 0.009, 0.012], [x * 0.033, 0.086, 0.14], [0, 0, x * -0.12], '#c4f7ff']), ['box', [0.042, 0.004, 0.01], [0, 0.026, 0.139], [0, 0, 0], '#1a1a1a']], 1),
  tlaba: (P) => P.build('tlaba', [['sph', [0.184, 0.25, 0.236], [0, 0.086, 0.01], [0, 0, 0], '#c8282a'], ...[0.05, 0.1, 0.15].map((y) => ['tor', [0.18 - Math.abs(y - 0.1) * 0.6, 0.004], [0, y, 0.012], [0, 0, 0], '#111111']), ...sym((x) => ['sph', [0.062, 0.046, 0.02], [x * 0.036, 0.092, 0.11], [0, x * 0.25, x * 0.45], '#111111']), ...sym((x) => ['sph', [0.05, 0.036, 0.022], [x * 0.036, 0.092, 0.114], [0, x * 0.25, x * 0.45], '#f2f2ee'])], 1),
  tkalong: (P) => P.build('tkalong', [['sph', [0.186, 0.2, 0.236], [0, 0.125, 0.008], [0, 0, 0], '#141418'], ...sym((x) => ['cyl', [0.1, 0.04, 0.004, 10], [x * 0.05, 0.245, -0.01], [0, 0, 0], '#141418']), ['sph', [0.05, 0.06, 0.04], [0, 0.07, 0.11], [0, 0, 0], '#141418'], ...sym((x) => ['box', [0.036, 0.011, 0.012], [x * 0.032, 0.088, 0.124], [0, 0, x * -0.25], '#f2f2ee'])], 1),
  gijo: (P) => P.build('gijo', [['sph', [0.2, 0.25, 0.21], [0, 0.03, 0], [0, 0, 0], '#4d9a31'], ...[-0.06, -0.02, 0.02, 0.06].map((z) => ['sph', [0.075, 0.07, 0.065], [0.03, -0.075, z], [0, 0, 0], '#5aa83a']), tube([0, 0.1, 0], [0, 0.32, 0], 0.15, '#4d9a31')]),
  gcakar: (P) => P.build('gcakar', [['sph', [0.11, 0.15, 0.12], [0, 0.03, 0], [0, 0, 0], '#1f3f8f'], ...[-0.026, 0, 0.026].map((z) => tube([0, -0.03, z], [-0.01, -0.34, z * 1.15], 0.013, '#dfe4ea'))], 1),
};

const PROP = {
  kotak(P) { // kotak kayu senjata rahasia + parasut saat jatuh
    const root = new TransformNode('kotak', P.scene); root.rotationQuaternion = new Quaternion(); const W = 0.72, K = '#b07a43', D = '#6e4622';
    const box = P.clone(P.build('kotak', [['box', [W, W, W], [0, W / 2, 0], [0, 0, 0], K], ...[0.05, W - 0.05].map((y) => ['box', [W + 0.03, 0.07, W + 0.03], [0, y, 0], [0, 0, 0], D]), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => ['box', [0.07, W, 0.07], [x * W / 2, W / 2, z * W / 2], [0, 0, 0], D]), ...[0, PI / 2].map((r) => ['box', [W * 1.25, 0.06, 0.02], [0, W / 2, 0], [0, r, PI / 4], D])]));
    box.parent = root; for (let i = 0; i < 4; i++) { const l = P.label('?', 0.36, 0.36, '#f2c230', '#b3271f'), a = (i * PI) / 2; l.parent = root; l.position.set(Math.sin(a) * (W / 2 + 0.025), W / 2, Math.cos(a) * (W / 2 + 0.025)); l.rotation.y = a + PI; }
    const chute = P.clone(P.build('parasut', [['lat', [[0, 0.62], [0.35, 0.58], [0.62, 0.42], [0.78, 0.18], [0.8, 0.1]], [0, 1.3, 0], [0, 0, 0], '#e2312d'], ...[0, 1, 2, 3].map((i) => { const a = PI / 4 + (i * PI) / 2; return tube([Math.cos(a) * 0.3, W, Math.sin(a) * 0.3], [Math.cos(a) * 0.78, 1.42, Math.sin(a) * 0.78], 0.01, '#e9e4d4'); })]));
    chute.parent = root; root.metadata = { air: (v) => chute.setEnabled(v) }; return root;
  },
  roket: (P) => P.clone(P.build('roket', [tube([0, 0, -0.22], [0, 0, 0.16], 0.1, '#4f5b32'), ['cyl', [0.14, 0.1, 0.0, 12], [0, 0, 0.23], [PI / 2, 0, 0], '#c21c16'], ...[0, PI / 2].map((r) => ['box', [0.2, 0.01, 0.08], [0, 0, -0.2], [0, 0, r], '#2a2d31'])])),
  jaring: (P) => P.clone(P.build('jaring', [['sph', [0.14], [0, 0, 0], [0, 0, 0], '#f2f2ee'], ...[0, PI / 3, (2 * PI) / 3].map((r) => ['tor', [0.34, 0.012], [0, 0, 0], [PI / 2, r, 0], '#e9e9e4']), ['tor', [0.24, 0.01], [0, 0, 0], [0, 0, 0], '#e9e9e4']])),
  pisau: (P) => P.clone(P.build('pisau', [['box', [0.06, 0.012, 0.08], [0, 0, 0], [0, 0, 0], '#141418'], ...sym((x) => ['box', [0.12, 0.01, 0.045], [x * 0.08, 0, -0.012], [0, x * 0.35, 0], '#141418'])], 1)),
  peluit: (P) => P.clone(P.build('peluit', [['cyl', [0.022, 0.035], [-0.02, 0.0, 0.05], [0, 0, PI / 2], '#d9dde0'], ['box', [0.016, 0.014, 0.045], [-0.02, 0.012, 0.08], [0, 0, 0], '#d9dde0']], 1)),
  suntik: (P) => P.clone(P.build('suntik', [tube([0, 0, -0.1], [0, 0, 0.42], 0.1, '#cfe9ee'), tube([0, 0, -0.02], [0, 0, 0.36], 0.104, '#63d64a'), tube([0, 0, 0.42], [0, 0, 0.5], 0.05, '#e8eef0'), tube([0, 0, 0.5], [0, 0, 0.82], 0.012, '#c8ccd0'), tube([0, 0, -0.28], [0, 0, -0.1], 0.04, '#e8eef0'), ['cyl', [0.02, 0.12], [0, 0, -0.28], [PI / 2, 0, 0], '#e8eef0'], ['box', [0.2, 0.03, 0.02], [0, 0, -0.1], [0, 0, 0], '#e8eef0']], 1)),
  koper: (P) => P.clone(P.build('koper', [['box', [0.11, 0.32, 0.44], [0, -0.22, 0], [0, 0, 0], '#4a2614'], ['box', [0.12, 0.03, 0.45], [0, -0.2, 0], [0, 0, 0], '#2c150a'], ['box', [0.03, 0.03, 0.16], [0, -0.01, 0], [0, 0, 0], '#2c150a'], ['box', [0.125, 0.04, 0.03], [0, -0.1, 0.13], [0, 0, 0], '#d9b23c'], ['box', [0.125, 0.04, 0.03], [0, -0.1, -0.13], [0, 0, 0], '#d9b23c']])),
  uang: (P) => P.clone(P.build('uang', [['box', [0.07, 0.06, 0.16], [-0.02, 0, 0.02], [0, 0, 0], '#c2473f'], ['box', [0.072, 0.062, 0.03], [-0.02, 0, 0.02], [0, 0, 0], '#f1ead6']])),
  wajan: (P) => P.clone(P.build('wajan', [tube([0, 0, -0.08], [0, 0, 0.26], 0.03, '#7a4a24'), ['lat', [[0, -0.075], [0.08, -0.068], [0.15, -0.035], [0.2, 0.015], [0.205, 0.02]], [0, 0, 0.46], [0, 0, -PI / 2], '#2b2c2f']], 1)),
  ulekan: (P) => P.clone(P.build('ulekan', [tube([0, 0, -0.12], [0, 0, 0.4], 0.06, '#5d5f63'), ['sph', [0.2, 0.2, 0.34], [0, 0, 0.5], [0, 0, 0], '#4b4d51'], ['sph', [0.09, 0.09, 0.09], [0, 0, -0.13], [0, 0, 0], '#4b4d51']])),
  kipas: (P) => P.clone(P.build('kipas', [tube([0, 0, -0.06], [0, 0, 0.14], 0.018, '#8d6f2c'), ['box', [0.012, 0.3, 0.27], [0, 0, 0.27], [0, 0, 0], '#d9b76a'], ['box', [0.016, 0.31, 0.02], [0, 0, 0.4], [0, 0, 0], '#b3271f'], ['box', [0.016, 0.31, 0.02], [0, 0, 0.14], [0, 0, 0], '#b3271f']])),
  hp: (P) => P.clone(P.build('hp', [['box', [0.012, 0.075, 0.155], [-0.03, 0, 0.02], [0, 0, 0], HITAM], ['box', [0.004, 0.066, 0.14], [-0.038, 0, 0.02], [0, 0, 0], '#8fe0a8']], 1)),
  dompet: (P) => P.clone(P.build('dompet', [['box', [0.012, 0.09, 0.11], [-0.03, 0.0, 0.03], [0, 0.3, 0], '#4a2614'], ['box', [0.012, 0.09, 0.11], [-0.03, 0.0, 0.1], [0, -0.5, 0], '#3a1c0e']])),
  mangkok: (P) => P.clone(P.build('mangkok', [['lat', [[0, -0.04], [0.045, -0.04], [0.05, -0.02], [0.095, 0.04]], [-0.05, 0.0, 0.03], [0, 0, 0], '#f1efe6'], ['cyl', [0.01, 0.17], [-0.05, 0.02, 0.03], [0, 0, 0], '#a8622e'], ...[[0.03, 0.03], [-0.03, 0.0], [0.01, -0.035]].map(([x, z]) => ['sph', [0.05], [-0.05 + x, 0.03, 0.03 + z], [0, 0, 0], '#7a5a44']), ['tor', [0.175, 0.006], [-0.05, 0.03, 0.03], [0, 0, 0], '#2f62b5']])),
  sendok: (P) => P.clone(P.build('sendok', [tube([0, 0, -0.06], [0, 0, 0.13], 0.011, '#d4d8dc'), ['sph', [0.04, 0.014, 0.06], [0, 0, 0.155], [0, 0, 0], '#d4d8dc']], 1)),
  cangkul: (P) => P.clone(P.build('cangkul', [tube([0, 0, -0.28], [0, 0, 0.92], 0.045, '#8a6238'), ['box', [0.22, 0.24, 0.022], [0, -0.1, 0.95], [-0.25, 0, 0], '#6d7278'], ['box', [0.225, 0.03, 0.026], [0, -0.21, 0.92], [-0.25, 0, 0], '#b9c0c6'], ['cyl', [0.07, 0.065], [0, 0.0, 0.93], [PI / 2, 0, 0], '#4b4f55']])),
  mie: (P) => P.clone(P.build('mie', [['cyl', [0.13, 0.085, 0.115, 16], [-0.05, 0.03, 0.03], [0, 0, 0], '#f4f1e8'], ['cyl', [0.035, 0.093, 0.104, 16], [-0.05, 0.03, 0.03], [0, 0, 0], '#d42a20'], ['cyl', [0.008, 0.108], [-0.05, 0.093, 0.03], [0, 0, 0], '#e8c25a'], ['box', [0.07, 0.004, 0.06], [-0.05, 0.12, 0.085], [0.9, 0, 0], '#e8e4da'], tube([-0.04, 0.09, 0.02], [-0.02, 0.23, -0.02], 0.008, '#c9a26a'), tube([-0.06, 0.09, 0.03], [-0.05, 0.23, -0.01], 0.008, '#c9a26a')])),
  hpemas: (P) => P.clone(P.build('hpemas', [['box', [0.013, 0.08, 0.16], [-0.03, 0, 0.02], [0, 0, 0], '#d4af37'], ['box', [0.004, 0.07, 0.145], [-0.038, 0, 0.02], [0, 0, 0], '#1a1c20'], ['cyl', [0.006, 0.02], [-0.022, 0.025, 0.07], [0, 0, PI / 2], '#202226']], 1)),
  mobil(P) { // mobil sport anak sultan: atap terbuka, pengemudi duduk di titik akar
    const root = new TransformNode('mobil', P.scene); root.rotationQuaternion = new Quaternion(); const M = '#c8161d', E = '#d4af37';
    const bd = P.clone(P.build('bodimobil', [['box', [1.3, 0.34, 2.6], [0, 0.42, 0.15], [0, 0, 0], M], ['box', [1.26, 0.14, 1.0], [0, 0.62, 0.95], [0.1, 0, 0], M], ['box', [1.26, 0.16, 0.7], [0, 0.64, -0.82], [0, 0, 0], M],
      ...sym((x) => ['box', [0.13, 0.22, 1.0], [x * 0.585, 0.68, -0.08], [0, 0, 0], M]), ['box', [0.56, 0.44, 0.12], [0, 0.82, -0.46], [-0.15, 0, 0], '#16171a'], ['box', [1.0, 0.05, 0.9], [0, 0.6, -0.12], [0, 0, 0], '#2a1c14'],
      ['box', [1.12, 0.3, 0.03], [0, 0.86, 0.5], [-0.55, 0, 0], '#9fd3ff'], ['box', [1.16, 0.04, 0.05], [0, 1.0, 0.44], [-0.55, 0, 0], HITAM], ['tor', [0.3, 0.035], [0, 0.93, 0.36], [-1.05, 0, 0], HITAM], tube([0, 0.86, 0.48], [0, 0.92, 0.38], 0.03, HITAM),
      ...sym((x) => ['sph', [0.2, 0.1, 0.06], [x * 0.44, 0.52, 1.44], [0, 0, 0], '#fff6c8']), ...sym((x) => ['box', [0.3, 0.08, 0.04], [x * 0.42, 0.6, -1.16], [0, 0, 0], '#ff2a2a']),
      ['box', [1.24, 0.04, 0.26], [0, 0.96, -1.02], [0.1, 0, 0], HITAM], ...sym((x) => ['box', [0.05, 0.22, 0.06], [x * 0.45, 0.84, -1.02], [0, 0, 0], HITAM]), ...sym((x) => tube([x * 0.3, 0.3, -1.12], [x * 0.3, 0.3, -1.26], 0.08, '#b9c0c6')),
      ['box', [0.16, 0.012, 2.3], [0, 0.705, 0.2], [0, 0, 0], E], ['box', [1.31, 0.05, 0.03], [0, 0.4, 1.46], [0, 0, 0], E]], 1));
    const tire = P.build('rodamobil', [['tor', [0.52, 0.17], [0, 0, 0], [0, 0, PI / 2], HITAM], ['cyl', [0.12, 0.42], [0, 0, 0], [0, 0, PI / 2], E], ['cyl', [0.14, 0.12], [0, 0, 0], [0, 0, PI / 2], '#3a3d42'], ...[0, 1, 2].map((i) => ['box', [0.13, 0.4, 0.05], [0, 0, 0], [(i * PI) / 3, 0, 0], '#e8c25a'])], 1);
    const w = [[-0.66, 0.95], [0.66, 0.95], [-0.66, -0.72], [0.66, -0.72]].map(([x, z]) => { const c = P.clone(tire); c.parent = root; c.position.set(x, 0.34, z); return c; }); bd.parent = root;
    const l = P.label('SULTAN', 0.46, 0.16, '#f2c230', '#1a1a1a'); l.parent = root; l.position.set(0, 0.3, 1.47); l.rotation.y = PI;
    let a = 0; root.metadata = { spin: (v) => { a += v * 0.05; for (const c of w) c.rotationQuaternion.set(Math.sin(a), 0, 0, Math.cos(a)); } }; return root;
  },
  bola: (P) => P.clone(P.build('bola', [['sph', [0.46], [0, 0, 0], [0, 0, 0], '#8a6248'], ['sph', [0.2], [0.13, 0.1, 0.06], [0, 0, 0], '#7a5540'], ['sph', [0.16], [-0.12, -0.08, 0.1], [0, 0, 0], '#946b50']])),
  motor(P) {
    const root = new TransformNode('motor', P.scene); root.rotationQuaternion = new Quaternion(); const H = '#12a538', tire = P.build('roda', [['tor', [0.46, 0.1], [0, 0, 0], [0, 0, PI / 2], HITAM], ['cyl', [0.05, 0.36], [0, 0, 0], [0, 0, PI / 2], '#8d949b'], ['cyl', [0.07, 0.12], [0, 0, 0], [0, 0, PI / 2], '#3a3d42'], ['box', [0.055, 0.4, 0.04], [0, 0, 0], [0, 0, 0], '#c5cad0'], ['box', [0.055, 0.04, 0.4], [0, 0, 0], [0, 0, 0], '#c5cad0']], 1);
    const bd = P.clone(P.build('bodimotor', [['sph', [0.3, 0.3, 0.62], [0, 0.6, -0.42], [0.15, 0, 0], H], ['box', [0.24, 0.09, 0.66], [0, 0.74, -0.26], [0.04, 0, 0], HITAM], ['sph', [0.24, 0.34, 0.5], [0, 0.42, 0.02], [0.3, 0, 0], '#2a2d31'], ['box', [0.2, 0.1, 0.42], [0, 0.26, 0.05], [0, 0, 0], '#3a3d42'], ['sph', [0.4, 0.66, 0.2], [0, 0.62, 0.4], [-0.35, 0, 0], H], ['sph', [0.3, 0.2, 0.22], [0, 0.98, 0.42], [0, 0, 0], H], ['sph', [0.16, 0.11, 0.08], [0, 0.98, 0.53], [0, 0, 0], '#f4f1dc'], tube([-0.34, 1.03, 0.36], [0.34, 1.03, 0.36], 0.03, '#2a2d31'), tube([-0.36, 1.03, 0.36], [-0.24, 1.03, 0.36], 0.045, HITAM), tube([0.24, 1.03, 0.36], [0.36, 1.03, 0.36], 0.045, HITAM), tube([0, 0.9, 0.45], [0, 0.24, 0.72], 0.07, '#4a4f55'), ['box', [0.13, 0.05, 0.36], [0, 0.5, 0.7], [0.15, 0, 0], H], tube([0.13, 0.24, -0.1], [0.15, 0.36, -0.78], 0.075, '#b9c0c6'), ['box', [0.12, 0.08, 0.05], [0, 0.66, -0.74], [0, 0, 0], '#c21c16'], tube([-0.17, 0.98, 0.4], [-0.24, 1.18, 0.36], 0.012, HITAM), tube([0.17, 0.98, 0.4], [0.24, 1.18, 0.36], 0.012, HITAM), ['sph', [0.1, 0.07, 0.02], [-0.25, 1.2, 0.36], [0, 0, 0], '#9fb4bd'], ['sph', [0.1, 0.07, 0.02], [0.25, 1.2, 0.36], [0, 0, 0], '#9fb4bd']]));
    const w1 = P.clone(tire), w2 = P.clone(tire); bd.parent = w1.parent = w2.parent = root; w1.position.set(0, 0.28, 0.74); w2.position.set(0, 0.28, -0.56); let a = 0; root.metadata = { spin: (v) => { a += v * 0.06; w1.rotationQuaternion.set(Math.sin(a), 0, 0, Math.cos(a)); w2.rotationQuaternion.copyFrom(w1.rotationQuaternion); } }; return root;
  },
  gerobak(P) {
    const root = new TransformNode('gerobak', P.scene); root.rotationQuaternion = new Quaternion(); const B = '#2f6fb8', bd = P.clone(P.build('gerobak', [['box', [0.95, 0.5, 0.62], [0, 0.72, 1.1], [0, 0, 0], B], ['box', [1.0, 0.04, 0.68], [0, 0.98, 1.1], [0, 0, 0], '#e9e4d4'], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => tube([x * 0.45, 0.98, 1.1 + z * 0.28], [x * 0.45, 1.62, 1.1 + z * 0.28], 0.03, '#e9e4d4')), ['box', [1.12, 0.05, 0.8], [0, 1.65, 1.1], [0, 0, 0], '#c2302a'], ['box', [0.5, 0.03, 0.5], [-0.18, 1.28, 1.1], [0, 0, 0], '#e9e4d4'], ['cyl', [0.3, 0.36, 0.36, 18], [0.22, 1.14, 1.1], [0, 0, 0], '#b9c0c6'], ['cyl', [0.03, 0.38], [0.22, 1.3, 1.1], [0, 0, 0], '#d7dce0'], ...[-0.34, -0.22, -0.1, 0.02].flatMap((x) => [['sph', [0.1], [x, 1.35, 1.02], [0, 0, 0], '#8a6248'], ['sph', [0.1], [x, 1.35, 1.16], [0, 0, 0], '#7a5540']]), tube([-0.3, 0.92, 0.46], [-0.3, 0.8, 0.82], 0.035, '#7a4a24'), tube([0.3, 0.92, 0.46], [0.3, 0.8, 0.82], 0.035, '#7a4a24'), tube([-0.34, 0.93, 0.45], [0.34, 0.93, 0.45], 0.04, '#7a4a24')]));
    const tire = P.build('rodagerobak', [['tor', [0.5, 0.05], [0, 0, 0], [0, 0, PI / 2], HITAM], ...[0, 1, 2, 3].map((i) => ['box', [0.02, 0.5, 0.018], [0, 0, 0], [(i * PI) / 4, 0, 0], '#b9c0c6']), ['cyl', [0.06, 0.07], [0, 0, 0], [0, 0, PI / 2], '#777d84']], 1); const w = [-0.52, 0.52].map((x) => { const c = P.clone(tire); c.parent = root; c.position.set(x, 0.27, 1.15); return c; }); bd.parent = root;
    for (const [y, z, r] of [[0.72, 1.42, 0], [0.72, 0.78, PI]]) { const l = P.label('BAKSO', 0.8, 0.34, '#f2c230', '#c2302a'); l.parent = root; l.position.set(0, y, z); l.rotation.y = r + PI; }
    let a = 0; root.metadata = { spin: (v) => { a += v * 0.06; for (const c of w) c.rotationQuaternion.set(Math.sin(a), 0, 0, Math.cos(a)); } }; return root;
  },
};
