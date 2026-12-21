// Shared state and helpers for the Scales and Chords tabs.
import {
  FRETS, SCALES, TUNING, buildChords, chordSuffix, grips, mod, namer, scaleUsesFlats, sweeps, triads,
  type Chord, type FNote, type ScaleKey, type Shape,
} from '@/lib/theory'

/** A range of frets picked from the numbers under the neck. null = the whole neck. */
export type FretWindow = { lo: number; hi: number } | null

/** Key settings shared by Scales and Chords. */
export interface KeyState {
  root: number
  scale: ScaleKey
  seventh: boolean
  labels: 'notes' | 'int'
}

export type ScaleView = 'scale' | 'arp' | 'triad' | 'sweep'
export interface ScalesState {
  view: ScaleView
  /** Chord (scale degree) used by Arpeggio, Triads and Sweeps. */
  chordDeg: number
  win: FretWindow
  sweepN: number
  triSet: number
  /** Only voicings with this chord tone lowest (0 root, 1 3rd, 2 5th, 3 7th); -1 = all. */
  inv: number
  shapeIdx: number | null // null = pick a sensible default
}

export type ChordShape = 'arp' | 'triad' | 'grip'

/**
 * A chord picked on the Chords tab, stored relative to the key root so it moves with the key.
 * In-key chords (inKey) follow the key's own chord, so the 7th chords switch changes them too.
 * Other chords keep the exact chord type they were added with.
 */
export interface ChordRef { off: number; iv: number[]; inKey: boolean }

export interface ChordsState {
  /** Chords in the order they were picked. One = study that chord; several = a progression. */
  chords: ChordRef[]
  /** Which of them is in focus (full color). */
  active: number
  shape: ChordShape
  win: FretWindow
  triSet: number
  inv: number
  shapeIdx: number | null
  /** Fret to stay near when stepping through the progression, so shapes don't jump around the neck. */
  anchor: number | null
}

export const initialKey: KeyState = { root: 11, scale: 'aeolian', seventh: false, labels: 'notes' }
export const initialScales: ScalesState = { view: 'scale', chordDeg: 0, win: null, sweepN: 5, triSet: 2, inv: -1, shapeIdx: null }
export const initialChords: ChordsState = {
  chords: homeChord(), active: 0, shape: 'triad', win: null, triSet: 2, inv: -1, shapeIdx: null, anchor: null,
}

/** The Chords tab opens on the key's home chord. Click more chords to build a progression. */
export function homeChord(): ChordRef[] { return [{ off: 0, iv: [], inKey: true }] }

/** Chord types offered by the "any chord" picker. */
export const QUALITIES: { iv: number[]; label: string }[] = [
  { iv: [0, 4, 7], label: 'Major' },
  { iv: [0, 3, 7], label: 'Minor' },
  { iv: [0, 4, 7, 10], label: '7 (dominant)' },
  { iv: [0, 4, 7, 11], label: 'maj7' },
  { iv: [0, 3, 7, 10], label: 'm7' },
  { iv: [0, 2, 7], label: 'sus2' },
  { iv: [0, 5, 7], label: 'sus4' },
  { iv: [0, 3, 6], label: 'dim' },
  { iv: [0, 3, 6, 10], label: 'm7♭5 (half-diminished)' },
  { iv: [0, 3, 6, 9], label: 'dim7' },
  { iv: [0, 4, 8], label: 'aug' },
]

const FLAT_DEGREES = [1, 3, 6, 8, 10]
const DEGREE = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♭V', 'V', '♭VI', 'VI', '♭VII', 'VII']
/** Roman numeral for a chord outside the key, from its distance above the key root (e.g. ♭VI, ii). */
function outsideRoman(off: number, iv: number[]) {
  let r = DEGREE[mod(off, 12)]
  if (iv[1] === 3) r = r.replace(/[IV]+/, m => m.toLowerCase())
  const seventh = iv.length > 3
  if (iv[1] === 3 && iv[2] === 6) return r + (!seventh ? '°' : iv[3] === 9 ? '°7' : 'ø7')
  if (iv[2] === 8) r += '+'
  if (iv[1] === 2 || iv[1] === 5) r += 'sus'
  return r + (seventh ? (iv[3] === 11 ? 'maj7' : '7') : '')
}

export const refKey = (r: ChordRef) => (r.inKey ? `k${r.off}` : `x${r.off}:${r.iv.join('.')}`)

/** Turn picked chords into real chords for the current key. In-key chords the scale no longer has are dropped. */
export function resolveChords(refs: ChordRef[], k: KeyState) {
  const inKey = buildChords(k.root, k.scale, k.seventh)
  const nm = namer(scaleUsesFlats(k.root, k.scale))
  const out: { ref: ChordRef; chord: Chord }[] = []
  for (const ref of refs) {
    if (ref.inKey) {
      const c = inKey.find(c => mod(c.rootPc - k.root, 12) === mod(ref.off, 12))
      if (c) out.push({ ref, chord: c })
    } else {
      const rootPc = mod(k.root + ref.off, 12)
      // Borrowed ♭ chords are spelled with flats: ♭VI of C is A♭, not G♯.
      const name = (FLAT_DEGREES.includes(mod(ref.off, 12)) ? namer(true) : nm)(rootPc) + chordSuffix(ref.iv)
      out.push({ ref, chord: { rootPc, iv: ref.iv, name, roman: outsideRoman(ref.off, ref.iv) } })
    }
  }
  return out
}

/** A chord from the picker as a ChordRef, marked in-key when the key already has exactly that chord. */
export function refFor(rootPc: number, iv: number[], k: KeyState): ChordRef {
  const off = mod(rootPc - k.root, 12)
  const same = buildChords(k.root, k.scale, k.seventh).find(c => c.rootPc === mod(rootPc, 12) && c.iv.join() === iv.join())
  return same ? { off, iv: [], inKey: true } : { off, iv, inKey: false }
}

/** The 5-fret window used when Chord tones would otherwise fill the whole neck. */
export const MID_NECK: FretWindow = { lo: 5, hi: 9 }

export const inWindow = (f: number, win: FretWindow) => !win || (f >= win.lo && f <= win.hi)

/** Every place on the neck where one of these pitch classes sits, optionally inside a fret window. */
export function notesOf(pcs: number[], win: FretWindow = null): FNote[] {
  const out: FNote[] = []
  for (let s = 0; s < 6; s++) for (let f = 0; f <= FRETS; f++) {
    const p = TUNING[s] + f
    if (pcs.includes(mod(p, 12)) && inWindow(f, win)) out.push({ s, f, p })
  }
  return out
}

/** All voicings of one kind for a chord, kept to the fret window and inversion filter, ordered up the neck. */
export function voicings(kind: 'triad' | 'sweep' | 'grip', chord: Chord, o: { sweepN?: number; triSet?: number; inv?: number; win?: FretWindow }) {
  let list = kind === 'sweep' ? sweeps(chord, o.sweepN ?? 5) : kind === 'triad' ? triads(chord, o.triSet ?? 2) : grips(chord)
  if (o.win) list = list.filter(sh => [...sh.notes, ...sh.ext].every(n => inWindow(n.f, o.win!)))
  if (o.inv != null && o.inv >= 0 && kind !== 'grip') list = list.filter(sh => sh.bass === o.inv)
  return list.sort((a, b) => a.lo - b.lo || a.bass - b.bass)
}

/** The voicing closest to a fret, preferring root position on a tie. */
export function nearestVoicing(list: Shape[], fret: number) {
  const dist = (sh: Shape) => Math.abs((sh.lo + sh.hi) / 2 - fret) + (sh.bass === 0 ? 0 : 0.5)
  return list.reduce((b, sh, i) => (dist(sh) < dist(list[b]) ? i : b), 0)
}

/** Default voicing: the first root-position one from fret 5 up (or the first one at all). */
export function defaultVoicing(list: Shape[], inv: number) {
  return Math.max(0, list.findIndex(s => (inv >= 0 || s.bass === 0) && s.lo >= 5))
}

export const INVERSIONS = ['Root position', '1st inversion', '2nd inversion', '3rd inversion']
export const ROLE_COLORS = ['var(--c-r)', 'var(--c-3)', 'var(--c-5)', 'var(--c-7)']
