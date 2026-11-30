// CPU stand-in for 'claude-code/shader', for previews. Lanes are objects; arithmetic must be scalar.
const lanes = (a) => {
  const o = { x: a[0] ?? 0, y: a[1] ?? 0, z: a[2] ?? 0, w: a[3] ?? 0 }
  o.r = o.x; o.g = o.y; o.b = o.z; o.a = o.w; o[0] = o.x; o[1] = o.y; o[2] = o.z; o[3] = o.w
  return o
}
const flat = (parts) => parts.flatMap(p => (typeof p === 'number' ? [p] : [p.x, p.y, p.z, p.w].slice(0, p.__n ?? 4)))
export const vec2 = (...p) => { const v = flat(p); const o = lanes(v.length === 1 ? [v[0], v[0]] : v); o.__n = 2; return o }
export const vec3 = (...p) => { const v = flat(p); const o = lanes(v.length === 1 ? [v[0], v[0], v[0]] : v); o.__n = 3; return o }
export const vec4 = (...p) => { const v = flat(p); const o = lanes(v.length === 1 ? [v[0], v[0], v[0], v[0]] : v); o.__n = 4; return o }
export const PI = Math.PI
export const abs = Math.abs, sign = Math.sign, floor = Math.floor, trunc = Math.trunc, sqrt = Math.sqrt
export const sin = Math.sin, cos = Math.cos, exp = Math.exp, log = Math.log, tanh = Math.tanh
export const fract = (x) => x - Math.floor(x)
export const min = Math.min, max = Math.max
export const mod = (a, b) => a - b * Math.floor(a / b)
export const pow = (a, b) => Math.pow(a, b)
export const step = (e, x) => (x < e ? 0 : 1)
export const atan = Math.atan2
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (x, a, b) => Math.min(Math.max(x, a), b)
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const range = (a, b) => { const from = b === undefined ? 0 : a, to = b === undefined ? a : b; const r = []; for (let i = from; i < to; i++) r.push(i); return r }
export const table = (rows) => ({ length: rows.length, at: (i) => { const row = rows[clamp(Math.round(i), 0, rows.length - 1)]; return typeof row === 'number' ? row : lanes(row) } })
export let time = 0, dt = 0.1, frame = 0, first = true, still = 0, px = 1
export let size = vec2(1600, 1000), res = vec2(1600, 1000), composer = vec4(0.25, 0.03, 0.75, 0.15)
export let pointers = []
export const knobs = {}
export const values = (ranges) => { for (const k in ranges) knobs[k] = ranges[k][0]; return knobs }
export const set = (o) => { if ('time' in o) time = o.time; if ('dt' in o) dt = o.dt; if ('first' in o) first = o.first; if ('size' in o) { size = o.size; res = o.size } if ('pointers' in o) pointers = o.pointers; if ('frame' in o) frame = o.frame }
export const scene = { sample: () => vec4(0, 0, 0, 1) }
export const buffer = (opts, fn) => ({ kind: 'buffer', opts, fn, w: 1, h: 1, data: new Float32Array(4),
  get size() { return lanes([this.w, this.h]) },
  at(cell) { const i = clamp(Math.floor(cell.x), 0, this.w - 1), j = clamp(Math.floor(cell.y), 0, this.h - 1); const k = (j * this.w + i) * 4; const d = this.data; return lanes([d[k], d[k + 1], d[k + 2], d[k + 3]]) },
  sample(uv, lod) {
    const d = this.data
    if (lod !== undefined && lod >= 4) { const s = [0, 0, 0, 0]; const n = this.w * this.h; for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) s[c] += d[i * 4 + c]; return lanes(s.map(v => v / n)) }
    const fx = clamp(uv.x * this.w - 0.5, 0, this.w - 1), fy = clamp(uv.y * this.h - 0.5, 0, this.h - 1)
    const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(i0 + 1, this.w - 1), j1 = Math.min(j0 + 1, this.h - 1), tx = fx - i0, ty = fy - j0
    const g = (i, j, c) => d[(j * this.w + i) * 4 + c]
    const out = []; for (let c = 0; c < 4; c++) out.push(mix(mix(g(i0, j0, c), g(i1, j0, c), tx), mix(g(i0, j1, c), g(i1, j1, c), tx), ty))
    return lanes(out)
  } })
export const picture = (fn) => ({ kind: 'picture', fn })
export const shapes = () => ({ kind: 'shapes' })
export const shader = (o) => o
export const int = (x) => x | 0
export const signed = (x) => x | 0
export const unsigned = (x) => x >>> 0
export const length = (v) => (typeof v === 'number' ? Math.abs(v) : Math.hypot(v.x, v.y))
export const dot = (a, b) => a.x * b.x + a.y * b.y + (a.z ?? 0) * (b.z ?? 0)
