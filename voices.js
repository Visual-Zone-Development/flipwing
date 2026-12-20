// Flipwing's synth voices, shared by the music (music.js) and the sound effects (sfx.js).
// They play on the runtime's buses (audio.buses.music / .sfx) so the Settings sliders still work,
// but add what audio.tone() can't: filters with their own sweep, detuned layers, an attack,
// and sends into an echo and a reverb.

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
