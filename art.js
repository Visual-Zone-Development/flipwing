// Flipwing's drawing code: ship, gates, rocks, stardust and the space backdrop.
// Shared by game.js and the art pages (art/cover.html, art/hero.html), so the library art
// always matches the game. Glow is layered strokes with 'lighter' blending (no shadowBlur).

export const PALETTE = {
  bg: '#070B1A',
  bg2: '#120C2E',
  rock: '#FFB13C',
  rockFill: '#2A1608',
  text: '#EEF4FF',
  dim: '#8D97B8',
  dust: '#FFF6C8'
}

/** Ship colour pairs: [colour A (circle), colour B (triangle)]. Bought in the Hangar with banked stars. */
export const SKINS = [
  { id: 'classic', name: 'Cyan / Magenta', colors: ['#3CF2FF', '#FF4FD8'], price: 0 },
  { id: 'toxic', name: 'Lime / Violet', colors: ['#B6FF3C', '#9B5CFF'], price: 300 },
  { id: 'solar', name: 'Gold / Azure', colors: ['#FFD23C', '#3C8DFF'], price: 750 },
  { id: 'reef', name: 'Mint / Coral', colors: ['#3CFFB0', '#FF6B5C'], price: 1500 },
  { id: 'ghost', name: 'White / Crimson', colors: ['#F4F7FF', '#FF2E4D'], price: 3000 }
]

/**
 * Lite glow, for Graphics: Low (every TV): one glow pass instead of three, a cached backdrop and
 * fewer stars. The game turns it on from settings.data.quality; the art pages never do.
 */
let lite = false
export function setLite(on) {
  lite = Boolean(on)
}
const GLOW_PASSES = [[5, 0.07], [3, 0.12], [1.8, 0.22]]
const LITE_PASSES = [[3, 0.2]]

/** Stroke a path several times, wide and faint to thin and bright: a cheap neon glow. */
export function glowStroke(ctx, path, color, width = 4, glow = 1) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (glow > 0) {
    for (const [k, a] of lite ? LITE_PASSES : GLOW_PASSES) {
      const w = width * k
      ctx.globalAlpha = a * glow
      ctx.lineWidth = w
      ctx.stroke(path)
    }
  }
  ctx.globalAlpha = 1
  ctx.lineWidth = width
  ctx.stroke(path)
  ctx.restore()
}

/** A soft radial halo. */
export function halo(ctx, x, y, r, color, alpha = 0.35) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, withAlpha(color, alpha))
  g.addColorStop(1, withAlpha(color, 0))
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  ctx.restore()
}

export function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Mix two hex colours, t = 0..1. */
export function mix(a, b, t) {
  const p = parseInt(a.slice(1), 16)
  const q = parseInt(b.slice(1), 16)
  const ch = (s) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t)
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`
}

/** The colour-state marker: a circle for colour A, a triangle for colour B. */
export function marker(ctx, x, y, r, which, color, fill = true) {
  const p = new Path2D()
  if (which === 0) p.arc(x, y, r, 0, Math.PI * 2)
  else {
    p.moveTo(x, y - r * 1.15)
    p.lineTo(x + r * 1.05, y + r * 0.7)
    p.lineTo(x - r * 1.05, y + r * 0.7)
    p.closePath()
  }
  if (fill) {
    ctx.fillStyle = color
    ctx.fill(p)
  } else glowStroke(ctx, p, color, 3, 0.6)
}

/**
 * The ship, pointing up, centred on x,y. which: 0 | 1 (colour A / B). flip: 0..1 progress of a
 * flip animation (the ship squashes sideways and shows both colours). bank: -1..1 lean.
 */
export function drawShip(ctx, x, y, { colors, which = 0, flip = 1, bank = 0, scale = 1, t = 0, thrust = 1 } = {}) {
  const col = colors[which]
  const prev = colors[1 - which]
  const c = flip < 1 ? mix(prev, col, flip) : col
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  // Flip squash: narrows at mid-flip, like the wing turning over.
  const sx = flip < 1 ? 0.35 + 0.65 * Math.abs(Math.cos(flip * Math.PI)) : 1
  ctx.rotate(bank * 0.22)
  ctx.scale(sx * (1 - Math.abs(bank) * 0.12), 1)

  halo(ctx, 0, 6, 90, c, 0.22)
  // Engine flame.
  const fl = 26 + 10 * thrust + Math.sin(t * 40) * 5
  const flame = new Path2D()
  flame.moveTo(-10, 30)
  flame.quadraticCurveTo(0, 30 + fl * 1.3, 10, 30)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = withAlpha(c, 0.55)
  ctx.fill(flame)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.beginPath()
  ctx.ellipse(0, 36, 5, 9 + thrust * 3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Hull: a swept dart with wide wings.
  const hull = new Path2D()
  hull.moveTo(0, -46)
  hull.lineTo(12, -14)
  hull.lineTo(44, 18)
  hull.lineTo(40, 30)
  hull.lineTo(12, 22)
  hull.lineTo(0, 32)
  hull.lineTo(-12, 22)
  hull.lineTo(-40, 30)
  hull.lineTo(-44, 18)
  hull.lineTo(-12, -14)
  hull.closePath()
  ctx.fillStyle = withAlpha(c, 0.18)
  ctx.fill(hull)
  glowStroke(ctx, hull, c, 4)
  // Wing stripes.
  const stripes = new Path2D()
  stripes.moveTo(-30, 18)
  stripes.lineTo(-14, 4)
  stripes.moveTo(30, 18)
  stripes.lineTo(14, 4)
  glowStroke(ctx, stripes, c, 2.5, 0.5)
  // Core: circle for colour A, triangle for colour B.
  ctx.globalCompositeOperation = 'lighter'
  marker(ctx, 0, 2, 8, flip < 0.5 ? 1 - which : which, '#FFFFFF')
  ctx.restore()
}

/**
 * A gate: segments of energy surface strung between emitter posts. segs: [{ x0, x1, which, color?, fade? }],
 * which 0/1 for the ship's colours or WALL. hit: { x, age } where the ship went through, so the
 * surface ripples out from there; a segment with fade (1 → 0) is the one it broke and fades away.
 * t: time for the shimmer and the posts' pulse.
 */
export function drawGate(ctx, y, segs, { colors, t = 0, thick = 30, alpha = 1, hit = null } = {}) {
  const th = thick
  const wave = (x) => {
    if (!hit) return 0
    const d = Math.abs(x - hit.x)
    if (d > hit.age * 900) return 0
    return 16 * Math.exp(-hit.age * 3.2) * Math.sin(d * 0.045 - hit.age * 22) * Math.exp(-d / 260)
  }
  ctx.save()
  ctx.globalAlpha = alpha
  for (const s of segs) {
    if (s.which === WALL) {
      drawWall(ctx, s.x0 + 4, s.x1 - 4, y, 22, t)
      continue
    }
    const c = s.color ?? colors[s.which]
    const x0 = s.x0 + 14
    const x1 = s.x1 - 14
    if (x1 <= x0) continue
    ctx.globalAlpha = alpha * (s.fade ?? 1)
    // The surface's edges follow the ripple while it runs; the rest of the time they're straight
    // (a two-point line is far cheaper to glow than a wavy one).
    const pts = []
    if (hit && hit.age < 1.2) {
      const stepX = lite ? 24 : 16
      for (let x = x0; x <= x1 + 0.1; x += stepX) pts.push([x, wave(x)])
      if (pts[pts.length - 1][0] < x1) pts.push([x1, wave(x1)])
    } else pts.push([x0, 0], [x1, 0])
    const top = new Path2D()
    const bot = new Path2D()
    const fill = new Path2D()
    pts.forEach(([x, w], i) => (i ? top.lineTo(x, y - th / 2 + w) : top.moveTo(x, y - th / 2 + w)))
    pts.forEach(([x, w], i) => (i ? bot.lineTo(x, y + th / 2 + w) : bot.moveTo(x, y + th / 2 + w)))
    pts.forEach(([x, w], i) => (i ? fill.lineTo(x, y - th / 2 + w) : fill.moveTo(x, y - th / 2 + w)))
    for (let i = pts.length - 1; i >= 0; i--) fill.lineTo(pts[i][0], y + th / 2 + pts[i][1])
    fill.closePath()
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    // A soft field around the band, then the surface itself.
    const g = ctx.createLinearGradient(0, y - th * 1.8, 0, y + th * 1.8)
    g.addColorStop(0, withAlpha(c, 0))
    g.addColorStop(0.5, withAlpha(c, 0.24))
    g.addColorStop(1, withAlpha(c, 0))
    ctx.fillStyle = g
    ctx.fillRect(x0, y - th * 1.8, x1 - x0, th * 3.6)
    ctx.fillStyle = withAlpha(c, 0.16)
    ctx.fill(fill)
    if (!lite) {
      ctx.save()
      ctx.clip(fill)
      // Shimmer: bright patches sliding along the surface.
      for (let k = 0; k < 2; k++) {
        const sx = x0 + (((t * (90 + k * 60) + k * 330 + s.x0) % (x1 - x0 + 200)) - 100)
        const sg = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0)
        sg.addColorStop(0, withAlpha(c, 0))
        sg.addColorStop(0.5, 'rgba(255,255,255,0.35)')
        sg.addColorStop(1, withAlpha(c, 0))
        ctx.fillStyle = sg
        ctx.fillRect(sx - 90, y - th * 2, 180, th * 4)
      }
      // Fine field lines drifting along it.
      ctx.strokeStyle = withAlpha(c, 0.35)
      ctx.lineWidth = 1.5
      ctx.beginPath()
      const off = (t * 40) % 14
      for (let x = x0 + off; x < x1; x += 14) {
        ctx.moveTo(x, y - th)
        ctx.lineTo(x, y + th)
      }
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
    glowStroke(ctx, top, c, 2.5, 0.9)
    glowStroke(ctx, bot, c, 2.5, 0.9)
    // Shape markers (circle for colour A, triangle for B), riding the ripple.
    ctx.save()
    ctx.beginPath()
    ctx.rect(x0 + 6, y - th, x1 - x0 - 12, th * 2)
    ctx.clip()
    const step = 58
    const off2 = (t * 50) % step
    for (let x = x0 - step + off2; x < x1 + step; x += step) marker(ctx, x, y + wave(x), 6, s.which, 'rgba(255,255,255,0.85)')
    ctx.restore()
    for (const px of [s.x0, s.x1]) gatePost(ctx, px, y, c, t, hit)
  }
  ctx.restore()
}

/** An emitter post: a dark housing with a lit core that pulses, brighter just after the ship passes. */
function gatePost(ctx, px, y, c, t, hit) {
  const h = 64
  const w = 22
  const body = new Path2D()
  body.moveTo(px - w / 2, y - h / 2 + 8)
  body.lineTo(px - w / 2 + 5, y - h / 2)
  body.lineTo(px + w / 2 - 5, y - h / 2)
  body.lineTo(px + w / 2, y - h / 2 + 8)
  body.lineTo(px + w / 2, y + h / 2 - 8)
  body.lineTo(px + w / 2 - 5, y + h / 2)
  body.lineTo(px - w / 2 + 5, y + h / 2)
  body.lineTo(px - w / 2, y + h / 2 - 8)
  body.closePath()
  ctx.fillStyle = '#151A36'
  ctx.fill(body)
  ctx.strokeStyle = 'rgba(180,195,255,0.35)'
  ctx.lineWidth = 1.5
  ctx.stroke(body)
  const pulse = 0.6 + 0.4 * Math.sin(t * 7 + px) + (hit ? Math.max(0, 1 - hit.age * 2) : 0)
  halo(ctx, px, y, 38, c, 0.34 * pulse)
  const core = new Path2D()
  core.moveTo(px, y - 18)
  core.lineTo(px, y + 18)
  glowStroke(ctx, core, c, 4, 0.9)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(px - 2, y - 26, 4, 4)
  ctx.fillRect(px - 2, y + 22, 4, 4)
}

/** A gate segment no colour can pass: a solid barrier in the rocks' orange, marked with crosses. */
export const WALL = 2
function drawWall(ctx, x0, x1, y, thick, t) {
  const h = thick * 1.6
  ctx.save()
  ctx.fillStyle = PALETTE.rockFill
  ctx.fillRect(x0, y - h / 2, x1 - x0, h)
  // Hazard stripes.
  ctx.beginPath()
  ctx.rect(x0, y - h / 2, x1 - x0, h)
  ctx.clip()
  ctx.strokeStyle = withAlpha(PALETTE.rock, 0.35)
  ctx.lineWidth = 8
  const off = (t * 40) % 28
  for (let x = x0 - h + off; x < x1 + h; x += 28) {
    ctx.beginPath()
    ctx.moveTo(x, y + h / 2)
    ctx.lineTo(x + h, y - h / 2)
    ctx.stroke()
  }
  ctx.restore()
  const edge = new Path2D()
  edge.rect(x0, y - h / 2, x1 - x0, h)
  glowStroke(ctx, edge, PALETTE.rock, 3, 0.9)
}

/** A rough polygon for an asteroid, made once per rock from a seed. */
export function rockShape(r, seed) {
  let s = seed * 9301 + 49297
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  const n = 9 + Math.floor(rnd() * 4)
  const pts = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const rr = r * (0.78 + rnd() * 0.3)
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr])
  }
  const craters = []
  for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) craters.push([(rnd() - 0.5) * r, (rnd() - 0.5) * r, r * (0.12 + rnd() * 0.12)])
  return { pts, craters, r }
}

/**
 * An asteroid, shaded: lit from the upper left, the light staying put as the rock turns under it,
 * craters as dark bowls with a lit far rim, and a thin orange danger outline all round.
 */
export function drawRock(ctx, x, y, r, shape, angle = 0) {
  const p = new Path2D()
  shape.pts.forEach(([px, py], i) => (i ? p.lineTo(px, py) : p.moveTo(px, py)))
  p.closePath()
  ctx.save()
  ctx.translate(x, y)
  // Body: a gradient fixed to the light, clipped to the turning outline.
  ctx.save()
  ctx.rotate(angle)
  ctx.clip(p)
  ctx.rotate(-angle)
  const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.15)
  g.addColorStop(0, '#8A4A1E')
  g.addColorStop(0.45, '#4A2410')
  g.addColorStop(1, '#140904')
  ctx.fillStyle = g
  ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4)
  ctx.rotate(angle)
  const lit = Math.PI / 4 - angle // away from the light, in the rock's own turn
  for (const [cx, cy, rr] of shape.craters) {
    ctx.fillStyle = 'rgba(10,4,2,0.55)'
    ctx.beginPath()
    ctx.arc(cx, cy, rr, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,190,120,0.45)'
    ctx.lineWidth = rr * 0.28
    ctx.beginPath()
    ctx.arc(cx, cy, rr * 0.86, lit - 1.1, lit + 1.1)
    ctx.stroke()
  }
  ctx.restore()
  // The danger outline, then a rim of light on the lit side.
  ctx.save()
  ctx.rotate(angle)
  glowStroke(ctx, p, PALETTE.rock, 2.5, 0.7)
  ctx.restore()
  if (!lite) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.rotate(angle)
    ctx.clip(p)
    ctx.rotate(-angle)
    ctx.strokeStyle = 'rgba(255,214,150,0.55)'
    ctx.lineWidth = r * 0.12
    ctx.beginPath()
    ctx.arc(r * 0.06, r * 0.08, r * 0.98, Math.PI * 1.02, Math.PI * 1.55)
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

export function drawDust(ctx, x, y, t) {
  const r = 7 + Math.sin(t * 10 + x) * 1.5
  halo(ctx, x, y, 26, PALETTE.dust, 0.35)
  const p = new Path2D()
  p.moveTo(x, y - r * 1.6)
  p.lineTo(x + r * 0.45, y - r * 0.45)
  p.lineTo(x + r * 1.6, y)
  p.lineTo(x + r * 0.45, y + r * 0.45)
  p.lineTo(x, y + r * 1.6)
  p.lineTo(x - r * 0.45, y + r * 0.45)
  p.lineTo(x - r * 1.6, y)
  p.lineTo(x - r * 0.45, y - r * 0.45)
  p.closePath()
  ctx.fillStyle = PALETTE.dust
  ctx.fill(p)
}

/** A starfield in three depths. stars: from makeStars(). scroll: world distance travelled. */
export function makeStars(n, w, h, seed = 1) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, z: 0.2 + rnd() * 0.8, tw: rnd() * 6, c: rnd() }))
}

// ---------- The world: a canyon through a debris field
//
// Layers, back to front: a deep blue sky with far nebula (drawn once and kept), stars rushing out of a vanishing point
// above the screen, the hazy pylons of a wrecked station, and big dark rocks streaming past at
// the sides. On a portrait phone the rocks only show a sliver at the edges; on a wide screen they
// fill the space either side of the 720-wide column, so there are no flat bands. The rocks are
// cool blue-grey with no glow, so they never read as the orange hazards in play.

const COLUMN = 720
const rng = (seed) => {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

/** The sky: a gradient, and far nebula clouds (still: they're too far away to see move). */
function drawSky(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#0E1436')
  g.addColorStop(0.55, PALETTE.bg)
  g.addColorStop(1, '#04060F')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const rnd = rng(31)
  for (let i = 0; i < Math.round((18 * h) / 1800); i++) {
    const r = 80 + rnd() * 260
    halo(ctx, rnd() * w, rnd() * h, r, rnd() < 0.5 ? '#1B3A8A' : '#3A1A9A', 0.1 * (0.4 + rnd() * 0.6))
  }
}

/** Drawn once per size and kept: the sky, and the far nebula as a tile that scrolls. */
const layers = new Map()
function layer(key, w, h, paint) {
  let c = layers.get(key)
  if (!c) {
    if (layers.size > 12) layers.clear()
    c = document.createElement('canvas')
    c.width = Math.max(1, Math.ceil(w))
    c.height = Math.max(1, Math.ceil(h))
    paint(c.getContext('2d'), w, h)
    layers.set(key, c)
  }
  return c
}
function skyLayer(ctx, w, h) {
  const px = Math.min(2, ctx.canvas.height / h)
  return layer(`sky${Math.round(w)}x${Math.round(h)}@${px}`, w * px, h * px, (g) => {
    g.scale(px, px)
    drawSky(g, w, h)
  })
}
/** Stars rushing out of a vanishing point above the screen: coloured heads, tails that stretch with speed. */
const STAR_COLS = ['#FFFFFF', '#BFEFFF', '#FFC8F2', '#CFC8FF']
function rushingStars(ctx, stars, w, h, scroll, speed, dim) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  const streak = Math.min(1, speed / 1100)
  const cx = w / 2
  const span = h + 260
  for (let i = 0; i < stars.length; i += lite ? 2 : 1) {
    const st = stars[i]
    const y = ((((st.y + scroll * st.z * st.z * 1.3) % span) + span) % span) - 130
    const k = Math.max(0, (y + 130) / span) // 0 far (top) … 1 near (bottom)
    const dx = (st.x / 1600 - 0.5) * w * 1.25
    const x = cx + dx * (0.55 + 0.75 * k)
    const len = (3 + streak * 70 * st.z * st.z) * (0.4 + k)
    const col = STAR_COLS[Math.floor((st.c ?? 0) * STAR_COLS.length)]
    const a = (0.25 + 0.75 * st.z) * (0.35 + 0.65 * k) * dim
    const tx = x - (dx * 0.75 * len) / span
    if (len > 8) {
      ctx.lineWidth = 0.8 + st.z * 1.6 * (0.5 + k)
      // Fixed colours with a changing alpha: no colour string to build and parse per star.
      ctx.strokeStyle = col
      if (!lite) {
        ctx.globalAlpha = a * 0.18
        ctx.beginPath()
        ctx.moveTo(tx - (x - tx), y - len)
        ctx.lineTo(x, y)
        ctx.stroke()
      }
      ctx.globalAlpha = a * 0.45
      ctx.beginPath()
      ctx.moveTo(tx, y - len * 0.45)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    const r = (0.7 + st.z * 1.5) * (0.6 + k * 0.6)
    ctx.globalAlpha = Math.min(1, a * 1.2)
    ctx.fillStyle = col
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.restore()
}

/** A wrecked station's lattice pylon, far away, with a blinking light on top. */
function pylon(ctx, x, y, hgt, t) {
  ctx.save()
  ctx.globalAlpha = 0.6
  ctx.fillStyle = '#18204A'
  ctx.fillRect(x - 14, y, 28, hgt)
  ctx.strokeStyle = 'rgba(120,150,255,0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let yy = y; yy < y + hgt - 30; yy += 40) {
    ctx.moveTo(x - 14, yy)
    ctx.lineTo(x + 14, yy + 40)
    ctx.moveTo(x + 14, yy)
    ctx.lineTo(x - 14, yy + 40)
  }
  ctx.stroke()
  ctx.strokeRect(x - 14, y, 28, hgt)
  ctx.restore()
  if (Math.sin(t * 3 + x) > 0.6) halo(ctx, x, y + 10, 20, '#FF4FD8', 0.8)
}

/** The canyon walls' rocks: each drawn once to an image (cool, unlit-looking, so they stay scenery). */
const SPRITE_SCALE = 1.5
const bigSprites = new Map()
function canyonRock(ctx, x, y, r, seed) {
  const key = `${seed}|${Math.round(r)}|${lite}`
  let img = bigSprites.get(key)
  if (!img) {
    const shape = rockShape(r, seed)
    const size = Math.ceil((r * 2 + 8) * SPRITE_SCALE)
    img = document.createElement('canvas')
    img.width = img.height = size
    const g = img.getContext('2d')
    g.scale(SPRITE_SCALE, SPRITE_SCALE)
    g.translate(r + 4, r + 4)
    g.rotate(seed)
    const p = new Path2D()
    shape.pts.forEach(([px, py], i) => (i ? p.lineTo(px, py) : p.moveTo(px, py)))
    p.closePath()
    if (lite) g.fillStyle = '#161939'
    else {
      const grad = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r)
      grad.addColorStop(0, '#2A2D5C')
      grad.addColorStop(1, '#0A0B1E')
      g.fillStyle = grad
    }
    g.fill(p)
    g.strokeStyle = 'rgba(120,140,255,0.35)'
    g.lineWidth = 2
    g.stroke(p)
    bigSprites.set(key, img)
  }
  const d = img.width / SPRITE_SCALE
  ctx.drawImage(img, x - d / 2, y - d / 2, d, d)
}

/** Where the canyon rocks sit, made once per screen shape. */
const canyonPlans = new Map()
function canyonPlan(wide) {
  let plan = canyonPlans.get(wide)
  if (!plan) {
    plan = []
    for (let i = 0; i < (wide ? 16 : 10); i++) {
      const rnd = rng(900 + i)
      const r = wide ? 80 + rnd() * 120 : 60 + rnd() * 70
      plan.push({ side: i % 2, r, gap: rnd() * 120, inset: rnd(), seed: i + 1 })
    }
    canyonPlans.set(wide, plan)
  }
  return plan
}

/**
 * The world behind play. ox: where the 720-wide column starts (centred when left out).
 * scroll: world distance travelled; speed: how fast, for the star streaks.
 */
export function drawBackdrop(ctx, w, h, { stars, scroll = 0, speed = 0, t = 0, ox } = {}) {
  ctx.drawImage(skyLayer(ctx, w, h), 0, 0, w, h)
  rushingStars(ctx, stars, w, h, scroll, speed, 0.75)
  const colL = ox ?? Math.round((w - COLUMN) / 2)
  const colR = colL + COLUMN
  // Far: station pylons drifting slowly past at the sides.
  const span = h + 900
  for (let i = 0; i < 3; i++) {
    const y = ((((scroll * 0.35 + i * 520) % span) + span) % span) - 600
    const x = i % 2 ? colR + Math.max(30, (w - colR) * 0.45) : colL - Math.max(30, colL * 0.45)
    pylon(ctx, x, y, 520, t)
  }
  // Near: big dark rocks streaming past. Portrait: a sliver at each edge. Wide: they fill the sides.
  const wide = colL > 60
  const span2 = h + 700
  canyonPlan(wide).forEach((k, i) => {
    const y = ((((scroll * 1.35 + i * (wide ? 170 : 260) + k.gap) % span2) + span2) % span2) - 300
    const inset = wide ? k.inset * Math.max(0, colL - k.r * 1.6) : 0
    const x = wide ? (k.side ? colR + k.r * 0.75 + inset : colL - k.r * 0.75 - inset) : k.side ? colR + k.r - 34 : colL - k.r + 34
    canyonRock(ctx, x, y, k.r, k.seed)
  })
}
