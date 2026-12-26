// The map: a three-quarter dial, read clockwise like a speedometer, of groups > bars > papers, seen through a camera that pans, zooms and turns.
// World space is centred on the pivot; the dial runs from START over the top to END, with the open quarter at the bottom. Screen = centre + k * (rotate(world, r) - (x, y)).

const TAU = Math.PI * 2;
const START = -1.25 * Math.PI, SPAN = 1.5 * Math.PI, END = START + SPAN;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const R = { hub: 172, fan: 240, arc: 392, ring: 398, label: 424 };
let INK, ACCENT, BG, BADGE, SHINE;
/** Brushed-metal ring: the light catches it at two sides. */
function sheen(c, x, y, rgb, on) {
  const g = c.createConicGradient(-2.2, x, y);
  [[0, 1], [0.13, 0.42], [0.26, 0.95], [0.4, 0.5], [0.52, 1], [0.66, 0.4], [0.8, 0.85], [1, 1]].forEach(([at, a]) => g.addColorStop(at, `rgba(${rgb},${a * on})`));
  return g;
}
/** Metal face for a landmark: a highlight at one corner, the accent, then a darker edge. */
function plate(c, x, y, r, on = 1) {
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, `rgba(${SHINE},${on})`); g.addColorStop(0.45, `rgba(${ACCENT},${on})`); g.addColorStop(1, `rgba(${ACCENT},${0.62 * on})`);
  return g;
}
/** Read the current theme's colors from the stylesheet. */
export function readColors() {
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const rgb = (hex) => (hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : hex.slice(1).match(/../g)).map((h) => parseInt(h, 16)).join(',');
  INK = rgb(v('--ink')); ACCENT = rgb(v('--accent')); BG = v('--bg'); BADGE = rgb(v('--badge-edge'));
  const [a, i] = [ACCENT, INK].map((s) => s.split(',').map(Number));
  SHINE = a.map((n, k) => Math.round(n * 0.4 + i[k] * 0.6)).join(',');
}
const MONO = '"Spline Sans Mono", ui-monospace, monospace';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** groups: [{ key, label, code, strips: [{ key, label, papers: [index] }] }], links: [[a, b, n]] */
export function buildDial(groups, links = [], extra = {}) {
  const C = SPAN * R.fan, n = groups.length;
  const gap = Math.min(16, (C * 0.2) / n), minW = Math.min(30, (C * 0.62) / n);
  let size, shape;
  const width = (g, s) => Math.max(minW, g.strips.reduce((w, st) => w + (shape.get(st) + 1) * s, 0));
  // Widen the strips until they are long enough to read, then size the cells to fill the circle.
  for (let ratio = 1; ratio < 120; ratio *= 1.2) {
    shape = new Map(groups.flatMap((g) => g.strips.map((st) => [st, Math.max(1, Math.round(Math.sqrt(st.papers.length / ratio)))])));
    let lo = 0.1, hi = 4.5;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (groups.reduce((w, g) => w + width(g, mid) + gap, 0) > C) hi = mid; else lo = mid;
    }
    const rows = Math.max(...groups.flatMap((g) => g.strips.map((st) => Math.ceil(st.papers.length / shape.get(st)))));
    size = Math.min(lo, 136 / rows);
    if (rows * lo >= 118) break;
  }
  const used = groups.reduce((w, g) => w + width(g, size) + gap, 0);
  const spare = Math.max(0, C - used) / n;
  let at = 0;
  for (const g of groups) {
    const w = width(g, size), inner = g.strips.reduce((x, st) => x + (shape.get(st) + 1) * size, 0);
    g.half = w / 2 / R.fan;
    g.a = (at + w / 2) / R.fan;
    let x = at + (w - inner) / 2;
    for (const st of g.strips) {
      st.cols = shape.get(st);
      st.w = st.cols * size;
      st.a = (x + st.w / 2 + size / 2) / R.fan;
      st.len = Math.ceil(st.papers.length / st.cols) * size;
      st.group = g;
      x += st.w + size;
    }
    g.count = g.count ?? g.strips.reduce((c, st) => c + st.papers.length, 0);
    g.r = clamp((w / R.fan) * R.hub * 0.42, 4.5, 11);
    at += w + gap + spare;
  }
  const turn = START + (gap + spare) / 2 / R.fan;
  for (const g of groups) { g.a += turn; for (const st of g.strips) st.a += turn; }
  return { groups, links: links.map(([a, b, c]) => ({ a: groups[a], b: groups[b], n: c })).sort((p, q) => q.n - p.n), size, ...extra };
}

function chord(l, at) {
  const p = polar(at(l.a.a), R.hub - l.a.r - 3), q = polar(at(l.b.a), R.hub - l.b.r - 3);
  return [p, [p[0] * 0.28, p[1] * 0.28], [q[0] * 0.28, q[1] * 0.28], q];
}
function fan(st, at) {
  const g = st.group, a = at(g.a), b = at(st.a);
  return [polar(a, R.hub + g.r + 2), polar(a, R.hub + 42), polar(b, R.fan - 42), polar(b, R.fan)];
}
const bezier = ([a, b, c, d], t) => {
  const u = 1 - t, A = u * u * u, B = 3 * u * u * t, D = 3 * u * t * t, E = t * t * t;
  return [A * a[0] + B * b[0] + D * c[0] + E * d[0], A * a[1] + B * b[1] + D * c[1] + E * d[1]];
};

export class Stage {
  constructor({ base, fx, labels, papers, onOpen, onPaper, onLab }) {
    Object.assign(this, { base, fx, labelBox: labels, papers, onOpen, onPaper, onLab });
    readColors();
    this.b = base.getContext('2d');
    this.f = fx.getContext('2d');
    this.cam = { x: 0, y: 0, k: 1, r: 0 };
    this.view = { dial: null, group: null, strip: null, names: [], paper: null };
    this.hover = null;
    this.pointer = null;
    this.pulses = [];
    this.pool = new Map();
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.listen();
    new ResizeObserver(() => this.resize()).observe(base.parentElement);
    this.resize();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- camera ----------
  resize() {
    const box = this.base.parentElement.getBoundingClientRect();
    this.W = box.width; this.H = box.height;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    for (const c of [this.base, this.fx]) { c.width = this.W * this.dpr; c.height = this.H * this.dpr; }
    if (this.view.dial && this.W) { this.tween = null; Object.assign(this.cam, this.goal()); }
    this.dirty = true;
  }
  get small() { return this.W < 720; }
  get cx() { return this.W / 2; }
  get cy() { return this.H / 2; }

  /** The open group fans out and the rest of the circle closes up to make room. */
  warp(a, e = ease(this.warpT || 0), back = false) {
    const g = this.warped;
    if (!g || !e) return a;
    const wide = this.small ? (this.W * 0.86) : this.H * 0.8, k = this.focusZoom(g);
    const f = 1 + (clamp(wide / k / (2 * g.half * R.arc), 1, 4) - 1) * e, h = g.half, H = Math.min(h * f, 2.2);
    const d = Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a)), m = Math.abs(d), rest = (Math.PI - H) / (Math.PI - h);
    const out = back ? (m <= H ? (m * h) / H : h + (m - H) / rest) : m <= h ? (m * H) / h : H + (m - h) * rest;
    return g.a + Math.sign(d) * out;
  }
  focusZoom(g) {
    const span = 2 * R.arc * Math.sin(Math.min(g.half + 0.05, 1.4));
    return this.small ? clamp(Math.min((this.W * 0.8) / span, (this.H * 0.72) / (R.arc - R.hub + 24)), 0.4, 4) : clamp(Math.min((this.W - 420) / (R.arc - R.hub + 30), (this.H * 0.82) / span), 0.5, 4.2);
  }

  wide() { return !this.small && (this.W >= 1000 || this.W > this.H * 1.2); }

  goal() {
    const { group, strip } = this.view, { W, H, small } = this;
    if (strip) {
      const d = this.disc(strip), k = clamp((Math.min(W * 0.62, H) * (small ? 0.4 : 0.27)) / d.radius, 0.6, 9);
      return { r: -Math.PI / 2 - this.warp(strip.a, 1), k, x: 0, y: -d.at + (H * (small ? 0.04 : 0.11)) / k };
    }
    if (group) {
      const k = this.focusZoom(group);
      if (small) {
        return { r: -Math.PI / 2 - group.a, k, x: 0, y: -(R.arc + R.hub - 16) / 2 - 8 / k };
      }
      return { r: -group.a, k, x: R.arc - (W / 2 - 300) / k, y: 0 };
    }
    // On a wide screen the open quarter turns to the bottom left, where the intro text sits. Elsewhere it stays at the bottom.
    const inside = document.body.classList.contains('open'), wide = !inside && this.wide();
    const low = inside ? 40 : wide ? 34 : small ? 190 : 215, top = small && inside ? 30 : H < 500 ? 84 : 100, tall = R.label * (wide ? 2 : 1 + Math.SQRT1_2);
    const k = Math.max(0.2, Math.min((small ? W - 20 : !wide && W < 1000 ? W - 60 : W - 460) / (2 * R.arc), (H - low - top) / tall));
    // Where there is room, sit a little left to clear the numbers in the right corner.
    const left = wide ? clamp(W / 2 - R.label * k - 190, 0, 90) : 0;
    return { r: wide ? Math.PI / 4 : 0, k, x: left / k, y: (H / 2 - top - (H - low - top - tall * k) / 2) / k - R.label };
  }

  show(view) {
    const old = this.view, swap = old.dial !== view.dial;
    this.view = { names: [], paper: null, ...view };
    this.hover = null;
    if (old.strip !== this.view.strip) {
      this.closing = !swap && old.strip ? { strip: old.strip, t: this.openT || 1 } : null;
      this.openT = 0;
    }
    if (swap) { this.pulses = []; this.pointed = null; this.clearLabels(); this.warped = null; this.warpT = 0; }
    if (this.view.group && this.view.group !== this.warped) { this.warped = this.view.group; this.warpT = 0; }
    const moved = swap || old.group !== view.group || old.strip !== view.strip;
    if (moved) {
      const to = this.goal(), from = { ...this.cam };
      if (swap) { from.r = to.r; from.x = to.x; from.y = to.y; from.k = to.k * (view.zoomIn === false ? 1.25 : 0.72); }
      to.r = from.r + Math.atan2(Math.sin(to.r - from.r), Math.cos(to.r - from.r));
      this.tween = { from, to, t0: performance.now(), ms: this.motion.matches ? 1 : swap ? 700 : 950 };
      if (swap) this.fade = 0;
    }
    this.dirty = true;
  }

  /** Return from a manual zoom or drag to the framing of the open level. */
  reframe() {
    this.tween = { from: { ...this.cam }, to: this.goal(), t0: performance.now(), ms: this.motion.matches ? 1 : 500 };
    this.dirty = true;
  }
  toScreen([x, y]) {
    const { cam } = this, c = Math.cos(cam.r), s = Math.sin(cam.r);
    return [this.cx + cam.k * (x * c - y * s - cam.x), this.cy + cam.k * (x * s + y * c - cam.y)];
  }
  toWorld(px, py) {
    const { cam } = this, x = (px - this.cx) / cam.k + cam.x, y = (py - this.cy) / cam.k + cam.y;
    const c = Math.cos(-cam.r), s = Math.sin(-cam.r);
    return [x * c - y * s, x * s + y * c];
  }
  zoomAt(px, py, by) {
    this.tween = null;
    const { cam } = this, home = this.goal().k, k = clamp(cam.k * by, home * 0.6, Math.max(home * 14, 6));
    cam.x += (px - this.cx) * (1 / cam.k - 1 / k);
    cam.y += (py - this.cy) * (1 / cam.k - 1 / k);
    cam.k = k;
    this.dirty = true;
  }

  // ---------- geometry ----------
  disc(st) {
    const n = st.papers.length, step = clamp(62 / Math.sqrt(n), 1.5, 14);
    return { step, radius: Math.max(26, step * Math.sqrt(n)), at: R.fan + 26 + Math.max(26, step * Math.sqrt(n)) };
  }
  cell(st, j, t = 0) {
    const s = this.view.dial.size, row = Math.floor(j / st.cols), col = j % st.cols;
    const r = R.fan + 7 + (row + 0.5) * s, x = (col - (st.cols - 1) / 2) * s, a = this.warp(st.a), c = Math.cos(a), n = Math.sin(a);
    const p = [c * r - n * x, n * r + c * x];
    if (!t) return p;
    const d = this.disc(st), rho = d.step * Math.sqrt(j + 0.5), th = j * GOLDEN + a, o = polar(a, d.at);
    return [p[0] + (o[0] + Math.cos(th) * rho - p[0]) * t, p[1] + (o[1] + Math.sin(th) * rho - p[1]) * t];
  }
  /** Papers or labs drawn inside the ring (labs view, years view). */
  inner() { return this.view.dial.inner || []; }

  hit(px, py) {
    const { dial, group, strip } = this.view, [x, y] = this.toWorld(px, py), r = Math.hypot(x, y), a = this.warp(Math.atan2(y, x), undefined, true), slack = 5 / this.cam.k;
    if (strip) {
      let best = null, near = 11 / this.cam.k;
      strip.papers.forEach((id, j) => {
        const q = this.cell(strip, j, 1), d = Math.hypot(q[0] - x, q[1] - y);
        if (d < near) { near = d; best = { paper: id, j }; }
      });
      if (best) return best;
    }
    if (!group) for (const o of this.inner()) if (Math.hypot(o.x - x, o.y - y) < o.r + slack * 0.4) return { inner: o };
    const off = (b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    for (const g of dial.groups) { const h = polar(this.warp(g.a), R.hub); if (Math.hypot(h[0] - x, h[1] - y) < g.r + slack) return { group: g }; }
    if (r < R.hub + 6 || r > R.ring) return null;
    const g = dial.groups.find((q) => off(q.a) <= q.half + 0.004);
    if (!g) return null;
    if (g === group && r > R.fan - 25) {
      const st = g.strips.reduce((m, q) => (off(q.a) < off(m.a) ? q : m));
      if (off(st.a) * R.fan < st.w / 2 + this.view.dial.size * 1.5 || r > R.fan) return { group: g, strip: st };
    }
    return { group: g };
  }

  // ---------- input ----------
  listen() {
    const el = this.fx, fingers = new Map();
    let moved = 0, pinch = 0;
    const pos = (e) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(...pos(e), Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, pos(e)); if (fingers.size === 1) moved = 0; pinch = 0; });
    el.addEventListener('pointermove', (e) => {
      const p = pos(e), last = fingers.get(e.pointerId);
      if (e.pointerType === 'mouse') this.pointer = p;
      if (!last) { this.setHover(this.hit(...p)); return; }
      moved += Math.hypot(p[0] - last[0], p[1] - last[1]);
      fingers.set(e.pointerId, p);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
        pinch = d; moved = 99;
      } else if (moved > 5) {
        this.tween = null;
        this.cam.x -= (p[0] - last[0]) / this.cam.k;
        this.cam.y -= (p[1] - last[1]) / this.cam.k;
        el.style.cursor = 'grabbing';
        this.dirty = true;
      }
    });
    const up = (e) => {
      const tap = fingers.has(e.pointerId) && fingers.size === 1 && moved <= 5 && e.type === 'pointerup';
      fingers.delete(e.pointerId); pinch = 0;
      el.style.cursor = '';
      if (tap) this.click(this.hit(...pos(e)));
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => { this.pointer = null; this.setHover(null); });
  }
  click(h) {
    if (!h) return;
    if (h.paper !== undefined) this.onPaper(h.paper);
    else if (h.inner) h.inner.lab !== undefined ? this.onLab(h.inner.lab) : this.onPaper(h.inner.paper);
    else if (h.strip) this.onOpen(h.group, h.strip);
    else if (h.group && !(h.group === this.view.group && !this.view.strip)) this.onOpen(h.group);
  }
  setHover(h) {
    const same = h?.group === this.hover?.group && h?.strip === this.hover?.strip && h?.paper === this.hover?.paper && h?.inner === this.hover?.inner;
    this.fx.style.cursor = h ? 'pointer' : '';
    if (same) return;
    this.hover = h;
    this.dirty = true;
  }

  // ---------- frame ----------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(50, now - (this.last || now));
    this.last = now;
    if (!this.view.dial || !this.W || document.hidden || document.body.classList.contains('page')) return;
    if (this.tween) {
      const { from, to, t0, ms } = this.tween, t = clamp((now - t0) / ms, 0, 1), e = ease(t);
      for (const key of ['x', 'y', 'r']) this.cam[key] = from[key] + (to[key] - from[key]) * e;
      this.cam.k = from.k * (to.k / from.k) ** e;
      if (t === 1) this.tween = null;
      this.dirty = true;
    }
    const step = this.motion.matches ? 1 : dt / 800, open = this.view.group ? 1 : 0;
    if (this.warped && this.warpT !== open) { this.warpT = clamp(this.warpT + (open ? step : -step), 0, 1); if (!this.warpT && !open) this.warped = null; this.dirty = true; }
    if (this.view.strip && this.openT < 1) { this.openT = Math.min(1, this.openT + step); this.dirty = true; }
    if (this.closing) { this.closing.t -= step * 1.6; if (this.closing.t <= 0) this.closing = null; this.dirty = true; }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + (this.motion.matches ? 1 : dt / 450)); this.base.style.opacity = this.fx.style.opacity = this.fade; }
    if (this.dirty) { this.dirty = false; this.drawBase(); this.placeLabels(); }
    this.drawFx(dt);
  }

  setWorld(c) {
    const { cam, dpr } = this, k = cam.k * dpr, cs = Math.cos(cam.r) * k, sn = Math.sin(cam.r) * k;
    c.setTransform(cs, sn, -sn, cs, (this.cx - cam.x * cam.k) * dpr, (this.cy - cam.y * cam.k) * dpr);
  }
  linked(g) {
    return this.view.dial.links.filter((l) => l.a === g || l.b === g).slice(0, 8);
  }
  /** How strongly a group is drawn, given what is open or under the pointer. */
  weight(g) {
    const { group, strip } = this.view;
    if (strip) return g === group ? 0.16 : 0.08;
    if (group) return g === group ? 1 : 0.22;
    const h = this.hover?.group;
    if (!h || h === g) return 1;
    return this.lit?.has(g) ? 0.85 : 0.3;
  }

  drawBase() {
    const c = this.b, { cam, dpr, view } = this, { dial, group, strip } = view, px = 1 / cam.k;
    const focus = group || this.hover?.group;
    const lines = focus ? this.linked(focus) : dial.links.slice(0, 46);
    this.lit = new Set(focus ? lines.map((l) => (l.a === focus ? l.b : l.a)) : []);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.base.width, this.base.height);
    this.setWorld(c);
    const at = (a) => this.warp(a);
    this.at = at;
    c.lineCap = 'round';

    // Guide rings
    c.lineWidth = px;
    c.setLineDash([px, 7 * px]);
    c.strokeStyle = `rgba(${INK},${strip ? 0.1 : 0.22})`;
    for (const r of [R.hub, R.fan]) { c.beginPath(); c.arc(0, 0, r, at(START), at(END)); c.stroke(); }
    c.setLineDash([]);
    // End stops
    c.lineWidth = 4 * px; c.strokeStyle = sheen(c, 0, 0, INK, group ? 0.3 : 0.9);
    for (const a of [START, END]) { c.beginPath(); c.moveTo(...polar(at(a), R.arc - 9)); c.lineTo(...polar(at(a), R.arc + 5)); c.stroke(); }

    // Links between groups
    const top = dial.links[0]?.n || 1;
    for (const l of lines) {
      const [p, q, s, e] = chord(l, at), w = Math.sqrt(l.n / top);
      c.beginPath(); c.moveTo(...p); c.bezierCurveTo(...q, ...s, ...e);
      c.lineWidth = (focus ? 0.8 + 1.6 * w : 0.5 + 1.3 * w) * px * (group ? 1.3 : 1);
      c.strokeStyle = `rgba(${INK},${strip ? 0.12 : focus ? 0.8 : 0.1 + 0.4 * w})`;
      c.stroke();
    }

    for (const g of dial.groups) {
      const on = this.weight(g), active = g === group || (!group && g === this.hover?.group);
      // Fans
      c.lineWidth = px * 0.9;
      for (const st of g.strips) {
        const [p, q, s, e] = fan(st, at), hot = st === strip || (g === group && this.hover?.strip === st);
        c.beginPath(); c.moveTo(...p); c.bezierCurveTo(...q, ...s, ...e);
        c.strokeStyle = hot ? `rgba(${ACCENT},1)` : `rgba(${INK},${0.42 * on})`;
        c.stroke();
      }
      // Strips
      for (const st of g.strips) {
        const t = st === strip ? ease(this.openT) : st === this.closing?.strip ? ease(this.closing.t) : 0;
        this.drawStrip(c, st, t, st === strip ? 1 : g === group && this.hover?.strip && this.hover.strip !== st && !strip ? 0.5 : on);
      }
      // Scale: one segment per group
      const ga = at(g.a), from = at(g.a - g.half), to = at(g.a + g.half);
      if (!strip || !active) {
        c.lineCap = 'butt';
        c.lineWidth = px * (active ? 5 : 3);
        c.strokeStyle = active ? `rgb(${ACCENT})` : `rgba(${INK},${0.34 * on})`;
        c.beginPath(); c.arc(0, 0, R.arc, from, to); c.stroke();
        c.lineCap = 'round';
      }
      // Hub
      const [hx, hy] = polar(ga, R.hub);
      c.fillStyle = BG;
      c.beginPath(); c.arc(hx, hy, g.r, 0, TAU); c.fill();
      c.lineWidth = px * (active ? 2.4 : 1.9);
      c.strokeStyle = sheen(c, hx, hy, active ? ACCENT : INK, active ? 1 : on);
      c.stroke();
      const spoken = g.r * cam.k > 12.5 || dial.codes;
      if (!spoken) { c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(hx, hy, g.r * 0.3, 0, TAU); c.fill(); }
      else {
        const text = Math.min((g.r * cam.k * 1.62) / (g.code.length * 0.62), 14);
        c.save(); c.translate(hx, hy); c.rotate(-cam.r); c.scale(px, px);
        c.fillStyle = active ? `rgb(${ACCENT})` : `rgba(${INK},${on})`;
        c.font = `600 ${text}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(g.code, 0, 0.5); c.restore();
      }
    }

    if (strip) {
      const o = polar(at(strip.a), this.disc(strip).at), e = polar(at(strip.a), R.fan);
      c.strokeStyle = `rgba(${ACCENT},.75)`; c.lineWidth = px;
      c.beginPath(); c.moveTo(...e); c.lineTo(...o); c.stroke();
      c.beginPath(); c.arc(...o, 5 * px, 0, TAU); c.stroke();
    } else if (!group) this.drawInner(c, px);
  }

  drawStrip(c, st, t, on) {
    const { cam } = this, sa = this.at(st.a), s = this.view.dial.size, mid = this.toScreen(polar(sa, R.fan + st.len / 2)), reach = (Math.max(st.len, st.w) * cam.k) / 2 + 20;
    if (!t && (mid[0] < -reach || mid[1] < -reach || mid[0] > this.W + reach || mid[1] > this.H + reach)) return;
    if (!t && s * cam.k < 5) { // far away: one solid bar
      const r = R.fan + 7, w = Math.max(st.w * 0.7, 1.6 / cam.k);
      c.beginPath(); c.moveTo(...polar(sa, r + w / 2)); c.lineTo(...polar(sa, r + Math.max(st.len - w / 2, w / 2 + 0.1)));
      c.lineWidth = w;
      c.strokeStyle = `rgba(${INK},${0.62 * on})`;
      c.stroke();
      return;
    }
    const d = t ? this.disc(st) : null, big = t ? s * 0.62 * (1 - t) + Math.min(d.step * 0.95, 9 / cam.k) * t : s * 0.62;
    if (t > 0.4) {
      const o = polar(sa, d.at);
      c.beginPath();
      st.papers.forEach((_, j) => { c.moveTo(...o); c.lineTo(...this.cell(st, j, t)); });
      c.lineWidth = 0.5 / cam.k; c.strokeStyle = `rgba(${INK},${clamp(9 / Math.sqrt(st.papers.length + 40), 0.12, 0.5) * (t - 0.4)})`; c.stroke();
    }
    const cs = Math.cos(sa), sn = Math.sin(sa), chosen = this.view.paper, over = this.hover?.paper;
    const passes = [[0.42, 0.62, []], [0.66, 0.9, []], [1, 1.25, []], [1, 1.45, []]], round = big * cam.k > 4;
    st.papers.forEach((id, j) => { const p = this.papers[id]; passes[p.landmark ? 3 : p.cites >= 5000 ? 2 : p.cites >= 1000 ? 1 : 0][2].push(j); });
    passes.forEach(([alpha, size, list], i) => {
      c.fillStyle = `rgba(${i === 3 ? ACCENT : INK},${alpha * on})`;
      const h = (big * size) / 2, ax = cs * h, ay = sn * h;
      c.beginPath();
      for (const j of list) {
        const [x, y] = this.cell(st, j, t);
        if (t && i === 3) { c.fill(); c.beginPath(); c.fillStyle = plate(c, x, y, h, on); }
        if (round) { c.moveTo(x + h, y); c.arc(x, y, h, 0, TAU); continue; }
        c.moveTo(x + ax - ay, y + ay + ax); c.lineTo(x - ax - ay, y - ay + ax); c.lineTo(x - ax + ay, y - ay - ax); c.lineTo(x + ax + ay, y + ay - ax); c.closePath();
      }
      c.fill();
    });
    if (t) for (const id of new Set([chosen, over])) {
      const j = st.papers.indexOf(id);
      if (j < 0) continue;
      const [x, y] = this.cell(st, j, t);
      c.strokeStyle = `rgb(${ACCENT})`; c.lineWidth = 2 / cam.k;
      c.beginPath(); c.arc(x, y, Math.max(big, 7 / cam.k), 0, TAU); c.stroke();
    }
  }

  drawInner(c, px) {
    const over = this.hover?.inner;
    for (const o of this.inner()) {
      const hot = o === over;
      c.beginPath(); c.arc(o.x, o.y, o.r, 0, TAU);
      if (o.paper !== undefined) { c.fillStyle = plate(c, o.x, o.y, o.r); c.fill(); if (hot) { c.lineWidth = px; c.strokeStyle = `rgb(${INK})`; c.beginPath(); c.arc(o.x, o.y, o.r + 3 * px, 0, TAU); c.stroke(); } continue; }
      c.fillStyle = hot ? `rgb(${ACCENT})` : `rgba(${BADGE},${0.28 + (o.lab % 5) * 0.11})`;
      c.fill();
      c.lineWidth = px * 0.8; c.strokeStyle = `rgba(${INK},${hot ? 1 : 0.4})`; c.stroke();
      if (o.r * this.cam.k > 7.5) {
        c.fillStyle = hot ? BG : `rgb(${INK})`;
        c.save(); c.translate(o.x, o.y); c.rotate(-this.cam.r); c.scale(px, px);
        c.font = `600 ${Math.min(13, (o.r * this.cam.k * 1.5) / (o.text.length * 0.62))}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.text, 0, 0.5); c.restore();
      }
    }
  }
  drawFx(dt) {
    const c = this.f, { dpr, cam, view } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    if (!view.group) this.drawNeedle(c, dt);
    if (this.motion.matches) return;
    const focus = view.group || this.hover?.group;
    const lines = focus ? this.linked(focus) : view.dial.links.slice(0, 46);
    if (this.pulses.length < 26 && Math.random() < 0.2) {
      const across = lines.length && Math.random() < 0.6;
      if (across) { const l = lines[(Math.random() * lines.length) | 0], path = chord(l, this.at); this.pulses.push({ path: Math.random() < 0.5 ? path : path.reverse(), t: 0, v: 0.25 + Math.random() * 0.2, g: l.a, h: l.b }); }
      else { const gs = view.group ? [view.group] : view.dial.groups, g = gs[(Math.random() * gs.length) | 0]; this.pulses.push({ path: fan(g.strips[(Math.random() * g.strips.length) | 0], this.at), t: 0, v: 0.5, g, h: g }); }
    }
    c.fillStyle = `rgb(${ACCENT})`;
    this.pulses = this.pulses.filter((p) => {
      p.t += (p.v * dt) / 1000;
      if (focus && p.g !== focus && p.h !== focus) return false;
      const [x, y] = this.toScreen(bezier(p.path, Math.min(1, p.t)));
      c.globalAlpha = Math.min(1, 6 * p.t, 6 * (1 - p.t)) * (view.strip ? 0.5 : 1);
      c.beginPath(); c.arc(x, y, clamp(cam.k * 1.3, 1.5, 2.6), 0, TAU); c.fill();
      return p.t < 1;
    });
    c.globalAlpha = 1;
  }

  /** The needle turns to the group under the pointer and stays there. */
  drawNeedle(c, dt) {
    const { dial } = this.view, to = this.warp((this.hover?.group || this.pointed || dial.groups[dial.groups.length >> 1]).a);
    if (this.hover?.group) this.pointed = this.hover.group;
    this.needle = this.needle === undefined || this.motion.matches ? to : this.needle + (to - this.needle) * Math.min(1, dt / 110);
    const o = this.toScreen([0, 0]), tip = this.toScreen(polar(this.needle, dial.inner ? 36 : R.hub - 18)), a = this.needle + this.cam.r, r = clamp(this.cam.k * 5, 3, 9), side = polar(a + Math.PI / 2, r * 0.42);
    c.fillStyle = `rgb(${ACCENT})`;
    c.beginPath(); c.moveTo(o[0] + side[0], o[1] + side[1]); c.lineTo(...tip); c.lineTo(o[0] - side[0], o[1] - side[1]); c.fill();
    c.fillStyle = BG; c.lineWidth = 2; c.strokeStyle = sheen(c, ...o, INK, 1);
    c.beginPath(); c.arc(...o, r, 0, TAU); c.fill(); c.stroke();
  }

  // ---------- labels: real buttons, so they can be focused and read ----------
  clearLabels() { for (const l of this.pool.values()) l.el.remove(); this.pool.clear(); }
  label(id, title, sub, act) {
    let l = this.pool.get(id);
    if (!l) {
      const el = document.createElement('button');
      el.className = 'label'; el.type = 'button';
      const name = document.createElement('b'), small = document.createElement('span');
      el.append(name, small);
      this.labelBox.append(el);
      l = { el, name, small };
      this.pool.set(id, l);
    }
    if (l.title !== title || l.sub !== sub) { l.name.textContent = title; l.small.textContent = sub; l.title = title; l.sub = sub; l.w = l.el.offsetWidth; }
    l.el.onclick = act.click;
    l.el.onpointerenter = l.el.onfocus = () => this.setHover(act.hover);
    l.el.onpointerleave = l.el.onblur = () => this.setHover(null);
    l.used = true;
    return l;
  }
  placeLabels() {
    const { dial, group, strip, names } = this.view, { cam, W, H, small } = this, items = [];
    for (const l of this.pool.values()) l.used = false;
    const settled = !this.tween || (performance.now() - this.tween.t0) / this.tween.ms > 0.55;

    if (strip && !small && settled) {
      const mid = this.toScreen(polar(this.at(strip.a), this.disc(strip).at)), rad = this.disc(strip).radius * cam.k;
      const spots = names.map((id) => ({ id, j: strip.papers.indexOf(id) })).filter((s) => s.j >= 0).map((s) => ({ ...s, p: this.toScreen(this.cell(strip, s.j, 1)) }));
      const byX = [...spots].sort((a, b) => a.p[0] - b.p[0]), half = Math.ceil(byX.length / 2);
      [byX.slice(0, half), byX.slice(half)].forEach((side, right) => {
        side.sort((a, b) => a.p[1] - b.p[1]).forEach((s, i) => {
          const paper = this.papers[s.id], x = mid[0] + (right ? 1 : -1) * (rad + 46), y = mid[1] + (i - (side.length - 1) / 2) * 31;
          items.push({ id: `p${s.id}`, title: paper.title, sub: `${paper.date.slice(0, 4)} · ${paper.cites.toLocaleString('en')} citations`, x, y, align: right ? 0 : 1, from: s.p, paper: s.id, hover: { paper: s.id, j: s.j }, click: () => this.onPaper(s.id) });
        });
      });
    } else if (group && !strip && !small && settled) {
      const list = group.strips.map((st) => ({ st, p: this.toScreen(polar(this.at(st.a), R.fan + 10 + st.len)), y: this.toScreen(polar(this.at(st.a), R.fan))[1] })).sort((a, b) => a.y - b.y);
      list.forEach(({ st, p }, i) => items.push({ order: i, id: `s${st.key}`, title: st.label, sub: `${st.papers.length.toLocaleString('en')} papers`, x: this.cx + cam.k * (R.arc - cam.x) + 14, y: p[1], align: 0, from: p, hover: { group, strip: st }, click: () => this.onOpen(group, st) }));
      this.spread(items, 33, 90, H - 24);
    } else if (!group) {
      const sides = [[], []], mid = this.toScreen([0, 0]);
      for (const g of dial.groups) {
        const p = this.toScreen(polar(this.at(g.a), R.label)), from = this.toScreen(polar(this.at(g.a), R.arc + 3)), right = p[0] >= mid[0] ? 1 : 0, over = this.hover?.group;
        const l = over && over !== g ? dial.links.find((q) => (q.a === g && q.b === over) || (q.b === g && q.a === over)) : null;
        const shared = l && this.lit.has(g);
        sides[right].push({ id: `g${g.key}`, title: g.label, sub: shared ? `${l.n.toLocaleString('en')} shared papers` : g.sub, x: p[0], y: p[1], align: right ? 0 : 1, from, dim: over && over !== g && !this.lit.has(g), hot: over === g, shared, hover: { group: g }, click: () => this.onOpen(g) });
      }
      const rl = R.label * cam.k, low = H - 22, narrow = W < 1000 && !this.wide(), tight = !narrow && sides.some((side) => side.length * 33 > low - 84);
      for (const side of sides) {
        // On a narrow screen the names stack above the dial, and only those that fit across are shown.
        if (narrow) side.splice(0, side.length, ...side.filter((it) => (it.align ? it.x : W - it.x) > it.title.length * 7.4 + 8).sort((a, b) => a.y - b.y).slice(0, Math.max(2, Math.floor((mid[1] - rl - 90) / 34))));
        for (const it of side) it.row = tight;
        this.spread(side, narrow ? 34 : tight ? 22 : 33, narrow ? 100 : 84, narrow ? mid[1] - rl : low);
        for (const it of side) { const dy = it.y - mid[1], out = Math.sqrt(Math.max(0, rl * rl - dy * dy)); if (it.align === 0) it.x = Math.max(it.x, mid[0] + out, mid[0] + 9); else it.x = Math.min(it.x, mid[0] - out, mid[0] - 9); }
        items.push(...side);
      }
    }

    // The count sits in the open quarter.
    const pivot = this.toScreen([0, 0]), open = polar(Math.PI / 2 + cam.r, clamp(cam.k * 100, 52, 84));
    document.getElementById('center').style.transform = `translate(${Math.round(pivot[0] + open[0])}px,${Math.round(pivot[1] + open[1])}px)`;
    const c = this.b;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.setLineDash([2, 3]);
    c.lineWidth = 1;
    // Zoomed in past the overview, the corner text makes way for the map.
    const away = !group && this.cam.k > this.goal().k * 1.12;
    document.body.classList.toggle('away', away);
    const boxes = [], corners = group || away ? [] : this.corners();
    for (const it of items) {
      const l = this.label(it.id, it.title, it.sub, it);
      if (l.row !== it.row) { l.row = it.row; l.room = 0; l.el.style.maxWidth = ''; l.el.hidden = false; // measure it whole
        l.el.classList.toggle('row', Boolean(it.row)); l.w = l.el.offsetWidth; }
      // Shorten a label rather than let it run into the text in the corners.
      const block = small ? null : corners.find((b) => it.y + 16 > b.top && (it.align === 0 ? b.left > it.x : it.align === 1 && b.right < it.x));
      const room = block ? Math.max(0, (it.align === 0 ? block.left - it.x : it.x - block.right) - 14) : 9999, w = Math.min(l.w, room);
      if (l.room !== room) { l.room = room; l.el.style.maxWidth = block ? `${room}px` : ''; }
      const left = it.x - w * it.align, box = [left, it.y - 14, left + w, it.y + 14];
      const clash = small && boxes.some((b) => box[0] < b[2] + 6 && box[2] + 6 > b[0] && box[1] < b[3] && box[3] > b[1]);
      const out = left < 4 || box[2] > W - 4 || it.y < 68 || it.y > H - 12 || clash || (block && w < 50);
      l.el.hidden = out;
      if (out) continue;
      boxes.push(box);
      l.el.className = `label${it.row ? ' row' : ''}${it.dim ? ' dim' : ''}${it.hot ? ' hot' : ''}${it.shared ? ' shared' : ''}${it.paper !== undefined && it.paper === this.view.paper ? ' hot' : ''}`;
      l.el.style.textAlign = it.align === 1 ? 'right' : it.align === 0 ? 'left' : 'center';
      l.el.style.transform = `translate(${Math.round(left)}px,${Math.round(it.y - 14)}px)`;
      c.strokeStyle = it.hot ? `rgb(${ACCENT})` : `rgba(${INK},${it.dim ? 0.12 : 0.32})`;
      c.beginPath(); c.moveTo(...it.from); c.lineTo(it.x + (it.align === 1 ? 5 : -5), it.y - (it.row ? 5 : 0)); c.stroke();
    }
    c.setLineDash([]);
    for (const [id, l] of this.pool) if (!l.used) { l.el.remove(); this.pool.delete(id); }

    // The one paper under the pointer always gets a name.
    const over = this.hover?.paper ?? this.hover?.inner?.paper, lab = this.hover?.inner?.lab;
    this.onTip?.(over !== undefined ? { paper: over } : lab !== undefined ? { lab } : null, this.pointer);
  }
  corners() {
    const at = this.base.parentElement.getBoundingClientRect();
    return ['intro', 'stats'].map((id) => document.getElementById(id).getBoundingClientRect()).filter((b) => b.width).map((b) => ({ left: b.left - at.left, right: b.right - at.left, top: b.top - at.top }));
  }
  /** Push labels apart vertically, keeping their order. */
  spread(list, gap, top, bottom) {
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.y - b.y);
    if (list.length < 2) return;
    gap = Math.min(gap, (bottom - top) / list.length);
    for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + gap);
    const extra = list.at(-1).y - bottom;
    if (extra > 0) { list.at(-1).y = bottom; for (let i = list.length - 2; i >= 0; i--) list[i].y = Math.min(list[i].y, list[i + 1].y - gap); }
  }
}

/** Pack circles in rings inside the hub ring, biggest outside. items: [{ weight, text, lab }] */
export function packRings(items, outer = R.hub - 24, inner = 42) {
  const out = [], top = Math.sqrt(items[0]?.weight || 1);
  let i = 0, edge = outer;
  while (i < items.length && edge > inner) {
    const r = clamp((Math.sqrt(items[i].weight) / top) * 9, 2.1, 9), mid = edge - r, room = Math.max(1, Math.floor((SPAN * mid) / (r * 2.3)));
    for (let j = 0; j < room && i < items.length; j++, i++) { const [x, y] = polar(START + ((j + 0.5) / room) * SPAN, mid); out.push({ ...items[i], x, y, r }); }
    edge -= r * 2.3;
  }
  return out;
}
/** Stack dots inward from a group's hub. */
export function stackDots(group, ids) {
  return ids.map((paper, i) => { const [x, y] = polar(group.a, R.hub - 19 - i * 8.5); return { x, y, r: 3, paper }; });
}
export const HUB = R.hub;
