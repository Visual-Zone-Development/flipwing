// Flipwing's voices, shared by the music (music.js) and the sound effects (sfx.js).
// They play on the runtime's buses (audio.buses.music / .sfx) so the Settings sliders still work,
// but add what audio.tone() can't: recorded one-shots (assets/sfx, Kenney, CC0), instruments
// modelled in code so they sound played rather than synthesised (a plucked string and a struck
// mallet), filters with their own sweep, detuned layers, and sends into an echo and a reverb.

const noiseBuffers = new WeakMap()
/** One second of white noise per context, made once and reused with random offsets. */
export function noiseBuffer(ctx) {
  let buf = noiseBuffers.get(ctx)
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, buf)
  }
  return buf
}

/** A stereo reverb: an impulse of decaying noise, so no file to ship. */
export function makeReverb(ctx, seconds = 2, decay = 3) {
  const len = Math.ceil(ctx.sampleRate * seconds)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  const conv = ctx.createConvolver()
  conv.buffer = ir
  return conv
}

/** A ping-pong-ish echo: delay → darker each repeat → back into itself. Returns { input, output, delay }. */
export function makeEcho(ctx, { time = 0.3, feedback = 0.35, tone = 2600 } = {}) {
  const input = ctx.createGain()
  const delay = ctx.createDelay(2)
  delay.delayTime.value = time
  const fb = ctx.createGain()
  fb.gain.value = feedback
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = tone
  input.connect(delay)
  delay.connect(lp).connect(fb).connect(delay)
  const output = ctx.createGain()
  lp.connect(output)
  return { input, output, delay }
}

export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12)

function ramp(param, from, to, t, dur, curve) {
  param.setValueAtTime(from, t)
  if (to === from) return
  if (curve === 'lin') param.linearRampToValueAtTime(to, t + dur)
  else param.exponentialRampToValueAtTime(Math.max(1, to), t + dur)
}

/** Connect a voice's output to its destination and to any sends ({ node, amount }). */
function route(ctx, node, out, sends) {
  node.connect(out)
  for (const s of sends ?? []) {
    if (!s?.node || !s.amount) continue
    const g = ctx.createGain()
    g.gain.value = s.amount
    node.connect(g).connect(s.node)
  }
}

/**
 * An oscillator voice. f0 → f1 over `glide` (or dur), optional detuned copies, an optional filter
 * sweeping cut0 → cut1, and an envelope: attack, then a decay to silence at t + dur.
 */
export function osc(ctx, out, { t, dur, f0, f1 = f0, glide, type = 'sine', gain = 0.2, attack = 0.003, hold = 0, detune = [0], filter, sends, curve = 'exp' }) {
  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, t)
  env.gain.linearRampToValueAtTime(gain, t + attack)
  if (hold) env.gain.setValueAtTime(gain, t + attack + hold)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  let head = env
  if (filter) {
    const f = ctx.createBiquadFilter()
    f.type = filter.type ?? 'lowpass'
    f.Q.value = filter.q ?? 1
    ramp(f.frequency, filter.f0, filter.f1 ?? filter.f0, t, filter.dur ?? dur, 'exp')
    f.connect(env)
    head = f
  }
  const each = 1 / Math.sqrt(detune.length)
  for (const cents of detune) {
    const o = ctx.createOscillator()
    o.type = type
    o.detune.value = cents
    ramp(o.frequency, f0, f1, t, glide ?? dur, curve)
    if (detune.length > 1) {
      const g = ctx.createGain()
      g.gain.value = each
      o.connect(g).connect(head)
    } else o.connect(head)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  route(ctx, env, out, sends)
}

/** A filtered noise burst (hats, snares, whooshes, explosions). The filter sweeps cut0 → cut1. */
export function noise(ctx, out, { t, dur, gain = 0.2, attack = 0.002, filter, sends }) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  src.loop = true
  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, t)
  env.gain.linearRampToValueAtTime(gain, t + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  if (filter) {
    const f = ctx.createBiquadFilter()
    f.type = filter.type ?? 'bandpass'
    f.Q.value = filter.q ?? 1
    ramp(f.frequency, filter.f0, filter.f1 ?? filter.f0, t, filter.dur ?? dur, 'exp')
    src.connect(f).connect(env)
  } else src.connect(env)
  route(ctx, env, out, sends)
  src.start(t, Math.random() * 0.9)
  src.stop(t + dur + 0.05)
}

// ---------- Recorded one-shots

/** Loads every one-shot in assets/sfx once at startup; get(name) is null until it has arrived. */
export function createBank(audio, names) {
  const bufs = {}
  for (const name of names) {
    audio
      .load(`./assets/sfx/${name}.ogg`)
      .then((b) => (bufs[name] = b))
      .catch(() => {}) // a sound that fails to load is skipped, never an error mid-run
  }
  return { get: (name) => bufs[name] ?? null, ready: () => names.every((n) => bufs[n]) }
}

/** Plays a recorded buffer: rate shifts pitch (1 = as recorded), offset/dur take a slice. */
export function sample(ctx, out, { t, buf, rate = 1, gain = 0.5, offset = 0, dur, filter, sends }) {
  if (!buf) return
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = rate
  const env = ctx.createGain()
  const len = dur ?? (buf.duration - offset) / rate
  env.gain.setValueAtTime(gain, t)
  if (dur) {
    env.gain.setValueAtTime(gain, t + Math.max(0, len - 0.03))
    env.gain.linearRampToValueAtTime(0, t + len)
  }
  if (filter) {
    const f = ctx.createBiquadFilter()
    f.type = filter.type ?? 'lowpass'
    f.Q.value = filter.q ?? 0.7
    f.frequency.value = filter.f0
    src.connect(f).connect(env)
  } else src.connect(env)
  route(ctx, env, out, sends)
  src.start(t, offset)
  src.stop(t + len + 0.02)
}

// ---------- Played instruments, modelled in code

const plucks = new WeakMap()
/**
 * A plucked string (Karplus-Strong): a burst of noise circulating in a delay line that loses its
 * highs each pass, which is how a real string's tone dies away. Rendered once per note and kept.
 * bright 0–1 is how hard it's plucked; sustain 0.99–0.999 how long it rings.
 */
function pluckBuffer(ctx, midi, bright, sustain, seconds) {
  let cache = plucks.get(ctx)
  if (!cache) plucks.set(ctx, (cache = new Map()))
  const key = `${midi}|${bright}|${sustain}|${seconds}`
  if (cache.has(key)) return cache.get(key)
  const sr = ctx.sampleRate
  const f = midiHz(midi)
  const n = Math.max(2, Math.floor(sr / f - 0.5))
  const len = Math.ceil(sr * seconds)
  const buf = ctx.createBuffer(1, len, sr)
  const y = buf.getChannelData(0)
  // The pluck: noise, softened for a gentler finger.
  let prev = 0
  for (let i = 0; i < n; i++) {
    const r = Math.random() * 2 - 1
    prev = prev + bright * (r - prev)
    y[i] = prev
  }
  y[n] = sustain * y[0]
  for (let i = n + 1; i < len; i++) y[i] = sustain * 0.5 * (y[i - n] + y[i - n - 1])
  let peak = 0
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]))
  if (peak > 0) for (let i = 0; i < len; i++) y[i] /= peak
  // The loop's length rounds the pitch; playbackRate puts it back in tune.
  const entry = { buf, rate: f / (sr / (n + 0.5)) }
  cache.set(key, entry)
  return entry
}
/** ring: seconds rendered (and cached) per note; dur cuts it short with a quick fade, like a damped string. */
/** Render a plucked note ahead of time (same options as pluck), so playing it costs nothing. */
export function warmPluck(ctx, { midi, bright = 0.6, sustain = 0.996, ring = 1.5 }) {
  pluckBuffer(ctx, midi, bright, sustain, ring)
}
export function pluck(ctx, out, { t, midi, dur, gain = 0.2, bright = 0.6, sustain = 0.996, ring = 1.5, filter, sends }) {
  const { buf, rate } = pluckBuffer(ctx, midi, bright, sustain, ring)
  dur = Math.min(dur, ring / rate)
  sample(ctx, out, { t, buf, rate, gain, dur, filter, sends })
}

/**
 * A struck bar (marimba / vibraphone): the bar's own overtones at 1×, 4× and about 10× the note,
 * the high ones dying fast, plus the soft knock of the mallet. tremolo adds a vibraphone's shimmer.
 */
export function mallet(ctx, out, { t, midi, dur = 0.8, gain = 0.15, tremolo = 0, sends }) {
  const f = midiHz(midi)
  const env = ctx.createGain()
  env.gain.value = 1
  if (tremolo) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = tremolo
    depth.gain.value = 0.3
    lfo.connect(depth).connect(env.gain)
    lfo.start(t)
    lfo.stop(t + dur + 0.05)
  }
  for (const [ratio, level, life] of [[1, 1, 1], [3.99, 0.35, 0.3], [10.1, 0.12, 0.09]]) {
    if (f * ratio > 16000) continue
    osc(ctx, env, { t, dur: dur * life, f0: f * ratio, gain: gain * level, attack: 0.002 })
  }
  noise(ctx, env, { t, dur: 0.03, gain: gain * 0.5, filter: { type: 'bandpass', f0: Math.min(6000, f * 2), q: 1.5 } })
  route(ctx, env, out, sends)
}
