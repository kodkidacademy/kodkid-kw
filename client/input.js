// Input: keyboard, gamepad, dan sentuh (joystick virtual + tombol). Semua jadi satu bentuk.
const KEY = { KeyJ: 'a', KeyK: 'g', KeyL: 'b', KeyE: 'u', Space: 's', KeyT: 't', KeyU: 's' };
const PAD = { 2: 'a', 3: 'g', 1: 'b', 0: 'u', 5: 's', 4: 't' };

export class Input {
  constructor(root, onPress) {
    this.k = new Set(); this.press = []; this.joy = { x: 0, z: 0, on: false }; this.tb = false; this.pad = {}; this.on = false; this.onPress = onPress; this.root = root; this.touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
    addEventListener('keydown', (e) => { if (!this.on || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; this.k.add(e.code); if (KEY[e.code] || e.code.startsWith('Arrow')) e.preventDefault(); if (!e.repeat && KEY[e.code]) this.hit(KEY[e.code]); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.resetJoy(); });
    const j = root.querySelector('#joy'), z = root.querySelector('#joyzone'), nub = j.querySelector('i'); let id = null, cx = 0, cy = 0; const R = 52;
    z.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; z.setPointerCapture(id); cx = e.clientX; cy = e.clientY; j.style.left = cx + 'px'; j.style.top = cy + 'px'; j.classList.add('on'); this.joy.on = true; move(e); e.preventDefault(); });
    const move = (e) => { if (e.pointerId !== id) return; let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y); if (l > R) { if (l > R * 1.6) { cx += (x / l) * (l - R * 1.6); cy += (y / l) * (l - R * 1.6); j.style.left = cx + 'px'; j.style.top = cy + 'px'; } x *= R / l; y *= R / l; } nub.style.transform = `translate(${x}px,${y}px)`; const m = Math.min(1, l / R), d = l || 1; const k = m < 0.18 ? 0 : m; this.joy.x = ((e.clientX - cx) / d) * k; this.joy.z = (-(e.clientY - cy) / d) * k; this.joy.run = l > R * 1.02; j.classList.toggle('run', this.joy.run); };
    z.addEventListener('pointermove', move); const up = (e) => { if (e.pointerId !== id) return; id = null; this.resetJoy(); }; z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); this.resetJoy = () => { this.joy.x = this.joy.z = 0; this.joy.run = this.joy.on = false; nub.style.transform = ''; j.classList.remove('on', 'run'); j.style.left = j.style.top = ''; };
    root.querySelectorAll('[data-b]').forEach((b) => { const k = b.dataset.b; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); b.setPointerCapture(e.pointerId); if (k === 'b') this.tb = true; this.hit(k); }); const off = () => { b.classList.remove('on'); if (k === 'b') this.tb = false; }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
  }
  hit(k) { if (!this.on) return; this.press.push(k); this.onPress?.(k); }
  enable(v) { this.on = v; this.k.clear(); this.press.length = 0; this.tb = false; this.resetJoy(); }
  read() {
    const K = this.k, h = (...c) => c.some((q) => K.has(q)); let x = (h('KeyD', 'ArrowRight') ? 1 : 0) - (h('KeyA', 'ArrowLeft') ? 1 : 0), z = (h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0), r = h('ShiftLeft', 'ShiftRight'), b = h('KeyL') || this.tb;
    if (this.joy.on) { x = this.joy.x; z = this.joy.z; r = r || this.joy.run; }
    for (const g of navigator.getGamepads?.() ?? []) { if (!g || !g.connected) continue; const ax = g.axes[0] ?? 0, az = -(g.axes[1] ?? 0); if (Math.hypot(ax, az) > 0.22) { x = ax; z = az; r = r || (g.buttons[7]?.pressed ?? false) || Math.hypot(ax, az) > 0.97; } if (g.buttons[1]?.pressed) b = true; for (const i in PAD) { const d = g.buttons[i]?.pressed, p = `${g.index}:${i}`; if (d && !this.pad[p]) this.hit(PAD[i]); this.pad[p] = d; } }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } const o = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, r: r ? 1 : 0, b: b ? 1 : 0, p: this.press.splice(0) }; return o;
  }
}
