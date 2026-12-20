// Flipwing's synthwave score, sequenced in code on the music bus so it follows the Music slider.
// Synthwave, but played: the drums are recorded hits (a thud, a wooden knock, a shaker, a struck
// plate; assets/sfx, Kenney, CC0) over a little synth weight, the arpeggio is a plucked string,
// the bass a plucked string with a soft synth under it, the lead a vibraphone, the pad warm.
//
// It is arranged, not looped: four chord progressions in A minor rotate every 8 bars, and layers
// come in as the run heats up, always on a bar line so they land musically:
//   title     pad, a soft arpeggio and a slow bass, no drums
//   run       kick, bass and arpeggio from the start (the pad stays underneath)
//   stage 1+  (or ×2) closed hats and a snare on 2 and 4
//   stage 2+  (or ×3) open hats on the off-beat, sixteenth hats, the bass bounces an octave
//   ×5        "overdrive": a lead melody on top, filters wide open
//   over      the results screen: pad and a dark arpeggio
// The filters open with the multiplier, everything but the kick pumps on each kick, and the
// arpeggio and lead go through an echo and a reverb. A crash closes the filter for the death.
//
//   const music = createMusic(audio, bank)   // bank: createBank(audio, SAMPLES) from voices.js / sfx.js
//   music.setMode('title' | 'run' | 'over')
//   music.update(speed, running, { stage, mult })   // every frame
//   music.stage()   // a riser and a cymbal on the next downbeat, when a new stage starts
//   music.crash()   // the death: the music drops under a closing filter

import { makeEcho, makeReverb, mallet, midiHz, noise, osc, pluck, sample, warmPluck } from './voices.js'

const MINOR = [0, 3, 7, 12]
const MAJOR = [0, 4, 7, 12]
/** Bass roots (MIDI, around A2) and chord shapes, four bars each. */
export const PROGRESSIONS = [
  [[45, MINOR], [41, MAJOR], [48, MAJOR], [43, MAJOR]], // Am F C G
  [[45, MINOR], [40, MINOR], [41, MAJOR], [43, MAJOR]], // Am Em F G
  [[41, MAJOR], [43, MAJOR], [40, MINOR], [45, MINOR]], // F G Em Am
  [[45, MINOR], [43, MAJOR], [41, MAJOR], [40, MAJOR]] // Am G F E
]
/** Lead motifs over two bars: [sixteenth, chord tone (0–3), length in sixteenths]. */
const MOTIFS = [
  [[0, 2, 3], [3, 1, 1], [4, 0, 2], [6, 1, 2], [8, 2, 4], [12, 3, 2], [14, 2, 2], [16, 3, 6], [22, 2, 2], [24, 1, 4], [28, 0, 4]],
  [[0, 3, 4], [4, 2, 2], [6, 1, 2], [8, 0, 6], [14, 1, 2], [16, 2, 3], [19, 1, 1], [20, 2, 4], [24, 3, 8]]
]
const BARS_PER_SECTION = 8
/** The two plucked instruments' strings (fixed, so each note is rendered once and reused). */
const BASS = { bright: 0.45, sustain: 0.994, ring: 1.4 }
const HARP = { bright: 0.7, sustain: 0.997, ring: 1.2 }
/** Every note they can play, rendered a couple per frame before the music needs them. */
function pluckNotes() {
  const list = []
  for (const prog of PROGRESSIONS) {
    for (const [root, shape] of prog) {
      list.push({ midi: root, ...BASS }, { midi: root + 12, ...BASS })
      for (const n of shape) list.push({ midi: root + 24 + n, ...HARP }, { midi: root + 36 + n, ...HARP })
    }
  }
  return list.filter((a, i) => list.findIndex((b) => b.midi === a.midi && b.ring === a.ring) === i)
}

/**
 * Which layers play, from the mode and how hot the run is. Pure, so it can be reasoned about (and
 * tested) apart from the sound: stage is the run's stage index, mult its multiplier.
 */
export function arrangement(mode, { stage = 0, mult = 1 } = {}) {
  if (mode === 'title') return { bpm: 96, kick: false, bass: 'slow', arp: true, pad: true, hats: 0, snare: false, lead: false, energy: 0.15 }
  if (mode === 'over') return { bpm: 88, kick: false, bass: false, arp: true, pad: true, hats: 0, snare: false, lead: false, energy: 0.05 }
  const heat = Math.max(stage, mult - 1)
  return {
    bpm: null, // follows the run's speed
    kick: true,
    bass: heat >= 2 ? 'bounce' : 'eighths',
    arp: true,
    pad: true,
    hats: heat >= 2 ? 2 : heat >= 1 ? 1 : 0,
    snare: heat >= 1,
    lead: mult >= 5,
    energy: Math.min(1, 0.3 + stage * 0.08 + (mult - 1) * 0.15)
  }
}

export const runBpm = (speed) => Math.max(112, Math.min(150, 112 + (speed - 520) * 0.055))

export function createMusic(audio, bank) {
  const ctx = audio.ctx
  let mode = 'title'
  let next = 0
  let step = 0
  let drive = { stage: 0, mult: 1 }
  let bar = arrangement('title') // the arrangement latched for the bar being played
  let energy = 0.15 // smoothed toward the arrangement's, so filters glide
  let crashOnNext = false
  let chain = null
  const toWarm = ctx ? pluckNotes() : []

  /** The effect chain, built once the context exists. */
  function build() {
    const out = ctx.createGain()
    out.gain.value = mode === 'run' ? 0.6 : 0.85
    const tone = ctx.createBiquadFilter() // the master filter that closes on a death
    tone.type = 'lowpass'
    tone.frequency.value = 18000
    tone.Q.value = 0.8
    out.connect(tone).connect(audio.buses.music)
    const pump = ctx.createGain() // ducked by every kick
    pump.connect(out)
    const drums = ctx.createGain()
    drums.connect(out)
    const reverb = makeReverb(ctx, 2.4, 3.2)
    const wet = ctx.createGain()
    wet.gain.value = 0.32
    reverb.connect(wet).connect(out)
    const echo = makeEcho(ctx, { time: 0.4, feedback: 0.38, tone: 2400 })
    const echoWet = ctx.createGain()
    echoWet.gain.value = 0.5
    echo.output.connect(echoWet).connect(pump)
    echo.output.connect(reverb)
    return { out, tone, pump, drums, reverb, echo }
  }

  // ---- Voices

  const rec = (name) => bank?.get(name) ?? null

  function kick(t, beat) {
    // A recorded thud for the body, a short sine under it for weight.
    sample(ctx, chain.drums, { t, buf: rec('kick'), rate: 0.85, gain: 0.55, filter: { f0: 2500 } })
    osc(ctx, chain.drums, { t, dur: 0.24, f0: 120, f1: 45, glide: 0.09, gain: 0.26 })
    // Everything else ducks under the kick and swells back: the synthwave pump.
    const g = chain.pump.gain
    g.setValueAtTime(1, t)
    g.linearRampToValueAtTime(0.5, t + 0.01)
    g.linearRampToValueAtTime(1, t + beat * 0.5)
  }
  function snare(t) {
    // A wooden knock for the crack, a breath of noise for the wires.
    sample(ctx, chain.drums, { t, buf: rec('snare'), rate: 0.95, gain: 0.42, sends: [{ node: chain.reverb, amount: 0.35 }] })
    noise(ctx, chain.drums, { t, dur: 0.16, gain: 0.07, filter: { type: 'bandpass', f0: 3500, q: 0.6 }, sends: [{ node: chain.reverb, amount: 0.3 }] })
  }
  function hat(t, open) {
    // A slice of a recorded shaker (dice in a cup): every hit a different grain.
    const buf = rec('shaker')
    if (!buf) return
    sample(ctx, chain.drums, { t, buf, offset: Math.random() * (buf.duration - 0.2), dur: open ? 0.13 : 0.06, gain: open ? 0.3 : 0.22, filter: { type: 'highpass', f0: 2500 } })
  }
  function cymbal(t) {
    sample(ctx, chain.drums, { t, buf: rec('crash'), rate: 0.75, gain: 0.3, sends: [{ node: chain.reverb, amount: 0.7 }] })
    noise(ctx, chain.drums, { t, dur: 1.2, gain: 0.05, filter: { type: 'highpass', f0: 6000, f1: 4000, q: 0.5 }, sends: [{ node: chain.reverb, amount: 0.5 }] })
  }
  function bass(t, midi, dur) {
    const cut = 500 + energy * 1400
    // A plucked string, with a little filtered saw and a sine an octave under for the synthwave weight.
    pluck(ctx, chain.pump, { t, midi, dur, ...BASS, gain: 0.3, filter: { f0: cut } })
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi), type: 'sawtooth', gain: 0.05, attack: 0.005, filter: { f0: cut * 1.5, f1: cut * 0.6, q: 2 } })
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi - 12), type: 'sine', gain: 0.08, attack: 0.005 })
  }
  function pad(t, notes, dur) {
    const cut = 500 + energy * 1500
    // Soft and string-like: triangles detuned against each other, a quiet saw for some bow.
    for (const m of notes) {
      osc(ctx, chain.pump, { t, dur, f0: midiHz(m), type: 'triangle', detune: [-10, 9], gain: 0.07, attack: dur * 0.35, hold: dur * 0.2, sends: [{ node: chain.reverb, amount: 0.7 }] })
      osc(ctx, chain.pump, { t, dur, f0: midiHz(m), type: 'sawtooth', detune: [-6, 6], gain: 0.025, attack: dur * 0.4, hold: dur * 0.2, filter: { f0: cut * 0.6, f1: cut, dur: dur * 0.5, q: 0.5 }, sends: [{ node: chain.reverb, amount: 0.7 }] })
    }
  }
  function arp(t, midi, dur) {
    // A plucked string, harp-like: brighter and longer-ringing as the run heats up.
    pluck(ctx, chain.pump, { t, midi, dur: Math.max(dur, 0.35), ...HARP, gain: 0.15, filter: { f0: 1800 + energy * 5000 }, sends: [{ node: chain.echo.input, amount: 0.4 }, { node: chain.reverb, amount: 0.25 }] })
  }
  function lead(t, midi, dur) {
    // A vibraphone with its shimmer.
    mallet(ctx, chain.pump, { t, midi, dur: Math.max(0.6, dur * 1.5), gain: 0.13, tremolo: 5.5, sends: [{ node: chain.echo.input, amount: 0.35 }, { node: chain.reverb, amount: 0.4 }] })
  }

  function playStep(t, sixteenth) {
    const s16 = step % 16
    const barN = Math.floor(step / 16)
    if (s16 === 0) {
      // Layers and tempo change only on a bar line.
      bar = arrangement(mode, drive)
      chain.echo.delay.delayTime.setTargetAtTime(sixteenth * 3, t, 0.05) // a dotted eighth
      if (crashOnNext) {
        cymbal(t)
        crashOnNext = false
      }
    }
    const section = Math.floor(barN / BARS_PER_SECTION)
    const prog = PROGRESSIONS[section % PROGRESSIONS.length]
    const [root, shape] = prog[barN % 4]
    const beat = sixteenth * 4

    if (bar.pad && s16 === 0) pad(t, [root + 12 + shape[0], root + 12 + shape[1], root + 12 + shape[2]], sixteenth * 16)
    if (bar.kick && s16 % 4 === 0) kick(t, beat)
    if (bar.snare && (s16 === 4 || s16 === 12)) snare(t)
    if (bar.hats >= 1 && s16 % 2 === 0 && s16 % 4 !== 0) hat(t, bar.hats >= 2)
    if (bar.hats >= 2 && s16 % 2 === 1) hat(t, false)
    if (bar.bass === 'slow' && s16 % 4 === 0) bass(t, root, beat * 0.9)
    else if (bar.bass === 'eighths' && s16 % 2 === 0) bass(t, root, sixteenth * 1.7)
    else if (bar.bass === 'bounce' && s16 % 2 === 0) bass(t, s16 % 4 === 2 ? root + 12 : root, sixteenth * 1.7)
    if (bar.arp) {
      const up = s16 >= 8 ? 12 : 0
      // Calm screens play every other note.
      if (mode === 'run' || s16 % 2 === 0) arp(t, root + 24 + shape[s16 % 4] + up, sixteenth * 0.9)
    }
    if (bar.lead) {
      const motif = MOTIFS[section % MOTIFS.length]
      const pos = (barN % 2) * 16 + s16
      for (const [at, tone, len] of motif) if (at === pos) lead(t, root + 36 + shape[tone], sixteenth * len)
    }
  }

  return {
    get mode() {
      return mode
    },
    setMode(m) {
      if (m === mode) return
      mode = m
      if (chain) chain.tone.frequency.setTargetAtTime(18000, ctx.currentTime, 0.3)
      // The calm screens have fewer layers, so they play a little louder to sit level with a run.
      if (chain) chain.out.gain.setTargetAtTime(m === 'run' ? 0.6 : 0.85, ctx.currentTime, 0.3)
      // A new screen starts its music on a fresh bar.
      step = Math.ceil(step / 16) * 16
    },
    /** Call each frame. speed: the world's scroll speed; running: false while paused. */
    update(speed, running, d) {
      if (d) drive = d
      for (let i = 0; i < 2 && toWarm.length; i++) warmPluck(ctx, toWarm.shift())
      if (!ctx || ctx.state !== 'running' || !running) {
        next = 0
        return
      }
      if (!chain) chain = build()
      const now = ctx.currentTime
      if (next < now) next = now + 0.05
      const target = arrangement(mode, drive).energy
      energy += (target - energy) * 0.02
      const bpm = mode === 'run' ? runBpm(speed) : arrangement(mode).bpm
      const sixteenth = 60 / bpm / 4
      while (next < now + 0.2) {
        playStep(next, sixteenth)
        next += sixteenth
        step++
      }
    },
    /** A new stage: a riser now, and a cymbal on the next bar's first beat. */
    stage() {
      if (!chain || !ctx) return
      noise(ctx, chain.out, { t: ctx.currentTime, dur: 0.9, gain: 0.09, attack: 0.7, filter: { type: 'bandpass', f0: 500, f1: 7000, q: 2 }, sends: [{ node: chain.reverb, amount: 0.5 }] })
      crashOnNext = true
    },
    /** The run ended: the whole mix sinks under a closing filter until the next screen's music. */
    crash() {
      if (!chain || !ctx) return
      chain.tone.frequency.cancelScheduledValues(ctx.currentTime)
      chain.tone.frequency.setTargetAtTime(220, ctx.currentTime, 0.18)
    }
  }
}
