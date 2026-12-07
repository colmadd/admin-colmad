import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"

import { apiUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import { carLabel, customerLabel, type Lead } from "@/types"
import { downloadBlob, formatMoney } from "./money"
import {
  METHOD_LABELS,
  STATUS_STYLES,
  type Expense,
  type ExpenseCategory,
  type ExpenseListResponse,
  type ExpenseStatus,
  type ExpenseSummary,
  type PaymentMethod,
  type StaffRow,
  type VehicleExpenseRow,
} from "./types"

type Api = (url: string, init?: RequestInit) => Promise<unknown>

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]/40 focus:ring-2 focus:ring-[#010180]/10"

export function ExpensesPanel({
  api,
  password,
  jobs,
  setError,
}: {
  api: Api
  password: string
  jobs: Lead[]
  setError: (s: string) => void
}) {
  const [summary, setSummary] = useState<ExpenseSummary | null>(null)
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [list, setList] = useState<ExpenseListResponse | null>(null)
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [vehicles, setVehicles] = useState<VehicleExpenseRow[]>([])
  const [busy, setBusy] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [viewTab, setViewTab] = useState<"expenses" | "staff" | "vehicles" | "categories">("expenses")

  const [q, setQ] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [submittedBy, setSubmittedBy] = useState("")
  const [status, setStatus] = useState<ExpenseStatus | "all">("all")
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "all">("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [sort, setSort] = useState("date_desc")
  const [page, setPage] = useState(1)

  const refresh = useCallback(async () => {
    setBusy(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set("q", q.trim())
      if (categoryId) params.set("categoryId", categoryId)
      if (submittedBy) params.set("submittedBy", submittedBy)
      if (status !== "all") params.set("status", status)
      if (paymentMethod !== "all") params.set("paymentMethod", paymentMethod)
      if (from) params.set("from", from)
      if (to) params.set("to", to)
      params.set("sort", sort)
      params.set("page", String(page))
      params.set("limit", "20")

      const [sum, cats, listed, staffRows, vehicleRows] = await Promise.all([
        api("/api/admin/expenses/summary") as Promise<ExpenseSummary>,
        api("/api/admin/expense-categories?all=1") as Promise<ExpenseCategory[]>,
        api(`/api/admin/expenses?${params}`) as Promise<ExpenseListResponse>,
        api("/api/admin/finance/staff") as Promise<StaffRow[]>,
        api("/api/admin/finance/vehicles") as Promise<VehicleExpenseRow[]>,
      ])
      setSummary(sum)
      setCategories(cats)
      setList(listed)
      setStaff(staffRows)
      setVehicles(vehicleRows)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load expenses")
    } finally {
      setBusy(false)
    }
  }, [api, q, categoryId, submittedBy, status, paymentMethod, from, to, sort, page, setError])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const employees = useMemo(() => {
    const set = new Set<string>()
    for (const e of list?.items || []) if (e.submittedBy) set.add(e.submittedBy)
    for (const s of staff) if (s.employee) set.add(s.employee)
    return [...set].sort()
  }, [list, staff])

  const activeCategories = categories.filter((c) => c.active)

  async function exportExpenses(format: "csv" | "excel" | "pdf") {
    try {
      const params = new URLSearchParams({ format })
      if (q.trim()) params.set("q", q.trim())
      if (categoryId) params.set("categoryId", categoryId)
      if (status !== "all") params.set("status", status)
      if (from) params.set("from", from)
      if (to) params.set("to", to)
      const res = await fetch(apiUrl(`/api/admin/expenses/export?${params}`), {
        headers: { "x-admin-password": password },
      })
      if (!res.ok) throw new Error("Export failed")
      const blob = await res.blob()
      downloadBlob(blob, format === "pdf" ? "expenses.pdf" : format === "excel" ? "expenses.xls" : "expenses.csv")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed")
    }
  }

  async function act(id: string, action: "approve" | "reject" | "pay" | "delete") {
    try {
      if (action === "delete") {
        if (!confirm("Archive this expense?")) return
        await api(`/api/admin/expenses/${id}`, { method: "DELETE" })
      } else if (action === "reject") {
        const reason = prompt("Rejection reason?") || ""
        if (!reason.trim()) return
        await api(`/api/admin/expenses/${id}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason }),
        })
      } else if (action === "approve") {
        await api(`/api/admin/expenses/${id}/approve`, { method: "POST", body: "{}" })
      } else {
        await api(`/api/admin/expenses/${id}/pay`, { method: "POST", body: "{}" })
      }
      void refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed")
    }
  }

  const cards = summary
    ? [
        { label: "Total expenses", value: formatMoney(summary.totalExpenses) },
        { label: "This month", value: formatMoney(summary.expensesThisMonth) },
        { label: "Pending approval", value: String(summary.pendingApproval) },
        { label: "Approved", value: String(summary.approvedExpenses) },
        { label: "Rejected", value: String(summary.rejectedExpenses) },
        { label: "Pending reimbursements", value: formatMoney(summary.pendingReimbursements) },
      ]
    : []

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:px-4">
            <p className="text-[11px] font-medium text-slate-500">{c.label}</p>
            <p className="mt-1 text-base font-bold tracking-tight text-slate-900 sm:text-lg">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "expenses", label: "Expenses" },
            { id: "staff", label: "Staff" },
            { id: "vehicles", label: "Vehicles" },
            { id: "categories", label: "Categories" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setViewTab(t.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold",
              viewTab === t.id ? "bg-[#010180] text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"
            )}
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportExpenses("csv")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <Download className="size-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportExpenses("excel")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            Excel
          </button>
          <button
            type="button"
            onClick={() => exportExpenses("pdf")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setShowForm(true)
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-[#010180] px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="size-3.5" /> Add expense
          </button>
        </div>
      </div>

      {viewTab === "expenses" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="grid gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            <label className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => {
                  setPage(1)
                  setQ(e.target.value)
                }}
                placeholder="Search expenses…"
                className={cn(inputCls, "pl-9")}
              />
            </label>
            <select
              value={categoryId}
              onChange={(e) => {
                setPage(1)
                setCategoryId(e.target.value)
              }}
              className={inputCls}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {!c.active ? " (off)" : ""}
                </option>
              ))}
            </select>
            <select
              value={submittedBy}
              onChange={(e) => {
                setPage(1)
                setSubmittedBy(e.target.value)
              }}
              className={inputCls}
            >
              <option value="">All staff</option>
              {employees.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => {
                setPage(1)
                setStatus(e.target.value as ExpenseStatus | "all")
              }}
              className={inputCls}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="paid">Paid</option>
            </select>
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPage(1)
                setPaymentMethod(e.target.value as PaymentMethod | "all")
              }}
              className={inputCls}
            >
              <option value="all">All methods</option>
              {Object.entries(METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value) }} className={inputCls} />
            <input type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value) }} className={inputCls} />
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputCls}>
              <option value="date_desc">Date ↓</option>
              <option value="date_asc">Date ↑</option>
              <option value="amount_desc">Amount ↓</option>
              <option value="amount_asc">Amount ↑</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">By</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Receipt</th>
                  <th className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(list?.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                      {busy ? "Loading…" : "No expenses yet"}
                    </td>
                  </tr>
                ) : (
                  (list?.items || []).map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{e.expenseId}</td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          className="text-left font-semibold text-slate-900 hover:text-[#010180]"
                          onClick={() => {
                            setEditing(e)
                            setShowForm(true)
                          }}
                        >
                          {e.title}
                        </button>
                        {e.vehicleLabel && (
                          <p className="text-[11px] text-slate-400">{e.vehicleLabel}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{e.categoryName}</td>
                      <td className="px-3 py-2.5 text-slate-600">{e.submittedBy}</td>
                      <td className="px-3 py-2.5 font-semibold tabular-nums">{formatMoney(e.amount, e.currency)}</td>
                      <td className="px-3 py-2.5 text-slate-600">{e.expenseDate}</td>
                      <td className="px-3 py-2.5 text-slate-600">{METHOD_LABELS[e.paymentMethod]}</td>
                      <td className="px-3 py-2.5">
                        <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-bold uppercase", STATUS_STYLES[e.status])}>
                          {e.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {e.receipt?.url ? (
                          <a
                            href={e.receipt.url.startsWith("http") ? e.receipt.url : apiUrl(e.receipt.url)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#010180]"
                          >
                            <FileText className="size-3.5" /> View
                          </a>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {e.status === "pending" && (
                            <>
                              <button type="button" onClick={() => void act(e.id, "approve")} className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                Approve
                              </button>
                              <button type="button" onClick={() => void act(e.id, "reject")} className="rounded-lg bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700">
                                Reject
                              </button>
                            </>
                          )}
                          {e.status === "approved" && (
                            <button type="button" onClick={() => void act(e.id, "pay")} className="rounded-lg bg-[#ececff] px-2 py-1 text-[10px] font-bold text-[#010180]">
                              Mark paid
                            </button>
                          )}
                          {e.status !== "paid" && (
                            <button type="button" onClick={() => void act(e.id, "delete")} className="rounded-lg px-1.5 py-1 text-slate-400 hover:text-red-600" aria-label="Delete">
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {list && list.pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
              <span>
                Page {list.page} of {list.pages} · {list.total} total
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= list.pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {viewTab === "staff" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5">Employee</th>
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">Approved</th>
                <th className="px-3 py-2.5">Pending</th>
                <th className="px-3 py-2.5">Rejected</th>
                <th className="px-3 py-2.5">Reimbursement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-slate-400">
                    No staff expenses yet
                  </td>
                </tr>
              ) : (
                staff.map((s) => (
                  <tr key={s.employee}>
                    <td className="px-3 py-2.5 font-semibold">{s.employee}</td>
                    <td className="px-3 py-2.5">{s.count}</td>
                    <td className="px-3 py-2.5 font-semibold">{formatMoney(s.total)}</td>
                    <td className="px-3 py-2.5">{formatMoney(s.approved)}</td>
                    <td className="px-3 py-2.5">{formatMoney(s.pending)}</td>
                    <td className="px-3 py-2.5">{formatMoney(s.rejected)}</td>
                    <td className="px-3 py-2.5 text-slate-600">{s.reimbursementStatus}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {viewTab === "vehicles" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5">Vehicle</th>
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">Fuel</th>
                <th className="px-3 py-2.5">Maintenance</th>
                <th className="px-3 py-2.5">Repairs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vehicles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-slate-400">
                    Link expenses to vehicles when adding them
                  </td>
                </tr>
              ) : (
                vehicles.map((v) => (
                  <tr key={v.vehicleLeadId}>
                    <td className="px-3 py-2.5 font-semibold">{v.vehicleLabel}</td>
                    <td className="px-3 py-2.5">{v.count}</td>
                    <td className="px-3 py-2.5 font-semibold">{formatMoney(v.total)}</td>
                    <td className="px-3 py-2.5">{formatMoney(v.fuel)}</td>
                    <td className="px-3 py-2.5">{formatMoney(v.maintenance)}</td>
                    <td className="px-3 py-2.5">{formatMoney(v.repairs)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {viewTab === "categories" && (
        <CategoriesManager api={api} categories={categories} onChanged={() => void refresh()} setError={setError} />
      )}

      {showForm && (
        <ExpenseFormModal
          api={api}
          password={password}
          categories={activeCategories}
          jobs={jobs}
          initial={editing}
          onClose={() => {
            setShowForm(false)
            setEditing(null)
          }}
          onSaved={() => {
            setShowForm(false)
            setEditing(null)
            void refresh()
          }}
          setError={setError}
        />
      )}
    </div>
  )
}

function CategoriesManager({
  api,
  categories,
  onChanged,
  setError,
}: {
  api: Api
  categories: ExpenseCategory[]
  onChanged: () => void
  setError: (s: string) => void
}) {
  const [name, setName] = useState("")

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void (async () => {
            try {
              await api("/api/admin/expense-categories", {
                method: "POST",
                body: JSON.stringify({ name }),
              })
              setName("")
              onChanged()
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not add category")
            }
          })()
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New category name"
          className={cn(inputCls, "max-w-xs")}
          required
        />
        <button type="submit" className="rounded-xl bg-[#010180] px-3 py-2 text-xs font-semibold text-white">
          Add category
        </button>
      </form>
      <ul className="divide-y divide-slate-100">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
            <div>
              <p className="text-sm font-semibold">{c.name}</p>
              <p className="text-[11px] text-slate-400">{c.active ? "Active" : "Deactivated"}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  try {
                    await api(`/api/admin/expense-categories/${c.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ active: !c.active }),
                    })
                    onChanged()
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Update failed")
                  }
                })()
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600"
            >
              {c.active ? "Deactivate" : "Activate"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ExpenseFormModal({
  api,
  password,
  categories,
  jobs,
  initial,
  onClose,
  onSaved,
  setError,
}: {
  api: Api
  password: string
  categories: ExpenseCategory[]
  jobs: Lead[]
  initial: Expense | null
  onClose: () => void
  onSaved: () => void
  setError: (s: string) => void
}) {
  const [title, setTitle] = useState(initial?.title ?? "")
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? categories[0]?.id ?? "")
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "")
  const [expenseDate, setExpenseDate] = useState(initial?.expenseDate ?? new Date().toISOString().slice(0, 10))
  const [submittedBy, setSubmittedBy] = useState(initial?.submittedBy ?? "Admin")
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initial?.paymentMethod ?? "cash")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [vendor, setVendor] = useState(initial?.vendor ?? "")
  const [notes, setNotes] = useState(initial?.notes ?? "")
  const [vehicleLeadId, setVehicleLeadId] = useState(initial?.vehicleLeadId ?? "")
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      let id = initial?.id
      if (initial) {
        await api(`/api/admin/expenses/${initial.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title,
            categoryId,
            amount,
            expenseDate,
            submittedBy,
            paymentMethod,
            description,
            vendor,
            notes,
            vehicleLeadId: vehicleLeadId || null,
          }),
        })
      } else {
        const created = (await api("/api/admin/expenses", {
          method: "POST",
          body: JSON.stringify({
            title,
            categoryId,
            amount,
            expenseDate,
            submittedBy,
            paymentMethod,
            description,
            vendor,
            notes,
            vehicleLeadId: vehicleLeadId || undefined,
          }),
        })) as Expense
        id = created.id
      }
      if (file && id) {
        const fd = new FormData()
        fd.append("receipt", file)
        const res = await fetch(apiUrl(`/api/admin/expenses/${id}/receipt`), {
          method: "POST",
          headers: { "x-admin-password": password },
          body: fd,
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error((data as { error?: string }).error || "Receipt upload failed")
        }
      }
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-slate-900/40 p-0 sm:place-items-center sm:p-4">
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-[#010180] uppercase">Expenses</p>
            <h2 className="text-base font-bold">{initial ? "Edit expense" : "Add expense"}</h2>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-xl border border-slate-200">
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-4 py-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500">Title</span>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Category</span>
              <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Amount (ZAR)</span>
              <input required type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Expense date</span>
              <input required type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Paid by / employee</span>
              <input required value={submittedBy} onChange={(e) => setSubmittedBy(e.target.value)} className={inputCls} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Payment method</span>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className={inputCls}>
                {Object.entries(METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Vehicle (optional)</span>
              <select value={vehicleLeadId} onChange={(e) => setVehicleLeadId(e.target.value)} className={inputCls}>
                <option value="">None</option>
                {jobs.slice(0, 80).map((j) => (
                  <option key={j.id} value={j.id}>
                    {customerLabel(j)} · {carLabel(j)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500">Vendor / supplier</span>
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500">Notes</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-slate-500">Receipt (PDF / JPG / PNG)</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600"
            />
            {initial?.receipt?.url && (
              <a
                href={initial.receipt.url.startsWith("http") ? initial.receipt.url : apiUrl(initial.receipt.url)}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#010180]"
              >
                <CheckCircle2 className="size-3.5" /> Current receipt
              </a>
            )}
          </label>
        </div>
        <div className="flex gap-2 border-t border-slate-100 px-4 py-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-xl bg-[#010180] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : initial ? "Save changes" : "Create expense"}
          </button>
        </div>
      </form>
    </div>
  )
}
