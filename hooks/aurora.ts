// Aurora: curtains of light in a starry night sky.
//
// How the picture is made. The sky is looked at from the ground: every pixel is a ray going up from the eye. Three
// curtains stand in the sky, each a thin sheet that hangs straight down to a sharp lower edge and wanders across the
// ground in slow folds. The ray is followed up through the curtains' heights; wherever it passes through a sheet the
// sheet's light is added, so a fold seen edge on glows brighter, and a near curtain stands tall while a far one sits
// low over the horizon. Along each sheet the light is split into rays of different heights, and its colour runs from the
// lower edge to the top as real aurora does (the palette sets which colours; the rainbow's also turn across the sky). Every few minutes the sky has a
// substorm: the curtains brighten, fold and travel faster, and a pink fringe shows on their lower edge.
//
// Passes:
//   clock  one texel: how far the curtains have travelled, the activity, and the age of a substorm started by hand.
//   stir   a coarse field: where pointers have pushed the curtains; it eases back on its own.
//   sky    the aurora alone, at a quarter of the picture's sharpness (it is soft light), in 16-bit lanes.
//   view   the picture: night sky, twinkling stars, the aurora, and a ring of light where the sky is pressed.
//
// The whole scene lives on an art board of 1600 x 1000 units laid over the window as the still Svg is (centred,
// filling it), y down. The still Svg is drawn from the same numbers by tools/still.mjs, so the first frame matches it.
//
// Arithmetic is kept to plain numbers lane by lane, so tools/preview.mjs can run this file on the CPU to check it.
import {
  abs, buffer, clamp, dt, exp, first, floor, fract, max, min, mix, picture, pointers, pow, range,
  shader, sin, size, smoothstep, sqrt, table, time, values, vec2, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// The art board.
const AW = 1600
const AH = 1000

// How much of each palette shows (the app eases each, so one palette fades straight into the next), and burst: a
// counter the mod raises to start a substorm.
const knobs = values({ green: [0, 1], violet: [0, 1], crimson: [0, 1], rainbow: [0, 1], burst: [0, 255] })

// Window points (y up) to art units (y down).
const unit = () => max(size.x / AW, size.y / AH)
const artX = (x: number) => (x - size.x * 0.5) / unit() + AW * 0.5
const artY = (y: number) => AH * 0.5 - (y - size.y * 0.5) / unit()

// A number from 0 up to 1 for any number (a hash with no sine, so it holds on every GPU).
const hash = (n: number) => {
  let x = fract(n * 0.1031)
  x = x * (x + 33.33)
  x = x * (x + x)
  return fract(x)
}
const hash2 = (a: number, b: number) => hash(a * 157.31 + b * 37.77 + hash(b * 0.7131) * 91.3)
// Smooth value noise along one line.
const noise = (x: number) => {
  const i = floor(x)
  const f = fract(x)
  return mix(hash(i), hash(i + 1), f * f * (3 - 2 * f))
}

// ---- The sky's geometry ----
// The horizon, as a share of the board's height from its foot (below it: the sky fills the window), and how wide
// the eye sees.
const HORIZON = -0.12
const VIEW = 1.15
// Layers the ray is followed through, and how tall a curtain is (its lower edge is height 1).
const LAYERS = 12
const TALL = 2.6

// Each curtain: distance of its lower edge (in lower-edge heights), slant (how much farther it lies to the right),
// brightness, and the sheet's half thickness.
const CURTAIN = table([
  [1.6, 0.42, 1.0, 0.06],
  [3.0, -0.5, 0.9, 0.1],
  [5.8, 0.7, 0.75, 0.16],
])
// Three folds each: size, how many to a unit, how fast they travel, and where they start.
const FOLD1 = table([
  [0.28, 1.1, 0.045, 0.3],
  [0.45, 0.8, -0.035, 2.1],
  [0.9, 0.45, 0.03, 4.4],
])
const FOLD2 = table([
  [0.22, 3.1, -0.11, 1.7],
  [0.3, 2.4, 0.09, 5.2],
  [0.45, 1.5, -0.07, 0.9],
])
const FOLD3 = table([
  [0.07, 7.7, 0.24, 3.3],
  [0.1, 6.1, -0.2, 0.4],
  [0.16, 4.2, 0.17, 2.6],
])
// Rays: how many to a unit along the sheet, how fast they slide, and the same for the long bright patches.
const RAYS = table([
  [16, 0.05, 1.3, 0.035],
  [11, -0.04, 1.0, -0.03],
  [7, 0.035, 0.7, 0.025],
])

// ---- Colour ----
// Four stops a palette, from the lower edge (0) to the top (1), at 0, 0.15, 0.45 and 1.
const grad = (f: number, a: number, b: number, c: number, d: number) =>
  f < 0.15 ? mix(a, b, f / 0.15) : f < 0.45 ? mix(b, c, (f - 0.15) / 0.3) : mix(c, d, (f - 0.45) / 0.55)
// Rows: green, violet, crimson; each row is a stop's red, green, blue. (The rainbow has no stops; see `lane`.)
const STOP0 = table([[0.3, 1.0, 0.5], [0.3, 0.95, 1.0], [1.0, 0.3, 0.28]])
const STOP1 = table([[0.16, 0.92, 0.48], [0.28, 0.58, 1.0], [0.9, 0.14, 0.2]])
const STOP2 = table([[0.1, 0.5, 0.42], [0.55, 0.3, 1.0], [0.62, 0.07, 0.22]])
const STOP3 = table([[0.55, 0.1, 0.32], [1.0, 0.3, 0.68], [0.38, 0.05, 0.36]])
// The rainbow palette is no list of stops: its hue turns across the sky, up each curtain (green low, pink high, as
// in the great storms), from patch to patch, and slowly with time. A hue from 0 to 1 to one lane of its colour.
const lane = (h: number) => clamp(abs(fract(h) * 6 - 3) - 1, 0, 1)

// ---- Substorms ----
// The shape of one: up in 4 seconds, held to 14, gone by 32.
const swell = (age: number) => smoothstep(0, 4, age) * (1 - smoothstep(14, 32, age))
// One comes by itself every 170 seconds, the first 20 seconds in.
const EVERY = 170

const clock: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, (): vec4 => {
  const last = clock.at(vec2(0, 0))
  const seen = first ? knobs.burst : last.w
  const pressed = abs(knobs.burst - seen) > 0.5
  const age = first ? 999 : pressed ? 0 : min(last.z + dt, 999)
  const natural = time < 20 ? 0 : swell(time - 20 - floor((time - 20) / EVERY) * EVERY)
  const target = max(natural, swell(age))
  const act = first ? 0 : mix(last.y, target, 1 - exp(-dt * 2))
  const travel = (first ? 0 : last.x) + dt * (1 + 2.4 * act)
  return vec4(travel, act, age, pressed ? floor(knobs.burst + 0.5) : seen)
})

// Pointers push the curtains along with them; the push eases back over a second or two.
const stir: Buffer = buffer({ scale: 1 / 24, float: 16, filter: 'linear' }, (p): vec4 => {
  const last = stir.sample(p.uv)
  const keep = exp(-dt / 1.4)
  let x = first ? 0 : last.x * keep
  let y = first ? 0 : last.y * keep
  for (const finger of pointers) {
    const live = 1 - clamp(finger.gone / 0.4, 0, 1)
    const dx = finger.at.x - p.point.x
    const dy = finger.at.y - p.point.y
    const near = exp(-(dx * dx + dy * dy) / (150 * 150)) * live * (1 - 0.6 * finger.over)
    x = x + (finger.at.x - finger.was.x) * near * 0.3
    y = y + (finger.at.y - finger.was.y) * near * 0.15
  }
  return vec4(clamp(x, -80, 80), clamp(y, -40, 40), 0, 1)
})

// The aurora's light at one place on the board (x right, y down), already in display colours.
const aurora = (X: number, Y: number, jitter: number) => {
  const c = clock.at(vec2(0, 0))
  const travel = c.x
  const act = c.y
  const ax = (X - AW * 0.5) / AH * VIEW
  const ey = ((AH - Y) / AH - HORIZON) * VIEW
  const e = max(ey, 0.004)

  const sum = max(knobs.green + knobs.violet + knobs.crimson + knobs.rainbow, 0.001)
  const g0 = knobs.green / sum
  const g1 = knobs.violet / sum
  const g2 = knobs.crimson / sum
  const g3 = knobs.rainbow / sum
  const mixStop = (s0: number, s1: number, s2: number) => s0 * g0 + s1 * g1 + s2 * g2
  const a0 = STOP0.at(0)
  const b0 = STOP0.at(1)
  const c0 = STOP0.at(2)
  const a1 = STOP1.at(0)
  const b1 = STOP1.at(1)
  const c1 = STOP1.at(2)
  const a2 = STOP2.at(0)
  const b2 = STOP2.at(1)
  const c2 = STOP2.at(2)
  const a3 = STOP3.at(0)
  const b3 = STOP3.at(1)
  const c3 = STOP3.at(2)
  const r0 = mixStop(a0.x, b0.x, c0.x)
  const n0 = mixStop(a0.y, b0.y, c0.y)
  const l0 = mixStop(a0.z, b0.z, c0.z)
  const r1 = mixStop(a1.x, b1.x, c1.x)
  const n1 = mixStop(a1.y, b1.y, c1.y)
  const l1 = mixStop(a1.z, b1.z, c1.z)
  const r2 = mixStop(a2.x, b2.x, c2.x)
  const n2 = mixStop(a2.y, b2.y, c2.y)
  const l2 = mixStop(a2.z, b2.z, c2.z)
  const r3 = mixStop(a3.x, b3.x, c3.x)
  const n3 = mixStop(a3.y, b3.y, c3.y)
  const l3 = mixStop(a3.z, b3.z, c3.z)

  let red = 0
  let green = 0
  let blue = 0
  let fringe = 0
  const folding = 1 + 0.6 * act
  for (const j of range(3)) {
    const cur = CURTAIN.at(j)
    const f1 = FOLD1.at(j)
    const f2 = FOLD2.at(j)
    const f3 = FOLD3.at(j)
    const ry = RAYS.at(j)
    for (const k of range(LAYERS)) {
      const q = (k + jitter) / LAYERS
      const lift = TALL * q * q
      const t = (1 + lift) / e
      const step = TALL * (2 * q + 1 / LAYERS) / LAYERS / e
      const u = ax * t
      const w =
        cur.x + cur.y * u +
        folding * (f1.x * sin(f1.y * u + f1.z * travel + f1.w) + f2.x * sin(f2.y * u + f2.z * travel + f2.w)) +
        f3.x * sin(f3.y * u + f3.z * travel + f3.w)
      const d = t - w
      // Where along the sheet this sight line crosses it, so the rays stay sharp however thick the sampled sheet is.
      const us = ax * w
      const thick = max(cur.w, step * 1.5)
      const sheet = exp(-(d * d) / (thick * thick)) * step / thick
      const fine = noise(us * ry.x + travel * ry.y + 13 * j)
      const coarse = noise(us * ry.x * 0.37 - travel * ry.y * 0.6 + 7 * j)
      const rays = 0.12 + 0.88 * pow(fine * 0.6 + coarse * 0.4, 3)
      const patch = 0.35 + 0.65 * noise(us * ry.z + travel * ry.w + 3 * j)
      // Brighter rays reach higher, and dip a little lower.
      const high = 0.3 + 0.85 * coarse
      const edge = 0.07 * (1 - fine)
      const above = lift - edge
      const glow = smoothstep(0, 0.04, above) * (0.9 * exp(-max(above, 0) / 0.14) + exp(-max(above, 0) / (high * TALL * 0.42)))
      const amount = sheet * glow * rays * patch * cur.z
      const f = clamp(above / TALL, 0, 1)
      const turn = 0.3 - 0.75 * sqrt(f) + 0.22 * ax + 0.003 * travel + 0.3 * (patch - 0.6) + 0.07 * j
      const pastel = 0.82 * g3
      red = red + amount * (grad(f, r0, r1, r2, r3) + pastel * lane(turn) + 0.18 * g3)
      green = green + amount * (grad(f, n0, n1, n2, n3) + pastel * lane(turn + 0.6667) + 0.18 * g3)
      blue = blue + amount * (grad(f, l0, l1, l2, l3) + pastel * lane(turn + 0.3333) + 0.18 * g3)
      fringe = fringe + amount * (1 - smoothstep(0, 0.14, above))
    }
  }
  // The pink fringe of a substorm, on the lower edges.
  const pink = fringe * act * 0.9
  const gain = (1.6 + 0.9 * act) * (1 + 0.25 * g3) * smoothstep(0, 0.03, ey)
  const rr = (red + pink * 1.0) * gain
  const gg = (green + pink * 0.3) * gain
  const bb = (blue + pink * 0.62) * gain
  // Brightness is eased by the brightest lane, so the hue holds; only the very brightest cores whiten a little.
  const top = max(max(rr, gg), max(bb, 0.0001))
  const keep = (1 - exp(-top)) / top
  const white = 0.3 * smoothstep(1.4, 3.5, top)
  return vec4(mix(rr * keep, 1, white), mix(gg * keep, 1, white), mix(bb * keep, 1, white), 1)
}

const sky = buffer({ scale: 0.26, float: 16, filter: 'mipmap' }, p => {
  const s = stir.sample(p.uv)
  const jitter = hash2(p.cell.x, p.cell.y)
  return aurora(artX(p.point.x - s.x), artY(p.point.y - s.y), jitter)
})

// 1 above zero, else 0.
const step01 = (x: number) => (x > 0 ? 1 : 0)

// ---- Stars ----
const STAR = 34
const star = (X: number, Y: number) => {
  const cx = floor(X / STAR)
  const cy = floor(Y / STAR)
  const h = hash2(cx, cy)
  const there = step01(h - 0.36)
  const sx = (cx + 0.15 + 0.7 * hash2(cx + 0.5, cy)) * STAR
  const sy = (cy + 0.15 + 0.7 * hash2(cx, cy + 0.5)) * STAR
  const bright = pow(hash2(cy, cx), 3)
  const radius = 0.7 + 1.4 * bright
  const dx = X - sx
  const dy = Y - sy
  const dot = clamp(radius - sqrt(dx * dx + dy * dy) + 0.5, 0, 1)
  // Two slow beats a star, so each twinkles in its own uneven way (well under once a second).
  const beat = 0.7 + 1.8 * hash(h * 9.1)
  const twinkle = 0.55 + 0.45 * (0.6 * sin(time * beat + h * 40) + 0.4 * sin(time * beat * 1.73 + h * 71))
  const low = smoothstep(AH * (1 - HORIZON) - 10, AH * 0.35, sy)
  return there * dot * (0.4 + 0.6 * bright) * twinkle * (1 - 0.6 * low)
}

const view = picture(p => {
  const X = artX(p.point.x)
  const Y = artY(p.point.y)
  const up = (AH - Y) / AH
  // The night: deep blue at the top, a little lighter and greener at the horizon (airglow).
  const night = clamp((up - HORIZON) / (1 - HORIZON), 0, 1)
  let r = mix(0.05, 0.012, night)
  let g = mix(0.075, 0.016, night) + 0.02 * exp(-night * 9)
  let b = mix(0.16, 0.05, night)
  // The aurora, softened over its neighbouring texels so no grain of the layers shows.
  const tx = 1 / sky.size.x
  const ty = 1 / sky.size.y
  const l0 = sky.sample(p.uv)
  const l1 = sky.sample(vec2(p.uv.x + tx, p.uv.y + ty * 0.5))
  const l2 = sky.sample(vec2(p.uv.x - tx, p.uv.y - ty * 0.5))
  const l3 = sky.sample(vec2(p.uv.x + tx * 0.5, p.uv.y - ty))
  const l4 = sky.sample(vec2(p.uv.x - tx * 0.5, p.uv.y + ty))
  const light = vec4(
    l0.r * 0.4 + (l1.r + l2.r + l3.r + l4.r) * 0.15,
    l0.g * 0.4 + (l1.g + l2.g + l3.g + l4.g) * 0.15,
    l0.b * 0.4 + (l1.b + l2.b + l3.b + l4.b) * 0.15,
    1,
  )
  const twinkle = star(X, Y)
  // A press sends one ring of light out through the curtains.
  let ring = 0
  for (const finger of pointers) {
    const fx = artX(finger.at.x)
    const fy = artY(finger.at.y)
    const dx = X - fx
    const dy = Y - fy
    const reach = sqrt(dx * dx + dy * dy) - 340 * finger.age
    const fade = (1 - smoothstep(0.5, 1.4, finger.age)) * (1 - clamp(finger.gone, 0, 1))
    ring = max(ring, exp(-(reach * reach) / (60 * 60)) * fade * finger.down)
  }
  const lift = 1 + 1.1 * ring
  r = r + twinkle * 0.9 + light.r * lift
  g = g + twinkle * 0.93 + light.g * lift
  b = b + twinkle * 1.0 + light.b * lift
  return vec4(min(r, 1), min(g, 1), min(b, 1), 1)
})

export default shader({ fps: 30, passes: [clock, stir, sky, view] })
