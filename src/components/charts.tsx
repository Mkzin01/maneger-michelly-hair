import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatEuro } from '@/lib/format'

const axis = { fontSize: 12, fill: '#9a8f86' }

function TooltipBox({ active, payload, label, format, title }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (v: number) => string; title: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-ink px-3 py-2 text-xs text-ivory shadow-lift">
      <p className="text-ivory/60 first-letter:uppercase">{label}</p>
      <p className="tabular mt-0.5 text-sm font-semibold">{format(payload[0].value)} <span className="font-normal text-ivory/60">{title}</span></p>
    </div>
  )
}

export function BarSeries({ data, dataKey, title, currency = true, height = 220 }: { data: Record<string, unknown>[]; dataKey: string; title: string; currency?: boolean; height?: number }) {
  const fmt = (v: number) => (currency ? formatEuro(v) : String(v))
  return (
    <div style={{ height }} role="img" aria-label={title}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="#efe8df" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axis} interval="preserveStartEnd" />
          <YAxis tickLine={false} axisLine={false} tick={axis} width={56} tickFormatter={(v) => (currency ? `${Math.round(v)} €` : String(v))} allowDecimals={!currency ? false : undefined} />
          <Tooltip cursor={{ fill: '#f3ede5' }} content={<TooltipBox format={fmt} title={title.toLowerCase()} />} />
          <Bar dataKey={dataKey} fill="#a86f5b" radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function LineSeries({ data, dataKey, title, height = 220 }: { data: Record<string, unknown>[]; dataKey: string; title: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={title}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#efe8df" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axis} interval="preserveStartEnd" />
          <YAxis tickLine={false} axisLine={false} tick={axis} allowDecimals={false} width={44} />
          <Tooltip cursor={{ stroke: '#cfc4b8', strokeDasharray: '3 3' }} content={<TooltipBox format={(v) => String(v)} title={title.toLowerCase()} />} />
          <Line type="monotone" dataKey={dataKey} stroke="#2a2420" strokeWidth={2} dot={{ r: 4, fill: '#2a2420', stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
