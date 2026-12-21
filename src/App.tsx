import { useEffect, useState } from 'react'
import { Scales } from '@/views/Scales'
import { Chords } from '@/views/Chords'
import { Analysis } from '@/views/Analysis'
import { KeyBar } from '@/components/KeyBar'
import { buildPositions, keyScale } from '@/lib/theory'
import {
  homeChord, initialChords, initialKey, initialScales,
  type ChordsState, type KeyState, type ScalesState,
} from '@/lib/explorer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ModeToggle, ThemeProvider } from '@/components/theme'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { Analytics } from '@vercel/analytics/react'

type View = 'scales' | 'chords' | 'analysis'
const VIEWS: { value: View; label: string }[] = [
  { value: 'scales', label: 'Scales' },
  { value: 'chords', label: 'Chords' },
  { value: 'analysis', label: 'Analysis' },
]
/** #scales / #chords / #analysis. Old #explorer links land on Scales, #progressions on Chords. */
const viewFromHash = (): View => {
  const h = location.hash
  return h === '#analysis' ? 'analysis' : h === '#chords' || h === '#progressions' ? 'chords' : 'scales'
}

const TAGLINE: Record<View, string> = {
  scales: 'See every note of a scale on the neck, then the arpeggios, triads and sweeps inside it.',
  chords: 'Study any chord on the neck, or line up a song\'s chords to see how your hand moves from one to the next.',
  analysis: 'Load a tab, pick a track and a section. See exactly what was played on the neck and what key it points to.',
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash)
  const [key, setKeyState] = useState<KeyState>(initialKey)
  const [scales, setScales] = useState<ScalesState>(initialScales)
  const [chords, setChords] = useState<ChordsState>(initialChords)

  // The hash keeps each tab linkable and the back button working.
  useEffect(() => {
    if (location.hash === '#progressions') history.replaceState(null, '', '#chords')
    const onHash = () => setView(viewFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (v: View) => { if (location.hash !== `#${v}`) location.hash = v; setView(v) }

  /** Key changes apply to both tabs. A new scale resets the chord picks, since the chords change. */
  const setKey = (patch: Partial<KeyState>) => {
    setKeyState(s => ({ ...s, ...patch }))
    if (patch.scale) {
      setScales(s => ({ ...s, chordDeg: 0, shapeIdx: null }))
      setChords(s => ({ ...s, chords: homeChord(), active: 0, shapeIdx: null, anchor: null }))
    } else if (patch.root != null) {
      setScales(s => ({ ...s, shapeIdx: null }))
      setChords(s => ({ ...s, shapeIdx: null, anchor: null }))
    }
  }

  /** From Analysis: open the key in Scales, focused on the frets of the suggested position. */
  const openInScales = (root: number, minor: boolean, pos: number) => {
    const scale = keyScale({ minor })
    const p = pos >= 0 ? buildPositions(root, scale)[pos] : null
    setKey({ root, scale })
    setScales(s => ({ ...s, view: 'scale', win: p ? { lo: p.lo, hi: p.hi } : null, shapeIdx: null }))
    go('scales')
    window.scrollTo({ top: 0 })
  }

  return (
    <ThemeProvider>
      <TooltipProvider delayDuration={250}>
        <Tabs value={view} onValueChange={v => go(v as View)}
          className="mx-auto max-w-[1200px] gap-[18px] pt-5 pr-[max(16px,env(safe-area-inset-right))] pb-14 pl-[max(16px,env(safe-area-inset-left))]">
          <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="m-0 font-display text-4xl leading-none font-extrabold tracking-[.01em] uppercase md:text-[44px]">Fretboard Lab</h1>
              <p className="m-0 max-w-[60ch] text-muted-foreground">{TAGLINE[view]}</p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <TabsList className="h-10 min-w-0 flex-1 sm:flex-none">
                {VIEWS.map(v => (
                  <TabsTrigger key={v.value} value={v.value} className="min-w-0 px-2 font-display text-sm font-bold tracking-[.02em] uppercase sm:px-4 sm:text-base sm:tracking-[.03em]">{v.label}</TabsTrigger>
                ))}
              </TabsList>
              <ModeToggle />
            </div>
          </header>

          {view !== 'analysis' && <KeyBar k={key} onChange={setKey} />}

          {/* forceMount keeps every tab alive, so a loaded song or a progression survives switching tabs. */}
          <TabsContent value="scales" forceMount className="data-[state=inactive]:hidden">
            <Scales k={key} st={scales} set={p => setScales(s => ({ ...s, ...p }))} setKey={setKey} />
          </TabsContent>
          <TabsContent value="chords" forceMount className="data-[state=inactive]:hidden">
            <Chords k={key} st={chords} set={p => setChords(s => ({ ...s, ...p }))} setKey={setKey} />
          </TabsContent>
          <TabsContent value="analysis" forceMount className="data-[state=inactive]:hidden">
            <Analysis onOpen={openInScales} />
          </TabsContent>
        </Tabs>
      </TooltipProvider>
      <SpeedInsights />
      <Analytics route={`/${view}`} path={`/${view}`} />
    </ThemeProvider>
  )
}
