// Flipwing's sound effects: each one layered from a few voices (a body, a transient, a tail in a
// short reverb) instead of a single beep, all on the SFX bus. Pitched sounds sit in A minor
// pentatonic, the music's key, so they never clash with it. Game code only calls sfx.<name>().

import { makeReverb, midiHz, noise, osc } from './voices.js'

/** A minor pentatonic from A4 upwards: star pickups walk up it. */
const PENTA = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93]
const jitter = (f, amount = 0.04) => f * (1 + (Math.random() * 2 - 1) * amount)

export function createSfx(audio) {
  const ctx = audio.ctx
  let chain = null
  const lastAt = {}
  function setup() {
    if (!ctx) return false
    if (!chain) {
      const out = ctx.createGain()
      out.gain.value = 0.9
      out.connect(audio.buses.sfx)
      const reverb = makeReverb(ctx, 1.1, 2.5)
      const wet = ctx.createGain()
      wet.gain.value = 0.35
      reverb.connect(wet).connect(out)
      chain = { out, reverb }
    }
    return true
  }
  /** Runs a sound unless the same one started under 40 ms ago (stacked copies only get louder). */
  const play = (name, fn) => () => {
    if (!setup()) return
    const now = ctx.currentTime
    if (lastAt[name] !== undefined && now - lastAt[name] < 0.04) return
    lastAt[name] = now
    fn(now)
  }
  const verb = (amount) => [{ node: chain.reverb, amount }]

  const sfx = {
    /** Flip: a swish and a chirp, up to colour B and down to colour A. */
    flip(up) {
      play('flip', (t) => {
        noise(ctx, chain.out, { t, dur: 0.13, gain: 0.16, filter: up ? { f0: 900, f1: 5000, q: 2.5 } : { f0: 5000, f1: 900, q: 2.5 } })
        osc(ctx, chain.out, { t, dur: 0.1, f0: jitter(up ? 620 : 1000), f1: up ? 1050 : 560, type: 'square', gain: 0.06, filter: { f0: 3000, q: 1 }, sends: verb(0.2) })
      })()
    },
    /** A gate burst: a thump, a crack of noise and a chord that climbs with the multiplier. */
    gate(mult) {
      play('gate', (t) => {
        osc(ctx, chain.out, { t, dur: 0.16, f0: 190, f1: 60, glide: 0.08, gain: 0.3 })
        noise(ctx, chain.out, { t, dur: 0.12, gain: 0.14, filter: { type: 'highpass', f0: 2500 } })
        const root = 69 + [0, 0, 2, 3, 5, 7][mult] // A, A, B, C, D, E
        for (const [i, n] of [0, 7, 12].entries()) {
          osc(ctx, chain.out, { t: t + i * 0.015, dur: 0.32, f0: midiHz(root + n), type: 'triangle', gain: 0.07, sends: verb(0.4) })
          osc(ctx, chain.out, { t: t + i * 0.015, dur: 0.18, f0: midiHz(root + n), type: 'sawtooth', gain: 0.025, filter: { f0: 4000, f1: 900 } })
        }
      })()
    },
    /** Late flip: a quick sparkling run up high. */
    late() {
      play('late', (t) => {
        ;[81, 84, 88, 93].forEach((n, i) => osc(ctx, chain.out, { t: t + i * 0.045, dur: 0.22, f0: midiHz(n + 12), type: 'sine', gain: 0.07, sends: verb(0.6) }))
        noise(ctx, chain.out, { t, dur: 0.25, gain: 0.05, filter: { type: 'highpass', f0: 9000 } })
      })()
    },
    /** A new multiplier level: a rising arpeggio over a whoosh. */
    multUp(mult) {
      play('multUp', (t) => {
        const base = 57 + mult * 2
        ;[0, 4, 7, 12, 16].forEach((n, i) => osc(ctx, chain.out, { t: t + i * 0.05, dur: 0.26, f0: midiHz(base + 12 + n), type: 'sawtooth', detune: [-7, 7], gain: 0.05, filter: { f0: 5000, f1: 1500 }, sends: verb(0.5) }))
        noise(ctx, chain.out, { t, dur: 0.35, gain: 0.08, attack: 0.25, filter: { f0: 800, f1: 6000, q: 2 } })
      })()
    },
    /** A star: a soft bell that walks up the scale while the chain lasts. */
    star(chain_) {
      play('star', (t) => {
        const n = PENTA[chain_ % PENTA.length] + 12
        osc(ctx, chain.out, { t, dur: 0.18, f0: midiHz(n), type: 'sine', gain: 0.07, sends: verb(0.4) })
        osc(ctx, chain.out, { t, dur: 0.06, f0: midiHz(n + 19), type: 'sine', gain: 0.025 })
      })()
    },
    shieldReady() {
      play('shieldReady', (t) => {
        for (const [i, n] of [69, 76, 81, 88].entries()) osc(ctx, chain.out, { t: t + i * 0.06, dur: 0.7, f0: midiHz(n), type: 'triangle', detune: [-6, 6], gain: 0.06, attack: 0.04, sends: verb(0.6) })
        noise(ctx, chain.out, { t, dur: 0.6, gain: 0.05, attack: 0.3, filter: { f0: 2000, f1: 9000, q: 3 } })
      })()
    },
    /** The shield shatters: glass and a falling ping. */
    shieldBreak() {
      play('shieldBreak', (t) => {
        noise(ctx, chain.out, { t, dur: 0.4, gain: 0.22, filter: { type: 'highpass', f0: 4000, f1: 1500 }, sends: verb(0.5) })
        osc(ctx, chain.out, { t, dur: 0.35, f0: 2200, f1: 300, type: 'square', detune: [-15, 15], gain: 0.05, filter: { f0: 5000 } })
        osc(ctx, chain.out, { t, dur: 0.25, f0: 150, f1: 50, gain: 0.25 })
      })()
    },
    /** The streak breaks: a short sag down. */
    streakLost() {
      play('streakLost', (t) => {
        osc(ctx, chain.out, { t, dur: 0.3, f0: 330, f1: 110, type: 'sawtooth', detune: [-10, 10], gain: 0.08, filter: { f0: 2200, f1: 400 } })
      })()
    },
    /** The ship explodes: a deep boom, a roar that darkens, and a falling tone. */
    death() {
      play('death', (t) => {
        osc(ctx, chain.out, { t, dur: 0.9, f0: 120, f1: 30, glide: 0.5, gain: 0.45 })
        noise(ctx, chain.out, { t, dur: 1.1, gain: 0.32, filter: { type: 'lowpass', f0: 7000, f1: 180, q: 0.8 }, sends: verb(0.6) })
        osc(ctx, chain.out, { t, dur: 0.8, f0: 330, f1: 55, type: 'sawtooth', detune: [-14, 14], gain: 0.09, filter: { f0: 2500, f1: 200 } })
      })()
    },
    // Menus
    menuMove() {
      play('menuMove', (t) => osc(ctx, chain.out, { t, dur: 0.04, f0: 1760, type: 'sine', gain: 0.05, filter: { f0: 3000 } }))()
    },
    menuChoose() {
      play('menuChoose', (t) => {
        osc(ctx, chain.out, { t, dur: 0.08, f0: midiHz(76), type: 'square', gain: 0.05, filter: { f0: 2500 } })
        osc(ctx, chain.out, { t: t + 0.05, dur: 0.14, f0: midiHz(81), type: 'square', gain: 0.05, filter: { f0: 2500 }, sends: verb(0.3) })
      })()
    },
    menuBack() {
      play('menuBack', (t) => {
        osc(ctx, chain.out, { t, dur: 0.08, f0: midiHz(81), type: 'square', gain: 0.045, filter: { f0: 2000 } })
        osc(ctx, chain.out, { t: t + 0.05, dur: 0.12, f0: midiHz(76), type: 'square', gain: 0.045, filter: { f0: 2000 } })
      })()
    },
    /** A tally line counting in; n climbs a step each line. */
    tally(n) {
      play('tally', (t) => osc(ctx, chain.out, { t, dur: 0.1, f0: midiHz(PENTA[Math.min(n + 2, PENTA.length - 1)]), type: 'square', gain: 0.045, filter: { f0: 3000, f1: 1200 }, sends: verb(0.3) }))()
    },
    /** A new best score: a short fanfare. */
    newBest() {
      play('newBest', (t) => {
        ;[[69, 0], [73, 0.1], [76, 0.2], [81, 0.3]].forEach(([n, d]) => osc(ctx, chain.out, { t: t + d, dur: d === 0.3 ? 0.9 : 0.2, f0: midiHz(n), type: 'sawtooth', detune: [-8, 8], gain: 0.06, filter: { f0: 4000, f1: 1800 }, sends: verb(0.5) }))
        noise(ctx, chain.out, { t: t + 0.3, dur: 1, gain: 0.06, filter: { type: 'highpass', f0: 6000 }, sends: verb(0.5) })
      })()
    },
    /** Something bought in the Hangar. */
    buy() {
      play('buy', (t) => [69, 72, 76, 81].forEach((n, i) => osc(ctx, chain.out, { t: t + i * 0.08, dur: 0.3, f0: midiHz(n), type: 'triangle', gain: 0.08, sends: verb(0.5) })))()
    },
    /** Not enough stars. */
    denied() {
      play('denied', (t) => osc(ctx, chain.out, { t, dur: 0.2, f0: 155, type: 'sawtooth', detune: [-20, 20], gain: 0.08, filter: { f0: 900 } }))()
    }
  }
  return sfx
}
