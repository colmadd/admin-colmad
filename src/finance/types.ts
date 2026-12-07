export type ExpenseStatus = "pending" | "approved" | "rejected" | "paid"
export type PaymentMethod = "cash" | "card" | "eft" | "debit_order" | "petty_cash" | "other"

export type ExpenseCategory = {
  id: string
  name: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export type ExpenseReceipt = {
  publicId: string
  url: string
  thumbUrl?: string
  fileName: string
  mimeType: string
  uploadedAt: string
}

export type Expense = {
  id: string
  expenseId: string
  title: string
  categoryId: string
  categoryName: string
  amount: number
  currency: string
  expenseDate: string
  submittedBy: string
  paymentMethod: PaymentMethod
  description: string
  vendor: string
  notes: string
  status: ExpenseStatus
  receipt?: ExpenseReceipt | null
  vehicleLeadId?: string
  vehicleLabel?: string
  rejectReason?: string
  approvedBy?: string
  approvedAt?: string
  rejectedBy?: string
  rejectedAt?: string
  paidBy?: string
  paidAt?: string
  createdAt: string
  updatedAt: string
}

export type ExpenseSummary = {
  totalExpenses: number
  expensesThisMonth: number
  pendingApproval: number
  pendingApprovalAmount: number
  approvedExpenses: number
  approvedAmount: number
  rejectedExpenses: number
  rejectedAmount: number
  paidExpenses: number
  paidAmount: number
  pendingReimbursements: number
}

export type ExpenseListResponse = {
  items: Expense[]
  total: number
  page: number
  limit: number
  pages: number
}

export type FinanceOverview = {
  range: { from: string; to: string }
  cards: {
    totalRevenue: number
    totalCollected: number
    outstandingPayments: number
    outstandingInRange: number
    totalExpenses: number
    netCashPosition: number
    netProfitLoss: number
  }
  charts: {
    incomeVsExpenses: { month: string; income: number; expenses: number; profit: number }[]
    profitLoss: { month: string; profit: number }[]
    expensesByCategory: { name: string; value: number }[]
    collectionTrend: { month: string; collected: number }[]
    cashFlow: { month: string; inflow: number; outflow: number; net: number }[]
  }
}

export type StaffRow = {
  employee: string
  count: number
  total: number
  approved: number
  pending: number
  rejected: number
  paid: number
  reimbursementStatus: string
}

export type VehicleExpenseRow = {
  vehicleLeadId: string
  vehicleLabel: string
  count: number
  total: number
  fuel: number
  maintenance: number
  repairs: number
}

export type FinanceAudit = {
  id: string
  action: string
  entityType: string
  entityId: string
  actor: string
  detail: string
  createdAt: string
}

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  eft: "EFT",
  debit_order: "Debit order",
  petty_cash: "Petty cash",
  other: "Other",
}

export const STATUS_STYLES: Record<ExpenseStatus, string> = {
  pending: "bg-amber-50 text-amber-800",
  approved: "bg-sky-50 text-sky-800",
  rejected: "bg-red-50 text-red-700",
  paid: "bg-emerald-50 text-emerald-800",
}
