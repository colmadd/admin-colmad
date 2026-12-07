import { useCallback, useEffect, useMemo, useState } from "react"

import { cn } from "@/lib/utils"
import { formatMoney, monthLabel } from "./money"
import type { FinanceOverview } from "./types"

type Api = (url: string, init?: RequestInit) => Promise<unknown>

function SimpleBars({
  rows,
  aKey,
  bKey,
  aColor,
  bColor,
}: {
  rows: { month: string; [k: string]: number | string }[]
  aKey: string
  bKey?: string
  aColor: string
  bColor?: string
}) {
  const max = Math.max(
    1,
    ...rows.flatMap((r) => [Number(r[aKey]) || 0, bKey ? Math.abs(Number(r[bKey]) || 0) : 0])
  )
  return (
    <div className="flex h-40 items-end gap-1.5 sm:gap-2">
      {rows.map((r) => {
        const a = Number(r[aKey]) || 0
        const b = bKey ? Number(r[bKey]) || 0 : 0
        return (
          <div key={String(r.month)} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex h-28 w-full items-end justify-center gap-0.5">
              <div
                className="w-full max-w-[14px] rounded-t-md"
                style={{ height: `${Math.max(4, (Math.abs(a) / max) * 100)}%`, background: aColor }}
                title={`${aKey}: ${a}`}
              />
              {bKey && (
                <div
                  className="w-full max-w-[14px] rounded-t-md"
                  style={{ height: `${Math.max(4, (Math.abs(b) / max) * 100)}%`, background: bColor }}
                  title={`${bKey}: ${b}`}
                />
              )}
            </div>
            <span className="truncate text-[9px] font-medium text-slate-400">{monthLabel(String(r.month))}</span>
          </div>
        )
      })}
    </div>
  )
}

function CategoryPie({ items }: { items: { name: string; value: number }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0)
  const colors = ["#010180", "#f59e0b", "#059669", "#0ea5e9", "#64748b", "#dc2626", "#7c3aed", "#db2777"]
  const size = 148
  const stroke = 18
  const r = (size - stroke) / 2 - 2
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * r
  let offset = 0
  const slices = items.slice(0, 8).map((it, i) => {
    const len = total > 0 ? (it.value / total) * circumference : 0
    const row = { ...it, color: colors[i % colors.length], dash: len, offset }
    offset += len
    return row
  })

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
          {slices.map((s) => (
            <circle
              key={s.name}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeDasharray={`${s.dash} ${circumference - s.dash}`}
              strokeDashoffset={-s.offset}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[10px] font-semibold text-slate-400 uppercase">Total</p>
            <p className="text-sm font-bold">{formatMoney(total)}</p>
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {slices.map((s) => (
          <li key={s.name} className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex min-w-0 items-center gap-2 truncate">
              <span className="size-2.5 flex-none rounded-full" style={{ background: s.color }} />
              <span className="truncate text-slate-700">{s.name}</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-900">{formatMoney(s.value)}</span>
          </li>
        ))}
        {items.length === 0 && <li className="text-slate-400">No expenses in range</li>}
      </ul>
    </div>
  )
}

export function FinancialOverviewPanel({
  api,
  setError,
}: {
  api: Api
  setError: (s: string) => void
}) {
  const [preset, setPreset] = useState("month")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [data, setData] = useState<FinanceOverview | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const params = new URLSearchParams()
      if (preset === "custom" && from && to) {
        params.set("from", from)
        params.set("to", to)
      } else {
        params.set("preset", preset === "custom" ? "month" : preset)
      }
      const next = (await api(`/api/admin/finance/overview?${params}`)) as FinanceOverview
      setData(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load overview")
    } finally {
      setBusy(false)
    }
  }, [api, preset, from, to, setError])

  useEffect(() => {
    void load()
  }, [load])

  const cards = useMemo(() => {
    if (!data) return []
    const c = data.cards
    return [
      { label: "Total revenue", value: formatMoney(c.totalRevenue), tone: "text-[#010180]" },
      { label: "Total collected", value: formatMoney(c.totalCollected), tone: "text-emerald-800" },
      { label: "Outstanding", value: formatMoney(c.outstandingPayments), tone: "text-amber-800" },
      { label: "Total expenses", value: formatMoney(c.totalExpenses), tone: "text-slate-800" },
      { label: "Net cash position", value: formatMoney(c.netCashPosition), tone: c.netCashPosition >= 0 ? "text-emerald-800" : "text-red-700" },
      { label: "Profit / loss", value: formatMoney(c.netProfitLoss), tone: c.netProfitLoss >= 0 ? "text-emerald-800" : "text-red-700" },
    ]
  }, [data])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "today", label: "Today" },
            { id: "week", label: "This week" },
            { id: "month", label: "This month" },
            { id: "year", label: "This year" },
            { id: "custom", label: "Custom" },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold",
              preset === p.id ? "bg-[#010180] text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            )}
          >
            {p.label}
          </button>
        ))}
        {preset === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs" />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs" />
          </div>
        )}
        {busy && <span className="text-xs text-slate-400">Updating…</span>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3">
            <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
            <p className={cn("mt-1 text-base font-bold tracking-tight sm:text-lg", c.tone)}>{c.value}</p>
          </div>
        ))}
      </div>

      {data && (
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold">Monthly income vs expenses</h3>
            <div className="mb-2 flex gap-3 text-[10px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-[#010180]" /> Income</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-amber-500" /> Expenses</span>
            </div>
            <SimpleBars rows={data.charts.incomeVsExpenses} aKey="income" bKey="expenses" aColor="#010180" bColor="#f59e0b" />
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold">Monthly profit &amp; loss</h3>
            <SimpleBars
              rows={data.charts.profitLoss.map((x) => ({ month: x.month, profit: x.profit }))}
              aKey="profit"
              aColor="#059669"
            />
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold">Expenses by category</h3>
            <CategoryPie items={data.charts.expensesByCategory} />
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold">Payment collection trend</h3>
            <SimpleBars rows={data.charts.collectionTrend} aKey="collected" aColor="#010180" />
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 lg:col-span-2">
            <h3 className="mb-3 text-sm font-bold">Monthly cash flow</h3>
            <div className="mb-2 flex gap-3 text-[10px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-emerald-600" /> Inflow</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-red-500" /> Outflow</span>
            </div>
            <SimpleBars rows={data.charts.cashFlow} aKey="inflow" bKey="outflow" aColor="#059669" bColor="#ef4444" />
          </section>
        </div>
      )}
    </div>
  )
}
