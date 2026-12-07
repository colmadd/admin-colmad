export type Status = "chatting" | "new" | "contacted" | "closed"
export type WorkshopStage = "received" | "in_progress" | "ready" | "paid"

export type JobPhoto = {
  publicId: string
  url: string
  thumbUrl: string
  caption?: string
  createdAt: string
}

export type RepairItem = {
  id: string
  text: string
  done: boolean
}

export type Lead = {
  id: string
  createdAt: string
  updatedAt: string
  status: Status
  handedOverAt?: string
  incomplete?: boolean
  customer: {
    name?: string
    phone?: string
    email?: string
    preferredContact?: string
    preferredTime?: string
  }
  vehicle: {
    make?: string
    model?: string
    year?: string
    engine?: string
    plate?: string
    vin?: string
    mileage?: string
  }
  issue?: string
  urgency?: string
  /** Shown on the public status page — what the workshop is fixing */
  fixNotes?: string
  repairs?: RepairItem[]
  transcript: { role: "user" | "assistant"; content: string }[]
  progressPercent?: number
  workshopStage?: WorkshopStage
  staffNotes?: string
  photos?: JobPhoto[]
  receivedAt?: string
  collectedAt?: string
  paymentConfirmed?: boolean
  paidAt?: string
  invoiceNumber?: string
  invoiceAmount?: number
  invoiceCurrency?: string
  invoiceDescription?: string
  dueDate?: string
  paymentMethod?: string
  amountPaid?: number
}

export type GalleryItem = {
  publicId: string
  url: string
  thumbUrl: string
  alt: string
  order: number
  createdAt: string
}

export type Section =
  | "dashboard"
  | "payments"
  | "finance"
  | "reports"
  | "crm"
  | "contact"
  | "gallery"

export function newRepairId() {
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function remainingRepairs(lead: Lead) {
  return (lead.repairs ?? []).filter((r) => !r.done).length
}

export type ContactDetails = {
  phone: string
  email: string
  address: string
  hours: string
  whatsappNumber: string
  facebookUrl: string
  instagramUrl: string
  googleMapsUrl: string
}

export type SiteContent = {
  id: "main"
  updatedAt: string
  hero: {
    eyebrow: string
    line1: string
    line2: string
    line3: string
    lead: string
    primaryCta: string
    secondaryCta: string
  }
  homeServices: {
    eyebrow: string
    title: string
    cards: {
      cat: string
      title: string
      text: string
      img: string
      tags: string[]
      accent: string
    }[]
  }
  about: { eyebrow: string; title: string; p1: string; p2: string }
  testimonials: {
    eyebrow: string
    title: string
    items: { name: string; text: string; stars: number }[]
  }
  cta: { eyebrow: string; titleBefore: string; titleStrong: string; lead: string }
  faq: {
    eyebrow: string
    title: string
    lead: string
    items: { question: string; answer: string }[]
  }
  servicesPage: {
    eyebrow: string
    title: string
    lead: string
    primaryCta: string
    secondaryCta: string
    items: { icon: string; title: string; text: string }[]
    brandsEyebrow: string
    brands: string[]
    whyEyebrow: string
    whyTitle: string
    whyItems: { icon: string; title: string; text: string }[]
    ctaTitle: string
    ctaLead: string
    ctaPrimary: string
    ctaSecondary: string
  }
  contactPage: { eyebrow: string; title: string; lead: string }
  statusPage: { eyebrow: string; title: string; lead: string }
  contactDetails: ContactDetails
}

export const STAGE_META: {
  id: WorkshopStage
  label: string
  hint: string
  color: string
}[] = [
  { id: "received", label: "Received", hint: "Car / job logged in", color: "bg-sky-500" },
  { id: "in_progress", label: "In progress", hint: "Workshop working on it", color: "bg-amber-500" },
  { id: "ready", label: "Ready", hint: "Ready for collection", color: "bg-emerald-500" },
  { id: "paid", label: "Paid", hint: "Payment confirmed · invoice ready", color: "bg-violet-500" },
]

export function carLabel(lead: Lead) {
  const v = lead.vehicle
  return [v.year, v.make, v.model].filter(Boolean).join(" ") || "Vehicle not given"
}

export function customerLabel(lead: Lead) {
  return lead.customer.name?.trim() || "Unknown customer"
}

export function stageProgress(stage: WorkshopStage, pct?: number) {
  if (stage === "paid" || stage === "ready") return 100
  if (typeof pct === "number" && pct > 0) return Math.min(100, pct)
  if (stage === "in_progress") return 45
  return 15
}
