import { PRESETS, sameSettings, type EngineSettings, type PresetName } from '../../engine/engine.types'

const LABELS: Record<PresetName, string> = { fast: 'Fast', balanced: 'Balanced', deep: 'Deep' }

interface NumberFieldProps {
  label: string
  value: number | null
  min: number
  max: number
  optional?: boolean
  onChange: (value: number | null) => void
}

function NumberField({ label, value, min, max, optional, onChange }: NumberFieldProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value ?? ''}
        placeholder={optional ? 'no limit' : undefined}
        onChange={(event) => {
          const text = event.target.value
          if (text === '') onChange(optional ? null : min)
          else onChange(Math.min(max, Math.max(0, Math.round(Number(text)))))
        }}
        onBlur={() => value !== null && value < min && onChange(min)}
      />
    </label>
  )
}

interface Props {
  settings: EngineSettings
  onChange: (settings: EngineSettings) => void
}

export function EngineOptions({ settings, onChange }: Props) {
  const set = (change: Partial<EngineSettings>) => onChange({ ...settings, ...change })
  return (
    <div>
      <div className="segmented" role="group" aria-label="Analysis depth">
        {(Object.keys(PRESETS) as PresetName[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={sameSettings(settings, PRESETS[name])}
            onClick={() => onChange(PRESETS[name])}
          >
            {LABELS[name]}
            <small>depth {PRESETS[name].depth}</small>
          </button>
        ))}
      </div>
      <details>
        <summary>Advanced engine settings</summary>
        <div className="fields">
          <NumberField label="Depth" min={1} max={30} value={settings.depth} onChange={(v) => set({ depth: v ?? 1 })} />
          <NumberField label="Lines (MultiPV)" min={1} max={5} value={settings.multiPv} onChange={(v) => set({ multiPv: v ?? 1 })} />
          <NumberField label="Hash, MB" min={1} max={256} value={settings.hashMb} onChange={(v) => set({ hashMb: v ?? 1 })} />
          <NumberField label="Time per position, ms" min={100} max={600000} optional value={settings.movetimeMs} onChange={(v) => set({ movetimeMs: v })} />
          <NumberField label="Nodes per position" min={1000} max={1000000000} optional value={settings.nodes} onChange={(v) => set({ nodes: v })} />
        </div>
        <p className="hint">Fast takes seconds. Deep searches far longer, especially on phones.</p>
      </details>
    </div>
  )
}
