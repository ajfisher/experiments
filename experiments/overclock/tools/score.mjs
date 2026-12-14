// OVERCLOCK • original tracker score. Run with node tools/score.mjs <output.wav>.
// All pattern positions are sixteenths. Each bar is exactly 90,000 stereo frames.
import { writeFileSync } from 'node:fs'

if (!process.argv[2]) throw new Error('Supply a WAV output path')
const rate = 48000, bpm = 128, tick = 60 / bpm / 4, bar = tick * 16
const length = 68 * bar * rate, tau = 2 * Math.PI
const { sin, exp, min, max, abs, tanh } = Math
const hz = midi => 440 * 2 ** ((midi - 69) / 12)
const clamp = n => min(1, max(0, n))
const ramp = (a, b, n) => clamp((n - a) / (b - a))
const frac = x => x - Math.floor(x)
let seed = 0xf15e2026
function noise() {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return seed / 2147483648
}

// The kick ducks the instrument bus and FX returns together. Drums have their
// own stereo path. Echo and room sends are pre-fader relative to the ducking.
const channel = () => new Float32Array(length)
const l = channel(), r = channel(), musicL = channel(), musicR = channel()
const echo = channel(), room = channel(), pump = channel()

function voice(step, seconds, gain, waveform, pan = 0, wet = 0, repeat = 0, dry = false) {
  const start = Math.round(step * tick * rate), count = Math.round(seconds * rate)
  const left = dry ? l : musicL, right = dry ? r : musicR
  const gl = Math.sqrt(1 - pan), gr = Math.sqrt(1 + pan)
  const end = min(count, length - start)
  for (let i = 0; i < end; ++i) {
    const x = waveform(i / rate) * gain
    const j = start + i
    left[j] += x * gl
    right[j] += x * gr
    room[j] += x * wet
    echo[j] += x * repeat
  }
}

// Polynomial correction for the edges of the pulse and saw oscillators.
function edge(p, dt) {
  if (p < dt) return -((p / dt - 1) ** 2)
  if (p > 1 - dt) return ((p - 1) / dt + 1) ** 2
  return 0
}
function saw(p, dt) {
  return 2 * p - 1 - edge(p, dt)
}
function pulse(p, dt, duty) {
  return 2 * ((p < duty ? 1 : 0) - duty) + edge(p, dt) - edge(frac(p - duty), dt)
}

function chip(s, key, ticks, gain, pan = 0, duty = .5, delay = 0) {
  const f = hz(key), len = tick * ticks
  let lp = 0
  voice(s, len, gain, t => {
    const p = frac(f * (t + .00025 * (1 - exp(-170 * t))) +
      .042 * ramp(.10, .25, t) * sin(t * 34))
    const raw = .72 * pulse(p, f / rate, duty) + .32 * sin(p * tau)
    lp += .34 * (raw - lp)
    return lp * min(1, t * 700, (len - t) * 130) * (.63 + .37 * exp(-13 * t))
  }, pan, delay * .45, delay)
}

function bell(s, key, ticks, gain, pan, wet = .52) {
  const w = tau * hz(key), len = ticks * tick
  voice(s, len, gain, t => {
    const fm = sin(w * 2.007 * t) * (.19 + 1.6 * exp(-12 * t))
    const x = .66 * sin(w * t + fm) + .30 * sin(w * 1.002 * t) +
      .23 * sin(w * 3.993 * t + fm) * exp(-4 * t)
    return x * min(1, t * 400, (len - t) * 4) * exp(-1.78 * t)
  }, pan, wet, .33)
}

// Detuned stereo strings, also used for the short syncopated chord stabs.
// Independent free-running phases keep successive chords from retriggering flat.
function strings(s, notes, ticks, gain, attack, release, brightness) {
  const hold = tick * ticks, len = hold + release
  for (const key of notes) {
    for (const side of [-1, 1]) {
      const f = hz(key), a = f * (1 + side * .0041), b = f * (1 - side * .008)
      const phase = .5 + noise() * .5, phase2 = .5 + noise() * .5
      let lp = 0, lp2 = 0
      voice(s, len, gain, t => {
        const envelope = min(1, t / attack, (len - t) / release)
        const freq = .07 + brightness * (.3 + .7 * envelope) * (.85 + .15 * sin(6 * t + key))
        const vibrato = .045 * sin(4.3 * t + phase * tau)
        const x = saw(frac(phase + t * a + vibrato), a / rate) +
          .68 * saw(frac(phase2 + t * b - vibrato), b / rate)
        lp += freq * (x - lp)
        lp2 += freq * (lp - lp2)
        return lp2 * envelope * (.72 + .28 * exp(-6 * t))
      }, side * .7, .33, .045)
    }
  }
}

// A single lead moves from an 8-bit pulse to a double-tracked, octave-stacked
// saw. The short portamento comes from integrating the pitch envelope.
function anthem(s, key, ticks, previous, gain, high) {
  const len = tick * ticks + .064, f = hz(key)
  const bend = Math.max(-.23, Math.min(.23, hz(previous) / f - 1))
  for (const side of [-1, 1]) {
    let lp = 0, lp2 = 0
    voice(s, len, gain, t => {
      const phase = f * (t + bend * .018 * (1 - exp(-t / .018))) +
        .082 * sin(34 * t) * ramp(.12, .25, t)
      const dt = f / rate
      const body = saw(frac(phase * (1 + side * .0024)), dt) +
        .80 * saw(frac(phase * (1 - side * .0063) + .23), dt)
      const edgeVoice = .48 * pulse(frac(phase * (1 + side * .0004)), dt, .44) +
        high * saw(frac(phase * (2 + side * .014) + .14), dt * 2)
      const cutoff = .32 + .30 * exp(-13 * t)
      lp += cutoff * (body - edgeVoice - lp)
      lp2 += cutoff * (lp - lp2)
      return lp2 * min(1, t * 210, (len - t) * 15) * (.78 + .22 * exp(-13 * t))
    }, side * .64, .19, .24)
  }
}

function bass(s, key, ticks, gain, grit = .22) {
  const len = ticks * tick, f = hz(key)
  let lp = 0
  voice(s, len, gain, t => {
    const p = frac(f * (t - .0018 * exp(-110 * t)))
    const color = .045 + grit * exp(-t * 17)
    lp += color * (saw(frac(2 * p + .5), f * 2 / rate) - lp)
    return tanh(1.15 * sin(tau * p) + .36 * sin(2 * tau * p) - grit * 2 * lp) *
      min(1, t * 190, (len - t) * 62)
  })
}

// Resonant mono line with slides and accents. Notes are [step, semitones,
// accent, slide-into]. The filter is a topology-preserving state-variable pair.
const lines = [
  [[0,0,1],[2,12,0],[3,12,1],[5,0,0,1],[6,7,1],[8,0,0],[10,12,1],[11,19,0,1],[13,12,1],[15,0,0]],
  [[0,0,1],[1,12,0,1],[3,7,1],[5,0,0],[7,12,1],[8,0,0,1],[10,0,1],[12,19,1],[13,12,0,1],[14,7,0]],
  [[0,0,1],[2,12,1],[4,0,0],[5,12,1],[6,19,1,1],[8,0,1],[9,0,0],[11,12,1],[13,7,0,1],[14,12,1]],
  [[0,0,1],[2,0,0],[3,12,1],[5,19,1,1],[7,12,0],[9,7,1],[10,0,1,1],[12,12,1],[14,19,1],[15,24,0,1]]
]
function acid(s, root, variant, open, gain) {
  const notes = lines[variant]
  let phase = 0, ic1 = 0, ic2 = 0, lp = 0, f = hz(root)
  for (const [index, [pos, interval, accent, slide]] of notes.entries()) {
    const next = notes[index + 1], linked = next?.[3]
    const len = ((next?.[0] ?? 16) - pos) * tick * (linked ? 1 : .88)
    const target = hz(root + interval)
    const follow = slide ? .0015 : .08
    const k = .44 - open * .22
    voice(s + pos, len, gain, t => {
      f += (target - f) * follow
      phase = frac(phase + f / rate)
      const x = .86 * saw(phase, f / rate) + .14 * pulse(phase, f / rate, .5)
      const sweep = exp(-t * (accent ? 13 : 24))
      const fc = 170 + open * 370 + (340 + open * 2800) * sweep * (accent ? 1 : .43)
      const g = Math.tan(Math.PI * fc / rate)
      const bp = (ic1 + g * (x - ic2)) / (1 + g * (g + k))
      const lo = ic2 + g * bp
      ic1 = 2 * bp - ic1
      ic2 = 2 * lo - ic2
      lp += .40 * (tanh(1.9 * lo) - lp)
      return lp * (.52 + .23 * accent + .25 * sweep) *
        min(1, slide ? 1 : t * 550, linked ? 1 : (len - t) * 85)
    }, .13 * sin(s), .12, .24)
  }
}

function kick(s, gain, depth) {
  const start = Math.round(s * tick * rate)
  for (let i = 0; i < .235 * rate; i++) {
    const t = i / rate
    pump[start + i] = max(pump[start + i], depth * (1 - ramp(.027, .235, t)) ** 1.9)
  }
  voice(s, .43, gain, t => {
    const phase = 46.25 * t + 2.4 * (1 - exp(-52 * t)) + .94 * (1 - exp(-290 * t))
    const body = sin(phase * tau) * exp(-8.6 * t)
    return tanh(1.75 * body + .28 * noise() * exp(-540 * t)) *
      min(1, t * 3400, (.43 - t) * 31)
  }, 0, .022, 0, true)
}

function snare(s, gain, clap = false, pan = 0) {
  let lf = 0, hf = 0
  voice(s, .29, gain, t => {
    const n = noise()
    lf += .14 * (n - lf)
    hf += .80 * (n - hf)
    const burst = clap && t < .031 ? exp(-165 * (t % .010)) : exp(-18 * t)
    const snap = (hf - lf) * burst * (clap ? 1.8 : 1.28)
    const skin = sin(tau * (185 * t + .62 * (1 - exp(-175 * t))))
    return (snap + (clap ? .27 : .93) * skin * exp(-28 * t)) * min(1, t * 1000, (.29 - t) * 50)
  }, pan, clap ? .36 : .22, 0, true)
}

function hat(s, gain, open = false, pan = 0) {
  let lp = 0, hp = 0
  const len = open ? .22 : .074
  voice(s, len, gain, t => {
    const x = noise() + .42 * sin(37900 * t + 3.7 * sin(9541 * t))
    lp += .56 * (x - lp)
    hp += .85 * (x - lp - hp)
    return hp * exp(-(open ? 17 : 69) * t) * min(1, t * 1250, (len - t) * 100)
  }, pan, .15, 0, true)
}

function tom(s, key, gain, pan) {
  const f = hz(key)
  voice(s, .34, gain, t =>
    (sin(tau * (t * f + 1.6 * (1 - exp(-47 * t)))) + .3 * noise() * exp(-200 * t)) *
      exp(-13 * t) * min(1, t * 1300, (.34 - t) * 50), pan, .26, .13, true)
}

function sweep(s, ticks, gain, up) {
  const len = ticks * tick
  for (const side of [-1, 1]) {
    let lp = 0, lf = 0
    voice(s, len, gain, t => {
      const u = up ? t / len : 1 - t / len
      const pos = u ** (up ? 2 : 3)
      lp += (.03 + pos * .71) * (noise() - lp)
      lf += (.009 + .31 * pos) * (lp - lf)
      return (lp - lf) * pos * min(1, t * 140, (len - t) * 62)
    }, .85 * side, .41, 0, true)
  }
}

function riser(s, ticks, gain) {
  const len = ticks * tick, k = Math.log(8) / len
  for (const side of [-1, 1]) {
    const f = hz(42) * (1 + side * .011)
    voice(s, len, gain, t => {
      const p = f * (exp(k * t) - 1) / k
      const w = 2 * Math.PI * p
      return (sin(w) + .55 * sin(w * 2) + .32 * sin(w * 3)) *
        (t / len) ** 2 * min(1, (len - t) * 25)
    }, side * .61, .32, .10)
  }
  sweep(s, ticks, gain * 2.7, true)
}

// F# minor. Bass, open voicing, and tracker arpeggio for each harmony.
const F = [30, [54,57,61,68], [66,69,73,76]]
const D = [26, [54,57,61,64], [62,66,69,73]]
const A = [33, [52,57,61,71], [64,69,73,76]]
const E = [28, [52,56,59,66], [64,68,71,76]]
const C = [25, [53,56,59,61], [65,68,71,73]]
const cycle = [F,D,A,E,F,D,A,E]
const hook = [
  [[0,66,2.5],[3,73,2.5],[6,71,1.5],[8,69,3.5],[12,68,2.5],[15,69,.85]],
  [[0,66,5],[6,64,1.5],[8,62,3],[12,66,1.5],[14,69,1.5]],
  [[0,73,2.5],[3,76,2.5],[6,73,2.5],[9,71,2.5],[12,69,3]],
  [[0,68,2.5],[3,71,2.5],[6,66,1.5],[8,64,4.5],[14,64,1.5]],
  [[0,66,2.5],[3,73,2.5],[6,71,1.5],[8,69,2.5],[11,73,2.5],[14,76,1.5]],
  [[0,78,4.5],[5,76,2.5],[8,73,2.5],[11,69,2.5],[14,71,1.5]],
  [[0,73,4.5],[5,71,2.5],[8,69,2.5],[11,68,2.5],[14,69,1.5]],
  [[0,71,2.5],[3,68,2.5],[6,66,2.5],[9,64,2.5],[12,68,3]]
]
const arpA = [0,1,2,1, 3,2,1,2, 0,2,3,2, 1,3,2,1]
const arpB = [0,2,1,3, 2,1,0,1, 2,3,1,2, 3,2,1,0]

function arp(s, chord, amp, stride = 1, end = 16) {
  const notes = s % 32 ? arpB : arpA
  for (let i = 0; i < end; i += stride) {
    const key = chord[notes[i]] + (i % 8 === 4 ? 12 : 0)
    chip(s + i, key, .70 * stride, amp * (i % 2 ? .77 : 1),
      .52 * sin(i * 1.3 + s), .25, .17)
  }
}

function groove(b, scale, intensity) {
  const s = b * 16, fill = b % 8 === 7
  const stop = [23,39].includes(b) ? 12 : 16
  const techno = b >= 24
  const kicks = techno ? [0,4,8,12] : b % 2 ? [0,3,7,10] : [0,6,8,11]
  for (const i of kicks) {
    if (i < stop && !(fill && i === 12)) kick(s + i, scale * (i % 2 ? .56 : .73), techno ? .94 : .60)
  }
  for (const i of [4,12]) {
    if (i >= stop) continue
    snare(s + i, scale * .37)
    if (b >= 16) snare(s + i + .062, scale * .25, true, -.16)
  }
  for (let i = 0; i < stop; ++i) {
    const open = i % 4 === 2
    if (open || !(i % 2) || intensity > .5) {
      const velocity = open ? .21 : i % 2 ? .094 : .126
      hat(s + i + (i % 2 ? .069 : 0), velocity * scale * (.85 + .15 * noise()),
        open && intensity > .3, i % 2 ? -.45 : .32)
    }
  }
  if (intensity > .35) {
    snare(s + 3.05, .073 * scale, false, .26)
    if (b % 2) snare(s + 10.05, .088 * scale, false, -.26)
    if (stop === 16 && !fill) snare(s + 15.04, scale * .099, false, .26)
  }
  if (fill) {
    for (let i = 0; i < 4; ++i) tom(s + stop - 4 + i, [53,49,45,42][i], .27 * scale, .54 - i * .36)
  } else if (intensity >= .8 && b % 2) {
    for (const i of [6,7.5,13,14.5]) tom(s + i, i < 10 ? 66 : 61, .084, i < 10 ? -.59 : .59)
  }
}

function runup(b, beats, gain) {
  const steps = beats * 4
  for (let i = 0; i < steps; ) {
    const u = i / steps
    snare(b * 16 + i, (.12 + .88 * u) * gain, false, .32 * sin(i))
    i += u < .5 ? 2 : u < .82 ? 1 : .5
  }
}

function rollBass(s, root, gain, mode, end = 16) {
  for (let i = 0; i < end; i += 4) {
    if (mode === 0) bass(s + i + 1.2, root, 2.77, gain)
    else {
      bass(s + i + 1, root, .96, gain * .78, .31)
      bass(s + i + 2, root, .98, gain, .39)
      bass(s + i + 3, root + (i === 4 ? 12 : 0), .93, gain * .71, .52)
    }
  }
}

// After the ocean the kick and sub become one phase-continuous instrument.
// The transient bends through three octaves into a long, saturated sine.
// Glide is in semitones. Its integral keeps the waveform continuous.
function weight(s, key, ticks, level, hit = true, glide = 0, slow = null) {
  const start = Math.round(s * tick * rate), f = hz(key), len = ticks * tick
  const bend = (2 ** (glide / 12) - 1) * .086
  if (hit) {
    for (let j = 0; j < rate * .128; j++) {
      const t = j / rate
      pump[start + j] = .71 * (1 - ramp(.012, .128, t)) ** 2
    }
  }
  voice(s, len, level, t => {
    const snap = hit ? 2.65 * (1 - exp(-44 * t)) + .94 * (1 - exp(-320 * t)) : 0
    const clock = slow ? slow(t) : t + bend * (1 - exp(-t / .086))
    const phase = tau * (f * clock + snap)
    const transient = hit ? exp(-19 * t) : 0
    const body = sin(phase) + .21 * sin(2 * phase) + .09 * sin(3 * phase)
    const x = tanh(1.60 * body + (hit ? .46 * noise() * exp(-385 * t) : 0))
    const gate = min(1, t * (hit ? 3700 : 290), (len - t) * (slow ? .38 : 30))
    return gate * x * (.78 * exp(-.78 * t) + .22 + .95 * transient)
  }, 0, .009, 0, true)
}

// Stereo upper harmonics follow the bass. A moving band-pass catches different
// parts of the distorted FM spectrum as each note opens then slams shut.
function roar(s, key, ticks, gain, open, bend = 0) {
  const len = ticks * tick
  for (const side of [-1, 1]) {
    const f = hz(key + 12) * (1 + side * .0055)
    const pitch = (2 ** (bend / 12) - 1) * .057
    let bp = 0, lp = 0, smooth = 0
    voice(s, len, gain, t => {
      const u = t / len
      const vowel = .55 * exp(-16 * t) + .56 * sin(Math.PI * u) ** 2
      const p = f * (t + pitch * (1 - exp(-t / .057)))
      const fm = sin(p * tau * 2) * (.21 + (1.5 + 2 * open) * vowel)
      const x = sin(p * tau + fm) + .62 * saw(frac(2 * p + .1), 2 * f / rate)
      const g = .032 + (.078 + .22 * open) * vowel
      lp += g * bp
      bp += g * (x - lp - bp * .68)
      smooth += .34 * (tanh(1.53 * bp + .42 * x) - smooth)
      return smooth * min(1, t * 185, (len - t) * 48)
    }, side * .72, .12, .074)
  }
}

function crack(s, gain) {
  snare(s, .42 * gain)
  snare(s + .043, .27 * gain, true, -.55)
  snare(s + .093, .26 * gain, true, .55)
  tom(s, 50, .245 * gain, 0)
}

// Half-time negative space. No melody or pads on the first two bars.
function gravity(b) {
  const s = b * 16, row = b - 48
  const [root, chord] = [F,F,D,E,F,D][row]
  const hits = [[0,6,11],[0,7,10,13],[0,6,11],[0,7,10,13],[0,3,6,11,14],[0,3,6,10,13]][row]
  const lengths = [[5.5,1.7,3.55],[5.4,.90,2.48,1.8],[5.2,1.68,4],[5.4,.86,2.25,2.2],
    [2.4,2.3,1.65,2.65,1.7],[2.38,2.44,1.7,1.9,2.42]][row]
  for (const [j, i] of hits.entries()) {
    const len = lengths[j], end = j === hits.length - 1
    weight(s + i, root, len, .51, true, end ? 7 : 0)
    if (row > 0 || i > 0)
      roar(s + i, root + (end ? 7 : 0), len, .112 + .01 * row, row / 6, end ? -7 : 0)
  }
  crack(s + 8, 1.10)
  if (row === 0) sweep(s, 8, .21, false)
  if (row >= 1) {
    for (let i = 0; i < 16; i += row >= 4 ? 1 : 2)
      hat(s + i + .075 * (i % 2), i % 2 ? .106 : .185, i === 4 || i === 12, i % 4 ? -.38 : .38)
    if (b % 2) for (let i = 0; i < 6; i++) hat(s + 14 + i / 3, .132, false, .6 - i * .24)
  }
  if (row >= 2) {
    for (const i of (row < 4 ? [0,10] : [0,3,6,10,13]))
      strings(s + i, chord, 1.18, .067, .013, .091, .42)
    for (const [i, key] of hook[row].slice(0, row < 4 ? 2 : 4))
      bell(s + i, key + 12, 4.5, .113, .32 * sin(i), .48)
  }
}

// Half-time gives way to a build without bass. The tape runs up two octaves
// and the snare doubles twice before the void.
function windUp() {
  const s = 54 * 16, len = 26 * tick
  strings(s, E[1].map(x => x + 12), 15, .049, .12, .25, .27)
  strings(s + 16, C[1].map(x => x + 12), 9.5, .057, .07, .12, .46)
  for (const side of [-1, 1]) {
    const f = hz(61) * (1 + side * .016), k = Math.log(4) / len
    voice(s, len, .101, t => {
      const u = t / len, phase = f * (exp(k * t) - 1) / k
      const pulse = .7 + .3 * sin(tau * (3 * t + 2.2 * t * t))
      return (sin(tau * phase) + .37 * sin(2 * tau * phase)) * u * pulse * min(1, (len - t) * 60)
    }, .74 * side, .13, .10)
  }
  for (let i = 0; i < 26; i += i < 12 ? 2 : i < 20 ? 1 : .5) {
    snare(s + i, .116 + i * .009, false, .24 * sin(i * 3))
    chip(s + i, (i < 16 ? E : C)[2][Math.floor(i) % 4] + 12, .37, .071, .52 * sin(i), .30)
  }
  sweep(s, 26, .36, true)
}

// The lead arrives as a pair of short, syncopated power riffs before the
// original hook finally returns at full width. The rests are part of the riff.
function riff(b) {
  const s = b * 16, first = b === 56
  const [root] = first ? F : D
  const line = first
    ? [[0,0,2.58],[3,12,1.60],[6,7,1.43],[8,0,2.55],[11,3,1.41],[14,-2,1.52]]
    : [[0,0,2.38],[3,12,1.65],[6,7,1.54],[8,4,2.48],[11,7,1.45]]
  for (const [i, interval, span] of line) {
    const drum = i !== 3 && i !== 11
    weight(s + i, root, span, .55, drum, i === 0 ? 0 : 5)
    roar(s + i, root + interval, span, .171, 1, i === 0 ? 12 : -3)
    const note = root + interval + 24
    anthem(s + i, note, span - .45, note + 7, .137, .64)
    strings(s + i, [note, note + 7, note + 12], span - .49, .070, .005, .054, .58)
    hat(s + i, .20, true, .36 * sin(i))
  }
  crack(s + 4, .91)
  crack(s + 12, .98)
  if (first) sweep(s, 10, .32, false)
  else sweep(s + 13, 3, .26, true)
}

function peakHook(b) {
  const s = b * 16, n = b - 58
  const [root, chord, arpNotes] = cycle[n]
  for (const i of [0,4,8,12]) {
    weight(s + i, root, 3.86, .472, true)
    roar(s + i + 1, root + (i === 4 ? 7 : 0), 2.64, .107, n / 4, -5)
    hat(s + i + 2, .228, true, .32)
    hat(s + i + 1.05, .137, false, -.48)
    hat(s + i + 3.05, .116, false, -.43)
  }
  for (const i of [4,12]) crack(s + i, .86)
  strings(s, chord, 15.56, .055, .024, .21, .36)
  arp(s, arpNotes, .052)
  if (n === 0) sweep(s, 16, .34, false)
  let previous = n ? hook[n - 1].at(-1)[1] : 61
  for (const [i, key, ticks] of hook[n]) {
    anthem(s + i, key, ticks, previous, .155, .62)
    chip(s + i, key - 12, ticks * .93, .086, 0, .45, .14)
    bell(s + i, key + 12, ticks * 1.5, .10, .24)
    previous = key
  }
  if (n === 3) {
    sweep(s + 6, 10, .32, true)
    for (let i = 0; i < 4; i++) tom(s + 12 + i, [54,52,49,44][i], .24, .55 - .37 * i)
  }
}

// The last impact stretches into a slowing F#m chord. Integrate a smooth
// glide from normal speed down to half speed so it lands exactly one octave
// lower as the stars reassemble, still in tune with the returning square wave.
function afterglow() {
  const s = 62 * 16
  weight(s, 30, 33, .55, true, 0, slowed)
  sweep(s, 37, .41, false)
  function slowed(t) {
    const u = ramp(.38, 3.50, t)
    return t - .5 * (3.12 * u ** 3 * (1 - .5 * u) + max(0, t - 3.50))
  }
  for (const key of [54,61,66,69,73,78,85]) {
    for (const side of [-1, 1]) {
      const f = hz(key) * (1 + side * .004), phase = noise()
      let lp = 0
      voice(s, 7.42, key > 73 ? .046 : .090, t => {
        const p = slowed(t) * f + phase
        const x = saw(frac(p), f / rate) - .5 * sin(tau * p) + .32 * sin(2 * tau * p)
        lp += (.095 + .39 * exp(-2 * t)) * (x - lp)
        return lp * exp(-.46 * t) * min(1, t * 83, (7.42 - t) / 2)
      }, side * .74, .44, .09)
    }
  }
  // Small metallic fragments with different angular speeds, lengths and pans.
  for (let j = 0; j < 39; j++) {
    const i = .7 + .47 * j + .02 * j * j
    const f = hz([73,78,81,85,90][j % 5]) * (1 + .011 * noise())
    const len = 1.16 + .64 * noise()
    voice(s + i, len, .066 * exp(-.028 * i), t => {
      const start = i * tick
      const p = f * (slowed(start + t) - slowed(start))
      return sin(tau * p + .76 * sin(tau * 3.012 * p) * exp(-5 * t)) *
        min(1, t * 193, (len - t) * 4) * exp(-3 * t)
    }, .86 * sin(j * 2.41), .66, .24)
  }
  const stars = 64 * 16
  for (const [j, key] of [78,85,83,81,78].entries()) {
    bell(stars + j * 8, key, 13, .112 - j * .018, .34 * sin(j * 2), .60)
    chip(stars + j * 8, key - 12, 1.21 + j * .22, .024 + j * .017, 0, .50, .17 - j * .037)
  }
  chip(67 * 16, 73, .93, .083)               // wink
  chip(67 * 16 + 8, 66, 3.42, .075, 0, .5, .12) // dot
}

// Arrange first, then run the full tape through the same effects and limiter.
for (let b = 0; b < 62; ++b) {
  if (b % 4 === 0) console.log('Tracking bars', b, '–', min(61, b + 3))
  const s = b * 16, n = b % 8
  const [root, chord, arpNotes] = cycle[n]
  const end = [23,39,47].includes(b) ? 12 : 16
  if (b < 4) {
    // The hook stretched across a pair of bars, one bit at a time.
    const keys = [[66,73],[71,69],[68,69],[66,64,61]]
    keys[b].forEach((key, i) => chip(s + i * (b === 3 ? 6 : 8), key,
      [1.12,1.62,2.3][i], .089, 0, .50, b >= 2 ? .19 : 0))
    if (b >= 2) chip(s + 4, 42, 1.6, .05, -.23)
  } else if (b < 8) {
    for (const [i, key, ticks] of hook[n - 4]) {
      chip(s + i, key, ticks * .72, .115, .08, .38, .24)
    }
    for (let i = 0; i < 16; i += b < 6 ? 8 : 4) {
      bass(s + i, root + 12, 2.2, .097, .1)
      if (b >= 6) hat(s + i + 2, .10, false, -.30)
    }
    if (b === 7) {
      for (let i = 0; i < 8; i++) chip(s + 8 + i, [52,56,59,64,68,71,76,80][i], .66, .065, .32, .25)
      sweep(s + 8, 8, .15, true)
    }
  } else if (b < 24) {
    const fast = b >= 16
    const energy = ramp(8, 22, b)
    groove(b, .58 + .36 * energy, energy)
    arp(s, arpNotes, fast ? .052 : .085, b < 10 ? 2 : 1, end)
    strings(s, chord, end - 1, .023 + .009 * energy, .09, .29, .15)
    for (const i of [0,3,6,8,11,14]) {
      if (i < end) bass(s + i, root + (i === 6 || i === 14 ? 12 : 0),
        i % 8 === 6 ? 1.74 : 2.73, .175 + .055 * energy, .33)
    }
    if (fast) {
      for (const [i, key, ticks] of hook[n]) {
        if (i >= end) continue
        chip(s + i, key, ticks * .93, .155, -.095, .33, .28)
        chip(s + i + .055, key - 12.08, ticks * .96, .085, .28, .5, .19)
      }
    } else if (n >= 4) {
      for (const [i, key, ticks] of hook[n - 4].slice(0, 4))
        bell(s + i, key + 12, ticks * 2, .107, -.26, .34)
    }
    if (b === 8 || b === 16) sweep(s, 16, .235, false)
    if (b === 15) runup(b, 4, .21)
    if (b === 22) riser(s, 28, .102)
    if (b === 23) runup(b, 3, .24)
  } else if (b < 40) {
    const tunnel = b >= 32
    const [tonic, voices] = (tunnel ? [F,F,D,E,F,D,E,C] : [F,F,F,F,D,D,E,E])[n]
    groove(b, tunnel ? 1.03 : 1, tunnel ? 1 : .63)
    rollBass(s, tonic, .256, tunnel ? 1 : 0, end)
    const open = .08 + .59 * ramp(24, 39, b) + .29 * ((b % 4) / 3)
    acid(s, tonic + 12, b % 4, open, tunnel ? .19 : .212)
    if (b % 4 === 0) sweep(s, 13, .25, false)
    if (b >= 26) {
      const stabs = tunnel ? [2,5,10,13] : (b % 2 ? [2,11,14] : [3,10])
      for (const i of stabs) {
        if (i < end) strings(s + i, voices, .79, .070, .009, .122, .46)
      }
    }
    if (b === 30 || b === 37) riser(s, b === 30 ? 32 : 44, .082)
    if (b === 31 || b === 39) runup(b, end / 4, .25)
    if (b >= 36) {
      const feed = [F,D,E,C][n - 4][2]
      for (let i = 0; i < end * 2; i++) {
        const key = feed[i % 4] + (i % 8 >= 4 ? 12 : 0)
        chip(s + i / 2, key, .31, .058 * (i % 2 ? .6 : 1), .6 * sin(i * .45), .22, .26)
      }
    }
  } else if (b < 48) {
    // Half-time. Leave the kick out of the first four bars so that the
    // resonances and stereo motion of the slow chord changes have space.
    const [tonic, voices] = [D,D,A,A,F,F,E,C][n]
    if (n % 2 === 0 || n >= 6) {
      const span = n < 6 ? 32 : end
      strings(s, [...voices, tonic + 12], span - 1, .054, .28, 1.10, .12)
      strings(s, voices.map(key => key + 12), span - 3, .025, 1.3, 1.06, .19)
      bass(s, tonic, span - .3, .168, .08)
    }
    const melody = [
      [[0,78],[6,85],[12,83]], [[0,81],[9,76]],
      [[0,73],[6,80],[12,81]], [[0,76],[12,73]],
      [[0,78],[3,85],[6,83],[8,81]], [[0,80],[6,81],[8,78]],
      [[0,76],[3,80],[6,83],[9,88]], [[0,85],[3,83],[6,80],[9,77]]
    ]
    for (const [i, key] of melody[n]) {
      bell(s + i, key, 15, .137, .40 * sin((s + i) * .55), .83)
      bell(s + i + .05, key - 12, 14, .116, -.15, .71)
    }
    if (n === 0) {
      sweep(s, 38, .39, false)
      tom(s, 33, .54, 0)
      kick(s, .63, .50)
    }
    if (n >= 4) {
      kick(s, .57, .53)
      snare(s + 8, .24, true)
      arp(s, [F,F,E,C][n - 4][2], .06, n < 6 ? 2 : 1, end)
    }
    if (n === 5) riser(s, 44, .115)
    if (n === 6) runup(b, 7, .29)
  } else if (b < 54) {
    // Clear the tail of the outgoing bells before writing the first downbeat.
    if (b === 48) for (const bus of [musicL, musicR, echo, room])
      bus.fill(0, s * tick * rate, (s + 16) * tick * rate)
    gravity(b)
  } else if (b < 56) {
    if (b === 54) windUp()
  } else if (b < 58) riff(b)
  else peakHook(b)
}

console.log('Tracking final impact and decay')
afterglow()

// Dotted eighth tape return, alternating sides.
console.log('Printing tape and room returns')
const delay = Math.round(3 * tick * rate), tape = new Float32Array(2 * delay)
let tapeL = 0, tapeR = 0
// Four incommensurate delay lengths, orthogonal feedback, low-pass losses.
const linesFX = [1553,2017,2399,2837].map(n => new Float32Array(n))
const pointers = new Uint32Array(4), damp = new Float64Array(4)
for (let i = 0; i < length; i++) {
  if (i === 90 * rate || i === 105 * rate) {
    // No residual repeats from the build under either exposed bass attack.
    tapeL = tapeR = 0
    tape.fill(0)
    damp.fill(0)
    for (const line of linesFX) line.fill(0)
  }
  const p = i % delay
  tapeL += .25 * (tape[p] - tapeL)
  tapeR += .25 * (tape[p + delay] - tapeR)
  tape[p] = echo[i] + .51 * tapeR
  tape[p + delay] = .59 * tapeL
  let avg = 0
  for (let j = 0; j < 4; j++) {
    damp[j] += .37 * (linesFX[j][pointers[j]] - damp[j])
    avg += .5 * damp[j]
  }
  const input = .52 * room[i] + .16 * (tapeL + tapeR)
  for (let j = 0; j < 4; j++) {
    const a = linesFX[j], pos = pointers[j]
    a[pos] = input + .867 * (avg - damp[j])
    pointers[j] = pos + 1 === a.length ? 0 : pos + 1
  }
  musicL[i] += .60 * tapeL + .34 * (damp[0] - damp[1] + damp[3])
  musicR[i] += .60 * tapeR + .34 * (damp[1] - damp[2] + damp[0])
}

// Keep pre-drop breaks clean, then leave the coda untouched.
const mute = new Float32Array(length).fill(1)
for (const b of [23,39,47]) {
  const downbeat = (b + 1) * bar * rate
  const gap = Math.round(4 * tick * rate)
  for (let i = 0; i < gap; ++i) mute[downbeat - gap + i] = 1 - ramp(0, .063 * rate, i)
}
const silence = Math.round(104.30 * rate)
for (let i = silence - rate * .04; i < silence; ++i)
  mute[i] = (silence - i) / (rate * .04)
mute.fill(0, silence, 105 * rate)

const wav = Buffer.alloc(44 + length * 4)
wav.write('RIFF', 0)
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(2, 22)
wav.writeUInt32LE(rate, 24)
wav.writeUInt32LE(rate * 4, 28)
wav.writeUInt16LE(4, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(length * 4, 40)

// Stereo-linked peak control. Linear through the quiet sections. Remove DC
// left by the resonant filter drive, then dither once to signed 16-bit PCM.
let dcL = 0, dcR = 0, duck = 0, sumSq = 0, peak = 0
const reportAt = new Set([8,16,24,32,40,48,54,56,58,62,64,68].map(b => b * bar * rate))
let lastReport = 0
const db = x => (20 * Math.log10(x)).toFixed(1)
for (let i = 0; i < length; ++i) {
  if (i === 90 * rate || i === 105 * rate) dcL = dcR = 0
  duck += (pump[i] - duck) * (pump[i] > duck ? .055 : .0045)
  const a = l[i] + musicL[i] * (1 - duck), b = r[i] + musicR[i] * (1 - duck)
  dcL += .00172 * (a - dcL)
  dcR += .00172 * (b - dcR)
  const volume = 1.24 * mute[i] * min(1, (length - i) / (rate * .34))
  const x = (a - dcL) * volume, y = (b - dcR) * volume
  const top = max(abs(x), abs(y))
  // Leave 3.25 dB after the limiter for codec overshoot and the live synth.
  const scale = .688 * (top > .60 ? (.60 + .28 * tanh((top - .60) / .28)) / top : 1)
  sumSq += (x * x + y * y) * .5 * scale * scale
  peak = max(peak, top * scale)
  wav.writeInt16LE(Math.round(x * scale * 32767 + .5 * (noise() + noise())), 44 + i * 4)
  wav.writeInt16LE(Math.round(y * scale * 32767 + .5 * (noise() + noise())), 46 + i * 4)
  if (reportAt.has(i + 1)) {
    console.log((i + 1) / rate, 's | RMS', db(Math.sqrt(sumSq / (i + 1 - lastReport))), 'peak', db(peak), 'dBFS')
    lastReport = i + 1
    sumSq = peak = 0
  }
}
writeFileSync(process.argv[2], wav)
console.log('Wrote', process.argv[2], length, 'frames at', rate, 'Hz')
