// node tools/preview.mjs hooks/aurora.ts out.png <seconds> [width height palette burstAt]
// palette: 0 green, 1 violet, 2 crimson, 3 rainbow. Needs ffmpeg on the PATH to write the PNG.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
const [src, out, T = '30', W = '800', H = '500', hue = '1', burstAt = '-1', jitterSeed = ''] = process.argv.slice(2)
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const shim = path.join(here, 'shim.mjs')
const tmp = path.join(here, 'run-' + process.pid + '.ts')
fs.writeFileSync(tmp, fs.readFileSync(src, 'utf8').replace(/from 'claude-code\/shader'/g, `from '${pathToFileURL(shim).href}'`))
const S = await import(pathToFileURL(shim).href)
const mod = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)
const { passes } = mod.default
const w = +W, h = +H
S.set({ size: S.vec2(w, h) })
for (const [i, n] of ['green', 'violet', 'crimson', 'rainbow'].entries()) S.knobs[n] = i === +hue ? 1 : 0
const run = (pass, ow, oh) => {
  const data = new Float32Array(ow * oh * 4)
  for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
    const uv = S.vec2((i + 0.5) / ow, (j + 0.5) / oh)
    const p = { uv, point: S.vec2(uv.x * w, uv.y * h), cell: S.vec2(i, j), pixel: S.vec2(i + 0.5, j + 0.5), px: w / ow }
    const c = pass.fn(p)
    const k = (j * ow + i) * 4
    data[k] = c.x; data[k + 1] = c.y; data[k + 2] = c.z; data[k + 3] = c.w
  }
  return data
}
const dims = (b) => b.opts.size ? [b.opts.size[0], b.opts.size[1]] : [Math.max(1, Math.round(w * (b.opts.scale ?? 1))), Math.max(1, Math.round(h * (b.opts.scale ?? 1)))]
for (const b of passes) if (b.kind === 'buffer') { [b.w, b.h] = dims(b); b.data = new Float32Array(b.w * b.h * 4) }
// march the small state buffers through time
const step = 0.1
const n = Math.round(+T / step)
for (let f = 0; f <= n; f++) {
  S.set({ time: f * step, dt: step, first: f === 0, frame: f })
  if (+burstAt >= 0 && Math.abs(f * step - +burstAt) < step / 2) S.knobs.burst += 1
  for (const b of passes) if (b.kind === 'buffer' && b.opts.size) b.data = run(b, b.w, b.h)
}
let pic
for (const b of passes) {
  if (b.kind === 'buffer' && !b.opts.size) b.data = run(b, b.w, b.h)
  if (b.kind === 'picture') pic = run(b, w, h)
}
const buf = Buffer.alloc(w * h * 3)
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const k = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 3
  // composite over a dark stand-in for the still Svg wherever the picture leaves it clear
  const a = pic[k + 3]
  const under = [0.02, 0.03, 0.05]
  for (let c = 0; c < 3; c++) buf[o + c] = Math.round(255 * Math.min(1, Math.max(0, pic[k + c] + under[c] * (1 - a))))
}
const ppm = out.replace(/\.png$/, '.ppm')
fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), buf]))
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ppm, out])
fs.unlinkSync(ppm)
console.log('wrote', out)
