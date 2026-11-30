// node tools/still.mjs hooks/aurora.ts hooks/still.js
// Draws the still Svg of each palette from the shader's own first frame: the aurora as vertical strips with
// gradients, and the stars.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [src, out] = process.argv.slice(2)
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const shim = path.join(here, 'shim.mjs')
const S = await import(pathToFileURL(shim).href)
const AW = 1600
const AH = 1000
const HORIZON = -0.12
const F = Math.fround
const fract = (x) => x - Math.floor(x)
const hash = (n) => {
  let x = F(fract(F(F(n) * F(0.1031))))
  x = F(x * F(x + F(33.33)))
  x = F(x * F(x + x))
  return fract(x)
}
const hash2 = (a, b) => hash(F(F(F(a * 157.31) + F(b * 37.77)) + F(hash(F(b * 0.7131)) * 91.3)))
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const n2 = (v) => (Math.round(v * 10) / 10).toString()

async function skyFor(hue) {
  const tmp = path.join(here, `run-${process.pid}-${hue}.ts`)
  fs.writeFileSync(tmp, fs.readFileSync(src, 'utf8').replace(/from 'claude-code\/shader'/g, `from '${pathToFileURL(shim).href}'`))
  const mod = await import(pathToFileURL(tmp).href)
  fs.unlinkSync(tmp)
  const { passes } = mod.default
  S.set({ size: S.vec2(AW, AH), time: 0, dt: 1 / 30, first: true, frame: 0, pointers: [] })
  for (const [i, n] of ['green', 'violet', 'crimson', 'rainbow'].entries()) S.knobs[n] = i === hue ? 1 : 0
  S.knobs.burst = 0
  for (const b of passes) {
    if (b.kind !== 'buffer') continue
    ;[b.w, b.h] = b.opts.size ? b.opts.size : [Math.round(AW * b.opts.scale), Math.round(AH * b.opts.scale)]
    b.data = new Float32Array(b.w * b.h * 4)
    const data = new Float32Array(b.w * b.h * 4)
    for (let j = 0; j < b.h; j++) {
      for (let i = 0; i < b.w; i++) {
        const uv = S.vec2((i + 0.5) / b.w, (j + 0.5) / b.h)
        const c = b.fn({ uv, point: S.vec2(uv.x * AW, uv.y * AH), cell: S.vec2(i, j), pixel: S.vec2(i + 0.5, j + 0.5), px: 1 })
        data.set([c.x, c.y, c.z, c.w], (j * b.w + i) * 4)
      }
    }
    b.data = data
  }
  return passes.find(b => b.kind === 'buffer' && b.opts.scale === 0.26)
}

// The night behind, as the shader draws it.
const night = (Y) => {
  const up = (AH - Y) / AH
  const t = Math.min(1, Math.max(0, (up - HORIZON) / (1 - HORIZON)))
  const mix = (a, b) => a + (b - a) * t
  return [mix(0.05, 0.012), mix(0.075, 0.016) + 0.02 * Math.exp(-t * 9), mix(0.16, 0.05)]
}

// A colour profile down one strip, cut to as few stops as keep every sample within `tol`.
function stops(samples, tol) {
  const keep = new Set([0, samples.length - 1])
  const split = (a, b) => {
    let worst = -1
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const t = (i - a) / (b - a)
      let err = 0
      for (let c = 0; c < 3; c++) {
        err = Math.max(err, Math.abs(samples[i].c[c] - (samples[a].c[c] + (samples[b].c[c] - samples[a].c[c]) * t)))
      }
      if (err > worst) {
        worst = err
        at = i
      }
    }
    if (worst > tol) {
      keep.add(at)
      split(a, at)
      split(at, b)
    }
  }
  split(0, samples.length - 1)
  return [...keep].sort((a, b) => a - b).map(i => samples[i])
}

function auroraStrips(sky, tol) {
  const STRIP = 16
  const BOTTOM = 1000
  let defs = ''
  let body = ''
  for (let x0 = 0, n = 0; x0 < AW; x0 += STRIP, n++) {
    const samples = []
    for (let Y = 0; Y <= BOTTOM; Y += 3) {
      const c = [0, 0, 0]
      for (const dx of [2, 5, 8, 11, 14]) {
        const l = sky.sample(S.vec2((x0 + dx) / AW, 1 - Y / AH))
        c[0] += l.r / 5
        c[1] += l.g / 5
        c[2] += l.b / 5
      }
      const nt = night(Y)
      samples.push({ y: Y, c: [Math.min(1, nt[0] + c[0]), Math.min(1, nt[1] + c[1]), Math.min(1, nt[2] + c[2])] })
    }
    const cut = stops(samples, tol)
    defs += `<linearGradient id="a${n}" x2="0" y2="1">` +
      cut.map(s => `<stop offset="${(s.y / BOTTOM).toFixed(3).replace(/^0/, '')}" stop-color="${hex(...s.c)}"/>`).join('') +
      '</linearGradient>'
    body += `<rect x="${x0 - 1}" width="${STRIP + 2}" height="${BOTTOM}" fill="url(#a${n})"/>`
  }
  return { defs, body }
}

function starsSvg() {
  const STAR = 34
  const groups = new Map()
  const line = AH * (1 - HORIZON)
  for (let cy = 0; cy * STAR < AH; cy++) {
    for (let cx = 0; cx * STAR < AW; cx++) {
      const h = hash2(cx, cy)
      if (!(h - 0.36 > 0)) continue
      const sx = (cx + 0.15 + 0.7 * hash2(cx + 0.5, cy)) * STAR
      const sy = (cy + 0.15 + 0.7 * hash2(cx, cy + 0.5)) * STAR
      const bright = Math.pow(hash2(cy, cx), 3)
      const r = 0.7 + 1.4 * bright
      const t = Math.min(1, Math.max(0, (sy - (line - 10)) / (AH * 0.35 - (line - 10))))
      const low = t * t * (3 - 2 * t)
      const a = (0.4 + 0.6 * bright) * (0.55 + 0.45 * (0.6 * Math.sin(h * 40) + 0.4 * Math.sin(h * 71))) * (1 - 0.6 * low)
      const key = `${(Math.round(r * 4) / 2).toFixed(1)}|${(Math.round(a * 5) / 5).toFixed(1)}`
      groups.set(key, (groups.get(key) ?? '') + `M${n2(sx)} ${n2(sy)}h0`)
    }
  }
  return [...groups].map(([k, d]) => {
    const [w, a] = k.split('|')
    return `<path d="${d}" stroke="#f4f7ff" stroke-width="${w}" stroke-opacity="${a}"/>`
  }).join('')
}

const names = ['green', 'violet', 'crimson', 'rainbow']
const result = {}
const st = starsSvg()
for (let hue = 0; hue < 4; hue++) {
  const sky = await skyFor(hue)
  let tol = 0.008
  let svg
  for (;;) {
    const a = auroraStrips(sky, tol)
    svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">' +
      '<defs><filter id="soft" x="-2%" y="0" width="104%" height="100%"><feGaussianBlur stdDeviation="9 2"/></filter>' +
      `${a.defs}</defs>` +
      `<rect width="1600" height="1000" fill="#0b1226"/><g filter="url(#soft)">${a.body}</g><g stroke-linecap="round" fill="none">${st}</g></svg>`
    if (svg.length <= 126000) break
    tol *= 1.2
  }
  console.log(names[hue], svg.length, 'tol', tol.toFixed(4))
  result[names[hue]] = svg
}
fs.writeFileSync(out, '// The still Svg of each palette: the shader\'s first frame, drawn by tools/still.mjs. Do not edit by hand.\n' +
  `export const STILL = ${JSON.stringify(result)}\n`)
fs.writeFileSync(out.replace(/\.js$/, '.d.ts'), 'export declare const STILL: { green: string; violet: string; crimson: string; rainbow: string }\n')
