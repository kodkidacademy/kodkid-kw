// Efek partikel ringan: debu, percikan, api, uang, minyak, serpihan, konfeti.
import { ParticleSystem, DynamicTexture, Vector3, Color4, MeshBuilder, PBRMaterial, Color3, StandardMaterial, Quaternion } from './bjs.js';
const BEAM = { ak47: [[1, 0.85, 0.4], 0.03, 0.09], laser: [[1, 0.15, 0.1], 0.075, 0.28], repulsor: [[0.7, 0.95, 1], 0.12, 0.16] };

export class Fx {
  constructor(scene, low) {
    this.s = scene; this.k = low ? 0.5 : 1; const tex = (n, f) => { const t = new DynamicTexture(n, 64, scene, false), g = t.getContext(); g.clearRect(0, 0, 64, 64); f(g); t.hasAlpha = true; t.update(); return t; };
    const soft = tex('p1', (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const note = tex('p2', (g) => { g.fillStyle = '#d4514a'; g.fillRect(4, 18, 56, 28); g.fillStyle = '#f6e3d6'; g.fillRect(8, 22, 48, 20); g.fillStyle = '#b5352f'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('100', 32, 38); });
    const sq = tex('p3', (g) => { g.fillStyle = '#fff'; g.fillRect(8, 20, 48, 24); });
    const mk = (n, t, cap, o) => { const p = new ParticleSystem(n, cap, scene); p.particleTexture = t; p.emitter = new Vector3(); p.minEmitBox = new Vector3(-0.05, -0.05, -0.05); p.maxEmitBox = new Vector3(0.05, 0.05, 0.05); p.emitRate = 0; p.manualEmitCount = 0; p.updateSpeed = 1 / 60; p.blendMode = o.add ? ParticleSystem.BLENDMODE_ONEONE : ParticleSystem.BLENDMODE_STANDARD; [p.minSize, p.maxSize] = o.size; [p.minLifeTime, p.maxLifeTime] = o.life; [p.minEmitPower, p.maxEmitPower] = o.pow; p.gravity = new Vector3(0, o.g ?? 0, 0); p.direction1 = new Vector3(-1, o.up?.[0] ?? -0.4, -1); p.direction2 = new Vector3(1, o.up?.[1] ?? 1, 1); p.color1 = new Color4(...o.c1); p.color2 = new Color4(...o.c2); p.colorDead = new Color4(...o.c3); if (o.spin) { p.minAngularSpeed = -o.spin; p.maxAngularSpeed = o.spin; p.maxInitialRotation = 6; } if (o.grow) { p.addSizeGradient(0, o.size[0], o.size[1]); p.addSizeGradient(1, o.size[0] * o.grow, o.size[1] * o.grow); } p.start(); return p; };
    this.p = {
      dust: mk('dust', soft, 90, { size: [0.2, 0.45], life: [0.35, 0.8], pow: [0.6, 2], up: [0.05, 0.5], c1: [0.8, 0.78, 0.74, 0.28], c2: [0.7, 0.68, 0.64, 0.2], c3: [0.6, 0.6, 0.6, 0], grow: 2.2 }),
      spark: mk('spark', soft, 70, { add: 1, size: [0.05, 0.14], life: [0.1, 0.28], pow: [2, 5], c1: [1, 0.95, 0.7, 1], c2: [1, 0.7, 0.3, 1], c3: [0.4, 0.1, 0, 0], g: -4 }),
      sweat: mk('sweat', soft, 60, { size: [0.02, 0.05], life: [0.25, 0.5], pow: [1.5, 3.5], c1: [0.85, 0.92, 1, 0.8], c2: [0.7, 0.8, 0.9, 0.7], c3: [0.7, 0.8, 0.9, 0], g: -8, up: [0, 1.4] }),
      fire: mk('fire', soft, 220, { add: 1, size: [0.12, 0.34], life: [0.18, 0.45], pow: [0.4, 1.2], c1: [1, 0.6, 0.15, 0.9], c2: [1, 0.3, 0.05, 0.8], c3: [0.2, 0.02, 0, 0], g: 3.5, up: [0.4, 1.6] }),
      money: mk('money', note, 120, { size: [0.14, 0.2], life: [1.3, 2.6], pow: [1, 3.6], c1: [1, 1, 1, 1], c2: [1, 0.92, 0.9, 1], c3: [1, 1, 1, 0], g: -2.4, up: [0.5, 2], spin: 5 }),
      chip: mk('chip', sq, 80, { size: [0.05, 0.16], life: [0.5, 1], pow: [2, 5], c1: [0.62, 0.42, 0.22, 1], c2: [0.45, 0.3, 0.15, 1], c3: [0.4, 0.25, 0.1, 0], g: -9, up: [0.2, 2], spin: 9 }),
      oil: mk('oil', soft, 120, { size: [0.05, 0.16], life: [0.35, 0.7], pow: [2, 4.5], c1: [0.95, 0.68, 0.12, 0.95], c2: [0.85, 0.5, 0.06, 0.9], c3: [0.7, 0.4, 0.05, 0], g: -8, up: [0.2, 1.2] }),
      brown: mk('brown', soft, 60, { size: [0.06, 0.2], life: [0.25, 0.6], pow: [1.5, 4], c1: [0.42, 0.26, 0.15, 0.95], c2: [0.6, 0.35, 0.16, 0.9], c3: [0.4, 0.2, 0.1, 0], g: -7, up: [0.1, 1.5] }),
      green: mk('green', soft, 60, { add: 1, size: [0.05, 0.16], life: [0.4, 0.9], pow: [0.3, 1.1], c1: [0.3, 1, 0.35, 0.8], c2: [0.2, 0.8, 0.5, 0.6], c3: [0, 0.2, 0.05, 0], g: 1.2, up: [0.3, 1] }),
      web: mk('web', soft, 80, { size: [0.05, 0.12], life: [0.3, 0.7], pow: [0.8, 2.4], c1: [1, 1, 1, 0.95], c2: [0.9, 0.9, 0.92, 0.85], c3: [1, 1, 1, 0], g: -3, up: [0, 1] }),
      kain: mk('kain', sq, 90, { size: [0.12, 0.26], life: [0.6, 1.2], pow: [1.5, 4], c1: [0.85, 0.3, 0.28, 1], c2: [0.3, 0.45, 0.85, 1], c3: [0.85, 0.85, 0.5, 0], g: -6, up: [0.2, 1.2], spin: 7 }),
      conf: mk('conf', sq, 260, { size: [0.05, 0.12], life: [2, 3.6], pow: [1, 5], c1: [1, 0.85, 0.2, 1], c2: [0.9, 0.2, 0.2, 1], c3: [0.2, 0.6, 1, 0], g: -2, up: [0.2, 2], spin: 8 }),
    };
    this.balls = new Map(); this.pud = new Map(); this.rings = []; this.beams = [];
    this.pm = new PBRMaterial('minyak', scene); this.pm.albedoColor = new Color3(0.5, 0.26, 0.02); this.pm.roughness = 0.08; this.pm.metallic = 0.1; this.pm.alpha = 0.72; this.pm.zOffset = -2;
    this.rm = new StandardMaterial('gel', scene); this.rm.disableLighting = true; this.rm.emissiveColor = new Color3(1, 0.85, 0.5); this.rm.alphaMode = 1;
  }
  emit(k, x, y, z, n) { const p = this.p[k]; p.emitter.set(x, y, z); p.manualEmitCount = Math.max(1, Math.round(n * this.k)) + Math.max(0, p.manualEmitCount); }
  ring(x, y, z, size) { const m = MeshBuilder.CreateTorus('gel', { diameter: 1, thickness: 0.07, tessellation: 28 }, this.s), mt = this.rm.clone('g'); m.material = mt; m.position.set(x, y + 0.05, z); m.scaling.setAll(0.2); this.rings.push({ m, mt, t: 0, size }); }
  beam(x0, y0, z0, x1, y1, z1, kind) { // garis tembakan / sinar yang cepat memudar
    const [c, w, life] = BEAM[kind] || BEAM.ak47, d = new Vector3(x1 - x0, y1 - y0, z1 - z0), l = d.length(); if (l < 0.05) return;
    const m = MeshBuilder.CreateCylinder('sinar', { height: 1, diameter: 1, tessellation: 8 }, this.s), mt = this.rm.clone('s'); mt.emissiveColor = new Color3(...c); m.material = mt; m.isPickable = false;
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.scaling.set(w, l, w); m.rotationQuaternion = new Quaternion(); Quaternion.FromUnitVectorsToRef(Vector3.Up(), d.normalize(), m.rotationQuaternion);
    this.beams.push({ m, mt, t: 0, life, w }); this.emit('spark', x0, y0, z0, kind === 'ak47' ? 3 : 6);
  }
  boom(x, y, z) { this.emit('fire', x, y + 0.3, z, 90); this.emit('dust', x, y, z, 40); this.emit('spark', x, y + 0.4, z, 40); this.ring(x, y, z, 5); }
  sync(list, pud, props) {
    const seen = new Set(); for (const [id, x, y, z, kind = 'bola', yaw = 0] of list) { seen.add(id); let b = this.balls.get(id); if (!b) { b = { m: props.make(kind), kind, x, y, z, yaw }; b.m.position.set(x, y, z); this.balls.set(id, b); } b.x = x; b.y = y; b.z = z; b.yaw = yaw; } for (const [id, b] of this.balls) if (!seen.has(id)) { b.m.dispose(); this.balls.delete(id); }
    const sp = new Set(); for (const [id, x, zone, z, r, t] of pud) { sp.add(id); let m = this.pud.get(id); if (!m) { m = MeshBuilder.CreateDisc('minyak', { radius: r, tessellation: 26 }, this.s); m.rotation.x = Math.PI / 2; m.position.set(x, zone + 0.012, z); m.material = this.pm; m.scaling.setAll(0.2); this.pud.set(id, m); } const k = Math.min(1, t * 0.8); m.scaling.x += (k * 1.1 - m.scaling.x) * 0.2; m.scaling.y += (k * 0.92 - m.scaling.y) * 0.2; } for (const [id, m] of this.pud) if (!sp.has(id)) { m.dispose(); this.pud.delete(id); }
  }
  update(dt) {
    for (const b of this.balls.values()) {
      const p = b.m.position, k = 1 - Math.exp(-18 * dt), q = b.m.rotationQuaternion; p.x += (b.x - p.x) * k; p.y += (b.y - p.y) * k; p.z += (b.z - p.z) * k; b.a = (b.a || 0) + dt * (b.kind === 'pisau' ? 22 : 9);
      if (b.kind === 'bola') { q.set(Math.sin(b.a / 2), 0, 0, Math.cos(b.a / 2)); if (Math.random() < 0.6) this.emit('fire', p.x, p.y, p.z, 3); }
      else if (b.kind === 'roket') { q.set(0, Math.sin(b.yaw / 2), 0, Math.cos(b.yaw / 2)); this.emit('fire', p.x - Math.sin(b.yaw) * 0.3, p.y, p.z - Math.cos(b.yaw) * 0.3, 2); if (Math.random() < 0.5) this.emit('dust', p.x, p.y, p.z, 1); }
      else if (b.kind === 'pisau') q.set(0, Math.sin(b.a / 2), 0, Math.cos(b.a / 2));
      else { q.set(0, Math.sin(b.a / 4), 0, Math.cos(b.a / 4)); if (Math.random() < 0.3) this.emit('web', p.x, p.y, p.z, 1); }
    }
    this.beams = this.beams.filter((b) => { b.t += dt; const u = b.t / b.life; b.mt.alpha = Math.max(0, 1 - u); b.m.scaling.x = b.m.scaling.z = b.w * (1 + u * 0.6); if (u >= 1) { b.mt.dispose(); b.m.dispose(); return false; } return true; });
    this.rings = this.rings.filter((r) => { r.t += dt; const u = r.t / 0.45; r.m.scaling.set(0.2 + u * r.size, 1, 0.2 + u * r.size); r.mt.alpha = Math.max(0, 0.7 * (1 - u)); if (u >= 1) { r.mt.dispose(); r.m.dispose(); return false; } return true; });
  }
  clear() { this.sync([], [], null); for (const b of this.beams) { b.mt.dispose(); b.m.dispose(); } this.beams = []; }
}
