import { useMemo } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from 'lucide-react'
import {
  INT, ROLE, ROLENAME, SCALES, SNAME, TUNING,
  buildChords, chordPcs, mod, namer, roleIn, scaleUsesFlats, sweepSeq,
  type FNote,
} from '@/lib/theory'
import {
  INVERSIONS, ROLE_COLORS, defaultVoicing, notesOf, voicings,
  type FretWindow, type KeyState, type ScaleView, type ScalesState,
} from '@/lib/explorer'
import { Fretboard, type BoardItem } from '@/components/Fretboard'
import { SeqStaff } from '@/components/SeqStaff'
import { Choice, Field, LegendDot, NoteChip, Panel } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const VIEWS: { value: ScaleView; label: string; title: string }[] = [
  { value: 'scale', label: 'Scale', title: 'Every note of the scale' },
  { value: 'arp', label: 'Arpeggio', title: 'Just the notes of one chord' },
  { value: 'triad', label: 'Triads', title: 'Three-note chord shapes on three strings' },
  { value: 'sweep', label: 'Sweeps', title: 'One chord note per string, picked in one motion' },
]

export function Scales({ k, st, set, setKey }: {
  k: KeyState
  st: ScalesState
  set: (patch: Partial<ScalesState>) => void
  setKey: (patch: Partial<KeyState>) => void
}) {
  // Anything other than the voicing arrows resets to the default voicing.
  const change = (patch: Partial<ScalesState>) => set({ shapeIdx: null, ...patch })

  const d = useMemo(() => {
    const sc = SCALES[k.scale]
    const nm = namer(scaleUsesFlats(k.root, k.scale))
    const chords = buildChords(k.root, k.scale, k.seventh)
    const chordIdx = Math.min(st.chordDeg, chords.length - 1)
    // The scale view colors notes by the key's home chord; the other views by the chosen chord.
    const chord = st.view === 'scale' ? chords[0] : chords[chordIdx]
    const role = (p: number) => roleIn(chord, p)
    const intOf = (p: number) => INT[mod(p - chord.rootPc, 12)]
    const kind = st.view === 'triad' || st.view === 'sweep' ? st.view : null
    const shapes = kind ? voicings(kind, chord, { sweepN: st.sweepN, triSet: st.triSet, inv: st.inv, win: st.win }) : []
    let idx = st.shapeIdx ?? defaultVoicing(shapes, st.inv)
    if (idx >= shapes.length) idx = 0
    return { sc, nm, chords, chordIdx, chord, role, intOf, kind, shapes, idx, shape: shapes[idx] ?? null }
  }, [k, st])
  const { sc, nm, chords, chordIdx, chord, role, intOf, kind, shapes, idx, shape } = d

  const items: BoardItem[] = useMemo(() => {
    type It = FNote & { faint?: boolean; sel?: boolean; ext?: boolean; order?: number }
    let list: It[] = []
    if (st.view === 'scale') list = notesOf(sc.iv.map(x => mod(k.root + x, 12)), st.win)
    else if (st.view === 'arp') list = notesOf(chordPcs(chord), st.win)
    else {
      const sel = new Map<string, It>()
      if (shape) {
        shape.notes.forEach((n, i) => sel.set(`${n.s}-${n.f}`, { ...n, sel: true, order: st.view === 'sweep' ? i + 1 : 0 }))
        shape.ext.forEach(n => sel.set(`${n.s}-${n.f}`, { ...n, sel: true, ext: true, order: shape.notes.length + 1 }))
      }
      // The other chord tones in the window stay faint, so you can see where the shape sits.
      notesOf(chordPcs(chord), st.win).forEach(n => { if (!sel.has(`${n.s}-${n.f}`)) list.push({ ...n, faint: true }) })
      list = list.concat([...sel.values()])
    }
    return list.map(n => {
      const pc = mod(n.p, 12), r = role(pc)
      return {
        s: n.s, f: n.f, order: n.order,
        label: k.labels === 'notes' ? nm(pc) : intOf(pc),
        cls: [r >= 0 ? ROLE[r] : 'tone', n.faint && 'faint', n.sel && 'sel', n.ext && 'ext'].filter(Boolean).join(' '),
      }
    })
  }, [st.view, st.win, k.root, k.labels, sc, chord, shape, role, nm, intOf])

  const roleClass = (p: number) => { const r = role(p); return r >= 0 ? ROLE[r] : 'tone' }
  const noteTitle = (n: FNote) => `${nm(n.p)} (${intOf(n.p)}) · ${SNAME[n.s]} string, fret ${n.f}`
  const setWin = (win: FretWindow) => change({ win })

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Show">
          <Choice label="Show" value={st.view} onChange={v => change({ view: v })}
            options={VIEWS} />
        </Field>
        {st.view !== 'scale' && (
          <Field label="Chord" htmlFor="scale-chord">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Select value={String(chordIdx)} onValueChange={v => change({ chordDeg: +v })}>
                <SelectTrigger id="scale-chord" className="min-w-36 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {chords.map((c, i) => (
                    <SelectItem key={c.roman + c.name} value={String(i)}>
                      <span className="font-mono text-[11px] text-muted-foreground">{c.roman}</span> {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Checkbox id="sev-scales" checked={k.seventh} disabled={sc.iv.length !== 7 && !sc.minor}
                  onCheckedChange={v => { setKey({ seventh: v === true }); change({}) }} />
                <Label htmlFor="sev-scales" className="font-normal text-muted-foreground">7th chords</Label>
              </div>
            </div>
          </Field>
        )}
      </div>

      <Card aria-label="Fretboard" className="gap-0 overflow-hidden py-0">
        <Fretboard tuning={TUNING} items={items} win={st.win} onWindow={setWin}
          scrollTo={shape ?? st.win} label="Guitar fretboard" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-muted-foreground">
            {chord.iv.map((x, i) => <LegendDot key={i} color={ROLE_COLORS[i]}>{INT[x]} {nm(chord.rootPc + x)}</LegendDot>)}
            {st.view === 'scale' && <LegendDot outline>Other scale notes</LegendDot>}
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
              {kind === 'sweep'
                ? <Choice label="Strings" value={st.sweepN} onChange={v => change({ sweepN: v })} options={[3, 4, 5, 6].map(n => ({ value: n, label: `${n} strings` }))} />
                : <Choice label="String set" value={st.triSet} onChange={v => change({ triSet: v })} options={[0, 1, 2, 3].map(a => ({ value: a, label: SNAME.slice(a, a + 3).join(' ') }))} />}
              <Choice label="Inversion" value={st.inv} onChange={v => change({ inv: v })}
                options={[
                  { value: -1, label: 'All', title: 'Every voicing' },
                  { value: 0, label: 'Root', title: 'Root position: the root is the lowest note' },
                  { value: 1, label: '1st', title: '1st inversion: the 3rd is the lowest note' },
                  { value: 2, label: '2nd', title: '2nd inversion: the 5th is the lowest note' },
                  ...(kind === 'sweep' && chord.iv.length > 3 ? [{ value: 3, label: '3rd', title: '3rd inversion: the 7th is the lowest note' }] : []),
                ]} />
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" aria-label="Previous voicing" disabled={!shapes.length}
                  onClick={() => set({ shapeIdx: mod(idx - 1, shapes.length) })}><ChevronLeftIcon /></Button>
                <div className="flex min-w-[15ch] flex-col items-center leading-tight">
                  <span className="text-[13px] font-medium tabular-nums">{shapes.length ? `Voicing ${idx + 1} of ${shapes.length}` : 'No voicings'}</span>
                  <span className="text-[11px] text-muted-foreground">{shape ? INVERSIONS[shape.bass] : 'widen the frets or change a filter'}</span>
                </div>
                <Button variant="outline" size="icon" aria-label="Next voicing" disabled={!shapes.length}
                  onClick={() => set({ shapeIdx: mod(idx + 1, shapes.length) })}><ChevronRightIcon /></Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* One detail card for whatever is on the neck. */}
      {st.view === 'scale' && (
        <Panel title={`${nm(k.root)} ${sc.name.toLowerCase()}`}
          description={st.win ? `Frets ${st.win.lo}–${st.win.hi}.` : 'The whole neck. Click a fret number to focus on one area.'}>
          <div className="flex flex-wrap gap-1.5">
            {sc.iv.map(x => { const pc = k.root + x, r = role(pc); return <NoteChip key={x} role={r >= 0 ? ROLE[r] : undefined} name={nm(pc)} sub={INT[x].replace('R', '1')} /> })}
          </div>
          <p className="m-0 max-w-[65ch] text-muted-foreground">
            Colored dots spell {chord.name}, the key's home chord. Phrases that end on them sound finished; the plain dots are the notes in between.
          </p>
        </Panel>
      )}

      {st.view === 'arp' && (
        <Panel title={`${chord.name} arpeggio`}
          description={st.win ? `Every ${chord.name} note in frets ${st.win.lo}–${st.win.hi}. Play them low to high, one at a time.` : `Every ${chord.name} note on the neck. Click a fret number to focus on one area.`}>
          <ChordNotes chord={chord} nm={nm} />
          <p className="m-0 max-w-[65ch] text-muted-foreground">Sweeps are the same notes played one per string in a single pick motion. Switch to Sweeps to see the shapes.</p>
        </Panel>
      )}

      {kind && !shape && (
        <Panel title="No voicings here">
          <p className="m-0 text-muted-foreground">Nothing fits {st.win ? `frets ${st.win.lo}–${st.win.hi}` : 'the neck'} with these settings. Widen the frets, pick another inversion, or another {kind === 'sweep' ? 'string count' : 'string set'}.</p>
        </Panel>
      )}

      {kind === 'sweep' && shape && (() => {
        const seq = sweepSeq(shape)
        const rolls: string[] = []
        for (let i = 1; i < shape.notes.length; i++) if (shape.notes[i].f === shape.notes[i - 1].f) rolls.push(`${SNAME[shape.notes[i - 1].s]} & ${SNAME[shape.notes[i].s]} at fret ${shape.notes[i].f}`)
        return (
          <Panel title={`${chord.name} sweep · ${st.sweepN} strings`}
            description={<>{ROLENAME[shape.bass]} in the bass, frets {shape.lo}–{shape.hi}{shape.ext.length ? `, plus fret ${shape.ext[0].f} on the high e` : ''}. Notes in order: {seq.slice(0, shape.notes.length + shape.ext.length).map(n => nm(n.p)).join(' → ')}</>}>
            <SeqStaff seq={seq} picks roleClass={roleClass} title={noteTitle} />
            <Tips>
              <li><b>↓ going up:</b> one continuous downstroke. Let the pick fall through the strings, one note per string.</li>
              {shape.ext.length > 0 && <li><b>h / p on top:</b> hammer or slide to the dashed note, then pull back off.</li>}
              <li><b>↑ coming down:</b> one continuous upstroke back to the start.</li>
              <li><b>Kill each note as you leave it.</b> Lift the fretting finger right after the note sounds so the notes don't ring together.</li>
              {rolls.length > 0 && <li><b>Roll:</b> {rolls.join('; ')}. Use one fingertip and rock it across both strings.</li>}
            </Tips>
          </Panel>
        )
      })()}

      {kind === 'triad' && shape && (
        <Panel title={`${chord.name} triad · ${SNAME.slice(st.triSet, st.triSet + 3).join(' ')} strings`}
          description={`${INVERSIONS[shape.bass]}, frets ${shape.lo}–${shape.hi}. Low to high: ${shape.notes.map(n => `${nm(n.p)} (${intOf(n.p)})`).join(', ')}.`}>
          <SeqStaff seq={[...shape.notes, ...shape.notes.slice(0, -1).reverse()]} picks={false} roleClass={roleClass} title={noteTitle} />
          <Tips>
            <li>Triads on three strings are the building blocks of 3-string sweeps.</li>
            <li>Learn all three inversions on one string set and you can connect them up the neck.</li>
            {chord.iv.length > 3 && <li>The 7th is left out because a triad only has three notes.</li>}
          </Tips>
        </Panel>
      )}
    </div>
  )
}

/** The chord's notes as colored chips. */
export function ChordNotes({ chord, nm }: { chord: { rootPc: number; iv: number[] }; nm: (pc: number) => string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {chord.iv.map((x, i) => <NoteChip key={i} role={ROLE[i]} name={nm(chord.rootPc + x)} sub={INT[x]} />)}
    </div>
  )
}

/** Playing tips, collapsed by default to keep the card short. */
export function Tips({ children }: { children: React.ReactNode }) {
  return (
    <details className="group text-sm">
      <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">Tips</summary>
      <ul className="m-0 mt-2 flex list-disc flex-col gap-1.5 pl-[18px]">{children}</ul>
    </details>
  )
}
