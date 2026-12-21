import { KEYNAMES, SCALES, type ScaleKey } from '@/lib/theory'
import type { KeyState } from '@/lib/explorer'
import { Choice, Field } from '@/components/ui'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** Key, scale and dot labels — shared by the Scales and Chords tabs. */
export function KeyBar({ k, onChange }: { k: KeyState; onChange: (patch: Partial<KeyState>) => void }) {
  return (
    <section aria-label="Key" className="grid grid-cols-2 items-end gap-x-[18px] gap-y-4 md:grid-cols-[auto_minmax(0,1fr)_auto]">
      <Field label="Key">
        <Select value={String(k.root)} onValueChange={v => onChange({ root: +v })}>
          <SelectTrigger className="w-full min-w-28 bg-card" aria-label="Key"><SelectValue /></SelectTrigger>
          <SelectContent>{KEYNAMES.map((name, i) => <SelectItem key={name} value={String(i)}>{name}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field label="Scale">
        <Select value={k.scale} onValueChange={v => onChange({ scale: v as ScaleKey })}>
          <SelectTrigger className="w-full bg-card" aria-label="Scale"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(SCALES) as ScaleKey[]).map(s => <SelectItem key={s} value={s}>{SCALES[s].name}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field label="Dot labels" className="col-span-2 md:col-span-1">
        <Choice label="Dot labels" value={k.labels} onChange={v => onChange({ labels: v })}
          options={[{ value: 'notes', label: 'Notes' }, { value: 'int', label: 'Intervals' }]} />
      </Field>
    </section>
  )
}
