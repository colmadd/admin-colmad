import { useCallback, useEffect, useState } from "react"
import { Download } from "lucide-react"

import { apiUrl } from "@/lib/api"
import { downloadBlob, formatMoney } from "./money"
import type { FinanceAudit, FinanceOverview } from "./types"

type Api = (url: string, init?: RequestInit) => Promise<unknown>

const REPORTS = [
  { id: "expenses", label: "Monthly expense report", hint: "All expenses in the selected period" },
  { id: "category", label: "Category-wise expense report", hint: "Totals by expense category" },
  { id: "staff", label: "Employee expense report", hint: "Spend by staff member" },
  { id: "vehicles", label: "Vehicle-wise expense report", hint: "Fuel, maintenance and repairs per car" },
  { id: "revenue", label: "Monthly revenue report", hint: "Collected payments by month" },
  { id: "outstanding", label: "Outstanding payment report", hint: "Unpaid / partial customer balances" },
  { id: "pnl", label: "Profit and loss report", hint: "Income minus expenses" },
  { id: "cashflow", label: "Cash flow report", hint: "Inflows vs outflows" },
] as const

export function ReportsPanel({
  api,
  password,
  passcode,
  setError,
}: {
  api: Api
  password: string
  passcode: string
  setError: (s: string) => void
}) {
  const [overview, setOverview] = useState<FinanceOverview | null>(null)
  const [audit, setAudit] = useState<FinanceAudit[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const [ov, aud] = await Promise.all([
        api("/api/admin/finance/overview?preset=year") as Promise<FinanceOverview>,
        api("/api/admin/finance/audit?limit=80") as Promise<FinanceAudit[]>,
      ])
      setOverview(ov)
      setAudit(aud)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reports")
    } finally {
      setBusy(false)
    }
  }, [api, setError])

  useEffect(() => {
    void load()
  }, [load])

  async function exportExpenses(format: "csv" | "excel" | "pdf") {
    try {
      const res = await fetch(apiUrl(`/api/admin/expenses/export?format=${format}`), {
        headers: {
          "x-admin-passcode": passcode,
          "x-admin-password": password,
        },
      })
      if (!res.ok) throw new Error("Export failed")
      downloadBlob(await res.blob(), format === "pdf" ? "expense-report.pdf" : format === "excel" ? "expense-report.xls" : "expense-report.csv")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed")
    }
  }

  function exportOverviewCsv(kind: string) {
    if (!overview) return
    let csv = ""
    if (kind === "revenue" || kind === "cashflow" || kind === "pnl") {
      const rows = overview.charts.incomeVsExpenses
      csv = ["Month,Income,Expenses,Profit", ...rows.map((r) => `${r.month},${r.income},${r.expenses},${r.profit}`)].join("\n")
    } else if (kind === "category") {
      csv = ["Category,Amount", ...overview.charts.expensesByCategory.map((r) => `"${r.name}",${r.value}`)].join("\n")
    } else if (kind === "outstanding") {
      csv = `Outstanding payments,${overview.cards.outstandingPayments}\nCollected,${overview.cards.totalCollected}\n`
    } else {
      csv = ["Metric,Value", ...Object.entries(overview.cards).map(([k, v]) => `${k},${v}`)].join("\n")
    }
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${kind}-report.csv`)
  }

  async function exportStaff() {
    try {
      const rows = (await api("/api/admin/finance/staff")) as { employee: string; count: number; total: number; approved: number; pending: number; rejected: number }[]
      const csv = [
        "Employee,Count,Total,Approved,Pending,Rejected",
        ...rows.map((r) => `"${r.employee}",${r.count},${r.total},${r.approved},${r.pending},${r.rejected}`),
      ].join("\n")
      downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "employee-expenses.csv")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed")
    }
  }

  async function exportVehicles() {
    try {
      const rows = (await api("/api/admin/finance/vehicles")) as {
        vehicleLabel: string
        count: number
        total: number
        fuel: number
        maintenance: number
        repairs: number
      }[]
      const csv = [
        "Vehicle,Count,Total,Fuel,Maintenance,Repairs",
        ...rows.map((r) => `"${r.vehicleLabel}",${r.count},${r.total},${r.fuel},${r.maintenance},${r.repairs}`),
      ].join("\n")
      downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "vehicle-expenses.csv")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed")
    }
  }

  return (
    <div className="space-y-4">
      {overview && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3">
            <p className="text-[11px] text-slate-500">YTD collected</p>
            <p className="mt-1 font-bold text-[#010180]">{formatMoney(overview.cards.totalCollected)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3">
            <p className="text-[11px] text-slate-500">YTD expenses</p>
            <p className="mt-1 font-bold">{formatMoney(overview.cards.totalExpenses)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3">
            <p className="text-[11px] text-slate-500">Outstanding</p>
            <p className="mt-1 font-bold text-amber-800">{formatMoney(overview.cards.outstandingPayments)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3">
            <p className="text-[11px] text-slate-500">Profit / loss</p>
            <p className="mt-1 font-bold">{formatMoney(overview.cards.netProfitLoss)}</p>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <h2 className="mb-3 text-sm font-bold">Download reports</h2>
        <ul className="divide-y divide-slate-100">
          {REPORTS.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">{r.label}</p>
                <p className="text-[11px] text-slate-500">{r.hint}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {r.id === "expenses" ? (
                  <>
                    <button type="button" onClick={() => void exportExpenses("csv")} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                      <Download className="size-3" /> CSV
                    </button>
                    <button type="button" onClick={() => void exportExpenses("excel")} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                      Excel
                    </button>
                    <button type="button" onClick={() => void exportExpenses("pdf")} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                      PDF
                    </button>
                  </>
                ) : r.id === "staff" ? (
                  <button type="button" onClick={() => void exportStaff()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                    <Download className="size-3" /> CSV
                  </button>
                ) : r.id === "vehicles" ? (
                  <button type="button" onClick={() => void exportVehicles()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                    <Download className="size-3" /> CSV
                  </button>
                ) : (
                  <button type="button" onClick={() => exportOverviewCsv(r.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold">
                    <Download className="size-3" /> CSV
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Audit log</h2>
          {busy && <span className="text-xs text-slate-400">Loading…</span>}
        </div>
        {audit.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No financial activity logged yet</p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {audit.map((a) => (
              <li key={a.id} className="rounded-xl border border-slate-100 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{a.action.replace(/_/g, " ")}</span>
                  <span className="text-slate-400">{new Date(a.createdAt).toLocaleString("en-ZA")}</span>
                </div>
                <p className="mt-0.5 text-slate-500">
                  {a.actor} · {a.detail || a.entityId}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
