// Memuat mesh hasil bake dan menghubungkannya ke skeleton Babylon.
import { Mesh, SubMesh, VertexData, Skeleton, Bone, Matrix, Quaternion, Vector3, PBRMaterial, MultiMaterial, DynamicTexture, Color3 } from './bjs.js';
import { buildRig, JOINTS, PARENT, J } from '../shared/rig.js';
import { CHAR, DECALS } from '../shared/characters.js';
import { makeSolver } from './pose.js';
import { qinv, qrot, sub } from '../shared/m3.js';

const cache = new Map();
export function loadGeom(id) {
  if (!cache.has(id)) cache.set(id, fetch(`assets/chars/${id}.bin`).then((r) => { if (!r.ok) throw new Error('model ' + id); return r.arrayBuffer(); }).then((ab) => {
    const { n, i, ranges } = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 0, 256)));
    let o = 256; const take = (T, c) => { const a = new T(ab, o, c); o += a.byteLength; o += (4 - (o % 4)) % 4; return a; };
    const p = take(Int16Array, n * 3), nr = take(Int8Array, n * 3), c = take(Uint8Array, n * 3), bi = take(Uint8Array, n * 4), bw = take(Uint8Array, n * 4), uv = take(Uint16Array, n * 2), idx = take(Uint16Array, i);
    const g = { n, ranges, positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), colors: new Float32Array(n * 4).fill(1), mi: new Float32Array(n * 4), mw: new Float32Array(n * 4), uvs: new Float32Array(n * 2), indices: new Uint16Array(idx) };
    for (let k = 0; k < n * 3; k++) { g.positions[k] = p[k] / 12000; g.normals[k] = nr[k] / 127; }
    for (let k = 0; k < n; k++) {
      for (let q = 0; q < 3; q++) g.colors[k * 4 + q] = (c[k * 3 + q] / 255) ** 2;
      const s = bw[k * 4] + bw[k * 4 + 1] + bw[k * 4 + 2] + bw[k * 4 + 3] || 1;
      for (let q = 0; q < 4; q++) { g.mi[k * 4 + q] = bi[k * 4 + q]; g.mw[k * 4 + q] = bw[k * 4 + q] / s; }
      g.uvs[k * 2] = uv[k * 2] / 65535; g.uvs[k * 2 + 1] = 1 - uv[k * 2 + 1] / 65535;
    }
    return g;
  }));
  return cache.get(id);
}

let mats = null, matScene = null;
const decalMats = new Map();
function materials(scene) {
  if (mats && matScene === scene) return mats;
  matScene = scene; decalMats.clear();
  const mk = (name, rough, spec) => { const m = new PBRMaterial(name, scene); m.metallic = 0; m.roughness = rough; m.specularIntensity = spec; m.albedoColor = Color3.White(); m.maxSimultaneousLights = 4; return m; };
  mats = [mk('kulit', 0.52, 0.8), mk('kain', 0.88, 0.45), mk('kilap', 0.28, 1)];
  return mats;
}
function decalMat(scene, id) {
  if (decalMats.has(id)) return decalMats.get(id);
  const list = DECALS[id] || [], H = 128, t = new DynamicTexture('tx' + id, { width: 512, height: H * list.length }, scene, true), g = t.getContext();
  g.clearRect(0, 0, 512, H * list.length); g.textAlign = 'center'; g.textBaseline = 'middle';
  list.forEach(([txt, fg, bg, line], i) => {
    if (bg) { g.fillStyle = bg; g.fillRect(4, i * H + 4, 504, H - 8); if (line) { g.strokeStyle = line; g.lineWidth = 8; g.strokeRect(8, i * H + 8, 496, H - 16); } }
    let px = 104; g.font = `${px}px Lilita, Impact, sans-serif`; const w = g.measureText(txt).width; if (w > 470) { px = px * 470 / w; g.font = `${px}px Lilita, Impact, sans-serif`; }
    if (line && !bg) { g.strokeStyle = line; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeText(txt, 256, i * H + H / 2 + 5); }
    g.fillStyle = fg; g.fillText(txt, 256, i * H + H / 2 + 5);
  });
  t.update(true); t.hasAlpha = true;
  const m = new PBRMaterial('teks' + id, scene); m.metallic = 0; m.roughness = 0.8; m.specularIntensity = 0.4; m.albedoTexture = t; m.useAlphaFromAlbedoTexture = true; m.transparencyMode = 1; m.alphaCutOff = 0.45; m.zOffset = -1; m.maxSimultaneousLights = 4;
  decalMats.set(id, m); return m;
}

const tq = new Quaternion(), tv = new Vector3();
export class Body {
  constructor(scene, id, g) {
    this.id = id; this.rig = buildRig(CHAR[id].body); this.sol = makeSolver(this.rig);
    const m = this.mesh = new Mesh('badan-' + id, scene), vd = new VertexData();
    vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.uvs = g.uvs; vd.indices = g.indices; vd.matricesIndices = g.mi; vd.matricesWeights = g.mw;
    vd.applyToMesh(m); m.useVertexColors = true; m.hasVertexAlpha = false; m.numBoneInfluencers = 4; m.alwaysSelectAsActiveMesh = true; m.rotationQuaternion = new Quaternion(); m.isPickable = false;
    const mm = new MultiMaterial('mm' + id, scene); mm.subMaterials = [...materials(scene), decalMat(scene, id)]; m.material = mm;
    m.subMeshes = []; g.ranges.forEach(([i0, ic, v0, vc], k) => { if (ic) new SubMesh(k, v0, vc, i0, ic, m); });
    const sk = this.skel = new Skeleton('sk' + id, 'sk' + id, scene), R = this.rig;
    this.bones = JOINTS.map(() => null);
    JOINTS.forEach((n, i) => { // matriks bind lokal
      const p = PARENT[i], q = p < 0 ? R.bindQ[i] : qmulInv(R.bindW[p], R.bindW[i]);
      const M = Matrix.Compose(Vector3.One(), new Quaternion(...q), new Vector3(...R.off[i]));
      this.bones[i] = new Bone(n, sk, p < 0 ? null : this.bones[p], M);
    });
    m.skeleton = sk;
    this.belly = [0, 0, 0]; this.hair = [0, 0, 0, 1]; this.cloth = [0, 0, 0, 1];
  }
  // channels -> tulang; grab = target tangan (ruang root)
  apply(c, grab) {
    const s = this.sol.solve(c, grab), b = this.bones, R = this.rig;
    s.lq[J.hair] = this.hair; s.lq[J.cloth] = this.cloth;
    b[0].setPosition(tv.set(s.hip[0], s.hip[1], s.hip[2]), 0);
    const o = R.off[J.belly]; b[J.belly].setPosition(tv.set(o[0] + this.belly[0], o[1] + this.belly[1], o[2] + this.belly[2]), 0);
    for (let i = 0; i < b.length; i++) { if (i === J.mouth || i === J.belly) continue; const q = s.lq[i]; b[i].setRotationQuaternion(tq.set(q[0], q[1], q[2], q[3]), 0); }
    const mo = Math.max(0, Math.min(1.25, c[40]));
    b[J.mouth].setScale(tv.set(0.82 + 0.3 * (1 - Math.abs(mo - 0.5)), 0.13 + mo * 1.05, 0.97 + mo * 0.1));
    return s;
  }
  world(i, out = []) { const p = qrot(this.q, this.sol.wp[i]); out[0] = p[0] + this.mesh.position.x; out[1] = p[1] + this.mesh.position.y; out[2] = p[2] + this.mesh.position.z; return out; }
  toLocal(p) { const m = this.mesh.position; return qrot(qinv(this.q), sub(p, [m.x, m.y, m.z])); }
  get q() { const r = this.mesh.rotationQuaternion; return [r.x, r.y, r.z, r.w]; }
  dispose() { this.mesh.material.dispose(false, false); this.mesh.dispose(); this.skel.dispose(); }
}
const qmulInv = (a, b) => { const i = qinv(a); return [i[3] * b[0] + i[0] * b[3] + i[1] * b[2] - i[2] * b[1], i[3] * b[1] - i[0] * b[2] + i[1] * b[3] + i[2] * b[0], i[3] * b[2] + i[0] * b[1] - i[1] * b[0] + i[2] * b[3], i[3] * b[3] - i[0] * b[0] - i[1] * b[1] - i[2] * b[2]]; };
