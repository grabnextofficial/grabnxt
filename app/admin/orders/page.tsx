"use client"
export const runtime = 'edge'

import { useState, useEffect } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Package, User, CreditCard, CalendarDays, ChevronDown, ChevronUp, ExternalLink,
  Download, Search, Filter, RefreshCw, Loader2, ShoppingBag, Phone, Mail, MapPin,
  MessageCircle, MessageSquare, Check, Eye, Send, AlertTriangle, Settings2
} from "lucide-react"
import Link from "next/link"
import { DigitalProductViewer } from "@/components/digital-product-viewer"
import { AdminWhatsAppTemplatesModal } from "@/components/admin-whatsapp-templates-modal"
import { AdminWhatsAppSendModal } from "@/components/admin-whatsapp-send-modal"
import { toast } from "@/hooks/use-toast"

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, string> = {
    paid: "bg-green-100 text-green-700 border-green-200",
    pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
    completed: "bg-blue-100 text-blue-700 border-blue-200",
    processing: "bg-purple-100 text-purple-700 border-purple-200",
    refunded: "bg-red-100 text-red-700 border-red-200",
    cancelled: "bg-gray-100 text-gray-600 border-gray-200",
  }
  const cls = variants[status] || "bg-gray-100 text-gray-600 border-gray-200"
  return (
    <span className={`inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full border ${cls}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

function formatDateTime(ts: number | string) {
  if (!ts) return "—"
  const d = new Date(Number(ts))
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true
  })
}

function WhatsAppStatusBadge({
  status,
  sentAt,
  error,
}: {
  status?: string | null
  sentAt?: number | null
  error?: string | null
}) {
  const s = (status || "pending").toLowerCase()
  const styles: Record<string, string> = {
    sent: "bg-emerald-100 text-emerald-700 border-emerald-200",
    failed: "bg-red-100 text-red-700 border-red-200",
    processing: "bg-blue-100 text-blue-700 border-blue-200",
    skipped: "bg-slate-100 text-slate-600 border-slate-200",
    pending: "bg-amber-100 text-amber-700 border-amber-200",
  }
  const labels: Record<string, string> = {
    sent: "WA: Sent",
    failed: "WA: Failed",
    processing: "WA: Sending",
    skipped: "WA: Skipped",
    pending: "WA: Pending",
  }
  const tooltipParts: string[] = []
  if (sentAt) tooltipParts.push(`Sent: ${formatDateTime(sentAt)}`)
  if (error) tooltipParts.push(`Note: ${error}`)
  const title = tooltipParts.join(" | ") || labels[s] || `WA: ${s}`

  return (
    <span
      title={title}
      className={`inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full border ${styles[s] || styles.pending}`}
    >
      {labels[s] || `WA: ${s}`}
    </span>
  )
}

function OrderRow({
  order,
  onStatusChange,
  onWhatsAppUpdated,
}: {
  order: any
  onStatusChange: (id: string, status: string) => void
  onWhatsAppUpdated: (
    id: string,
    updates: {
      userPhone?: string
      whatsappStatus?: string
      whatsappSentAt?: number | null
      whatsappError?: string | null
      whatsappReminderSentAt?: number | null
    }
  ) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [loadingWhatsApp, setLoadingWhatsApp] = useState(false)
  const [resendingOpenWA, setResendingOpenWA] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [sendModalData, setSendModalData] = useState<{
    isOpen: boolean
    phone: string
    message: string
    type: "pending" | "paid"
    discountPercent?: number
  } | null>(null)

  let items: any[] = []
  try { items = Array.isArray(order.items) ? order.items : JSON.parse(order.items) } catch { }

  const handleStatusChange = async (newStatus: string) => {
    setUpdatingStatus(true)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        onStatusChange(order.id, newStatus)
        if (newStatus === "paid" || newStatus === "completed") {
          if (data.emailSent) {
            toast({
              title: "🎉 Order Marked as Paid!",
              description: `Confirmation email with download links has been triggered to ${order.userEmail || "customer"}.`,
            })
          } else if (data.emailError) {
            toast({
              title: "Status Updated (Email Notice)",
              description: `Order is marked as paid, but email delivery reported: ${data.emailError}`,
              variant: "destructive",
            })
          } else {
            toast({
              title: "Order Marked as Paid",
              description: "Status successfully updated.",
            })
          }
        } else {
          toast({
            title: "Status Updated",
            description: `Order ${order.id} status changed to ${newStatus}.`,
          })
        }
      } else {
        toast({
          title: "Update Failed",
          description: data.error || "Failed to update order status.",
          variant: "destructive",
        })
      }
    } catch (e: any) {
      console.error("Failed to update status", e)
      toast({
        title: "Error",
        description: e.message || "Failed to update status",
        variant: "destructive",
      })
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleSendEmail = async () => {
    if (!order.id) return
    setSendingEmail(true)
    try {
      const res = await fetch(`/api/orders/${order.id}/send-email`, {
        method: "POST",
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        toast({
          title: "📧 Email Sent Successfully!",
          description: data.message || `Confirmation email sent to ${order.userEmail || "customer"}.`,
        })
      } else {
        toast({
          title: "Email Sending Failed",
          description: data.error || "Could not send email to customer.",
          variant: "destructive",
        })
      }
    } catch (e: any) {
      toast({
        title: "Error",
        description: e.message || "Failed to trigger email.",
        variant: "destructive",
      })
    } finally {
      setSendingEmail(false)
    }
  }

  const handleTriggerWhatsApp = async (type: "pending" | "paid", forcePreview = false) => {
    if (!order.id) return
    setLoadingWhatsApp(true)
    try {
      const res = await fetch(`/api/orders/${order.id}/whatsapp?type=${type}`)
      const data = await res.json()
      if (!res.ok || !data.success) {
        toast({ title: "WhatsApp Preview Failed", description: data.error || "Failed to generate WhatsApp message", variant: "destructive" })
        return
      }

      // If customer phone is missing or forcePreview is true, open modal
      if (forcePreview || !data.phone) {
        setSendModalData({
          isOpen: true,
          phone: data.rawPhone || data.phone || "",
          message: type === "paid" ? (data.openwaMessage || data.message) : data.message,
          type,
          discountPercent: data.discountPercent,
        })
      } else {
        window.open(data.whatsappUrl, "_blank")
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" })
    } finally {
      setLoadingWhatsApp(false)
    }
  }

  const handleOpenWASend = async (type: "paid" | "pending") => {
    if (!order.id) return
    if (!order.userPhone) {
      await handleTriggerWhatsApp(type, true)
      return
    }
    setResendingOpenWA(true)
    try {
      const res = await fetch(`/api/orders/${order.id}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        if (type === "paid") {
          onWhatsAppUpdated(order.id, {
            whatsappStatus: "failed",
            whatsappError: data.error || "Send failed",
          })
        }
        toast({
          title: "OpenWA Send Failed",
          description: data.error || "Could not send message via OpenWA",
          variant: "destructive",
        })
        return
      }

      const sentTs = data.whatsappSentAt || Date.now()
      if (type === "paid") {
        onWhatsAppUpdated(order.id, {
          whatsappStatus: "sent",
          whatsappSentAt: sentTs,
          whatsappError: null,
        })
      } else {
        onWhatsAppUpdated(order.id, {
          whatsappReminderSentAt: sentTs,
        })
      }

      toast({
        title: type === "paid" ? "WhatsApp Sent via OpenWA" : "Recovery WhatsApp Sent via OpenWA",
        description:
          type === "paid"
            ? `Product download links sent to +${data.phone}`
            : `Order recovery link sent to +${data.phone}`,
      })
    } catch (e: any) {
      toast({ title: "OpenWA Error", description: e.message, variant: "destructive" })
    } finally {
      setResendingOpenWA(false)
    }
  }

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden hover:border-orange-300 hover:shadow-sm transition-all">
      {/* Summary Row */}
      <div
        className="flex flex-wrap gap-3 items-center px-4 py-3.5 bg-white cursor-pointer hover:bg-blue-50/50 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        {/* Order ID */}
        <div className="min-w-[140px]">
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Order ID</p>
          <p className="font-mono text-sm font-bold text-gray-800">{order.id}</p>
        </div>

        {/* Customer */}
        <div className="flex-1 min-w-[220px]">
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Customer Details</p>
          <p className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-blue-500 shrink-0" />
            {order.userName || "Customer"}
          </p>
          <div className="flex flex-col gap-0.5 mt-0.5 text-xs">
            {order.userEmail && (
              <span className="flex items-center gap-1 text-gray-600">
                <Mail className="h-3 w-3 text-purple-500 shrink-0" /> {order.userEmail}
              </span>
            )}
            {order.userPhone && (
              <span className="flex items-center gap-1 text-gray-600">
                <Phone className="h-3 w-3 text-emerald-500 shrink-0" /> {order.userPhone}
              </span>
            )}
            <span className="font-mono text-[10px] text-gray-400">UID: {order.userId || "guest"}</span>
          </div>
        </div>

        {/* Date */}
        <div className="min-w-[150px]">
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide flex items-center gap-1"><CalendarDays className="h-3 w-3" />Date & Time</p>
          <p className="text-sm text-gray-700">{formatDateTime(order.createdAt)}</p>
        </div>

        {/* Items count */}
        <div className="min-w-[70px] text-center">
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Items</p>
          <p className="text-sm font-bold text-gray-700">{items.length}</p>
        </div>

        {/* Total */}
        <div className="min-w-[100px] text-right">
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wide">Total</p>
          <p className="text-base font-extrabold text-blue-600">₹{Number(order.totalAmount).toLocaleString("en-IN")}</p>
        </div>

        {/* Status */}
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={order.status} />
          {(order.status === "paid" || order.status === "completed") ? (
            <WhatsAppStatusBadge
              status={order.whatsappStatus}
              sentAt={order.whatsappSentAt}
              error={order.whatsappError}
            />
          ) : order.whatsappReminderSentAt ? (
            <span
              title={`Recovery Sent: ${formatDateTime(order.whatsappReminderSentAt)}`}
              className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full border bg-emerald-100 text-emerald-700 border-emerald-200"
            >
              WA: Reminder Sent
            </span>
          ) : null}
        </div>

        {/* 1-Click WhatsApp Quick Action (Direct OpenWA API) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            const isOrderPaid = order.status === "paid" || order.status === "completed"
            handleOpenWASend(isOrderPaid ? "paid" : "pending")
          }}
          disabled={loadingWhatsApp || resendingOpenWA}
          title={
            order.status === "paid" || order.status === "completed"
              ? "Send / Resend Downloads via OpenWA API"
              : "Send Recovery Follow-up via OpenWA API"
          }
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition-all shadow-2xs hover:scale-102"
        >
          {loadingWhatsApp || resendingOpenWA ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#25D366]" />
          ) : (
            <Send className="h-3.5 w-3.5 text-[#25D366]" />
          )}
          <span className="hidden sm:inline">
            {order.status === "paid" || order.status === "completed"
              ? order.whatsappStatus === "sent"
                ? "Resend WA"
                : "Send WA"
              : order.whatsappReminderSentAt
              ? "Resend Recovery"
              : "Send Recovery"}
          </span>
        </button>

        <button className="text-gray-400 hover:text-blue-500 transition-colors ml-auto">
          {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="border-t border-gray-100 bg-gray-50 px-5 py-5 space-y-5">
          <div className="grid md:grid-cols-2 gap-5">
            {/* Customer Info */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1.5 border-b pb-2">
                <User className="h-4 w-4 text-blue-500" /> Customer Information
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Name</p>
                  <p className="font-semibold text-slate-800 flex items-center gap-1 mt-0.5">
                    <User className="h-3.5 w-3.5 text-blue-500 shrink-0" /> {order.userName || "Guest Customer"}
                  </p>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Email Address</p>
                  {order.userEmail ? (
                    <a href={`mailto:${order.userEmail}`} className="font-medium text-blue-600 hover:underline flex items-center gap-1 mt-0.5 truncate">
                      <Mail className="h-3.5 w-3.5 text-purple-500 shrink-0" /> {order.userEmail}
                    </a>
                  ) : <p className="text-gray-400 text-xs">Not provided</p>}
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Phone Number</p>
                  {order.userPhone ? (
                    <a href={`tel:${order.userPhone}`} className="font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                      <Phone className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> {order.userPhone}
                    </a>
                  ) : <p className="text-gray-400 text-xs">Not provided</p>}
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Account User ID</p>
                  <p className="font-mono text-xs text-slate-600 mt-0.5 truncate">{order.userId || "guest"}</p>
                </div>
              </div>
            </div>

            {/* Payment & Status */}
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5" /> Payment & Status
              </h4>
              <div className="space-y-3 text-sm">
                {order.paymentId && (
                  <p className="text-gray-700">
                    <strong>Payment ID:</strong>
                    <span className="ml-1 font-mono text-xs bg-gray-100 px-2 py-0.5 rounded">{order.paymentId}</span>
                  </p>
                )}
                <div>
                  <p className="text-gray-500 mb-1.5 text-xs font-semibold uppercase tracking-wide">Update Status</p>
                  <div className="flex flex-wrap gap-1.5">
                    {["pending", "processing", "paid", "completed", "refunded", "cancelled"].map((s) => (
                      <button
                        key={s}
                        onClick={() => handleStatusChange(s)}
                        disabled={order.status === s || updatingStatus}
                        className={`text-xs px-3 py-1.5 rounded-lg font-semibold border transition-all ${order.status === s
                          ? "bg-blue-500 text-white border-blue-500"
                          : "bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600"
                          } disabled:opacity-50`}
                      >
                        {updatingStatus && order.status !== s ? <Loader2 className="h-3 w-3 animate-spin" /> : s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* WhatsApp Follow-up & Delivery Actions (Direct OpenWA API on top, Manual wa.me below) */}
                <div className="pt-3 border-t border-gray-100 space-y-2.5">
                  {(order.status === "pending" || order.status === "failed") ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <span className="font-semibold text-slate-600">Recovery WhatsApp:</span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                              order.whatsappReminderSentAt
                                ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                                : "bg-amber-100 text-amber-700 border-amber-200"
                            }`}
                          >
                            {order.whatsappReminderSentAt ? "Sent" : "Not Sent"}
                          </span>
                          {order.whatsappReminderSentAt && (
                            <span className="text-[10px] text-slate-500">
                              {formatDateTime(order.whatsappReminderSentAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenWASend("pending")}
                          disabled={resendingOpenWA || loadingWhatsApp}
                          className="flex-1 text-xs font-bold py-2.5 px-3 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-white flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {resendingOpenWA ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Sending via OpenWA...</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {order.whatsappReminderSentAt
                                  ? "Resend Recovery (OpenWA API)"
                                  : "Send Recovery on WhatsApp (OpenWA API)"}
                              </span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerWhatsApp("pending", true)}
                          disabled={loadingWhatsApp || resendingOpenWA}
                          title="Edit phone, discount, or message before sending"
                          className="px-2.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-gray-500 text-center">
                        Sends your saved Pending Template via OpenWA API to {order.userPhone || "customer's WhatsApp"}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <span className="font-semibold text-slate-600">Auto WhatsApp Status:</span>
                        <div className="flex items-center gap-2">
                          <WhatsAppStatusBadge
                            status={order.whatsappStatus}
                            sentAt={order.whatsappSentAt}
                            error={order.whatsappError}
                          />
                          {order.whatsappSentAt && (
                            <span className="text-[10px] text-slate-500">
                              {formatDateTime(order.whatsappSentAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      {order.whatsappError && order.whatsappStatus !== "sent" && (
                        <p className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                          {order.whatsappError}
                        </p>
                      )}
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenWASend("paid")}
                          disabled={resendingOpenWA || loadingWhatsApp}
                          className="flex-1 text-xs font-bold py-2.5 px-3 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-white flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {resendingOpenWA ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Sending via OpenWA...</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {order.whatsappStatus === "sent"
                                  ? "Resend on WhatsApp (OpenWA API)"
                                  : "Send on WhatsApp (OpenWA API)"}
                              </span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerWhatsApp("paid", true)}
                          disabled={loadingWhatsApp || resendingOpenWA}
                          title="Edit phone number or message before sending"
                          className="px-2.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-gray-500 text-center">
                        Sends your saved Paid Template with download links via OpenWA API to {order.userPhone || "customer's WhatsApp"}
                      </p>
                    </div>
                  )}

                  {(order.status === "paid" || order.status === "completed") && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleSendEmail}
                        disabled={sendingEmail}
                        className="w-full text-xs font-bold py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {sendingEmail ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Sending Order Email...</span>
                          </>
                        ) : (
                          <>
                            <Mail className="h-4 w-4" />
                            <span>📧 Send Order Email with Downloads</span>
                          </>
                        )}
                      </button>
                      <p className="text-[10px] text-gray-500 mt-1 text-center">
                        Sends official confirmation email with download links to {order.userEmail || "customer"}
                      </p>
                    </div>
                  )}

                  {/* Manual wa.me Fallback (placed below Direct API) */}
                  <div className="pt-2 border-t border-dashed border-gray-200">
                    <button
                      type="button"
                      onClick={() =>
                        handleTriggerWhatsApp(
                          order.status === "paid" || order.status === "completed" ? "paid" : "pending",
                          false
                        )
                      }
                      disabled={loadingWhatsApp || resendingOpenWA}
                      className="w-full text-[11px] font-semibold py-2 px-3 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {loadingWhatsApp ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" />
                      )}
                      <span>Manual Open in WhatsApp (wa.me fallback)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Items */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" /> Ordered Products ({items.length})
            </h4>
            <div className="space-y-2.5">
              {items.map((item: any, i: number) => (
                <div key={i} className="flex gap-3 items-start bg-white border border-gray-200 rounded-xl p-3">
                  {/* Image */}
                  <div className="shrink-0 h-16 w-16 rounded-lg overflow-hidden bg-gray-100 border">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center">
                        <Package className="h-6 w-6 text-gray-300" />
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {item.id ? (
                          <Link href={`/products/${item.id}`} target="_blank" className="font-semibold text-gray-800 hover:text-blue-600 transition-colors flex items-center gap-1 group line-clamp-2 whitespace-pre-line">
                            {item.title}
                            <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 shrink-0" />
                          </Link>
                        ) : (
                          <p className="font-semibold text-gray-800 line-clamp-2 whitespace-pre-line">{item.title}</p>
                        )}
                        <p className="text-xs text-gray-500 mt-0.5">
                          Qty: {item.quantity} × ₹{Number(item.price).toLocaleString("en-IN")}
                          {item.downloadUrl && (
                            <span className="ml-2 text-blue-600 font-semibold">• Digital</span>
                          )}
                        </p>
                        {item.id && (
                          <p className="text-xs text-gray-400 font-mono mt-0.5">ID: {item.id}</p>
                        )}
                      </div>
                      <p className="font-bold text-gray-800 shrink-0 text-base">
                        ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                      </p>
                    </div>
                    {item.downloadUrl && (
                      <div className="flex flex-col gap-2 mt-3 border-t border-gray-100 pt-3">
                        {(() => {
                          let assets: any[] = []
                          try { assets = JSON.parse(item.downloadUrl) }
                          catch { assets = [{ id: 'legacy', name: item.title, type: 'file', provider: 'external', url: item.downloadUrl }] }
                          const pId = item.productId || item.id

                          return assets.map((asset: any) => {
                            const isLegacy = asset.id === 'legacy'
                            const secureUrl = isLegacy ? asset.url : `/api/user/secure-asset?productId=${pId}&assetId=${asset.id}`
                            return (
                              <div key={asset.id} className="flex items-center justify-between bg-blue-50/50 p-2 rounded border border-blue-100/50">
                                <span className="text-xs font-medium text-blue-900 line-clamp-1 flex-1 pr-2">{asset.name}</span>
                                <div className="flex gap-2 shrink-0">
                                  {asset.type !== 'link' && <DigitalProductViewer assetUrl={secureUrl} title={asset.name} type={asset.type} />}
                                  <a
                                    href={secureUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 px-3 py-1.5 rounded-lg transition-all shadow-sm"
                                  >
                                    <Download className="h-3.5 w-3.5" /> Download
                                  </a>
                                </div>
                              </div>
                            )
                          })
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Order Total Footer */}
            <div className="flex justify-end mt-3 bg-white border border-gray-200 rounded-xl px-4 py-3">
              <div className="text-right">
                <p className="text-xs text-gray-500 font-semibold uppercase">Order Total</p>
                <p className="text-xl font-extrabold text-blue-600">₹{Number(order.totalAmount).toLocaleString("en-IN")}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Send & Edit Modal */}
      {sendModalData?.isOpen && (
        <AdminWhatsAppSendModal
          isOpen={sendModalData.isOpen}
          onClose={() => setSendModalData(null)}
          orderId={order.id}
          customerName={order.userName || "Customer"}
          initialPhone={sendModalData.phone}
          initialMessage={sendModalData.message}
          orderType={sendModalData.type}
          initialDiscountPercent={sendModalData.discountPercent}
          onOpenWASent={(info) => {
            onWhatsAppUpdated(order.id, {
              userPhone: info.phone || order.userPhone,
              ...(sendModalData.type === "paid"
                ? {
                    whatsappStatus: info.whatsappStatus,
                    whatsappSentAt: info.whatsappSentAt,
                    whatsappError: null,
                  }
                : {
                    whatsappReminderSentAt: info.whatsappSentAt,
                  }),
            })
          }}
        />
      )}
    </div>
  )
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([])
  const [filtered, setFiltered] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [waFilter, setWaFilter] = useState("all")
  const [retryingFailedWA, setRetryingFailedWA] = useState(false)
  const [showTemplatesModal, setShowTemplatesModal] = useState(false)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<{
    page: number
    limit: number
    total: number
    totalPages: number
    hasMore: boolean
  }>({ page: 1, limit: 50, total: 0, totalPages: 1, hasMore: false })

  const loadOrders = async (
    pageNum = page,
    query = search,
    status = statusFilter,
    whatsappStatus = waFilter
  ) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(pageNum))
      params.set('limit', '50')
      params.set('paginated', 'true')
      if (status && status !== 'all') params.set('status', status)
      if (whatsappStatus && whatsappStatus !== 'all') params.set('whatsappStatus', whatsappStatus)
      if (query.trim()) params.set('search', query.trim())

      const res = await fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Failed to fetch orders')
      const data = await res.json()
      // Support both old array response and new paginated response
      const ordersData = Array.isArray(data) ? data : (data.orders || [])
      setOrders(ordersData)
      setFiltered(ordersData)
      if (data.pagination) {
        setPagination(data.pagination)
        setPage(data.pagination.page)
      } else {
        setPagination({
          page: pageNum,
          limit: 50,
          total: ordersData.length,
          totalPages: 1,
          hasMore: false
        })
      }
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  const [summaryStats, setSummaryStats] = useState<{
    orders: number
    revenue: number
    pendingOrders: number
    completedOrders: number
  } | null>(null)

  const loadSummaryStats = async () => {
    try {
      const res = await fetch('/api/admin/stats', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setSummaryStats({
          orders: data.orders || 0,
          revenue: data.revenue || 0,
          pendingOrders: data.pendingOrders || 0,
          completedOrders: data.completedOrders || 0,
        })
      }
    } catch {}
  }

  // Debounced search & filter across ENTIRE database
  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders(1, search, statusFilter, waFilter)
    }, 300)
    return () => clearTimeout(timer)
  }, [search, statusFilter, waFilter])

  useEffect(() => {
    loadSummaryStats()
  }, [])

  const handleStatusChange = (id: string, newStatus: string) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status: newStatus } : o))
    setFiltered(prev => prev.map(o => o.id === id ? { ...o, status: newStatus } : o))
  }

  const handleWhatsAppUpdated = (
    id: string,
    updates: {
      userPhone?: string
      whatsappStatus?: string
      whatsappSentAt?: number | null
      whatsappError?: string | null
      whatsappReminderSentAt?: number | null
    }
  ) => {
    const patch = (o: any) => (o.id === id ? { ...o, ...updates } : o)
    setOrders((prev) => prev.map(patch))
    setFiltered((prev) => prev.map(patch))
  }

  const handleRetryAllFailedWA = async () => {
    setRetryingFailedWA(true)
    try {
      const res = await fetch('/api/admin/whatsapp/retry-failed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 15 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to retry failed WhatsApp deliveries')
      }
      if (data.total === 0) {
        toast({ title: 'No Failed Deliveries', description: 'All paid orders have already been processed.' })
      } else {
        toast({
          title: 'WhatsApp Retry Completed',
          description: `Retried ${data.total} orders: ${data.sent} sent, ${data.failed} failed.`,
        })
        await loadOrders(page, search, statusFilter, waFilter)
      }
    } catch (err: any) {
      toast({ title: 'Retry Failed', description: err.message, variant: 'destructive' })
    } finally {
      setRetryingFailedWA(false)
    }
  }

  const failedPaidCount = orders.filter(
    (o) => (o.status === 'paid' || o.status === 'completed') && o.whatsappStatus === 'failed'
  ).length

  const totalRevenue = orders.filter(o => o.status === "paid" || o.status === "completed")
    .reduce((sum, o) => sum + Number(o.totalAmount), 0)

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-2">
            <ShoppingBag className="h-8 w-8 text-blue-500" /> Orders
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {summaryStats ? summaryStats.orders : (pagination.total || orders.length)} total orders
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRetryAllFailedWA}
            disabled={retryingFailedWA || loading}
            className="flex items-center gap-2 text-sm font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3.5 py-2 rounded-xl transition-all disabled:opacity-50"
          >
            {retryingFailedWA ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            )}
            <span>Retry Failed WA{failedPaidCount > 0 ? ` (${failedPaidCount})` : ""}</span>
          </button>
          <Link
            href="/admin/payment-settings#openwa"
            className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-emerald-700 bg-white border border-gray-200 hover:border-emerald-300 px-3.5 py-2 rounded-xl transition-all"
          >
            <Settings2 className="h-4 w-4" /> OpenWA Config
          </Link>
          <button
            onClick={() => setShowTemplatesModal(true)}
            className="flex items-center gap-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-xl transition-all shadow-xs"
          >
            <MessageSquare className="h-4 w-4" /> WhatsApp Templates
          </button>
          <button
            onClick={() => {
              loadOrders(page, search, statusFilter, waFilter)
              loadSummaryStats()
            }}
            disabled={loading}
            className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-blue-600 bg-white border border-gray-200 hover:border-blue-300 px-4 py-2 rounded-xl transition-all"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Total Orders",
            value: summaryStats ? summaryStats.orders : (pagination.total || orders.length),
            color: "text-gray-800"
          },
          {
            label: "Revenue",
            value: `₹${(summaryStats ? summaryStats.revenue : totalRevenue).toLocaleString("en-IN")}`,
            color: "text-blue-600"
          },
          {
            label: "Pending",
            value: summaryStats ? summaryStats.pendingOrders : orders.filter(o => o.status === "pending").length,
            color: "text-yellow-600"
          },
          {
            label: "Completed",
            value: summaryStats ? summaryStats.completedOrders : orders.filter(o => o.status === "completed" || o.status === "paid").length,
            color: "text-green-600"
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">{stat.label}</p>
            <p className={`text-2xl font-extrabold mt-0.5 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by order ID, customer, email, payment ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="paid">Paid</option>
          <option value="completed">Completed</option>
          <option value="refunded">Refunded</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={waFilter}
          onChange={(e) => setWaFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
        >
          <option value="all">All WA Status</option>
          <option value="sent">WA: Sent</option>
          <option value="failed">WA: Failed</option>
          <option value="pending">WA: Pending</option>
          <option value="skipped">WA: Skipped</option>
        </select>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white border border-gray-200 rounded-2xl">
          <ShoppingBag className="h-16 w-16 text-gray-200 mx-auto mb-4" />
          <p className="text-gray-500 font-medium">No orders found</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              onStatusChange={handleStatusChange}
              onWhatsAppUpdated={handleWhatsAppUpdated}
            />
          ))}

          {/* Pagination Controls */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-3 mt-4">
              <p className="text-xs text-gray-500">
                Page <span className="font-bold text-gray-800">{pagination.page}</span> of{" "}
                <span className="font-bold text-gray-800">{pagination.totalPages}</span>
                {pagination.total > 0 && ` (${pagination.total} total orders)`}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => loadOrders(pagination.page - 1)}
                  className="text-xs font-semibold"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!pagination.hasMore || loading}
                  onClick={() => loadOrders(pagination.page + 1)}
                  className="text-xs font-semibold"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* WhatsApp Templates Config Modal */}
      <AdminWhatsAppTemplatesModal
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
      />
    </div>
  )
}