// node gif.mjs <shader.ts> <outDir> <fromFrame> <toFrame> [width height step]
// Renders frames of the preview tour: each palette in turn, fading from one to the next as the app eases them,
// with the first natural substorm during the rainbow. Frame n is at n * step seconds of the shader's time.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [src, outDir, from, to, W = '640', H = '400', STEP = '0.3'] = process.argv.slice(2)
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const shim = path.join(here, 'shim.mjs')
const S = await import(pathToFileURL(shim).href)
const tmp = path.join(here, `gif-${process.pid}.ts`)
fs.writeFileSync(tmp, fs.readFileSync(src, 'utf8').replace(/from 'claude-code\/shader'/g, `from '${pathToFileURL(shim).href}'`))
const mod = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)
const { passes } = mod.default
const w = +W
const h = +H
const step = +STEP
S.set({ size: S.vec2(w, h) })

// The tour: [start second, palette]; each change fades over two seconds.
const TOUR = JSON.parse(process.env.AURORA_TOUR ?? '[[0,"violet"],[7,"green"],[16,"rainbow"],[32,"crimson"],[40,"violet"]]')
// Seconds at which Dance is pressed.
const DANCE = JSON.parse(process.env.AURORA_DANCE ?? '[]')
const NAMES = ['green', 'violet', 'crimson', 'rainbow']
function knobsAt(t) {
  const k = Object.fromEntries(NAMES.map(n => [n, 0]))
  let cur = TOUR[0][1]
  k[cur] = 1
  for (let i = 1; i < TOUR.length; i++) {
    const [at, next] = TOUR[i]
    if (t < at) break
    const a = Math.min(1, (t - at) / 2)
    const e = a * a * (3 - 2 * a)
    for (const n of NAMES) k[n] *= 1 - e
    k[next] += e
    cur = next
  }
  return k
}

const run = (pass, ow, oh) => {
  const data = new Float32Array(ow * oh * 4)
  for (let j = 0; j < oh; j++) {
    for (let i = 0; i < ow; i++) {
      const uv = S.vec2((i + 0.5) / ow, (j + 0.5) / oh)
      const c = pass.fn({ uv, point: S.vec2(uv.x * w, uv.y * h), cell: S.vec2(i, j), pixel: S.vec2(i + 0.5, j + 0.5), px: w / ow })
      const o = (j * ow + i) * 4
      data[o] = c.x
      data[o + 1] = c.y
      data[o + 2] = c.z
      data[o + 3] = c.w
    }
  }
  return data
}
for (const b of passes) {
  if (b.kind !== 'buffer') continue
  ;[b.w, b.h] = b.opts.size ? b.opts.size : [Math.max(1, Math.round(w * b.opts.scale)), Math.max(1, Math.round(h * b.opts.scale))]
  b.data = new Float32Array(b.w * b.h * 4)
}
const SUB = 0.1
let t = 0
let f0 = true
const advance = (target) => {
  while (t < target - 1e-6 || f0) {
    S.set({ time: t, dt: SUB, first: f0 })
    Object.assign(S.knobs, knobsAt(t))
    S.knobs.burst = DANCE.filter(d => d <= t + 1e-6).length
    for (const b of passes) if (b.kind === 'buffer' && b.opts.size) b.data = run(b, b.w, b.h)
    f0 = false
    t += SUB
  }
}
fs.mkdirSync(outDir, { recursive: true })
for (let n = +from; n < +to; n++) {
  const at = n * step
  advance(at)
  S.set({ time: at, dt: SUB, first: false })
  Object.assign(S.knobs, knobsAt(at))
  S.knobs.burst = DANCE.filter(d => d <= at + 1e-6).length
  let pic
  for (const b of passes) {
    if (b.kind === 'buffer' && !b.opts.size) b.data = run(b, b.w, b.h)
    if (b.kind === 'picture') pic = run(b, w, h)
  }
  const buf = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = ((h - 1 - y) * w + x) * 4
      const o = (y * w + x) * 3
      for (let c = 0; c < 3; c++) buf[o + c] = Math.round(255 * Math.min(1, Math.max(0, pic[k + c])))
    }
  }
  fs.writeFileSync(path.join(outDir, `f${String(n).padStart(4, '0')}.ppm`), Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), buf]))
}
console.log('done', from, to)
