// Flipwing's sound effects. Each is built on a recorded hit (assets/sfx: Kenney's CC0 glass,
// metal, wood, cloth and ceramic chips) with a played note or a touch of synth on top, so they
// sound like things happening rather than beeps. Notes are played on a mallet in A minor
// pentatonic, the music's key. All on the SFX bus. Game code only calls sfx.<name>().

import { mallet, noise, osc, sample, makeReverb } from './voices.js'

/** Every recorded one-shot the game loads (assets/sfx/<name>.ogg), for createBank. */
export const SAMPLES = ['kick', 'snare', 'shaker', 'crash', 'swish-1', 'swish-2', 'glass-1', 'glass-2', 'glass-3', 'glass-break', 'bell', 'metal-hit', 'thud', 'knock', 'chip-1', 'chip-2', 'chips-stack', 'chips-handle', 'card']

/** A minor pentatonic from A4 upwards: star pickups walk up it. */
const PENTA = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93]
const vary = (amount = 0.05) => 1 + (Math.random() * 2 - 1) * amount

export function createSfx(audio, bank) {
  const ctx = audio.ctx
  let chain = null
  const lastAt = {}
  let round = 0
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
  const play = (name, fn) => {
    if (!setup()) return
    const now = ctx.currentTime
    if (lastAt[name] !== undefined && now - lastAt[name] < 0.04) return
    lastAt[name] = now
    fn(now)
  }
  const verb = (amount) => [{ node: chain.reverb, amount }]
  const rec = (name) => bank?.get(name) ?? null
  /** One of several takes, in turn, so repeats never sound identical. */
  const take = (...names) => rec(names[round++ % names.length])
  const hit = (t, name, opts = {}) => sample(ctx, chain.out, { t, buf: typeof name === 'string' ? rec(name) : name, ...opts })
  const note = (t, midi, opts = {}) => mallet(ctx, chain.out, { t, midi, ...opts })

  return {
    /** Flip: a cloth swish, with a soft chirp up (colour B) or down (colour A) to say which way. */
    flip(up) {
      play('flip', (t) => {
        hit(t, take('swish-1', 'swish-2'), { rate: (up ? 1.15 : 0.9) * vary(0.04), gain: 0.55, filter: { type: 'highpass', f0: 400 } })
        osc(ctx, chain.out, { t, dur: 0.08, f0: up ? 700 : 1000, f1: up ? 1000 : 640, type: 'triangle', gain: 0.035, sends: verb(0.2) })
      })
    },
    /** A gate burst: a glass hit and a struck chord that climbs with the multiplier. */
    gate(mult) {
      play('gate', (t) => {
        hit(t, take('glass-1', 'glass-2', 'glass-3'), { rate: (0.9 + mult * 0.05) * vary(0.03), gain: 0.4, sends: verb(0.3) })
        osc(ctx, chain.out, { t, dur: 0.12, f0: 160, f1: 60, glide: 0.07, gain: 0.16 })
        const root = 69 + [0, 0, 2, 3, 5, 7][mult] // A, A, B, C, D, E
        ;[0, 7, 12].forEach((n, i) => note(t + i * 0.018, root + n, { dur: 0.6, gain: 0.07, sends: verb(0.4) }))
      })
    },
    /** Late flip: glass high and bright, then a quick run up on the vibraphone. */
    late() {
      play('late', (t) => {
        hit(t, take('glass-2', 'glass-3'), { rate: 1.6, gain: 0.3, sends: verb(0.5) })
        ;[81, 84, 88, 93].forEach((n, i) => note(t + 0.03 + i * 0.045, n + 12, { dur: 0.5, gain: 0.05, sends: verb(0.6) }))
      })
    },
    /** A new multiplier level: a swish up into a rising mallet arpeggio. */
    multUp(mult) {
      play('multUp', (t) => {
        hit(t, rec('swish-1'), { rate: 1.3, gain: 0.4 })
        const base = 57 + mult * 2
        ;[0, 4, 7, 12, 16].forEach((n, i) => note(t + 0.04 + i * 0.05, base + 12 + n, { dur: 0.7, gain: 0.07, tremolo: 6, sends: verb(0.5) }))
      })
    },
    /** A star: a small mallet note that walks up the scale while the line of stars lasts. */
    star(step) {
      play('star', (t) => {
        note(t, PENTA[step % PENTA.length] + 12, { dur: 0.35, gain: 0.06, sends: verb(0.35) })
      })
    },
    /** The shield is ready: a struck bell under a bright chord. */
    shieldReady() {
      play('shieldReady', (t) => {
        hit(t, rec('bell'), { rate: 1.25, gain: 0.35, sends: verb(0.6) })
        ;[69, 76, 81, 88].forEach((n, i) => note(t + i * 0.06, n, { dur: 1.2, gain: 0.06, tremolo: 5, sends: verb(0.6) }))
      })
    },
    /** The shield shatters: breaking glass and a thud. */
    shieldBreak() {
      play('shieldBreak', (t) => {
        hit(t, rec('glass-break'), { gain: 0.6, sends: verb(0.5) })
        hit(t, rec('thud'), { rate: 1.1, gain: 0.3 })
      })
    },
    /** The streak breaks: a dull knock and two low notes falling. */
    streakLost() {
      play('streakLost', (t) => {
        hit(t, rec('knock'), { rate: 0.8, gain: 0.4 })
        note(t, 57, { dur: 0.3, gain: 0.07 })
        note(t + 0.1, 52, { dur: 0.45, gain: 0.07 })
      })
    },
    /** The ship is destroyed: a metal crash and a heavy hit over a deep boom and a darkening roar. */
    death() {
      play('death', (t) => {
        hit(t, rec('metal-hit'), { rate: 0.7, gain: 0.55, sends: verb(0.6) })
        hit(t, rec('thud'), { rate: 0.75, gain: 0.5 })
        osc(ctx, chain.out, { t, dur: 0.9, f0: 110, f1: 30, glide: 0.5, gain: 0.35 })
        noise(ctx, chain.out, { t, dur: 1.1, gain: 0.2, filter: { type: 'lowpass', f0: 5000, f1: 160, q: 0.7 }, sends: verb(0.6) })
      })
    },
    // Menus: ceramic chips, like counters on a table.
    menuMove() {
      play('menuMove', (t) => hit(t, take('chip-1', 'chip-2'), { rate: 1.1 * vary(0.03), gain: 0.25 }))
    },
    menuChoose() {
      play('menuChoose', (t) => {
        hit(t, rec('chips-stack'), { gain: 0.35 })
        note(t, 76, { dur: 0.3, gain: 0.06 })
        note(t + 0.06, 81, { dur: 0.45, gain: 0.06, sends: verb(0.3) })
      })
    },
    menuBack() {
      play('menuBack', (t) => {
        hit(t, rec('card'), { gain: 0.35, rate: 1.1 })
        note(t, 81, { dur: 0.3, gain: 0.05 })
        note(t + 0.06, 76, { dur: 0.4, gain: 0.05 })
      })
    },
    /** A tally line counting in: a chip, a step higher each line. */
    tally(n) {
      play('tally', (t) => {
        hit(t, take('chip-1', 'chip-2'), { rate: 0.95 + n * 0.08, gain: 0.35 })
        note(t, PENTA[Math.min(n + 2, PENTA.length - 1)], { dur: 0.4, gain: 0.05, sends: verb(0.3) })
      })
    },
    /** A new best score: a bell and a vibraphone fanfare. */
    newBest() {
      play('newBest', (t) => {
        hit(t + 0.3, rec('bell'), { gain: 0.35, sends: verb(0.6) })
        ;[[69, 0], [73, 0.1], [76, 0.2], [81, 0.3]].forEach(([n, d]) => note(t + d, n, { dur: d === 0.3 ? 1.6 : 0.5, gain: 0.08, tremolo: d === 0.3 ? 5.5 : 0, sends: verb(0.5) }))
      })
    },
    /** Something bought in the Hangar: a handful of chips and an arpeggio. */
    buy() {
      play('buy', (t) => {
        hit(t, rec('chips-handle'), { gain: 0.4 })
        ;[69, 72, 76, 81].forEach((n, i) => note(t + 0.05 + i * 0.08, n, { dur: 0.6, gain: 0.07, sends: verb(0.5) }))
      })
    },
    /** Not enough stars: a dull knock and a low note. */
    denied() {
      play('denied', (t) => {
        hit(t, rec('knock'), { rate: 0.7, gain: 0.45 })
        note(t, 45, { dur: 0.4, gain: 0.09 })
      })
    }
  }
}

