// Flipwing's synthwave score, sequenced in code on the music bus so it follows the Music slider.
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
//   const music = createMusic(audio)
//   music.setMode('title' | 'run' | 'over')
//   music.update(speed, running, { stage, mult })   // every frame
//   music.stage()   // a riser and a cymbal on the next downbeat, when a new stage starts
//   music.crash()   // the death: the music drops under a closing filter

import { makeEcho, makeReverb, midiHz, noise, osc } from './voices.js'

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

export function createMusic(audio) {
  const ctx = audio.ctx
  let mode = 'title'
  let next = 0
  let step = 0
  let drive = { stage: 0, mult: 1 }
  let bar = arrangement('title') // the arrangement latched for the bar being played
  let energy = 0.15 // smoothed toward the arrangement's, so filters glide
  let crashOnNext = false
  let chain = null

  /** The effect chain, built once the context exists. */
  function build() {
    const out = ctx.createGain()
    out.gain.value = 0.9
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

  function kick(t, beat) {
    osc(ctx, chain.drums, { t, dur: 0.32, f0: 170, f1: 48, glide: 0.1, gain: 0.36 })
    noise(ctx, chain.drums, { t, dur: 0.025, gain: 0.16, filter: { type: 'bandpass', f0: 3500, q: 0.7 } })
    // Everything else ducks under the kick and swells back: the synthwave pump.
    const g = chain.pump.gain
    g.setValueAtTime(1, t)
    g.linearRampToValueAtTime(0.42, t + 0.01)
    g.linearRampToValueAtTime(1, t + beat * 0.55)
  }
  function snare(t) {
    noise(ctx, chain.drums, { t, dur: 0.2, gain: 0.2, filter: { type: 'bandpass', f0: 2200, f1: 1400, q: 0.8 }, sends: [{ node: chain.reverb, amount: 0.5 }] })
    osc(ctx, chain.drums, { t, dur: 0.09, f0: 220, f1: 160, type: 'triangle', gain: 0.14 })
  }
  function hat(t, open) {
    noise(ctx, chain.drums, { t, dur: open ? 0.16 : 0.035, gain: open ? 0.09 : 0.075, filter: { type: 'highpass', f0: 8000 } })
  }
  function cymbal(t) {
    noise(ctx, chain.drums, { t, dur: 1.6, gain: 0.12, filter: { type: 'highpass', f0: 5500, f1: 3500, q: 0.5 }, sends: [{ node: chain.reverb, amount: 0.6 }] })
  }
  function bass(t, midi, dur) {
    const cut = 260 + energy * 1100
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi), type: 'sawtooth', detune: [-8, 8], gain: 0.22, attack: 0.005, filter: { f0: cut * 3.6, f1: cut * 1.3, dur: dur * 0.7, q: 5 } })
    // A sine an octave under: the weight on speakers that can play it; the saw carries it on a phone.
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi - 12), type: 'sine', gain: 0.09, attack: 0.005 })
  }
  function pad(t, notes, dur) {
    const cut = 700 + energy * 2200
    for (const m of notes) {
      osc(ctx, chain.pump, { t, dur, f0: midiHz(m), type: 'sawtooth', detune: [-12, 0, 11], gain: 0.065, attack: dur * 0.35, hold: dur * 0.2, filter: { f0: cut * 0.6, f1: cut, dur: dur * 0.5, q: 0.7 }, sends: [{ node: chain.reverb, amount: 0.7 }] })
    }
  }
  function arp(t, midi, dur) {
    const cut = 900 + energy * 4200
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi), type: 'square', gain: 0.07, attack: 0.004, filter: { f0: cut, f1: cut * 0.4, q: 3 }, sends: [{ node: chain.echo.input, amount: 0.45 }, { node: chain.reverb, amount: 0.2 }] })
  }
  function lead(t, midi, dur) {
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi), type: 'sawtooth', detune: [-9, 9], gain: 0.085, attack: 0.02, hold: dur * 0.5, filter: { f0: 4200, f1: 2000, q: 1.5 }, sends: [{ node: chain.echo.input, amount: 0.4 }, { node: chain.reverb, amount: 0.35 }] })
    osc(ctx, chain.pump, { t, dur, f0: midiHz(midi + 12), type: 'triangle', gain: 0.03, attack: 0.02, hold: dur * 0.5 })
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
      // A new screen starts its music on a fresh bar.
      step = Math.ceil(step / 16) * 16
    },
    /** Call each frame. speed: the world's scroll speed; running: false while paused. */
    update(speed, running, d) {
      if (d) drive = d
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
