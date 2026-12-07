import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react"
import {
  AlertTriangle,
  Banknote,
  Camera,
  Car,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock3,
  Download,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
  Type,
  FileBarChart2,
} from "lucide-react"

import { FinancialOverviewPanel } from "@/finance/FinancialOverview"
import { ReportsPanel } from "@/finance/ReportsPanel"
import { apiUrl } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  STAGE_META,
  carLabel,
  customerLabel,
  newRepairId,
  remainingRepairs,
  stageProgress,
  type GalleryItem,
  type Lead,
  type RepairItem,
  type Section,
  type SiteContent,
  type WorkshopStage,
} from "@/types"

const KEY_PW = "colmad-admin-pw"
const KEY_CODE = "colmad-admin-code"
const ADMIN_PASSCODE = "colmadjrdiah"

const NAV: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "payments", label: "Payments", icon: Banknote },
  { id: "finance", label: "Financial Overview", icon: PieChart },
  { id: "reports", label: "Reports", icon: FileBarChart2 },
  { id: "crm", label: "Website CRM", icon: Users },
  { id: "contact", label: "Contact", icon: MessageCircle },
  { id: "gallery", label: "Website gallery", icon: ImagePlus },
]

export default function App() {
  const [passcode, setPasscode] = useState(() => sessionStorage.getItem(KEY_CODE) ?? "")
  const [passcodeOk, setPasscodeOk] = useState(() => sessionStorage.getItem(KEY_CODE) === ADMIN_PASSCODE)
  const [password, setPassword] = useState(() => sessionStorage.getItem(KEY_PW) ?? "")
  const [authed, setAuthed] = useState(false)
  const [section, setSection] = useState<Section>("dashboard")
  const [leads, setLeads] = useState<Lead[]>([])
  const [gallery, setGallery] = useState<GalleryItem[]>([])
  const [site, setSite] = useState<SiteContent | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [crmQuery, setCrmQuery] = useState("")
  const [showAddCustomer, setShowAddCustomer] = useState(false)

  const api = useCallback(
    async (url: string, init: RequestInit = {}, pw = password, code = passcode) => {
      const headers = new Headers(init.headers)
      headers.set("x-admin-passcode", code)
      headers.set("x-admin-password", pw)
      if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
        headers.set("content-type", "application/json")
      }
      const res = await fetch(apiUrl(url), { ...init, headers })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`)
      return data
    },
    [password, passcode]
  )

  const refresh = useCallback(
    async (pw = password, code = passcode) => {
      setBusy(true)
      try {
        const [nextLeads, nextGallery, nextSite] = await Promise.all([
          api("/api/admin/leads?all=1", {}, pw, code) as Promise<Lead[]>,
          api("/api/admin/gallery", {}, pw, code) as Promise<GalleryItem[]>,
          api("/api/admin/site", {}, pw, code) as Promise<SiteContent>,
        ])
        setLeads(nextLeads)
        setGallery(nextGallery)
        setSite(nextSite)
        setAuthed(true)
        setPasscodeOk(true)
        setError("")
        sessionStorage.setItem(KEY_PW, pw)
        sessionStorage.setItem(KEY_CODE, code)
      } catch (e) {
        setAuthed(false)
        sessionStorage.removeItem(KEY_PW)
        setError(e instanceof Error ? e.message : "Failed")
      } finally {
        setBusy(false)
      }
    },
    [api, password, passcode]
  )

  useEffect(() => {
    document.title = "Colmad Auto — Admin CRM"
    if (passcode === ADMIN_PASSCODE && password) void refresh(password, passcode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!authed) return
    const t = setInterval(() => void refresh(), 25_000)
    return () => clearInterval(t)
  }, [authed, refresh])

  const jobs = useMemo(() => leads.filter((l) => l.status !== "chatting"), [leads])
  const selected = jobs.find((l) => l.id === selectedId) ?? null
  const pendingCars = useMemo(
    () =>
      jobs.filter((l) => {
        const stage = l.workshopStage ?? "received"
        return stage === "received" || stage === "in_progress"
      }),
    [jobs]
  )
  const siteQueries = useMemo(
    () => leads.filter((l) => l.status === "chatting" || l.status === "new"),
    [leads]
  )

  const stats = useMemo(() => {
    const received = jobs.filter((l) => (l.workshopStage ?? "received") === "received").length
    const progress = jobs.filter((l) => l.workshopStage === "in_progress").length
    const ready = jobs.filter((l) => l.workshopStage === "ready").length
    const paid = jobs.filter((l) => l.workshopStage === "paid" || l.paymentConfirmed).length
    return {
      total: jobs.length,
      received,
      progress,
      ready,
      paid,
      pending: pendingCars.length,
      queries: siteQueries.length,
      chatting: leads.filter((l) => l.status === "chatting").length,
    }
  }, [jobs, leads, pendingCars.length, siteQueries.length])

  const crmRows = useMemo(() => {
    const q = crmQuery.trim().toLowerCase()
    return jobs.filter((l) => {
      if (!q) return true
      const hay = [customerLabel(l), carLabel(l), l.customer.phone, l.customer.email, l.issue]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }, [jobs, crmQuery])

  const downloadInvoice = useCallback(
    async (lead: Lead) => {
      try {
        const res = await fetch(apiUrl(`/api/admin/leads/${lead.id}/invoice`), {
          headers: {
            "x-admin-passcode": passcode,
            "x-admin-password": password,
          },
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error((data as { error?: string }).error ?? `Download failed (${res.status})`)
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `${lead.invoiceNumber || `invoice-${lead.id.slice(-6)}`}.pdf`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      } catch (e) {
        setError(e instanceof Error ? e.message : "Invoice download failed")
      }
    },
    [password, passcode]
  )

  if (!authed) {
    return (
      <main className="grid min-h-dvh place-items-center bg-slate-50 p-4">
        {!passcodeOk ? (
          <form
            className="w-full max-w-sm space-y-5 rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-7"
            onSubmit={(e) => {
              e.preventDefault()
              if (passcode.trim() !== ADMIN_PASSCODE) {
                setError("Wrong passcode")
                return
              }
              setError("")
              setPasscodeOk(true)
              sessionStorage.setItem(KEY_CODE, passcode.trim())
            }}
          >
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[#010180] text-white">
                <Lock className="size-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold tracking-tight">Colmad Auto Admin</h1>
                <p className="text-xs text-slate-500 sm:text-sm">Enter passcode to continue</p>
              </div>
            </div>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Passcode"
              autoFocus
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-[#010180] focus:ring-2 focus:ring-[#010180]/15"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={!passcode.trim()}
              className="w-full rounded-2xl bg-[#010180] py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
            >
              Continue
            </button>
          </form>
        ) : (
          <form
            className="w-full max-w-sm space-y-5 rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-7"
            onSubmit={(e) => {
              e.preventDefault()
              void refresh(password, passcode || ADMIN_PASSCODE)
            }}
          >
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[#010180] text-white">
                <Lock className="size-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold tracking-tight">Colmad Auto Admin</h1>
                <p className="text-xs text-slate-500 sm:text-sm">Enter password to sign in</p>
              </div>
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin password"
              autoFocus
              className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-[#010180] focus:ring-2 focus:ring-[#010180]/15"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={busy || !password}
              className="w-full rounded-2xl bg-[#010180] py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </main>
    )
  }

  const sectionMeta =
    section === "dashboard"
      ? "Pending cars · payments"
      : section === "payments"
        ? "Invoices · collect · download PDFs"
        : section === "finance"
          ? "Revenue · expenses · cash position"
          : section === "reports"
            ? "Exports · audit trail"
            : section === "crm"
              ? "Customers · page text · contact"
              : section === "contact"
                ? "Contact form & chat queries"
                : "Website gallery images"

  return (
    <div className="min-h-dvh overflow-x-hidden bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[220px_1fr]">
      {/* Desktop sidebar */}
      <aside className="hidden bg-[#010180] text-white lg:flex lg:min-h-dvh lg:flex-col lg:border-r lg:border-white/10">
        <div className="flex items-center gap-3 px-5 py-5">
          <img src="/logo.webp" alt="" className="h-10 w-auto brightness-0 invert" />
          <div>
            <p className="text-sm font-bold">Admin CRM</p>
            <p className="text-xs text-blue-100/70">Colmad Auto</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 pb-4">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id)
                setSelectedId(null)
              }}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                section === id ? "bg-white text-[#010180]" : "text-blue-100/85 hover:bg-white/10"
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col pb-[4.75rem] lg:pb-0">
        {/* Mobile top brand bar */}
        <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
          <img src="/logo.webp" alt="" className="h-8 w-auto" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold tracking-tight">Colmad Admin</p>
            <p className="truncate text-[11px] text-slate-500">{NAV.find((n) => n.id === section)?.label}</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600"
            aria-label="Refresh"
          >
            <RefreshCw className={cn("size-4", busy && "animate-spin")} />
          </button>
        </div>

        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight sm:text-lg">
              {NAV.find((n) => n.id === section)?.label}
            </h1>
            <p className="text-[11px] text-slate-500 sm:text-xs">{sectionMeta}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(section === "crm" || section === "dashboard") && (
              <button
                type="button"
                onClick={() => {
                  setSection("crm")
                  setShowAddCustomer(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#010180] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-950 sm:text-sm"
              >
                <Plus className="size-4" />
                <span className="hidden xs:inline sm:inline">Add</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 lg:inline-flex"
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <p className="mx-3 mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700 sm:mx-6 sm:mt-4 sm:px-4 sm:py-3" role="alert">
            {error}
          </p>
        )}

        <div className="flex-1 p-3 sm:p-5 lg:p-6">
          {section === "dashboard" && (
            <Dashboard
              stats={stats}
              jobs={jobs}
              pendingCars={pendingCars}
              siteQueries={siteQueries.slice(0, 8)}
              onOpenStatus={(id?: string) => {
                if (id) setSelectedId(id)
                else setSection("crm")
              }}
              onOpenContact={() => setSection("contact")}
              onOpenCrm={() => setSection("crm")}
              onOpenPayments={() => setSection("payments")}
              onAddCustomer={() => {
                setSection("crm")
                setShowAddCustomer(true)
              }}
            />
          )}
          {section === "payments" && (
            <PaymentsPanel
              jobs={jobs}
              onOpenJob={(id) => setSelectedId(id)}
              onDownload={(lead) => void downloadInvoice(lead)}
            />
          )}
          {section === "finance" && <FinancialOverviewPanel api={api} setError={setError} />}
          {section === "reports" && (
            <ReportsPanel api={api} password={password} passcode={passcode} setError={setError} />
          )}
          {section === "crm" && site && (
            <WebsiteCrmPanel
              site={site}
              rows={crmRows}
              query={crmQuery}
              onQuery={setCrmQuery}
              onOpenJob={(id) => setSelectedId(id)}
              onAdd={() => setShowAddCustomer(true)}
              onDelete={async (id) => {
                if (!confirm("Remove this customer job?")) return
                try {
                  await api(`/api/admin/leads/${id}`, { method: "DELETE" })
                  void refresh()
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Delete failed")
                }
              }}
              api={api}
              setError={setError}
              setSite={setSite}
              gallery={gallery}
            />
          )}
          {section === "contact" && (
            <ContactPanel
              queries={siteQueries}
              onOpenJob={(id) => setSelectedId(id)}
              api={api}
              onChanged={() => void refresh()}
              setError={setError}
            />
          )}
          {section === "gallery" && (
            <WebsiteGallery gallery={gallery} api={api} onChanged={() => void refresh()} setError={setError} />
          )}
        </div>
      </div>

      {showAddCustomer && (
        <AddCustomerModal
          api={api}
          onClose={() => setShowAddCustomer(false)}
          onCreated={(id) => {
            setShowAddCustomer(false)
            void refresh().then(() => {
              setSection("crm")
              setSelectedId(id)
            })
          }}
          setError={setError}
        />
      )}

      {selected && (
        <JobDetailModal
          lead={selected}
          onClose={() => setSelectedId(null)}
          api={api}
          onChanged={() => void refresh()}
          setError={setError}
          onDownloadInvoice={() => void downloadInvoice(selected)}
        />
      )}

      {/* Mobile bottom nav */}
      <nav
        className="admin-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md lg:hidden"
        aria-label="Admin sections"
      >
        <div className="mx-auto flex max-w-full gap-0.5 overflow-x-auto px-1 pt-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV.map(({ id, label, icon: Icon }) => {
            const short =
              id === "dashboard"
                ? "Home"
                : id === "payments"
                  ? "Pay"
                  : id === "finance"
                    ? "Finance"
                    : id === "reports"
                      ? "Reports"
                      : id === "crm"
                        ? "CRM"
                        : id === "contact"
                          ? "Inbox"
                          : "Photos"
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id)
                  setSelectedId(null)
                }}
                className={cn(
                  "flex w-[3.6rem] flex-none flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition",
                  section === id ? "bg-[#ececff] text-[#010180]" : "text-slate-500"
                )}
              >
                <Icon className="size-5" strokeWidth={section === id ? 2.2 : 1.8} />
                <span className="truncate">{short}</span>
                <span className="sr-only">{label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

function formatMoney(amount: number, currency = "ZAR") {
  try {
    return new Intl.NumberFormat("en-ZA", { style: "currency", currency }).format(amount)
  } catch {
    return `R ${amount.toFixed(2)}`
  }
}

function canDownloadInvoice(lead: Lead) {
  const paid = lead.workshopStage === "paid" || lead.paymentConfirmed
  const hasAmount = typeof lead.invoiceAmount === "number" && lead.invoiceAmount > 0
  return paid || hasAmount
}

type PieSlice = { label: string; value: number; color: string }

function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 168,
}: {
  slices: PieSlice[]
  centerLabel: string
  centerValue: string
  size?: number
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0)
  const stroke = 18
  const r = (size - stroke) / 2 - 2
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * r

  if (total <= 0) {
    return (
      <div className="relative mx-auto" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">{centerLabel}</p>
            <p className="mt-0.5 text-sm font-bold text-slate-500">—</p>
          </div>
        </div>
      </div>
    )
  }

  let offset = 0
  const arcs = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const len = (s.value / total) * circumference
      const item = { ...s, dash: len, offset }
      offset += len
      return item
    })

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        {arcs.map((a) => (
          <circle
            key={a.label}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={stroke}
            strokeDasharray={`${a.dash} ${circumference - a.dash}`}
            strokeDashoffset={-a.offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center px-4 text-center">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">{centerLabel}</p>
          <p className="mt-0.5 text-base font-bold tracking-tight text-slate-900 sm:text-lg">{centerValue}</p>
        </div>
      </div>
    </div>
  )
}

function MiniBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
    </div>
  )
}

function PaymentsPanel({
  jobs,
  onOpenJob,
  onDownload,
}: {
  jobs: Lead[]
  onOpenJob: (id: string) => void
  onDownload: (lead: Lead) => void
}) {
  const [query, setQuery] = useState("")
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const awaitingPay = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (j.workshopStage === "ready" || (typeof j.invoiceAmount === "number" && j.invoiceAmount > 0)) &&
          !j.paymentConfirmed &&
          j.workshopStage !== "paid"
      ),
    [jobs]
  )
  const paidJobs = useMemo(
    () => jobs.filter((j) => j.workshopStage === "paid" || j.paymentConfirmed),
    [jobs]
  )
  const collected = useMemo(
    () => paidJobs.reduce((sum, j) => sum + (typeof j.invoiceAmount === "number" ? j.invoiceAmount : 0), 0),
    [paidJobs]
  )
  const outstanding = useMemo(
    () => awaitingPay.reduce((sum, j) => sum + (typeof j.invoiceAmount === "number" ? j.invoiceAmount : 0), 0),
    [awaitingPay]
  )
  const moneyTotal = collected + outstanding
  const collectedPct = moneyTotal > 0 ? (collected / moneyTotal) * 100 : 0

  const moneySlices: PieSlice[] = useMemo(
    () => [
      { label: "Collected", value: collected, color: "#010180" },
      { label: "Outstanding", value: outstanding, color: "#f59e0b" },
    ],
    [collected, outstanding]
  )

  const today = new Date().toISOString().slice(0, 10)
  const overdueCount = useMemo(
    () =>
      awaitingPay.filter((j) => j.dueDate && j.dueDate < today).length,
    [awaitingPay, today]
  )
  const partialCount = useMemo(
    () =>
      jobs.filter((j) => {
        const inv = j.invoiceAmount ?? 0
        const paidAmt = j.amountPaid ?? 0
        const fullyPaid = j.workshopStage === "paid" || j.paymentConfirmed
        return !fullyPaid && paidAmt > 0 && paidAmt < inv
      }).length,
    [jobs]
  )

  const rows = useMemo(() => {
    const base = [...awaitingPay, ...paidJobs]
    const q = query.trim().toLowerCase()
    const filtered = !q
      ? base
      : base.filter((j) => {
          const hay = [
            customerLabel(j),
            carLabel(j),
            j.customer.phone,
            j.invoiceNumber,
            j.invoiceDescription,
            j.paymentMethod,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
          return hay.includes(q)
        })
    return filtered.sort((a, b) => {
      const aPaid = a.workshopStage === "paid" || a.paymentConfirmed
      const bPaid = b.workshopStage === "paid" || b.paymentConfirmed
      if (aPaid !== bPaid) return aPaid ? 1 : -1
      return (b.invoiceAmount ?? 0) - (a.invoiceAmount ?? 0)
    })
  }, [awaitingPay, paidJobs, query])

  function paymentStatus(j: Lead): { label: string; className: string } {
    const fullyPaid = j.workshopStage === "paid" || j.paymentConfirmed
    if (fullyPaid) return { label: "Paid", className: "bg-emerald-50 text-emerald-700" }
    const inv = j.invoiceAmount ?? 0
    const paidAmt = j.amountPaid ?? 0
    if (paidAmt > 0 && paidAmt < inv) return { label: "Partial", className: "bg-sky-50 text-sky-800" }
    if (j.dueDate && j.dueDate < today) return { label: "Overdue", className: "bg-red-50 text-red-700" }
    return { label: "Awaiting", className: "bg-amber-50 text-amber-800" }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#010180] uppercase">Revenue</p>
            <h2 className="mt-1 text-base font-bold tracking-tight sm:text-lg">Collected vs outstanding</h2>
          </div>
          <p className="text-right text-xs text-slate-500">
            Total
            <span className="mt-0.5 block text-sm font-bold text-slate-900">{formatMoney(moneyTotal)}</span>
          </p>
        </div>
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-8">
          <DonutChart
            slices={moneySlices}
            centerLabel="Collected"
            centerValue={`${Math.round(collectedPct)}%`}
            size={168}
          />
          <div className="w-full min-w-0 flex-1 space-y-3 sm:max-w-md">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <span className="size-2.5 rounded-full bg-[#010180]" />
                  Collected
                </span>
                <span className="font-bold tabular-nums text-[#010180]">{formatMoney(collected)}</span>
              </div>
              <MiniBar pct={collectedPct} color="#010180" />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <span className="size-2.5 rounded-full bg-amber-500" />
                  Outstanding
                </span>
                <span className="font-bold tabular-nums text-amber-800">{formatMoney(outstanding)}</span>
              </div>
              <MiniBar pct={moneyTotal > 0 ? 100 - collectedPct : 0} color="#f59e0b" />
            </div>
            <p className="pt-1 text-[11px] leading-relaxed text-slate-500">
              {paidJobs.length} paid · {awaitingPay.length} awaiting · {overdueCount} overdue · {partialCount} partial
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-3 sm:px-4">
          <p className="text-sm font-semibold text-slate-800">Invoices</p>
          <label className="relative block min-w-0 flex-1 sm:max-w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer, car, invoice…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-[#010180]/35 focus:bg-white focus:ring-2 focus:ring-[#010180]/10"
            />
          </label>
        </div>

        {rows.length === 0 ? (
          <p className="px-4 py-14 text-center text-sm text-slate-400">No invoices in this view</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((j) => {
              const paid = j.workshopStage === "paid" || j.paymentConfirmed
              const downloadable = canDownloadInvoice(j)
              const status = paymentStatus(j)
              const remaining =
                typeof j.invoiceAmount === "number"
                  ? Math.max(0, j.invoiceAmount - (j.amountPaid ?? (paid ? j.invoiceAmount : 0)))
                  : undefined
              return (
                <li
                  key={j.id}
                  className="flex flex-wrap items-center gap-3 px-3 py-3.5 transition hover:bg-slate-50/70 sm:gap-4 sm:px-4"
                >
                  <span
                    className={cn(
                      "grid size-9 flex-none place-items-center rounded-xl",
                      paid ? "bg-emerald-50 text-emerald-700" : status.label === "Overdue" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"
                    )}
                  >
                    {paid ? <CheckCircle2 className="size-4" /> : <Clock3 className="size-4" />}
                  </span>
                  <button type="button" onClick={() => onOpenJob(j.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-semibold text-slate-900">{customerLabel(j)}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                      {carLabel(j)}
                      {j.invoiceNumber ? ` · ${j.invoiceNumber}` : ""}
                      {j.dueDate ? ` · due ${j.dueDate}` : ""}
                      {j.paymentMethod ? ` · ${j.paymentMethod}` : ""}
                    </span>
                  </button>
                  <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase", status.className)}>
                    {status.label}
                  </span>
                  <span className="min-w-[5.25rem] text-right text-sm font-bold tabular-nums text-slate-900">
                    {typeof j.invoiceAmount === "number" ? formatMoney(j.invoiceAmount, j.invoiceCurrency) : "—"}
                    {remaining !== undefined && remaining > 0 && !paid && (
                      <span className="mt-0.5 block text-[10px] font-medium text-amber-700">
                        Due {formatMoney(remaining, j.invoiceCurrency)}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={!downloadable || downloadingId === j.id}
                    onClick={() => {
                      setDownloadingId(j.id)
                      onDownload(j)
                      window.setTimeout(() => setDownloadingId(null), 800)
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition",
                      downloadable
                        ? "border border-slate-200 bg-white text-[#010180] hover:border-[#010180]/30 hover:bg-[#ececff]"
                        : "cursor-not-allowed bg-slate-100 text-slate-400"
                    )}
                    title={downloadable ? "Download invoice PDF" : "Set invoice amount first"}
                  >
                    <Download className="size-3.5" />
                    <span className="hidden sm:inline">{downloadingId === j.id ? "…" : "PDF"}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function Dashboard({
  stats,
  jobs,
  pendingCars,
  siteQueries,
  onOpenStatus,
  onAddCustomer,
  onOpenCrm,
  onOpenContact,
  onOpenPayments,
}: {
  stats: {
    total: number
    received: number
    progress: number
    ready: number
    paid: number
    pending: number
    queries: number
    chatting: number
  }
  jobs: Lead[]
  pendingCars: Lead[]
  siteQueries: Lead[]
  onOpenStatus: (id?: string) => void
  onAddCustomer: () => void
  onOpenCrm: () => void
  onOpenContact: () => void
  onOpenPayments: () => void
}) {
  const cards = [
    { label: "Pending cars", value: stats.pending, tone: "bg-amber-50 text-amber-900" },
    { label: "In progress", value: stats.progress, tone: "bg-blue-50 text-blue-800" },
    { label: "Ready", value: stats.ready, tone: "bg-emerald-50 text-emerald-800" },
    { label: "Site queries", value: stats.queries, tone: "bg-violet-50 text-violet-800" },
  ]

  const awaitingPay = useMemo(
    () =>
      jobs
        .filter(
          (j) =>
            (j.workshopStage === "ready" || (typeof j.invoiceAmount === "number" && j.invoiceAmount > 0)) &&
            !j.paymentConfirmed &&
            j.workshopStage !== "paid"
        )
        .sort((a, b) => (b.invoiceAmount ?? 0) - (a.invoiceAmount ?? 0)),
    [jobs]
  )
  const paidJobs = useMemo(
    () =>
      jobs
        .filter((j) => j.workshopStage === "paid" || j.paymentConfirmed)
        .sort((a, b) => (b.paidAt ?? b.collectedAt ?? "").localeCompare(a.paidAt ?? a.collectedAt ?? "")),
    [jobs]
  )
  const collected = useMemo(
    () =>
      paidJobs.reduce((sum, j) => sum + (typeof j.invoiceAmount === "number" ? j.invoiceAmount : 0), 0),
    [paidJobs]
  )
  const outstanding = useMemo(
    () =>
      awaitingPay.reduce((sum, j) => sum + (typeof j.invoiceAmount === "number" ? j.invoiceAmount : 0), 0),
    [awaitingPay]
  )

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className={cn("rounded-2xl p-3.5 shadow-sm sm:p-5", c.tone)}>
            <p className="text-[11px] font-medium opacity-80 sm:text-sm">{c.label}</p>
            <p className="mt-1 text-2xl font-bold tracking-tight sm:mt-2 sm:text-3xl">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Payments — neat & clean */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#010180] uppercase">Payments</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight">Payment dashboard</h2>
          </div>
          <button
            type="button"
            onClick={onOpenPayments}
            className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Open payments
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-2xl bg-[#ececff] px-3.5 py-3 sm:px-4 sm:py-4">
            <p className="text-[11px] font-medium text-[#010180]/70">Collected</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-[#010180] sm:text-xl">
              {formatMoney(collected)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-3.5 py-3 sm:px-4 sm:py-4">
            <p className="text-[11px] font-medium text-amber-800/70">Outstanding</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-amber-900 sm:text-xl">
              {formatMoney(outstanding)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-3.5 py-3 sm:px-4 sm:py-4">
            <p className="text-[11px] font-medium text-emerald-800/70">Paid jobs</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-emerald-900 sm:text-xl">{paidJobs.length}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 px-3.5 py-3 sm:px-4 sm:py-4">
            <p className="text-[11px] font-medium text-slate-500">Awaiting pay</p>
            <p className="mt-1 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{awaitingPay.length}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
              <Clock3 className="size-3.5" />
              Awaiting payment
            </div>
            {awaitingPay.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
                Nothing waiting on payment
              </p>
            ) : (
              <ul className="space-y-1.5">
                {awaitingPay.slice(0, 6).map((j) => (
                  <li key={j.id}>
                    <button
                      type="button"
                      onClick={() => onOpenStatus(j.id)}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition hover:border-amber-300 hover:bg-amber-50/50"
                    >
                      <span className="grid size-8 flex-none place-items-center rounded-lg bg-amber-100 text-amber-800">
                        <Banknote className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{customerLabel(j)}</span>
                        <span className="block truncate text-[11px] text-slate-500">{carLabel(j)}</span>
                      </span>
                      <span className="text-right text-xs font-bold text-amber-900">
                        {typeof j.invoiceAmount === "number" ? formatMoney(j.invoiceAmount, j.invoiceCurrency) : "—"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="size-3.5" />
              Recently paid
            </div>
            {paidJobs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
                No paid jobs yet
              </p>
            ) : (
              <ul className="space-y-1.5">
                {paidJobs.slice(0, 6).map((j) => (
                  <li key={j.id}>
                    <button
                      type="button"
                      onClick={() => onOpenStatus(j.id)}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
                    >
                      <span className="grid size-8 flex-none place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{customerLabel(j)}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {j.invoiceNumber || carLabel(j)}
                        </span>
                      </span>
                      <span className="text-right text-xs font-bold text-emerald-800">
                        {typeof j.invoiceAmount === "number" ? formatMoney(j.invoiceAmount, j.invoiceCurrency) : "Paid"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Pending cars</h2>
              <p className="text-sm text-slate-500">Received or in progress — open to update status &amp; repairs</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenStatus()}
              className="rounded-full bg-[#010180] px-3 py-1.5 text-xs font-semibold text-white"
            >
              View all
            </button>
          </div>
          {pendingCars.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">
              No pending cars right now
            </p>
          ) : (
            <ul className="space-y-2">
              {pendingCars.slice(0, 10).map((job) => {
                const left = remainingRepairs(job)
                return (
                  <li key={job.id}>
                    <button
                      type="button"
                      onClick={() => onOpenStatus(job.id)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 px-3 py-3 text-left transition hover:border-[#010180]/40 hover:bg-slate-50"
                    >
                      <span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-[#010180]">
                        <Car className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{customerLabel(job)}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {carLabel(job)}
                          {job.issue ? ` · ${job.issue}` : ""}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-xs font-semibold capitalize text-slate-600">
                          {(job.workshopStage ?? "received").replace("_", " ")}
                        </span>
                        <span className="block text-[11px] text-amber-700">
                          {left > 0 ? `${left} repair${left === 1 ? "" : "s"} left` : "No checklist"}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onAddCustomer}
              className="inline-flex items-center gap-2 rounded-full bg-[#010180] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="size-3.5" />
              Add customer
            </button>
            <button
              type="button"
              onClick={onOpenCrm}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Website CRM
            </button>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Contact queries</h2>
              <p className="text-sm text-slate-500">Chat &amp; contact leads from the website</p>
            </div>
            <button
              type="button"
              onClick={onOpenContact}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold"
            >
              View all
            </button>
          </div>
          {siteQueries.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">
              No open site queries
            </p>
          ) : (
            <ul className="space-y-2">
              {siteQueries.map((q) => (
                <li key={q.id} className="rounded-2xl border border-slate-200 px-3 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{customerLabel(q)}</p>
                      <p className="truncate text-xs text-slate-500">
                        {q.customer.phone || q.customer.email || "No contact yet"}
                        {q.issue ? ` · ${q.issue}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-violet-700">
                      {q.status}
                    </span>
                  </div>
                  {q.status !== "chatting" && (
                    <button
                      type="button"
                      onClick={() => onOpenStatus(q.id)}
                      className="mt-2 text-xs font-semibold text-[#010180] hover:underline"
                    >
                      Open job →
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function JobDetailModal({
  lead,
  onClose,
  api,
  onChanged,
  setError,
  onDownloadInvoice,
}: {
  lead: Lead
  onClose: () => void
  api: (url: string, init?: RequestInit) => Promise<unknown>
  onChanged: () => void
  setError: (s: string) => void
  onDownloadInvoice: () => void
}) {
  const [stage, setStage] = useState<WorkshopStage>(lead.workshopStage ?? "received")
  const [progress, setProgress] = useState(stageProgress(lead.workshopStage ?? "received", lead.progressPercent))
  const [notes, setNotes] = useState(lead.staffNotes ?? "")
  const [issue, setIssue] = useState(lead.issue ?? "")
  const [fixNotes, setFixNotes] = useState(lead.fixNotes ?? "")
  const [repairs, setRepairs] = useState<RepairItem[]>(lead.repairs ?? [])
  const [newRepair, setNewRepair] = useState("")
  const [name, setName] = useState(lead.customer.name ?? "")
  const [phone, setPhone] = useState(lead.customer.phone ?? "")
  const [make, setMake] = useState(lead.vehicle.make ?? "")
  const [model, setModel] = useState(lead.vehicle.model ?? "")
  const [year, setYear] = useState(lead.vehicle.year ?? "")
  const [plate, setPlate] = useState(lead.vehicle.plate ?? "")
  const [amount, setAmount] = useState(lead.invoiceAmount != null ? String(lead.invoiceAmount) : "")
  const [invoiceDesc, setInvoiceDesc] = useState(lead.invoiceDescription ?? "")
  const [dueDate, setDueDate] = useState(lead.dueDate ?? "")
  const [paymentMethod, setPaymentMethod] = useState(lead.paymentMethod ?? "")
  const [amountPaid, setAmountPaid] = useState(lead.amountPaid != null ? String(lead.amountPaid) : "")
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    const s = lead.workshopStage ?? "received"
    setStage(s)
    setProgress(stageProgress(s, lead.progressPercent))
    setNotes(lead.staffNotes ?? "")
    setIssue(lead.issue ?? "")
    setFixNotes(lead.fixNotes ?? "")
    setRepairs(lead.repairs ?? [])
    setName(lead.customer.name ?? "")
    setPhone(lead.customer.phone ?? "")
    setMake(lead.vehicle.make ?? "")
    setModel(lead.vehicle.model ?? "")
    setYear(lead.vehicle.year ?? "")
    setPlate(lead.vehicle.plate ?? "")
    setAmount(lead.invoiceAmount != null ? String(lead.invoiceAmount) : "")
    setInvoiceDesc(lead.invoiceDescription ?? "")
    setDueDate(lead.dueDate ?? "")
    setPaymentMethod(lead.paymentMethod ?? "")
    setAmountPaid(lead.amountPaid != null ? String(lead.amountPaid) : "")
    setSavedOk(false)
  }, [lead])

  const parseAmount = () => {
    const raw = amount.trim().replace(/,/g, "")
    if (!raw) return undefined
    const n = Number(raw)
    return Number.isFinite(n) ? n : NaN
  }

  const save = async (nextRepairs = repairs) => {
    setSaving(true)
    setSavedOk(false)
    setError("")
    try {
      const parsedAmount = parseAmount()
      if (parsedAmount !== undefined && Number.isNaN(parsedAmount)) {
        throw new Error("Enter a valid invoice amount")
      }
      if (stage === "paid" && (parsedAmount === undefined || Number.isNaN(parsedAmount))) {
        throw new Error("Enter the invoice amount before marking Paid")
      }
      const paidRaw = amountPaid.trim().replace(/,/g, "")
      const parsedPaid = paidRaw ? Number(paidRaw) : undefined
      if (parsedPaid !== undefined && Number.isNaN(parsedPaid)) {
        throw new Error("Enter a valid amount paid")
      }
      const doneCount = nextRepairs.filter((r) => r.done).length
      const autoProgress =
        nextRepairs.length > 0 ? Math.round((doneCount / nextRepairs.length) * 100) : progress
      const payload: Record<string, unknown> = {
        workshopStage: stage,
        progressPercent: nextRepairs.length > 0 ? Math.max(progress, autoProgress) : progress,
        staffNotes: notes,
        issue,
        fixNotes,
        repairs: nextRepairs,
        customer: { name, phone },
        vehicle: { make, model, year, plate },
        invoiceDescription: invoiceDesc,
        paymentConfirmed: stage === "paid",
        dueDate,
        paymentMethod,
      }
      if (parsedAmount !== undefined) payload.invoiceAmount = parsedAmount
      if (parsedPaid !== undefined) payload.amountPaid = parsedPaid
      await api(`/api/admin/leads/${lead.id}/job`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
      setSavedOk(true)
      window.setTimeout(() => setSavedOk(false), 2500)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  const toggleRepair = (id: string) => {
    const next = repairs.map((r) => (r.id === id ? { ...r, done: !r.done } : r))
    setRepairs(next)
    void save(next)
  }

  const addRepair = () => {
    const text = newRepair.trim()
    if (!text) return
    const next = [...repairs, { id: newRepairId(), text, done: false }]
    setRepairs(next)
    setNewRepair("")
    void save(next)
  }

  const removeRepair = (id: string) => {
    const next = repairs.filter((r) => r.id !== id)
    setRepairs(next)
    void save(next)
  }

  const uploadPhoto = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    setError("")
    try {
      const body = new FormData()
      body.append("image", file)
      body.append("caption", `Update · ${STAGE_META.find((s) => s.id === stage)?.label ?? stage}`)
      await api(`/api/admin/leads/${lead.id}/photos`, { method: "POST", body })
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const removePhoto = async (publicId: string) => {
    if (!confirm("Remove this job photo?")) return
    await api(`/api/admin/leads/${lead.id}/photos`, {
      method: "DELETE",
      body: JSON.stringify({ publicId }),
    })
    onChanged()
  }

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[min(94dvh,92vh)] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Car detail</p>
            <h2 className="truncate text-lg font-bold tracking-tight text-[#010180] sm:text-xl">
              {customerLabel(lead)}
            </h2>
            <p className="mt-0.5 truncate text-sm text-slate-600">{carLabel(lead)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          <section>
            <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Customer &amp; vehicle</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Customer name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Phone (status login)</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Plate</span>
                <input value={plate} onChange={(e) => setPlate(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Car brand</span>
                <input value={make} onChange={(e) => setMake(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Model</span>
                <input value={model} onChange={(e) => setModel(e.target.value)} className={inputCls} />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Year</span>
                <input value={year} onChange={(e) => setYear(e.target.value)} className={inputCls} />
              </label>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <AlertTriangle className="size-3.5 text-amber-600" />
                Problem spotted
              </span>
              <textarea
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                rows={3}
                placeholder="What the customer reported…"
                className="w-full rounded-2xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-sm outline-none focus:border-amber-400"
              />
            </label>
            <label className="block">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <Wrench className="size-3.5 text-blue-600" />
                What we&rsquo;re fixing
              </span>
              <textarea
                value={fixNotes}
                onChange={(e) => setFixNotes(e.target.value)}
                rows={3}
                placeholder="Shown on customer status page…"
                className="w-full rounded-2xl border border-blue-200 bg-blue-50/40 px-3 py-2 text-sm outline-none focus:border-blue-400"
              />
            </label>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Repairs left <span className="font-normal normal-case text-slate-400">· check off when done</span>
            </p>
            <ul className="space-y-1.5">
              {repairs.length === 0 && (
                <li className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-400">
                  Add repair tasks below
                </li>
              )}
              {repairs.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggleRepair(r.id)}
                    className={cn(
                      "grid size-7 flex-none place-items-center rounded-lg",
                      r.done ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-400"
                    )}
                    aria-label={r.done ? "Mark incomplete" : "Mark done"}
                  >
                    {r.done ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
                  </button>
                  <span className={cn("min-w-0 flex-1 text-sm", r.done && "text-slate-400 line-through")}>{r.text}</span>
                  <button
                    type="button"
                    onClick={() => removeRepair(r.id)}
                    className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Remove repair"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <input
                value={newRepair}
                onChange={(e) => setNewRepair(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addRepair()
                  }
                }}
                placeholder="Add a repair still left…"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
              />
              <button
                type="button"
                onClick={addRepair}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
              >
                <Plus className="size-3.5" />
                Add
              </button>
            </div>
          </section>

          <section>
            <p className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Workshop stage</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STAGE_META.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStage(s.id)
                    if (s.id === "received") setProgress((p) => Math.max(p, 15))
                    if (s.id === "in_progress") setProgress((p) => Math.max(p, 45))
                    if (s.id === "ready" || s.id === "paid") setProgress(100)
                  }}
                  className={cn(
                    "rounded-2xl border px-2 py-3 text-center text-xs font-semibold transition",
                    stage === s.id
                      ? "border-[#010180] bg-[#010180] text-white"
                      : "border-slate-200 hover:border-slate-300"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="mb-2 flex items-center justify-between text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Repair progress <span className="tabular-nums text-[#010180]">{progress}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full accent-[#010180]"
              />
            </label>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Invoice &amp; payment</p>
              <label className="mb-2 block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Amount (ZAR)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Invoice line</span>
                <input
                  value={invoiceDesc}
                  onChange={(e) => setInvoiceDesc(e.target.value)}
                  placeholder="e.g. Engine service & labour"
                  className={inputCls}
                />
              </label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-500">Due date</span>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-500">Payment method</span>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={inputCls}>
                    <option value="">—</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="eft">EFT</option>
                    <option value="other">Other</option>
                  </select>
                </label>
              </div>
              <label className="mt-2 block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Amount paid (partial)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="0.00"
                  className={inputCls}
                />
              </label>
              {lead.paymentConfirmed && lead.invoiceNumber && (
                <p className="mt-2 text-xs font-semibold text-emerald-700">Paid · {lead.invoiceNumber}</p>
              )}
              {canDownloadInvoice(lead) && (
                <button
                  type="button"
                  onClick={onDownloadInvoice}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#010180] hover:bg-slate-50"
                >
                  <Download className="size-3.5" />
                  Download invoice PDF
                </button>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Photos</p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
                  <Camera className="size-3.5" />
                  {uploading ? "Uploading…" : "Add"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      void uploadPhoto(e.target.files?.[0] ?? null)
                      e.currentTarget.value = ""
                    }}
                  />
                </label>
              </div>
              {(lead.photos?.length ?? 0) === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 px-3 py-8 text-center text-xs text-slate-400">
                  Customer sees these on status
                </p>
              ) : (
                <ul className="grid grid-cols-3 gap-2">
                  {lead.photos!.map((p) => (
                    <li key={p.publicId} className="group relative overflow-hidden rounded-xl bg-slate-100">
                      <img
                        src={mediaUrl(p.thumbUrl || p.url)}
                        alt={p.caption || ""}
                        className="aspect-square w-full object-cover"
                        onError={(e) => {
                          const el = e.currentTarget
                          const fallback = mediaUrl(p.url)
                          if (fallback && el.src !== fallback) el.src = fallback
                        }}
                      />
                      {p.caption && (
                        <p className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-1 text-[10px] text-white">
                          {p.caption}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void removePhoto(p.publicId)}
                        className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100"
                        aria-label="Remove photo"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label className="mt-3 block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">Staff notes (internal)</span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Internal only…"
                  className={inputCls}
                />
              </label>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-3">
          {lead.customer.phone && (
            <a
              href={`tel:${lead.customer.phone}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
            >
              <Phone className="size-3.5" /> Call
            </a>
          )}
          {lead.customer.phone && (
            <a
              href={`https://wa.me/${lead.customer.phone.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <MessageCircle className="size-3.5" /> WhatsApp
            </a>
          )}
          {savedOk && <span className="ml-auto text-xs font-semibold text-emerald-600">Saved</span>}
          <button
            type="button"
            onClick={onClose}
            className={cn(
              "rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-50",
              !savedOk && "ml-auto"
            )}
          >
            Close
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            {saving ? <SavingLoader /> : (<><CheckCircle2 className="size-3.5" />Save updates</>)}
          </button>
        </div>
      </div>
    </div>
  )
}

function WebsiteCrmPanel({
  site,
  rows,
  query,
  onQuery,
  onOpenJob,
  onAdd,
  onDelete,
  api,
  setError,
  setSite,
  gallery,
}: {
  site: SiteContent
  rows: Lead[]
  query: string
  onQuery: (v: string) => void
  onOpenJob: (id: string) => void
  onAdd: () => void
  onDelete: (id: string) => void
  api: (url: string, init?: RequestInit) => Promise<unknown>
  setError: (s: string) => void
  setSite: (s: SiteContent) => void
  gallery: GalleryItem[]
}) {
  const [tab, setTab] = useState<"customers" | "pages" | "details">("pages")

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap rounded-full border border-slate-200 bg-white p-1 shadow-sm">
        {(
          [
            { id: "pages" as const, label: "Page text", icon: Type },
            { id: "details" as const, label: "Contact details", icon: Phone },
            { id: "customers" as const, label: "Customers", icon: Users },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
              tab === id ? "bg-[#010180] text-white" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "pages" && (
        <SiteSectionsEditor site={site} api={api} setError={setError} setSite={setSite} gallery={gallery} />
      )}
      {tab === "details" && <ContactDetailsEditor site={site} api={api} setError={setError} setSite={setSite} />}
      {tab === "customers" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] max-w-md flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                placeholder="Search name, phone, car, problem…"
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-3 pl-10 text-sm outline-none focus:border-[#010180]"
              />
            </div>
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#010180] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-950"
            >
              <Plus className="size-4" />
              Add customer
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Vehicle</th>
                  <th className="hidden px-4 py-3 font-semibold lg:table-cell">Repairs left</th>
                  <th className="px-4 py-3 font-semibold">Stage</th>
                  <th className="px-4 py-3 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center">
                      <p className="text-slate-400">No customers yet</p>
                      <button
                        type="button"
                        onClick={onAdd}
                        className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#010180] px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Plus className="size-3.5" />
                        Add first customer
                      </button>
                    </td>
                  </tr>
                )}
                {rows.map((l) => {
                  const left = remainingRepairs(l)
                  return (
                    <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{customerLabel(l)}</p>
                        <p className="text-xs text-slate-500">{l.customer.phone || "No phone"}</p>
                      </td>
                      <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">{carLabel(l)}</td>
                      <td className="hidden px-4 py-3 text-slate-600 lg:table-cell">
                        {left > 0 ? `${left} left` : l.repairs?.length ? "All done" : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                          {(l.workshopStage ?? "received").replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenJob(l.id)}
                            className="rounded-full bg-[#010180] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-950"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(l.id)}
                            className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Delete customer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function ContactPanel({
  queries,
  onOpenJob,
  api,
  onChanged,
  setError,
}: {
  queries: Lead[]
  onOpenJob: (id: string) => void
  api: (url: string, init?: RequestInit) => Promise<unknown>
  onChanged: () => void
  setError: (s: string) => void
}) {
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-slate-500">
        Bookings and enquiries from the website form and chat assistant. Convert them to a workshop car when ready.
      </p>
      {queries.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-slate-400">
          No open contact queries
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {queries.map((q) => (
            <li key={q.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{customerLabel(q)}</p>
                  <p className="text-sm text-slate-500">
                    {q.customer.phone || "No phone"}
                    {q.customer.email ? ` · ${q.customer.email}` : ""}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">{q.issue || "No problem described yet."}</p>
                  {q.transcript?.length > 0 && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-400">
                      Last chat: {q.transcript[q.transcript.length - 1]?.content}
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold capitalize text-violet-700">
                  {q.status}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {q.customer.phone && (
                  <a
                    href={`https://wa.me/${q.customer.phone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <MessageCircle className="size-3.5" /> WhatsApp
                  </a>
                )}
                {q.status === "chatting" ? (
                  <button
                    type="button"
                    onClick={() => {
                      void api(`/api/admin/leads/${q.id}/job`, {
                        method: "PATCH",
                        body: JSON.stringify({ workshopStage: "received", status: "new" }),
                      })
                        .then(onChanged)
                        .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ClipboardList className="size-3.5" />
                    Convert to car job
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenJob(q.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Open job
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AddCustomerModal({
  api,
  onClose,
  onCreated,
  setError,
}: {
  api: (url: string, init?: RequestInit) => Promise<unknown>
  onClose: () => void
  onCreated: (id: string) => void
  setError: (s: string) => void
}) {
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [make, setMake] = useState("")
  const [model, setModel] = useState("")
  const [year, setYear] = useState("")
  const [plate, setPlate] = useState("")
  const [issue, setIssue] = useState("")
  const [fixNotes, setFixNotes] = useState("")
  const [repairText, setRepairText] = useState("")
  const [saving, setSaving] = useState(false)

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#010180]"

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    try {
      const repairs = repairText
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({ id: newRepairId(), text, done: false }))
      const lead = (await api("/api/admin/leads", {
        method: "POST",
        body: JSON.stringify({
          customer: { name, phone, email },
          vehicle: { make, model, year, plate },
          issue,
          fixNotes,
          repairs,
          workshopStage: "received",
        }),
      })) as Lead
      onCreated(lead.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add customer")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => void submit(e)}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Add customer</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              They&rsquo;ll check car status on the website with this phone number.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Full name *</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Phone *</span>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0XX XXX XXXX"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Car brand</span>
              <input value={make} onChange={(e) => setMake(e.target.value)} placeholder="BMW" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Model</span>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Corolla" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Year</span>
              <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="2018" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Plate</span>
              <input value={plate} onChange={(e) => setPlate(e.target.value)} className={inputCls} />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Problem spotted</span>
            <textarea
              value={issue}
              onChange={(e) => setIssue(e.target.value)}
              rows={3}
              placeholder="What the customer noticed / reported…"
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">What we&rsquo;re fixing (optional)</span>
            <textarea
              value={fixNotes}
              onChange={(e) => setFixNotes(e.target.value)}
              rows={2}
              placeholder="Shown on their status page…"
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              Repairs still left (one per line)
            </span>
            <textarea
              value={repairText}
              onChange={(e) => setRepairText(e.target.value)}
              rows={3}
              placeholder={"Replace brake pads\nBleed brake system\nRoad test"}
              className={inputCls}
            />
          </label>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-w-[9rem] items-center justify-center gap-2 rounded-full bg-[#010180] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            {saving ? <SavingLoader /> : (<><Plus className="size-4" />Add customer</>)}
          </button>
        </div>
      </form>
    </div>
  )
}

const SERVICE_ICON_OPTIONS = [
  "cog",
  "scan",
  "wrench",
  "gearbox",
  "brake",
  "zap",
  "gauge",
  "shield",
  "clipboard",
] as const

const DEFAULT_SERVICE_ITEMS: SiteContent["servicesPage"]["items"] = [
  { icon: "cog", title: "Engine repair & rebuilds", text: "From noises and power loss to complete engine overhauls." },
  { icon: "scan", title: "Diagnostics", text: "Computer scans and proper fault-finding, so we fix the cause, not the symptom." },
  { icon: "wrench", title: "Servicing & maintenance", text: "Regular services that keep your car reliable and avoid costly breakdowns." },
  { icon: "gearbox", title: "Gearbox & transmission", text: "Jerky shifts, slipping or no drive — we sort it out." },
  { icon: "brake", title: "Brakes & suspension", text: "Safe stopping, a smooth ride and correct handling." },
  { icon: "zap", title: "Electrical faults", text: "Warning lights, sensors, starting and charging problems." },
]

const DEFAULT_BRANDS = [
  "BMW",
  "Mercedes-Benz",
  "Audi",
  "Volkswagen",
  "Porsche",
  "Mini",
  "Opel",
  "Smart",
  "Škoda",
  "SEAT",
]

const DEFAULT_WHY_ITEMS: SiteContent["servicesPage"]["whyItems"] = [
  {
    icon: "gauge",
    title: "German-car specialists",
    text: "BMW, Mercedes-Benz, Audi and more: German engines are what we know best.",
  },
  {
    icon: "shield",
    title: "Honest diagnosis",
    text: "Proper fault-finding first, so you only pay for what your car actually needs.",
  },
  {
    icon: "clipboard",
    title: "Track your repair",
    text: "Check your car's status online at any time and see how far along the job is.",
  },
]

const DEFAULT_HOME_CARDS: SiteContent["homeServices"]["cards"] = [
  {
    cat: "Servicing",
    title: "Routine Servicing",
    text: "Minor and major car services, including oil and fluid changes that keep German engines reliable.",
    img: "/gallery/gallery-09.webp",
    tags: ["Oil & Fluids", "Minor & Major"],
    accent: "mint",
  },
  {
    cat: "Specialties",
    title: "German Vehicle Specialties",
    text: "Focused work on BMW and Mercedes-Benz — diagnostics and repairs that need specialist equipment.",
    img: "/gallery/gallery-05.webp",
    tags: ["BMW", "Mercedes-Benz"],
    accent: "peach",
  },
  {
    cat: "Repairs",
    title: "Mechanical & Safety Repairs",
    text: "Brake work, suspension repairs and engine overhauls done properly the first time.",
    img: "/gallery/gallery-34.webp",
    tags: ["Brakes", "Engine"],
    accent: "sky",
  },
]

const HOME_CARD_ACCENTS = ["mint", "peach", "sky"] as const

const DEFAULT_TESTIMONIALS: SiteContent["testimonials"]["items"] = [
  { name: "Thabo M.", text: "Honest diagnosis — my BMW felt new again.", stars: 5 },
  { name: "Sarah K.", text: "Clear updates and ready when they said.", stars: 5 },
  { name: "Johan P.", text: "Proper German-car specialists. Trusted.", stars: 5 },
  { name: "Lerato N.", text: "Fair price, neat work, no runaround.", stars: 5 },
  { name: "David R.", text: "Booked my Mercedes in online, dropped it off next morning, and they kept me updated the whole way.", stars: 5 },
  { name: "Amelia S.", text: "They found the real fault fast. No guessing, no upselling — just solid workshop work.", stars: 5 },
  { name: "Pieter V.", text: "My Audi was rough on cold starts. Sorted in two days and runs smooth now.", stars: 5 },
  { name: "Naledi T.", text: "Friendly team, clean workshop, and they explained every repair before doing it.", stars: 5 },
]

const DEFAULT_FAQ_ITEMS: SiteContent["faq"]["items"] = [
  {
    question: "How do I book a service?",
    answer:
      "Use Book now on the website, send us a WhatsApp, or call the workshop. Share your car brand, model and what it needs — we will confirm a drop-off slot.",
  },
  {
    question: "Which cars do you work on?",
    answer:
      "We specialise in German engines: BMW, Mercedes-Benz, Audi, Volkswagen, Porsche and Mini. Ask us if you drive something else — we will let you know honestly.",
  },
  {
    question: "How long does a service take?",
    answer:
      "A routine service is often same-day or next-day, depending on the queue. Diagnostics and bigger repairs can take longer — we keep you updated as we go.",
  },
  {
    question: "Can I track my car while it is in the workshop?",
    answer:
      "Yes. Use Check Car Status with the phone number you booked with to see progress, notes and when it is ready for collection.",
  },
  {
    question: "Do you diagnose warning lights and strange noises?",
    answer:
      "Yes. We run proper diagnostics first so we fix the cause, not just the symptom, then explain the options before any major work.",
  },
  {
    question: "What should I bring when I drop the car off?",
    answer:
      "Your keys, a contact number we can reach you on, and a short note of the problem or service you need. Service history helps if you have it. After you book in, you can also track your car here under Check Car Status with the same phone number.",
  },
]

function normalizeSiteDraft(site: SiteContent): SiteContent {
  const sp = site.servicesPage ?? ({} as SiteContent["servicesPage"])
  const hs = site.homeServices ?? ({} as SiteContent["homeServices"])
  const tm = site.testimonials ?? ({} as SiteContent["testimonials"])
  const fq = site.faq ?? ({} as SiteContent["faq"])
  return {
    ...site,
    homeServices: {
      eyebrow: hs.eyebrow ?? "What we do",
      title: hs.title ?? "Services Offered",
      cards: Array.isArray(hs.cards) && hs.cards.length ? hs.cards : DEFAULT_HOME_CARDS,
    },
    testimonials: {
      eyebrow: tm.eyebrow ?? "Testimonials",
      title: tm.title ?? "What customers say",
      items: Array.isArray(tm.items) ? tm.items : DEFAULT_TESTIMONIALS,
    },
    faq: {
      eyebrow: fq.eyebrow ?? "FAQ",
      title: fq.title ?? "Common questions",
      lead: fq.lead ?? "Quick answers about booking, servicing and looking after your car.",
      items: Array.isArray(fq.items) ? fq.items : DEFAULT_FAQ_ITEMS,
    },
    servicesPage: {
      eyebrow: sp.eyebrow ?? "What we do",
      title: sp.title ?? "Services we offer",
      lead: sp.lead ?? "",
      primaryCta: sp.primaryCta ?? "Book a service",
      secondaryCta: sp.secondaryCta ?? "Check car status",
      items: Array.isArray(sp.items) && sp.items.length ? sp.items : DEFAULT_SERVICE_ITEMS,
      brandsEyebrow: sp.brandsEyebrow ?? "Brands we look after",
      brands: Array.isArray(sp.brands) && sp.brands.length ? sp.brands : DEFAULT_BRANDS,
      whyEyebrow: sp.whyEyebrow ?? "Why Colmad Auto",
      whyTitle: sp.whyTitle ?? "Done right, kept simple",
      whyItems: Array.isArray(sp.whyItems) && sp.whyItems.length ? sp.whyItems : DEFAULT_WHY_ITEMS,
      ctaTitle: sp.ctaTitle ?? "Not sure what your car needs?",
      ctaLead: sp.ctaLead ?? "Tell us what you are experiencing and we will point you in the right direction.",
      ctaPrimary: sp.ctaPrimary ?? "Chat With Us",
      ctaSecondary: sp.ctaSecondary ?? "Contact details",
    },
  }
}

function SavingLoader({ label = "Saving" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-live="polite" aria-busy="true">
      <span className="relative grid size-5 place-items-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full border-2 border-white/25" />
        <Loader2 className="size-5 animate-spin text-white" strokeWidth={2.5} />
      </span>
      <span>{label}</span>
    </span>
  )
}

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  multiline?: boolean
}) {
  const cls =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</span>
      {multiline ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className={cls} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} className={cls} />
      )}
    </label>
  )
}

function SectionCard({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-bold text-[#010180]">{title}</h2>
      <p className="mt-1 mb-4 text-sm text-slate-500">{hint}</p>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function SiteSectionsEditor({
  site,
  api,
  setError,
  setSite,
  gallery,
}: {
  site: SiteContent
  api: (url: string, init?: RequestInit) => Promise<unknown>
  setError: (s: string) => void
  setSite: (s: SiteContent) => void
  gallery: GalleryItem[]
}) {
  const [draft, setDraft] = useState(() => normalizeSiteDraft(site))
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)
  const [cardEditor, setCardEditor] = useState<null | { index: number | "new"; card: SiteContent["homeServices"]["cards"][number] }>(
    null
  )
  const [testimonialEditor, setTestimonialEditor] = useState<null | {
    index: number | "new"
    item: SiteContent["testimonials"]["items"][number]
  }>(null)
  const [faqEditor, setFaqEditor] = useState<null | {
    index: number | "new"
    item: SiteContent["faq"]["items"][number]
  }>(null)
  const [page, setPage] = useState<"home" | "services" | "contact" | "status">("home")

  useEffect(() => setDraft(normalizeSiteDraft(site)), [site])

  const blankCard = (): SiteContent["homeServices"]["cards"][number] => ({
    cat: "Servicing",
    title: "",
    text: "",
    img: "",
    tags: [],
    accent: "mint",
  })

  const blankTestimonial = (): SiteContent["testimonials"]["items"][number] => ({
    name: "",
    text: "",
    stars: 5,
  })

  const blankFaq = (): SiteContent["faq"]["items"][number] => ({
    question: "",
    answer: "",
  })

  const openNewCard = () => setCardEditor({ index: "new", card: blankCard() })
  const openEditCard = (i: number) => setCardEditor({ index: i, card: { ...draft.homeServices.cards[i] } })
  const openNewTestimonial = () => setTestimonialEditor({ index: "new", item: blankTestimonial() })
  const openEditTestimonial = (i: number) =>
    setTestimonialEditor({ index: i, item: { ...draft.testimonials.items[i] } })
  const openNewFaq = () => setFaqEditor({ index: "new", item: blankFaq() })
  const openEditFaq = (i: number) => setFaqEditor({ index: i, item: { ...draft.faq.items[i] } })

  const saveCardFromModal = (card: SiteContent["homeServices"]["cards"][number]) => {
    setDraft((d) => {
      const cards = [...d.homeServices.cards]
      if (cardEditor?.index === "new") cards.push(card)
      else if (typeof cardEditor?.index === "number") cards[cardEditor.index] = card
      return { ...d, homeServices: { ...d.homeServices, cards } }
    })
    setCardEditor(null)
  }

  const saveTestimonialFromModal = (item: SiteContent["testimonials"]["items"][number]) => {
    setDraft((d) => {
      const items = [...d.testimonials.items]
      const next = {
        name: item.name.trim(),
        text: item.text.trim(),
        stars: Math.min(5, Math.max(1, Number(item.stars) || 5)),
      }
      if (testimonialEditor?.index === "new") items.push(next)
      else if (typeof testimonialEditor?.index === "number") items[testimonialEditor.index] = next
      return { ...d, testimonials: { ...d.testimonials, items } }
    })
    setTestimonialEditor(null)
  }

  const saveFaqFromModal = (item: SiteContent["faq"]["items"][number]) => {
    setDraft((d) => {
      const items = [...d.faq.items]
      const next = { question: item.question.trim(), answer: item.answer.trim() }
      if (faqEditor?.index === "new") items.push(next)
      else if (typeof faqEditor?.index === "number") items[faqEditor.index] = next
      return { ...d, faq: { ...d.faq, items } }
    })
    setFaqEditor(null)
  }

  const save = async () => {
    setSaving(true)
    setError("")
    setSavedOk(false)
    try {
      const saved = (await api("/api/admin/site", {
        method: "PATCH",
        body: JSON.stringify(draft),
      })) as SiteContent
      setSite(saved)
      setDraft(normalizeSiteDraft(saved))
      setSavedOk(true)
      window.setTimeout(() => setSavedOk(false), 2500)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1">
          {(
            [
              { id: "home" as const, label: "Home" },
              { id: "services" as const, label: "Services" },
              { id: "contact" as const, label: "Contact page" },
              { id: "status" as const, label: "Car status" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPage(p.id)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-sm font-semibold transition",
                page === p.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {savedOk && <span className="text-sm font-semibold text-emerald-600">Saved — refresh the website</span>}
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="inline-flex min-w-[9.5rem] items-center justify-center gap-2 rounded-full bg-[#010180] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            {saving ? <SavingLoader /> : (<><CheckCircle2 className="size-4" />Save page text</>)}
          </button>
        </div>
      </div>

      {page === "home" && (
        <div className="space-y-4">
          <SectionCard title="Home hero" hint="First screen on the homepage.">
            <Field label="Eyebrow" value={draft.hero.eyebrow} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, eyebrow: v } })} />
            <Field label="Primary CTA" value={draft.hero.primaryCta} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, primaryCta: v } })} />
            <Field label="Headline line 1" value={draft.hero.line1} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, line1: v } })} />
            <Field label="Headline line 2" value={draft.hero.line2} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, line2: v } })} />
            <Field label="Headline line 3" value={draft.hero.line3} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, line3: v } })} />
            <Field label="Secondary CTA" value={draft.hero.secondaryCta} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, secondaryCta: v } })} />
            <div className="sm:col-span-2">
              <Field label="Lead text" multiline value={draft.hero.lead} onChange={(v) => setDraft({ ...draft, hero: { ...draft.hero, lead: v } })} />
            </div>
          </SectionCard>
          <SectionCard title="Services heading" hint="Title above service cards on home.">
            <Field label="Eyebrow" value={draft.homeServices.eyebrow} onChange={(v) => setDraft({ ...draft, homeServices: { ...draft.homeServices, eyebrow: v } })} />
            <Field label="Title" value={draft.homeServices.title} onChange={(v) => setDraft({ ...draft, homeServices: { ...draft.homeServices, title: v } })} />
          </SectionCard>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">Home service cards</h2>
                <p className="mt-1 text-sm text-slate-500">Add or edit cards in a popup — then click Save page text.</p>
              </div>
              <button
                type="button"
                onClick={openNewCard}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-950"
              >
                <Plus className="size-4" />
                Add card
              </button>
            </div>
            {draft.homeServices.cards.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">
                No service cards yet
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {draft.homeServices.cards.map((card, i) => (
                  <li key={`${card.title}-${i}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
                    {card.img ? (
                      <img src={mediaUrl(card.img)} alt="" className="aspect-[16/10] w-full object-cover" />
                    ) : (
                      <div className="grid aspect-[16/10] place-items-center bg-slate-100 text-xs font-semibold text-slate-400">
                        No image
                      </div>
                    )}
                    <div className="space-y-2 p-3">
                      <p className="text-[10px] font-semibold tracking-wide text-blue-600 uppercase">{card.cat || "Card"}</p>
                      <p className="font-bold text-slate-900">{card.title || "Untitled"}</p>
                      <p className="line-clamp-2 text-xs text-slate-500">{card.text || "No description"}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditCard(i)}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                        >
                          <Pencil className="size-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              homeServices: {
                                ...d.homeServices,
                                cards: d.homeServices.cards.filter((_, idx) => idx !== i),
                              },
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="size-3" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <SectionCard title="About" hint="Team section on home.">
            <Field label="Eyebrow" value={draft.about.eyebrow} onChange={(v) => setDraft({ ...draft, about: { ...draft.about, eyebrow: v } })} />
            <Field label="Title" value={draft.about.title} onChange={(v) => setDraft({ ...draft, about: { ...draft.about, title: v } })} />
            <div className="sm:col-span-2">
              <Field label="Paragraph 1" multiline value={draft.about.p1} onChange={(v) => setDraft({ ...draft, about: { ...draft.about, p1: v } })} />
            </div>
            <div className="sm:col-span-2">
              <Field label="Paragraph 2" multiline value={draft.about.p2} onChange={(v) => setDraft({ ...draft, about: { ...draft.about, p2: v } })} />
            </div>
          </SectionCard>

          <SectionCard title="Testimonials heading" hint="Section below About on the home page.">
            <Field
              label="Eyebrow"
              value={draft.testimonials.eyebrow}
              onChange={(v) => setDraft({ ...draft, testimonials: { ...draft.testimonials, eyebrow: v } })}
            />
            <Field
              label="Title"
              value={draft.testimonials.title}
              onChange={(v) => setDraft({ ...draft, testimonials: { ...draft.testimonials, title: v } })}
            />
          </SectionCard>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">Testimonials</h2>
                <p className="mt-1 text-sm text-slate-500">Add, edit or remove customer quotes — then Save page text.</p>
              </div>
              <button
                type="button"
                onClick={openNewTestimonial}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-950"
              >
                <Plus className="size-4" />
                Add testimonial
              </button>
            </div>
            {draft.testimonials.items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">
                No testimonials yet
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {draft.testimonials.items.map((item, i) => (
                  <li key={`${item.name}-${i}`} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                    <p className="text-xs font-semibold tracking-wide text-blue-600 uppercase">
                      {Math.min(5, Math.max(1, Number(item.stars) || 5))} stars
                    </p>
                    <p className="mt-1 font-bold text-slate-900">{item.name || "Untitled"}</p>
                    <p className="mt-1 line-clamp-3 text-sm text-slate-600">{item.text || "No quote"}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditTestimonial(i)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                      >
                        <Pencil className="size-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            testimonials: {
                              ...d.testimonials,
                              items: d.testimonials.items.filter((_, idx) => idx !== i),
                            },
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="size-3" />
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <SectionCard title="Book CTA band" hint="Bottom booking section on home.">
            <Field label="Eyebrow" value={draft.cta.eyebrow} onChange={(v) => setDraft({ ...draft, cta: { ...draft.cta, eyebrow: v } })} />
            <Field label="Title (before strong)" value={draft.cta.titleBefore} onChange={(v) => setDraft({ ...draft, cta: { ...draft.cta, titleBefore: v } })} />
            <Field label="Title strong words" value={draft.cta.titleStrong} onChange={(v) => setDraft({ ...draft, cta: { ...draft.cta, titleStrong: v } })} />
            <div className="sm:col-span-2">
              <Field label="Lead" multiline value={draft.cta.lead} onChange={(v) => setDraft({ ...draft, cta: { ...draft.cta, lead: v } })} />
            </div>
          </SectionCard>

          <SectionCard title="FAQ heading" hint="Questions section below the booking card.">
            <Field
              label="Eyebrow"
              value={draft.faq.eyebrow}
              onChange={(v) => setDraft({ ...draft, faq: { ...draft.faq, eyebrow: v } })}
            />
            <Field
              label="Title"
              value={draft.faq.title}
              onChange={(v) => setDraft({ ...draft, faq: { ...draft.faq, title: v } })}
            />
            <div className="sm:col-span-2">
              <Field
                label="Lead"
                multiline
                value={draft.faq.lead}
                onChange={(v) => setDraft({ ...draft, faq: { ...draft.faq, lead: v } })}
              />
            </div>
          </SectionCard>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">FAQ items</h2>
                <p className="mt-1 text-sm text-slate-500">Add, edit or remove questions — then Save page text.</p>
              </div>
              <button
                type="button"
                onClick={openNewFaq}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-950"
              >
                <Plus className="size-4" />
                Add question
              </button>
            </div>
            {draft.faq.items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-400">
                No FAQ items yet
              </p>
            ) : (
              <ul className="grid gap-3">
                {draft.faq.items.map((item, i) => (
                  <li key={`${item.question}-${i}`} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                    <p className="font-bold text-slate-900">{item.question || "Untitled question"}</p>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.answer || "No answer"}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditFaq(i)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
                      >
                        <Pencil className="size-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            faq: {
                              ...d.faq,
                              items: d.faq.items.filter((_, idx) => idx !== i),
                            },
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="size-3" />
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {page === "services" && (
        <div className="space-y-4">
          <SectionCard title="Services page hero" hint="Top of /services.">
            <Field
              label="Eyebrow"
              value={draft.servicesPage.eyebrow}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, eyebrow: v } })}
            />
            <Field
              label="Title"
              value={draft.servicesPage.title}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, title: v } })}
            />
            <div className="sm:col-span-2">
              <Field
                label="Lead"
                multiline
                value={draft.servicesPage.lead}
                onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, lead: v } })}
              />
            </div>
            <Field
              label="Primary CTA"
              value={draft.servicesPage.primaryCta}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, primaryCta: v } })}
            />
            <Field
              label="Secondary CTA"
              value={draft.servicesPage.secondaryCta}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, secondaryCta: v } })}
            />
          </SectionCard>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">Service cards</h2>
                <p className="mt-1 text-sm text-slate-500">Add, edit or remove services shown in the grid.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    servicesPage: {
                      ...draft.servicesPage,
                      items: [...(draft.servicesPage.items ?? []), { icon: "wrench", title: "New service", text: "" }],
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50"
              >
                <Plus className="size-4" />
                Add service
              </button>
            </div>
            <div className="space-y-3">
              {(draft.servicesPage.items ?? []).map((item, i) => (
                <div key={i} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-[7rem_1fr_1fr_auto]">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Icon</span>
                    <select
                      value={item.icon}
                      onChange={(e) => {
                        const items = [...draft.servicesPage.items]
                        items[i] = { ...items[i], icon: e.target.value }
                        setDraft({ ...draft, servicesPage: { ...draft.servicesPage, items } })
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
                    >
                      {SERVICE_ICON_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Title"
                    value={item.title}
                    onChange={(v) => {
                      const items = [...draft.servicesPage.items]
                      items[i] = { ...items[i], title: v }
                      setDraft({ ...draft, servicesPage: { ...draft.servicesPage, items } })
                    }}
                  />
                  <Field
                    label="Description"
                    value={item.text}
                    onChange={(v) => {
                      const items = [...draft.servicesPage.items]
                      items[i] = { ...items[i], text: v }
                      setDraft({ ...draft, servicesPage: { ...draft.servicesPage, items } })
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Remove service"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        servicesPage: {
                          ...draft.servicesPage,
                          items: draft.servicesPage.items.filter((_, idx) => idx !== i),
                        },
                      })
                    }
                    className="self-end rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">Brands</h2>
                <p className="mt-1 text-sm text-slate-500">Makes listed under “Brands we look after”.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    servicesPage: {
                      ...draft.servicesPage,
                      brands: [...(draft.servicesPage.brands ?? []), "New brand"],
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50"
              >
                <Plus className="size-4" />
                Add brand
              </button>
            </div>
            <div className="mb-4 max-w-md">
              <Field
                label="Section heading"
                value={draft.servicesPage.brandsEyebrow}
                onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, brandsEyebrow: v } })}
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(draft.servicesPage.brands ?? []).map((brand, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={brand}
                    onChange={(e) => {
                      const brands = [...draft.servicesPage.brands]
                      brands[i] = e.target.value
                      setDraft({ ...draft, servicesPage: { ...draft.servicesPage, brands } })
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
                  />
                  <button
                    type="button"
                    aria-label="Remove brand"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        servicesPage: {
                          ...draft.servicesPage,
                          brands: draft.servicesPage.brands.filter((_, idx) => idx !== i),
                        },
                      })
                    }
                    className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#010180]">Why Colmad Auto</h2>
                <p className="mt-1 text-sm text-slate-500">Reasons / benefits section on the services page.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    servicesPage: {
                      ...draft.servicesPage,
                      whyItems: [
                        ...(draft.servicesPage.whyItems ?? []),
                        { icon: "shield", title: "New reason", text: "" },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50"
              >
                <Plus className="size-4" />
                Add reason
              </button>
            </div>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <Field
                label="Eyebrow"
                value={draft.servicesPage.whyEyebrow}
                onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, whyEyebrow: v } })}
              />
              <Field
                label="Title"
                value={draft.servicesPage.whyTitle}
                onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, whyTitle: v } })}
              />
            </div>
            <div className="space-y-3">
              {(draft.servicesPage.whyItems ?? []).map((item, i) => (
                <div key={i} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-[7rem_1fr_1fr_auto]">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Icon</span>
                    <select
                      value={item.icon}
                      onChange={(e) => {
                        const whyItems = [...draft.servicesPage.whyItems]
                        whyItems[i] = { ...whyItems[i], icon: e.target.value }
                        setDraft({ ...draft, servicesPage: { ...draft.servicesPage, whyItems } })
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
                    >
                      {SERVICE_ICON_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Title"
                    value={item.title}
                    onChange={(v) => {
                      const whyItems = [...draft.servicesPage.whyItems]
                      whyItems[i] = { ...whyItems[i], title: v }
                      setDraft({ ...draft, servicesPage: { ...draft.servicesPage, whyItems } })
                    }}
                  />
                  <Field
                    label="Description"
                    value={item.text}
                    onChange={(v) => {
                      const whyItems = [...draft.servicesPage.whyItems]
                      whyItems[i] = { ...whyItems[i], text: v }
                      setDraft({ ...draft, servicesPage: { ...draft.servicesPage, whyItems } })
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Remove reason"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        servicesPage: {
                          ...draft.servicesPage,
                          whyItems: draft.servicesPage.whyItems.filter((_, idx) => idx !== i),
                        },
                      })
                    }
                    className="self-end rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <SectionCard title="Bottom CTA" hint="Dark band at the bottom of /services.">
            <Field
              label="Title"
              value={draft.servicesPage.ctaTitle}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, ctaTitle: v } })}
            />
            <Field
              label="Primary button"
              value={draft.servicesPage.ctaPrimary}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, ctaPrimary: v } })}
            />
            <div className="sm:col-span-2">
              <Field
                label="Lead"
                multiline
                value={draft.servicesPage.ctaLead}
                onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, ctaLead: v } })}
              />
            </div>
            <Field
              label="Secondary button"
              value={draft.servicesPage.ctaSecondary}
              onChange={(v) => setDraft({ ...draft, servicesPage: { ...draft.servicesPage, ctaSecondary: v } })}
            />
          </SectionCard>
        </div>
      )}

      {page === "contact" && (
        <SectionCard title="Contact page hero" hint="Top of /contact — phone & address are under Contact details.">
          <Field label="Eyebrow" value={draft.contactPage.eyebrow} onChange={(v) => setDraft({ ...draft, contactPage: { ...draft.contactPage, eyebrow: v } })} />
          <Field label="Title" value={draft.contactPage.title} onChange={(v) => setDraft({ ...draft, contactPage: { ...draft.contactPage, title: v } })} />
          <div className="sm:col-span-2">
            <Field label="Lead" multiline value={draft.contactPage.lead} onChange={(v) => setDraft({ ...draft, contactPage: { ...draft.contactPage, lead: v } })} />
          </div>
        </SectionCard>
      )}

      {page === "status" && (
        <SectionCard title="Car status page" hint="Top of Check car status.">
          <Field label="Eyebrow" value={draft.statusPage.eyebrow} onChange={(v) => setDraft({ ...draft, statusPage: { ...draft.statusPage, eyebrow: v } })} />
          <Field label="Title" value={draft.statusPage.title} onChange={(v) => setDraft({ ...draft, statusPage: { ...draft.statusPage, title: v } })} />
          <div className="sm:col-span-2">
            <Field label="Lead" multiline value={draft.statusPage.lead} onChange={(v) => setDraft({ ...draft, statusPage: { ...draft.statusPage, lead: v } })} />
          </div>
        </SectionCard>
      )}

      {cardEditor && (
        <HomeServiceCardModal
          title={cardEditor.index === "new" ? "Add service card" : "Edit service card"}
          card={cardEditor.card}
          gallery={gallery}
          api={api}
          setError={setError}
          onClose={() => setCardEditor(null)}
          onSave={saveCardFromModal}
        />
      )}

      {testimonialEditor && (
        <TestimonialModal
          title={testimonialEditor.index === "new" ? "Add testimonial" : "Edit testimonial"}
          item={testimonialEditor.item}
          onClose={() => setTestimonialEditor(null)}
          onSave={saveTestimonialFromModal}
        />
      )}

      {faqEditor && (
        <FaqModal
          title={faqEditor.index === "new" ? "Add FAQ" : "Edit FAQ"}
          item={faqEditor.item}
          onClose={() => setFaqEditor(null)}
          onSave={saveFaqFromModal}
        />
      )}
    </div>
  )
}

function TestimonialModal({
  title,
  item: initial,
  onClose,
  onSave,
}: {
  title: string
  item: SiteContent["testimonials"]["items"][number]
  onClose: () => void
  onSave: (item: SiteContent["testimonials"]["items"][number]) => void
}) {
  const [item, setItem] = useState(initial)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Home page</p>
            <h3 className="text-lg font-bold text-[#010180]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-3 px-5 py-4">
          <Field label="Customer name" value={item.name} onChange={(v) => setItem({ ...item, name: v })} />
          <Field label="Quote" multiline value={item.text} onChange={(v) => setItem({ ...item, text: v })} />
          <label className="block">
            <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Stars</span>
            <select
              value={Math.min(5, Math.max(1, Number(item.stars) || 5))}
              onChange={(e) => setItem({ ...item, stars: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} star{n === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!item.name.trim() || !item.text.trim()}
            onClick={() => onSave(item)}
            className="rounded-full bg-[#010180] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
          >
            Save testimonial
          </button>
        </div>
      </div>
    </div>
  )
}

function FaqModal({
  title,
  item: initial,
  onClose,
  onSave,
}: {
  title: string
  item: SiteContent["faq"]["items"][number]
  onClose: () => void
  onSave: (item: SiteContent["faq"]["items"][number]) => void
}) {
  const [item, setItem] = useState(initial)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Home page</p>
            <h3 className="text-lg font-bold text-[#010180]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-3 px-5 py-4">
          <Field label="Question" value={item.question} onChange={(v) => setItem({ ...item, question: v })} />
          <Field label="Answer" multiline value={item.answer} onChange={(v) => setItem({ ...item, answer: v })} />
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!item.question.trim() || !item.answer.trim()}
            onClick={() => onSave(item)}
            className="rounded-full bg-[#010180] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
          >
            Save FAQ
          </button>
        </div>
      </div>
    </div>
  )
}

function HomeServiceCardModal({
  title,
  card: initial,
  gallery,
  api,
  setError,
  onClose,
  onSave,
}: {
  title: string
  card: SiteContent["homeServices"]["cards"][number]
  gallery: GalleryItem[]
  api: (url: string, init?: RequestInit) => Promise<unknown>
  setError: (s: string) => void
  onClose: () => void
  onSave: (card: SiteContent["homeServices"]["cards"][number]) => void
}) {
  const [card, setCard] = useState(initial)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !uploading) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, uploading])

  const set = <K extends keyof typeof card>(key: K, value: (typeof card)[K]) => setCard({ ...card, [key]: value })

  const upload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    setError("")
    try {
      const body = new FormData()
      body.append("image", file)
      body.append("alt", card.title || "Service card")
      const uploaded = (await api("/api/admin/site/image", { method: "POST", body })) as { url: string }
      set("img", uploaded.url)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image upload failed")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !uploading) onClose()
      }}
    >
      <div className="flex max-h-[min(92vh,40rem)] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Home page</p>
            <h3 className="text-lg font-bold text-[#010180]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {card.img ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <img src={mediaUrl(card.img)} alt="" className="aspect-[16/9] w-full object-cover" />
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center transition hover:border-[#010180]/hover:bg-slate-100">
              <ImagePlus className="size-8 text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">Upload the image</span>
              <span className="text-xs text-slate-500">Choose a photo for this service card</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  void upload(e.target.files?.[0] ?? null)
                  e.target.value = ""
                }}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50">
              <Upload className="size-3.5" />
              {uploading ? "Uploading…" : card.img ? "Change image" : "Upload image"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  void upload(e.target.files?.[0] ?? null)
                  e.target.value = ""
                }}
              />
            </label>
            {gallery.length > 0 && (
              <select
                value={gallery.some((g) => g.url === card.img) ? card.img : ""}
                onChange={(e) => {
                  if (e.target.value) set("img", e.target.value)
                }}
                className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#010180]"
              >
                <option value="">Pick from gallery…</option>
                {gallery.slice(0, 80).map((g) => (
                  <option key={g.publicId} value={g.url}>
                    {g.alt || g.publicId}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Badge / category" value={card.cat} onChange={(v) => set("cat", v)} />
            <label className="block">
              <span className="mb-1 block text-xs font-semibold tracking-wide text-slate-500 uppercase">Accent</span>
              <select
                value={card.accent}
                onChange={(e) => set("accent", e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#010180]"
              >
                {HOME_CARD_ACCENTS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <Field label="Title" value={card.title} onChange={(v) => set("title", v)} />
            </div>
            <div className="sm:col-span-2">
              <Field label="Description" multiline value={card.text} onChange={(v) => set("text", v)} />
            </div>
            <div className="sm:col-span-2">
              <Field
                label="Tags (comma separated)"
                value={(card.tags ?? []).join(", ")}
                onChange={(v) =>
                  set(
                    "tags",
                    v
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean)
                  )
                }
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading || !card.title.trim() || !card.img}
            onClick={() => onSave({ ...card, title: card.title.trim() })}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#010180] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
          >
            <CheckCircle2 className="size-4" />
            {title.startsWith("Add") ? "Add card" : "Save card"}
          </button>
        </div>
      </div>
    </div>
  )
}

function ContactDetailsEditor({
  site,
  api,
  setError,
  setSite,
}: {
  site: SiteContent
  api: (url: string, init?: RequestInit) => Promise<unknown>
  setError: (s: string) => void
  setSite: (s: SiteContent) => void
}) {
  const [draft, setDraft] = useState(site.contactDetails)
  const [saving, setSaving] = useState(false)

  useEffect(() => setDraft(site.contactDetails), [site])

  const set = (key: keyof typeof draft, value: string) => setDraft({ ...draft, [key]: value })

  const save = async () => {
    setSaving(true)
    setError("")
    try {
      const saved = (await api("/api/admin/site", {
        method: "PATCH",
        body: JSON.stringify({ contactDetails: draft }),
      })) as SiteContent
      setSite(saved)
      setDraft(saved.contactDetails)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Phone, email, address and social links shown on Contact and the home footer. Leave a field blank to hide it.
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="inline-flex min-w-[10.5rem] items-center justify-center gap-2 rounded-full bg-[#010180] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-60"
        >
          {saving ? <SavingLoader /> : (<><CheckCircle2 className="size-4" />Save contact details</>)}
        </button>
      </div>

      <SectionCard title="Workshop details" hint="Shown on the Contact page and home contact section.">
        <Field label="Phone" value={draft.phone} onChange={(v) => set("phone", v)} />
        <Field label="Email" value={draft.email} onChange={(v) => set("email", v)} />
        <div className="sm:col-span-2">
          <Field label="Address" value={draft.address} onChange={(v) => set("address", v)} />
        </div>
        <div className="sm:col-span-2">
          <Field label="Opening hours" value={draft.hours} onChange={(v) => set("hours", v)} />
        </div>
      </SectionCard>

      <SectionCard title="Social & messaging" hint="WhatsApp number is digits only (country code, no +).">
        <Field label="WhatsApp number" value={draft.whatsappNumber} onChange={(v) => set("whatsappNumber", v)} />
        <Field label="Facebook URL" value={draft.facebookUrl} onChange={(v) => set("facebookUrl", v)} />
        <Field label="Instagram URL" value={draft.instagramUrl} onChange={(v) => set("instagramUrl", v)} />
        <Field label="Google Maps URL" value={draft.googleMapsUrl} onChange={(v) => set("googleMapsUrl", v)} />
      </SectionCard>
    </div>
  )
}

function mediaUrl(url: string) {
  if (!url) return ""
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url
  return apiUrl(url)
}

function WebsiteGallery({
  gallery,
  api,
  onChanged,
  setError,
}: {
  gallery: GalleryItem[]
  api: (url: string, init?: RequestInit) => Promise<unknown>
  onChanged: () => void
  setError: (s: string) => void
}) {
  const [alt, setAlt] = useState("")
  const [uploading, setUploading] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const onUpload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    setError("")
    try {
      const body = new FormData()
      body.append("image", file)
      if (alt.trim()) body.append("alt", alt.trim())
      await api("/api/admin/gallery", { method: "POST", body })
      setAlt("")
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed")
    } finally {
      setUploading(false)
    }
  }

  const syncLocal = async () => {
    setSyncing(true)
    setError("")
    try {
      const res = (await api("/api/admin/gallery/sync-local", { method: "POST" })) as {
        inserted?: number
        total?: number
      }
      onChanged()
      if ((res.inserted ?? 0) === 0) {
        setError("")
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed")
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <ImagePlus className="size-5 text-[#010180]" />
          <h2 className="font-bold">Website gallery</h2>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          These images power the public Gallery page. New uploads go to Cloudinary. Local workshop photos from the
          site can be synced into Mongo if the list is empty.
        </p>
        <input
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          placeholder="Alt text"
          className="mb-3 w-full max-w-md rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#010180]"
        />
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#010180] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-950">
            <Upload className="size-4" />
            {uploading ? "Uploading…" : "Upload to Cloudinary"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                void onUpload(e.target.files?.[0] ?? null)
                e.currentTarget.value = ""
              }}
            />
          </label>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncLocal()}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
            {syncing ? "Syncing…" : "Sync local site photos"}
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-500">{gallery.length} image{gallery.length === 1 ? "" : "s"} in CMS</p>
      </div>
      {gallery.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <p className="text-slate-400">No gallery images in Mongo yet.</p>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncLocal()}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#010180] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
            Sync current site photos
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gallery.map((g) => (
            <li key={g.publicId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <img
                src={mediaUrl(g.thumbUrl || g.url)}
                alt={g.alt}
                className="aspect-[4/3] w-full object-cover bg-slate-100"
              />
              <div className="flex items-start justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-slate-700">{g.alt || g.publicId}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {g.publicId.startsWith("local/") ? "Local site photo" : "Cloudinary"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirm("Remove this image from the website gallery?")) return
                    void api("/api/admin/gallery", {
                      method: "DELETE",
                      body: JSON.stringify({ publicId: g.publicId }),
                    }).then(onChanged)
                  }}
                  className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
