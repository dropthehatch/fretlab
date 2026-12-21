import { useMemo, useState } from 'react'
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, XIcon } from 'lucide-react'
import {
  INT, ROLE, SCALES, SNAME, TUNING,
  buildChords, chordPcs, chordSuffix, mod, namer, roleIn, scaleUsesFlats,
  type Chord, type FNote, type Shape,
} from '@/lib/theory'
import {
  INVERSIONS, MID_NECK, QUALITIES, ROLE_COLORS, defaultVoicing, nearestVoicing, notesOf, refFor, refKey, resolveChords, voicings,
  type ChordShape, type ChordsState, type FretWindow, type KeyState,
} from '@/lib/explorer'
import { Fretboard, type BoardItem } from '@/components/Fretboard'
import { SeqStaff } from '@/components/SeqStaff'
import { Choice, Field, LegendDot, NoteChip, Panel } from '@/components/ui'
import { ChordNotes, Tips } from '@/views/Scales'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

const SHAPES: { value: ChordShape; label: string; title: string }[] = [
  { value: 'arp', label: 'Chord tones', title: 'Every note of the chord inside the frets you pick — targets for soloing' },
  { value: 'triad', label: 'Triads', title: 'Three-note chord shapes on three strings' },
  { value: 'grip', label: 'Full chords', title: 'The five CAGED chord shapes moved up the neck' },
]

export function Chords({ k, st, set, setKey }: {
  k: KeyState
  st: ChordsState
  set: (patch: Partial<ChordsState>) => void
  setKey: (patch: Partial<KeyState>) => void
}) {
  const change = (patch: Partial<ChordsState>) => set({ shapeIdx: null, anchor: null, ...patch })

  const d = useMemo(() => {
    const sc = SCALES[k.scale]
    const nm = namer(scaleUsesFlats(k.root, k.scale))
    const chords = buildChords(k.root, k.scale, k.seventh)
    let picked = resolveChords(st.chords, k)
    if (!picked.length) picked = resolveChords([{ off: 0, iv: [], inKey: true }], k)
    const prog = picked.map(x => x.chord)
    const refs = picked.map(x => x.ref)
    const active = Math.min(st.active, prog.length - 1)
    const chord = prog[active]
    const next = prog.length > 1 ? prog[(active + 1) % prog.length] : null
    const scalePcs = sc.iv.map(x => mod(k.root + x, 12))
    const kind = st.shape === 'arp' ? null : st.shape
    const opts = { triSet: st.triSet, inv: st.inv, win: st.win }
    const shapes = kind ? voicings(kind, chord, opts) : []
    let idx = st.shapeIdx ?? -1
    if (idx < 0 && st.anchor != null && shapes.length) idx = nearestVoicing(shapes, st.anchor)
    if (idx < 0) idx = defaultVoicing(shapes, st.inv)
    if (idx >= shapes.length) idx = 0
    const shape = shapes[idx] ?? null
    // The next chord's voicing: the one nearest to where your hand is now.
    let nextShape: Shape | null = null
    if (kind && next && shape) {
      const list = voicings(kind, next, opts)
      if (list.length) nextShape = list[nearestVoicing(list, (shape.lo + shape.hi) / 2)]
    }
    return { sc, nm, chords, prog, refs, active, chord, next, kind, shapes, idx, shape, nextShape, scalePcs }
  }, [k, st])
  const { sc, nm, chords, prog, refs, active, chord, next, kind, shapes, idx, shape, nextShape, scalePcs } = d
  const outside = (c: Chord) => chordPcs(c).filter(pc => !scalePcs.includes(pc))
  const intOf = (c: Chord, p: number) => INT[mod(p - c.rootPc, 12)]

  /** Focus another chord in the progression, staying near the current shape on the neck. */
  const goTo = (i: number) => {
    const here = shape ? (shape.lo + shape.hi) / 2 : st.win ? (st.win.lo + st.win.hi) / 2 : null
    set({ active: mod(i, prog.length), shapeIdx: null, anchor: here })
  }

  // The chord in focus in full color; the next one as grey outlines. Where both land on one spot, focus wins.
  const items: BoardItem[] = useMemo(() => {
    const layers: { c: Chord; notes: FNote[]; faded: boolean }[] = []
    const notesFor = (c: Chord, sh: Shape | null) => (kind ? (sh ? sh.notes : []) : notesOf(chordPcs(c), st.win))
    if (next) layers.push({ c: next, notes: notesFor(next, nextShape), faded: true })
    layers.push({ c: chord, notes: notesFor(chord, shape), faded: false })
    const byKey = new Map<string, BoardItem>()
    layers.forEach(({ c, notes, faded }) => notes.forEach(n => {
      const pc = mod(n.p, 12), r = roleIn(c, pc)
      byKey.set(`${n.s}-${n.f}`, {
        s: n.s, f: n.f,
        label: k.labels === 'notes' ? nm(pc) : intOf(c, pc),
        title: `${c.name}${faded ? ' (next)' : ''}: ${nm(pc)} (${intOf(c, pc)})`,
        // The next chord gets no color at all: only the chord in focus is colored.
        cls: faded ? 'next' : [r >= 0 ? ROLE[r] : 'tone', kind && 'sel'].filter(Boolean).join(' '),
      })
    }))
    // Next-chord dots first, so the chord in focus is drawn on top.
    return [...byKey.values()].sort((a, b) => Number(b.cls === 'next') - Number(a.cls === 'next'))
  }, [chord, next, shape, nextShape, kind, st.win, k.labels, nm])

  const setWin = (win: FretWindow) => change({ win })
  const roleClass = (p: number) => { const r = roleIn(chord, p); return r >= 0 ? ROLE[r] : 'tone' }
  const noteTitle = (n: FNote) => `${nm(n.p)} (${intOf(chord, n.p)}) · ${SNAME[n.s]} string, fret ${n.f}`
  const range = shape && nextShape ? { lo: Math.min(shape.lo, nextShape.lo), hi: Math.max(shape.hi, nextShape.hi) } : shape ?? st.win

  return (
    <div className="flex flex-col gap-[18px]">
      <Field label={`Chords in ${nm(k.root)} ${sc.name.toLowerCase()} · click one to study it, or several in the order they're played`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ToggleGroup type="multiple" variant="outline" spacing={2} aria-label="Chords" className="flex-wrap"
            value={refs.map(refKey)}
            onValueChange={v => {
              if (!v.length) return // keep at least one chord
              const keys = refs.map(refKey)
              const kept = refs.filter(r => v.includes(refKey(r)))
              const added = chords.map(c => refFor(c.rootPc, c.iv, k)).filter(r => v.includes(refKey(r)) && !keys.includes(refKey(r)))
              const nextRefs = [...kept, ...added], keep = nextRefs.findIndex(r => refKey(r) === keys[active])
              change({ chords: nextRefs, active: keep >= 0 ? keep : Math.min(active, nextRefs.length - 1) })
            }}>
            {[...chords.map(c => ({ c, ref: refFor(c.rootPc, c.iv, k) })),
              ...refs.map((ref, i) => ({ c: prog[i], ref })).filter(x => !x.ref.inKey)].map(({ c, ref }) => {
              const at = refs.findIndex(r => refKey(r) === refKey(ref))
              return (
                <ToggleGroupItem key={refKey(ref)} value={refKey(ref)} aria-label={`${c.roman} ${c.name}`}
                  title={ref.inKey ? undefined : `${c.name} is outside the key. Click to remove it.`}
                  className={cn('group/choice rounded-full bg-card tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground',
                    !ref.inKey && 'border-dashed',
                    at >= 0 && at !== active && 'data-[state=on]:border-primary/50 data-[state=on]:bg-primary/15 data-[state=on]:text-foreground')}>
                  <small className="font-mono text-[11px] text-muted-foreground group-data-[state=on]/choice:text-current group-data-[state=on]/choice:opacity-80">{c.roman}</small>
                  {c.name}
                  {prog.length > 1 && at >= 0 && (
                    <span className="ml-0.5 grid size-4 place-items-center rounded-full bg-background/80 font-mono text-[10px] text-foreground">{at + 1}</span>
                  )}
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>
          <div className="flex items-center gap-2">
            <Checkbox id="sev-chords" checked={k.seventh} disabled={sc.iv.length !== 7 && !sc.minor}
              onCheckedChange={v => { setKey({ seventh: v === true }); change({}) }} />
            <Label htmlFor="sev-chords" className="font-normal text-muted-foreground">7th chords</Label>
          </div>
        </div>
      </Field>

      <AnyChord k={k} nm={nm} onAdd={(rootPc, iv) => {
        const ref = refFor(rootPc, iv, k), at = refs.findIndex(r => refKey(r) === refKey(ref))
        if (at >= 0) set({ active: at, shapeIdx: null, anchor: null })
        else change({ chords: [...refs, ref], active: refs.length })
      }} added={refs.filter(r => !r.inKey).length}
      onClear={() => {
        const kept = refs.filter(r => r.inKey)
        const keep = kept.findIndex(r => refKey(r) === refKey(refs[active]))
        change({ chords: kept.length ? kept : [{ off: 0, iv: [], inKey: true }], active: Math.max(0, keep) })
      }} />

      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Show">
          <Choice label="Show" value={st.shape} options={SHAPES}
            onChange={v => change({ shape: v, ...(v === 'arp' && !st.win ? { win: MID_NECK } : {}) })} />
        </Field>
        {prog.length > 1 && (
          <Field label="Progression">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="icon" aria-label="Previous chord" onClick={() => goTo(active - 1)}><ChevronLeftIcon /></Button>
              <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0">
                {prog.map((c, i) => (
                  <li key={refKey(refs[i])} className="flex items-center gap-1">
                    {i > 0 && <ArrowRightIcon className="size-3.5 text-muted-foreground" aria-hidden />}
                    <Button variant={i === active ? 'default' : 'outline'} aria-current={i === active ? 'step' : undefined}
                      className={cn('rounded-full', i !== active && 'bg-card')} onClick={() => goTo(i)}>
                      {c.name}
                      {i === mod(active + 1, prog.length) && <small className="text-[10px] font-normal opacity-60">next</small>}
                    </Button>
                  </li>
                ))}
              </ol>
              <Button variant="outline" size="icon" aria-label="Next chord" onClick={() => goTo(active + 1)}><ChevronRightIcon /></Button>
              <Button variant="ghost" className="text-muted-foreground" onClick={() => change({ chords: [refs[active]], active: 0 })}>
                <XIcon /> Clear
              </Button>
            </div>
          </Field>
        )}
      </div>

      <Card aria-label="Fretboard" className="gap-0 overflow-hidden py-0">
        <Fretboard tuning={TUNING} items={items} win={st.win} onWindow={setWin} scrollTo={range} label="Guitar fretboard" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground">{chord.name}</span>
            {outside(chord).length > 0 && <span className="rounded-full border border-dashed px-2 py-px text-[11px]">outside the key</span>}
            {chord.iv.map((x, i) => <LegendDot key={i} color={ROLE_COLORS[i]}>{INT[x]} {nm(chord.rootPc + x)}</LegendDot>)}
            {next && (
              <span className="inline-flex items-center gap-1.5 border-l pl-3.5">
                <i className="inline-block size-3 rounded-full border border-dashed border-muted-foreground" />
                Outlined: {next.name}, coming next
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 border-l pl-3.5">
              {st.win ? (
                <>
                  Frets {st.win.lo}–{st.win.hi}
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-muted-foreground" onClick={() => setWin(null)}><XIcon /> Whole neck</Button>
                </>
              ) : 'Click or drag the fret numbers to focus on part of the neck'}
            </span>
          </div>
          {kind && (
            <div className="flex flex-wrap items-center gap-2">
              {kind === 'triad' && (
                <>
                  <Choice label="String set" value={st.triSet} onChange={v => change({ triSet: v })} options={[0, 1, 2, 3].map(a => ({ value: a, label: SNAME.slice(a, a + 3).join(' ') }))} />
                  <Choice label="Inversion" value={st.inv} onChange={v => change({ inv: v })}
                    options={[
                      { value: -1, label: 'All', title: 'Every voicing' },
                      { value: 0, label: 'Root', title: 'Root position: the root is the lowest note' },
                      { value: 1, label: '1st', title: '1st inversion: the 3rd is the lowest note' },
                      { value: 2, label: '2nd', title: '2nd inversion: the 5th is the lowest note' },
                    ]} />
                </>
              )}
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" aria-label="Previous voicing" disabled={!shapes.length}
                  onClick={() => set({ shapeIdx: mod(idx - 1, shapes.length) })}><ChevronLeftIcon /></Button>
                <div className="flex min-w-[15ch] flex-col items-center leading-tight">
                  <span className="text-[13px] font-medium tabular-nums">{shapes.length ? `Voicing ${idx + 1} of ${shapes.length}` : 'No voicings'}</span>
                  <span className="text-[11px] text-muted-foreground">{shape ? (kind === 'grip' ? shape.name : INVERSIONS[shape.bass]) : 'widen the frets or change a filter'}</span>
                </div>
                <Button variant="outline" size="icon" aria-label="Next voicing" disabled={!shapes.length}
                  onClick={() => set({ shapeIdx: mod(idx + 1, shapes.length) })}><ChevronRightIcon /></Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Detail card for the chord in focus. */}
      {kind && !shape && (
        <Panel title="No voicings here">
          <p className="m-0 text-muted-foreground">Nothing fits {st.win ? `frets ${st.win.lo}–${st.win.hi}` : 'the neck'} with these settings. Widen the frets{kind === 'triad' ? ', pick another inversion or string set' : ''}.</p>
        </Panel>
      )}
      {!kind && (
        <Panel title={`${chord.name} chord tones`}
          description={st.win ? `Every ${chord.name} note in frets ${st.win.lo}–${st.win.hi}.` : `Every ${chord.name} note on the neck.`}>
          <ChordNotes chord={chord} nm={nm} />
          <OutsideNote chord={chord} out={outside(chord)} nm={nm} keyName={`${nm(k.root)} ${sc.name.toLowerCase()}`} />
          <p className="m-0 max-w-[65ch] text-muted-foreground">
            While {chord.name} is playing, these are the notes to land on.{next ? ` The outlined dots are ${next.name}'s notes — aim for the nearest one when the chord changes.` : ''}
          </p>
        </Panel>
      )}
      {kind === 'triad' && shape && (
        <Panel title={`${chord.name} triad · ${SNAME.slice(st.triSet, st.triSet + 3).join(' ')} strings`}
          description={`${INVERSIONS[shape.bass]}, frets ${shape.lo}–${shape.hi}. Low to high: ${shape.notes.map(n => `${nm(n.p)} (${intOf(chord, n.p)})`).join(', ')}.`}>
          <SeqStaff seq={[...shape.notes, ...shape.notes.slice(0, -1).reverse()]} picks={false} roleClass={roleClass} title={noteTitle} />
          <Tips>
            <li>Step through the progression with ‹ ›: each chord picks the triad nearest to the last one, so your hand barely moves.</li>
            {chord.iv.length > 3 && <li>The 7th is left out because a triad only has three notes.</li>}
          </Tips>
        </Panel>
      )}
      {kind === 'grip' && shape && (
        <Panel title={`${chord.name} chord · ${shape.name}`}
          description={`Frets ${shape.lo}–${shape.hi}. Strings low to high: ${[0, 1, 2, 3, 4, 5].map(s => shape.notes.find(n => n.s === s)?.f ?? 'x').join(' ')}  (x = don't play).`}>
          <SeqStaff seq={shape.notes} picks={false} roleClass={roleClass} title={noteTitle} />
          <Tips>
            <li>Strum these together. The tab spreads them out low to high so you can see each note.</li>
            <li>Every chord has the same five shapes (C, A, G, E and D) stacked up the neck. Learn them for one chord and you have them all.</li>
            {chord.iv.length > 3 && <li>These shapes use the chord's three main notes; the 7th is left out.</li>}
          </Tips>
        </Panel>
      )}

      {prog.length > 1 && (
        <Panel title="Moving through the progression"
          description="Notes two chords share can stay under your fingers. The rest move to the nearest note of the next chord.">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {prog.map((a, i) => {
              const b = prog[(i + 1) % prog.length]
              const ap = chordPcs(a), bp = chordPcs(b)
              const keep = ap.filter(pc => bp.includes(pc))
              const moves = ap.filter(pc => !bp.includes(pc)).map(pc => {
                const fresh = bp.filter(q => !keep.includes(q))
                const to = (fresh.length ? fresh : bp)
                  .reduce((best, q) => (Math.abs(((q - pc + 18) % 12) - 6) < Math.abs(((best - pc + 18) % 12) - 6) ? q : best))
                return { from: pc, to, semis: ((to - pc + 18) % 12) - 6 }
              })
              return (
                <button key={refKey(refs[i])} type="button" onClick={() => goTo(i)}
                  className={cn('flex cursor-pointer flex-col gap-2 rounded-lg border p-3 text-left transition-colors hover:bg-accent',
                    i === active && 'border-primary bg-primary/5')}>
                  <span className="flex flex-wrap items-baseline gap-1.5 font-semibold">
                    {a.name} <ArrowRightIcon className="size-3.5 self-center text-muted-foreground" aria-hidden /> {b.name}
                    {i === prog.length - 1 && <small className="font-normal text-muted-foreground">(back to the start)</small>}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[13px]">
                    <span className="text-muted-foreground">Keep</span>
                    {keep.length ? keep.map(pc => <NoteChip key={pc} name={nm(pc)} sub={INT[mod(pc - b.rootPc, 12)]} />) : <span className="text-muted-foreground">nothing in common</span>}
                  </span>
                  {moves.length > 0 && (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                      <span className="text-muted-foreground">Move</span>
                      {moves.map(m => (
                        <span key={m.from} className="font-medium">
                          {nm(m.from)} → {nm(m.to)} <small className="font-mono text-muted-foreground">{m.semis > 0 ? `+${m.semis}` : m.semis} fret{Math.abs(m.semis) === 1 ? '' : 's'}</small>
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </Panel>
      )}
    </div>
  )
}

/** Pick any chord, in or out of the key: a root and a chord type. */
function AnyChord({ k, nm, onAdd, added, onClear }: {
  k: KeyState
  nm: (pc: number) => string
  onAdd: (rootPc: number, iv: number[]) => void
  /** How many chords from outside the key are in the list. */
  added: number
  onClear: () => void
}) {
  const [root, setRoot] = useState<number | null>(null)
  const [q, setQ] = useState(0)
  const dirty = root != null || q !== 0 || added > 0
  const r = root ?? k.root
  const iv = QUALITIES[q].iv
  return (
    <Field label="Any chord · add one from outside the key, e.g. a borrowed chord a song uses">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(r)} onValueChange={v => setRoot(+v)}>
          <SelectTrigger className="w-20 bg-card" aria-label="Chord root"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from({ length: 12 }, (_, pc) => <SelectItem key={pc} value={String(pc)}>{nm(pc)}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(q)} onValueChange={v => setQ(+v)}>
          <SelectTrigger className="w-52 bg-card" aria-label="Chord type"><SelectValue /></SelectTrigger>
          <SelectContent>{QUALITIES.map((x, i) => <SelectItem key={x.label} value={String(i)}>{x.label}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" className="bg-card" onClick={() => onAdd(r, iv)}><PlusIcon /> Add {nm(r)}{chordSuffix(iv)}</Button>
        {dirty && (
          <Button variant="ghost" className="text-muted-foreground" aria-label="Clear chords from outside the key"
            title={added ? `Remove the ${added === 1 ? 'chord' : `${added} chords`} from outside the key and reset the picker` : 'Reset the picker'}
            onClick={() => { setRoot(null); setQ(0); onClear() }}>
            <XIcon /> Clear
          </Button>
        )}
      </div>
    </Field>
  )
}

/** For chords from outside the key: which of their notes the scale doesn't have. */
function OutsideNote({ chord, out, nm, keyName }: { chord: Chord; out: number[]; nm: (pc: number) => string; keyName: string }) {
  if (!out.length) return null
  return (
    <p className="m-0 max-w-[65ch] text-muted-foreground">
      {chord.name} isn't in {keyName}: {out.map(nm).join(' and ')} {out.length === 1 ? "isn't a scale note" : "aren't scale notes"}.
      Songs borrow chords like this for color. Over this chord, lean on its own notes rather than the scale.
    </p>
  )
}
