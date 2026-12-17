/**
 * Low-allocation fixed spatial grid for map label collision.
 * Coordinates use a center-point rectangle: (x, y, w, h).
 */
export class LabelLayout {
  constructor(width, height, cellSize = 64) {
    this._cs = cellSize > 0 ? cellSize | 0 : 64;
    this._buf = new Float32Array(256); // [l,t,r,b] per rect
    this._stamp = new Uint32Array(64); // per-rect query stamp
    this._stampId = 1;
    this._count = 0;
    this._grid = [];
    this._cols = 0;
    this._rows = 0;
    this._w = 0;
    this._h = 0;
    this.reset(width, height);
  }

  reset(width, height) {
    this._w = +width || 0;
    this._h = +height || 0;
    const cs = this._cs;
    const cols = Math.max(1, ((this._w + cs - 1) / cs) | 0);
    const rows = Math.max(1, ((this._h + cs - 1) / cs) | 0);
    const n = cols * rows;
    const grid = this._grid;
    if (grid.length < n) {
      for (let i = grid.length; i < n; i++) grid[i] = [];
    }
    for (let i = 0; i < n; i++) grid[i].length = 0;
    grid.length = n;
    this._cols = cols;
    this._rows = rows;
    this._count = 0;
  }

  _grow() {
    const next = new Float32Array(this._buf.length * 2);
    next.set(this._buf);
    this._buf = next;
    const ns = new Uint32Array(this._stamp.length * 2);
    ns.set(this._stamp);
    this._stamp = ns;
  }

  _insert(l, t, r, b) {
    if (this._count * 4 >= this._buf.length) this._grow();
    const id = this._count++;
    const o = id * 4;
    const buf = this._buf;
    buf[o] = l;
    buf[o + 1] = t;
    buf[o + 2] = r;
    buf[o + 3] = b;

    const cs = this._cs;
    let c0 = (l / cs) | 0;
    let r0 = (t / cs) | 0;
    let c1 = (r / cs) | 0;
    let r1 = (b / cs) | 0;
    if (c0 < 0) c0 = 0;
    if (r0 < 0) r0 = 0;
    const maxC = this._cols - 1;
    const maxR = this._rows - 1;
    if (c1 > maxC) c1 = maxC;
    if (r1 > maxR) r1 = maxR;
    if (c0 > c1 || r0 > r1) return;

    const cols = this._cols;
    const grid = this._grid;
    for (let row = r0; row <= r1; row++) {
      const base = row * cols;
      for (let col = c0; col <= c1; col++) grid[base + col].push(id);
    }
  }

  _hits(l, t, r, b) {
    const cs = this._cs;
    let c0 = (l / cs) | 0;
    let r0 = (t / cs) | 0;
    let c1 = (r / cs) | 0;
    let r1 = (b / cs) | 0;
    if (c0 < 0) c0 = 0;
    if (r0 < 0) r0 = 0;
    const maxC = this._cols - 1;
    const maxR = this._rows - 1;
    if (c1 > maxC) c1 = maxC;
    if (r1 > maxR) r1 = maxR;
    if (c0 > c1 || r0 > r1) return false;

    let stampId = this._stampId = (this._stampId + 1) >>> 0;
    if (stampId === 0) {
      this._stamp.fill(0);
      stampId = this._stampId = 1;
    }
    const stamp = this._stamp;
    const buf = this._buf;
    const cols = this._cols;
    const grid = this._grid;
    for (let row = r0; row <= r1; row++) {
      const base = row * cols;
      for (let col = c0; col <= c1; col++) {
        const cell = grid[base + col];
        for (let i = 0, n = cell.length; i < n; i++) {
          const id = cell[i];
          if (stamp[id] === stampId) continue;
          stamp[id] = stampId;
          const o = id * 4;
          if (l < buf[o + 2] && r > buf[o] && t < buf[o + 3] && b > buf[o + 1]) return true;
        }
      }
    }
    return false;
  }

  /**
   * Reserve a center-point rectangle unconditionally.
   * @param {number} x center x
   * @param {number} y center y
   * @param {number} w width
   * @param {number} h height
   */
  reserve(x, y, w, h) {
    const hw = w * 0.5;
    const hh = h * 0.5;
    this._insert(x - hw, y - hh, x + hw, y + hh);
  }

  /**
   * Place a center-point rectangle only when free.
   * @returns {boolean} true if placed, false if out of bounds or conflicting
   */
  place(x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false;
    const hw = w * 0.5;
    const hh = h * 0.5;
    const l = x - hw;
    const t = y - hh;
    const r = x + hw;
    const b = y + hh;
    if (l < 0 || t < 0 || r > this._w || b > this._h) return false;
    if (this._hits(l, t, r, b)) return false;
    this._insert(l, t, r, b);
    return true;
  }
}
