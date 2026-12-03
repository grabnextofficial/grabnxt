"use client"
export const runtime = 'edge'

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { toast } from "@/hooks/use-toast"
import { Loader2, CreditCard, Zap, CheckCircle2, Settings, Mail, Key, ShieldCheck, Eye, EyeOff, Copy, Check, MessageCircle, RefreshCw, Send, Server, AlertCircle } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

const GATEWAYS = [
    {
        id: "xpay",
        name: "XPay",
        description: "XPay UPI Payment Gateway — simple, fast, UPI-based payments",
        logo: "⚡",
        color: "from-blue-500 to-cyan-500",
        features: ["UPI Payments", "Instant Settlement", "Low Fees"],
        envKeys: ["Configurable below in Admin Panel", "XPAY_API_KEY"],
    },
    {
        id: "razorpay",
        name: "Razorpay",
        description: "Razorpay — India's leading payment gateway with cards, UPI, netbanking",
        logo: "💳",
        color: "from-blue-700 to-indigo-600",
        features: ["Cards", "UPI", "Net Banking", "Wallets", "EMI"],
        envKeys: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
    },
]

export default function PaymentSettingsPage() {
    const [activeGateway, setActiveGateway] = useState<string>("xpay")
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [pendingGateway, setPendingGateway] = useState<string | null>(null)

    // XPay Gateway Settings States
    const [xpayApiKey, setXpayApiKey] = useState("")
    const [xpayApiSecret, setXpayApiSecret] = useState("")
    const [savingXPay, setSavingXPay] = useState(false)
    const [showXPayKey, setShowXPayKey] = useState(false)
    const [showXPaySecret, setShowXPaySecret] = useState(false)
    const [copiedXPay, setCopiedXPay] = useState(false)
    const [copiedWebhook, setCopiedWebhook] = useState(false)

    // Brevo Email Settings States
    const [brevoApiKey, setBrevoApiKey] = useState("")
    const [brevoSenderEmail, setBrevoSenderEmail] = useState("")
    const [brevoSenderName, setBrevoSenderName] = useState("Grabnext")
    const [savingBrevo, setSavingBrevo] = useState(false)

    // OpenWA WhatsApp Delivery Settings & Status States
    const [openwaBaseUrl, setOpenwaBaseUrl] = useState("")
    const [openwaSessionId, setOpenwaSessionId] = useState("")
    const [openwaApiKey, setOpenwaApiKey] = useState("")
    const [openwaApiKeyMasked, setOpenwaApiKeyMasked] = useState("")
    const [openwaApiKeyConfigured, setOpenwaApiKeyConfigured] = useState(false)
    const [showOpenwaKey, setShowOpenwaKey] = useState(false)
    const [whatsappDeliveryEnabled, setWhatsappDeliveryEnabled] = useState(false)
    const [businessWhatsappNumber, setBusinessWhatsappNumber] = useState("")
    const [savingOpenwa, setSavingOpenwa] = useState(false)
    const [checkingOpenwa, setCheckingOpenwa] = useState(false)
    const [openwaHealth, setOpenwaHealth] = useState<any | null>(null)
    const [testPhone, setTestPhone] = useState("")
    const [testMessage, setTestMessage] = useState("")
    const [sendingTestWa, setSendingTestWa] = useState(false)

    const checkOpenwaStatus = async () => {
        setCheckingOpenwa(true)
        try {
            const res = await fetch("/api/admin/whatsapp/status", { cache: "no-store" })
            const data = await res.json()
            setOpenwaHealth(data)
        } catch (err: any) {
            setOpenwaHealth({ healthReady: false, error: err.message || "Failed to reach status endpoint" })
        } finally {
            setCheckingOpenwa(false)
        }
    }

    useEffect(() => {
        fetch("/api/settings")
            .then((r) => r.json())
            .then((data) => {
                setActiveGateway(data.payment_gateway || "xpay")
                if (data.xpay_api_key) setXpayApiKey(data.xpay_api_key)
                if (data.xpay_api_secret) setXpayApiSecret(data.xpay_api_secret)
                if (data.brevo_api_key) setBrevoApiKey(data.brevo_api_key)
                if (data.brevo_sender_email) setBrevoSenderEmail(data.brevo_sender_email)
                if (data.brevo_sender_name) setBrevoSenderName(data.brevo_sender_name)
                if (data.openwa_base_url) setOpenwaBaseUrl(data.openwa_base_url)
                if (data.openwa_session_id) setOpenwaSessionId(data.openwa_session_id)
                if (data.openwa_api_key_masked) setOpenwaApiKeyMasked(data.openwa_api_key_masked)
                if (data.openwa_api_key_configured !== undefined) setOpenwaApiKeyConfigured(Boolean(data.openwa_api_key_configured))
                if (data.whatsapp_delivery_enabled !== undefined) {
                    setWhatsappDeliveryEnabled(data.whatsapp_delivery_enabled === "true" || data.whatsapp_delivery_enabled === "1")
                }
                if (data.whatsapp_number) setBusinessWhatsappNumber(data.whatsapp_number)
                setLoading(false)
                checkOpenwaStatus()
            })
            .catch(() => setLoading(false))
    }, [])

    const handleSaveGateway = async (gatewayId: string) => {
        setSaving(true)
        setPendingGateway(gatewayId)
        try {
            const res = await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ payment_gateway: gatewayId }),
            })
            if (!res.ok) throw new Error("Failed to save")
            setActiveGateway(gatewayId)
            toast({ title: `✅ Payment gateway switched to ${GATEWAYS.find(g => g.id === gatewayId)?.name}` })
        } catch {
            toast({ title: "Failed to save settings", variant: "destructive" })
        } finally {
            setSaving(false)
            setPendingGateway(null)
        }
    }

    const handleSaveXPay = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingXPay(true)
        try {
            const payload: Record<string, string> = {
                xpay_api_key: xpayApiKey.trim(),
            }
            if (xpayApiSecret.trim()) {
                payload.xpay_api_secret = xpayApiSecret.trim()
            }
            const res = await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })
            if (!res.ok) throw new Error("Failed to save XPay credentials")
            toast({
                title: "🎉 XPay Credentials Saved!",
                description: "Payment gateway API key and secret updated in database settings.",
            })
        } catch (err: any) {
            toast({
                title: "Failed to save XPay credentials",
                description: err.message,
                variant: "destructive",
            })
        } finally {
            setSavingXPay(false)
        }
    }

    const webhookEndpointUrl =
        typeof window !== "undefined"
            ? `${window.location.origin}/api/xpay/webhook`
            : "https://grabnext.pages.dev/api/xpay/webhook"

    const handleCopyWebhook = () => {
        navigator.clipboard.writeText(webhookEndpointUrl)
        setCopiedWebhook(true)
        setTimeout(() => setCopiedWebhook(false), 2000)
        toast({ title: "Webhook URL copied!" })
    }

    const handleCopyKey = () => {
        if (!xpayApiKey) return
        navigator.clipboard.writeText(xpayApiKey)
        setCopiedXPay(true)
        setTimeout(() => setCopiedXPay(false), 2000)
        toast({ title: "Copied to clipboard!" })
    }

    const handleSaveBrevo = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingBrevo(true)
        try {
            const res = await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    brevo_api_key: brevoApiKey.trim(),
                    brevo_sender_email: brevoSenderEmail.trim(),
                    brevo_sender_name: brevoSenderName.trim() || "Grabnext",
                }),
            })
            if (!res.ok) throw new Error("Failed to save Brevo settings")
            toast({ title: "🎉 Brevo Email Credentials Saved!", description: "Backup settings saved to database successfully." })
        } catch (err: any) {
            toast({ title: "Failed to save email settings", description: err.message, variant: "destructive" })
        } finally {
            setSavingBrevo(false)
        }
    }

    const handleSaveOpenwa = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingOpenwa(true)
        try {
            const payload: Record<string, string> = {
                openwa_base_url: openwaBaseUrl.trim().replace(/\/+$/, ""),
                openwa_session_id: openwaSessionId.trim(),
                whatsapp_delivery_enabled: whatsappDeliveryEnabled ? "true" : "false",
                whatsapp_number: businessWhatsappNumber.replace(/[^0-9]/g, ""),
            }
            if (openwaApiKey.trim()) {
                payload.openwa_api_key = openwaApiKey.trim()
            }
            const res = await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })
            if (!res.ok) throw new Error("Failed to save OpenWA settings")
            setOpenwaApiKey("")
            if (payload.openwa_api_key) {
                setOpenwaApiKeyConfigured(true)
            }
            toast({
                title: "OpenWA Settings Saved",
                description: "Server URL, session, and delivery toggle updated immediately.",
            })
            await checkOpenwaStatus()
        } catch (err: any) {
            toast({ title: "Failed to save OpenWA settings", description: err.message, variant: "destructive" })
        } finally {
            setSavingOpenwa(false)
        }
    }

    const handleSendTestWhatsApp = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!testPhone.trim()) {
            toast({ title: "Phone required", description: "Enter a 10-digit Indian mobile or international number.", variant: "destructive" })
            return
        }
        setSendingTestWa(true)
        try {
            const res = await fetch("/api/admin/whatsapp/test", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    phone: testPhone.trim(),
                    message: testMessage.trim() || undefined,
                }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.success) {
                throw new Error(data.error || "Test send failed")
            }
            toast({
                title: "Test WhatsApp Sent",
                description: `Delivered to +${data.phone}${data.messageId ? ` (ID: ${data.messageId})` : ""}`,
            })
        } catch (err: any) {
            toast({ title: "Test WhatsApp Failed", description: err.message, variant: "destructive" })
        } finally {
            setSendingTestWa(false)
        }
    }

    return (
        <div className="p-8">
            <div className="max-w-4xl mx-auto space-y-8">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                        <Settings className="h-8 w-8 text-primary" />
                        Settings & Gateway Configuration
                    </h1>
                    <p className="text-gray-500 mt-1">
                        Manage payment gateways and Brevo transactional email credentials.
                    </p>
                </div>

                {/* Current Active Banner */}
                {!loading && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-xl flex items-center gap-3">
                        <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
                        <span className="text-green-800 font-medium">
                            Currently active gateway: <strong>{GATEWAYS.find(g => g.id === activeGateway)?.name || activeGateway}</strong>
                        </span>
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    </div>
                ) : (
                    <div className="grid md:grid-cols-2 gap-6">
                        {GATEWAYS.map((gateway) => {
                            const isActive = activeGateway === gateway.id
                            const isSaving = saving && pendingGateway === gateway.id
                            return (
                                <Card
                                    key={gateway.id}
                                    className={`relative overflow-hidden transition-all duration-300 cursor-pointer border-2 ${isActive
                                            ? "border-primary shadow-lg shadow-primary/10"
                                            : "border-gray-200 hover:border-gray-300 hover:shadow-md"
                                        }`}
                                    onClick={() => !isActive && handleSaveGateway(gateway.id)}
                                >
                                    {/* Top gradient bar */}
                                    <div className={`h-1.5 w-full bg-gradient-to-r ${gateway.color}`} />

                                    {isActive && (
                                        <div className="absolute top-4 right-4">
                                            <Badge className="bg-green-500 text-white text-xs">Active</Badge>
                                        </div>
                                    )}

                                    <CardHeader className="pb-3">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gateway.color} flex items-center justify-center text-2xl`}>
                                                {gateway.logo}
                                            </div>
                                            <div>
                                                <CardTitle className="text-xl">{gateway.name}</CardTitle>
                                            </div>
                                        </div>
                                    </CardHeader>

                                    <CardContent className="space-y-4">
                                        <CardDescription className="text-sm text-gray-600">
                                            {gateway.description}
                                        </CardDescription>

                                        {/* Features */}
                                        <div className="flex flex-wrap gap-1.5">
                                            {gateway.features.map((f) => (
                                                <span key={f} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                                                    {f}
                                                </span>
                                            ))}
                                        </div>

                                        {/* Env keys reminder */}
                                        <div className="text-xs text-gray-400 bg-gray-50 rounded-lg p-2 font-mono">
                                            Required env: {gateway.envKeys.join(", ")}
                                        </div>

                                        <Button
                                            className={`w-full ${isActive ? "bg-green-500 hover:bg-green-600 text-white" : ""}`}
                                            variant={isActive ? "default" : "outline"}
                                            disabled={isActive || saving}
                                            onClick={(e) => { e.stopPropagation(); handleSaveGateway(gateway.id) }}
                                        >
                                            {isSaving ? (
                                                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Activating...</>
                                            ) : isActive ? (
                                                <><CheckCircle2 className="h-4 w-4 mr-2" />Currently Active</>
                                            ) : (
                                                <><CreditCard className="h-4 w-4 mr-2" />Switch to {gateway.name}</>
                                            )}
                                        </Button>
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                )}

                {/* XPay Payment Gateway Configuration Card */}
                <Card className="border-cyan-200/80 shadow-sm bg-gradient-to-br from-white to-cyan-50/20">
                    <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <CardTitle className="text-xl flex items-center gap-2 text-slate-900">
                                <Zap className="h-5 w-5 text-cyan-500 fill-cyan-500" />
                                XPay Payment Gateway Configuration
                            </CardTitle>
                            <Badge
                                variant="outline"
                                className={
                                    xpayApiKey
                                        ? "bg-cyan-50 text-cyan-700 border-cyan-300 font-mono text-xs"
                                        : "bg-gray-100 text-gray-600 border-gray-300 font-mono text-xs"
                                }
                            >
                                {xpayApiKey ? "● Key Configured" : "Default / Unset"}
                            </Badge>
                        </div>
                        <CardDescription>
                            Configure your live XPay API Key for UPI payments. Any update saved here will immediately apply across checkout and customer dashboard.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSaveXPay} className="space-y-4">
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="xpayKey" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                        <Key className="h-3.5 w-3.5 text-cyan-600" />
                                        XPay Merchant API Key
                                    </Label>
                                    <span className="text-xs text-slate-500 font-mono">
                                        e.g. xp_live_...
                                    </span>
                                </div>
                                <div className="relative flex items-center">
                                    <Input
                                        id="xpayKey"
                                        type={showXPayKey ? "text" : "password"}
                                        placeholder="xp_live_xxxxxxxxxxxxxxxxxxxxxxxx"
                                        value={xpayApiKey}
                                        onChange={(e) => setXpayApiKey(e.target.value)}
                                        className="pr-20 font-mono text-sm border-slate-300 focus-visible:ring-cyan-500"
                                        required
                                    />
                                    <div className="absolute right-2 flex items-center gap-1 text-slate-400">
                                        {xpayApiKey && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 w-7 p-0 hover:text-slate-700"
                                                onClick={handleCopyKey}
                                                title="Copy API key"
                                            >
                                                {copiedXPay ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 w-7 p-0 hover:text-slate-700"
                                            onClick={() => setShowXPayKey(!showXPayKey)}
                                            title={showXPayKey ? "Hide API key" : "Show API key"}
                                        >
                                            {showXPayKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="xpaySecret" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                        <ShieldCheck className="h-3.5 w-3.5 text-cyan-600" />
                                        XPay Merchant API Secret (Server Verification & Webhook HMAC)
                                    </Label>
                                    <span className="text-xs text-slate-500 font-mono">
                                        e.g. sk_...
                                    </span>
                                </div>
                                <div className="relative flex items-center">
                                    <Input
                                        id="xpaySecret"
                                        type={showXPaySecret ? "text" : "password"}
                                        placeholder="sk_xxxxxxxxxxxxxxxxxxxxxxxx (optional but recommended)"
                                        value={xpayApiSecret}
                                        onChange={(e) => setXpayApiSecret(e.target.value)}
                                        className="pr-12 font-mono text-sm border-slate-300 focus-visible:ring-cyan-500"
                                    />
                                    <div className="absolute right-2 flex items-center gap-1 text-slate-400">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 w-7 p-0 hover:text-slate-700"
                                            onClick={() => setShowXPaySecret(!showXPaySecret)}
                                            title={showXPaySecret ? "Hide API secret" : "Show API secret"}
                                        >
                                            {showXPaySecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-700">Webhook Notification URL (Paste in X-Pay Dashboard)</span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 px-2 text-xs text-cyan-700 hover:text-cyan-900"
                                        onClick={handleCopyWebhook}
                                    >
                                        {copiedWebhook ? <><Check className="h-3 w-3 mr-1 text-green-600" />Copied</> : <><Copy className="h-3 w-3 mr-1" />Copy URL</>}
                                    </Button>
                                </div>
                                <p className="font-mono text-xs text-slate-600 break-all">{webhookEndpointUrl}</p>
                            </div>

                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-2">
                                <span className="text-xs text-slate-500 flex items-center gap-1.5">
                                    <ShieldCheck className="h-4 w-4 text-green-600 shrink-0" />
                                    Database mein save hote hi website checkout aur webhook verification turant active ho jayega.
                                </span>
                                <Button
                                    type="submit"
                                    disabled={savingXPay}
                                    size="sm"
                                    className="gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-sm"
                                >
                                    {savingXPay && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Save XPay Credentials
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* Brevo Email Configuration Card (Admin Panel Backup Settings) */}
                <Card className="border-blue-200 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-xl flex items-center gap-2 text-slate-900">
                            <Mail className="h-5 w-5 text-blue-600" /> Brevo Email Service Settings (Admin Backup)
                        </CardTitle>
                        <CardDescription>
                            Configure your Brevo API key and Sender details directly from the Admin Panel. These will be used if environment variables are not present.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSaveBrevo} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="brevoKey" className="text-xs font-semibold">Brevo API Key (xkeysib-...)</Label>
                                    <Input
                                        id="brevoKey"
                                        type="password"
                                        placeholder="xkeysib-xxxxxxxxxxxxxxxxxxxx"
                                        value={brevoApiKey}
                                        onChange={(e) => setBrevoApiKey(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="brevoEmail" className="text-xs font-semibold">Verified Sender Email</Label>
                                    <Input
                                        id="brevoEmail"
                                        type="email"
                                        placeholder="support@yourdomain.com"
                                        value={brevoSenderEmail}
                                        onChange={(e) => setBrevoSenderEmail(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="brevoName" className="text-xs font-semibold">Sender Store Name</Label>
                                    <Input
                                        id="brevoName"
                                        type="text"
                                        placeholder="Grabnext"
                                        value={brevoSenderName}
                                        onChange={(e) => setBrevoSenderName(e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="flex justify-between items-center pt-2">
                                <span className="text-xs text-slate-500">
                                    💡 Credentials hierarchy: Environment Variable (if set) ➔ Database Setting (backup).
                                </span>
                                <Button type="submit" disabled={savingBrevo} size="sm" className="gap-2">
                                    {savingBrevo && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Save Brevo Credentials
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                {/* OpenWA WhatsApp Delivery Configuration, Live Status & Test Send */}
                <Card id="openwa" className="border-emerald-200 shadow-sm bg-gradient-to-br from-white to-emerald-50/20">
                    <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <CardTitle className="text-xl flex items-center gap-2 text-slate-900">
                                <MessageCircle className="h-5 w-5 text-[#25D366]" />
                                OpenWA WhatsApp Delivery &amp; Server Config
                            </CardTitle>
                            <div className="flex items-center gap-2">
                                {openwaHealth && (
                                    <Badge
                                        variant="outline"
                                        className={
                                            openwaHealth.healthReady
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 text-xs"
                                                : "bg-red-50 text-red-700 border-red-300 text-xs"
                                        }
                                    >
                                        {openwaHealth.healthReady ? "Server Ready" : "Server Offline / Unconfigured"}
                                    </Badge>
                                )}
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={checkOpenwaStatus}
                                    disabled={checkingOpenwa}
                                    className="h-7 text-xs gap-1"
                                >
                                    <RefreshCw className={`h-3 w-3 ${checkingOpenwa ? "animate-spin" : ""}`} />
                                    Check Status
                                </Button>
                            </div>
                        </div>
                        <CardDescription>
                            Configure your self-hosted OpenWA server URL, session ID, and API key directly here. Changes apply immediately without redeploying (Admin Settings override Environment Variables).
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <form onSubmit={handleSaveOpenwa} className="space-y-4">
                            <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-emerald-200">
                                <div>
                                    <Label htmlFor="waDeliveryEnabled" className="text-sm font-bold text-slate-900 cursor-pointer">
                                        Enable Automatic WhatsApp Delivery
                                    </Label>
                                    <p className="text-xs text-slate-500">
                                        Automatically sends product download links on payment verification and webhook confirmation.
                                    </p>
                                </div>
                                <Switch
                                    id="waDeliveryEnabled"
                                    checked={whatsappDeliveryEnabled}
                                    onCheckedChange={setWhatsappDeliveryEnabled}
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="openwaBaseUrl" className="text-xs font-semibold flex items-center gap-1.5">
                                        <Server className="h-3.5 w-3.5 text-emerald-600" />
                                        OpenWA Server URL (no trailing slash)
                                    </Label>
                                    <Input
                                        id="openwaBaseUrl"
                                        type="url"
                                        placeholder="https://wa.yourdomain.com"
                                        value={openwaBaseUrl}
                                        onChange={(e) => setOpenwaBaseUrl(e.target.value)}
                                        className="font-mono text-sm"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="openwaSessionId" className="text-xs font-semibold">
                                        OpenWA Session ID (UUID or exact Session Name)
                                    </Label>
                                    <Input
                                        id="openwaSessionId"
                                        type="text"
                                        placeholder="e.g. e871fb66-... or grabnext"
                                        value={openwaSessionId}
                                        onChange={(e) => setOpenwaSessionId(e.target.value)}
                                        className="font-mono text-sm"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="openwaApiKey" className="text-xs font-semibold flex items-center gap-1.5">
                                            <Key className="h-3.5 w-3.5 text-emerald-600" />
                                            OpenWA X-API-Key
                                        </Label>
                                        {openwaApiKeyConfigured && (
                                            <span className="text-[11px] font-mono text-emerald-700">
                                                Saved: {openwaApiKeyMasked || "••••••••"}
                                            </span>
                                        )}
                                    </div>
                                    <div className="relative flex items-center">
                                        <Input
                                            id="openwaApiKey"
                                            type={showOpenwaKey ? "text" : "password"}
                                            placeholder={openwaApiKeyConfigured ? "Leave blank to keep existing API key" : "Enter X-API-Key"}
                                            value={openwaApiKey}
                                            onChange={(e) => setOpenwaApiKey(e.target.value)}
                                            className="pr-10 font-mono text-sm"
                                        />
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="absolute right-1 h-7 w-7 p-0 text-slate-400 hover:text-slate-700"
                                            onClick={() => setShowOpenwaKey(!showOpenwaKey)}
                                        >
                                            {showOpenwaKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="businessWaNumber" className="text-xs font-semibold">
                                        Business Support WhatsApp Number (for wa.me backup button)
                                    </Label>
                                    <Input
                                        id="businessWaNumber"
                                        type="text"
                                        placeholder="917500167987"
                                        value={businessWhatsappNumber}
                                        onChange={(e) => setBusinessWhatsappNumber(e.target.value)}
                                        className="font-mono text-sm"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-1">
                                <span className="text-xs text-slate-500">
                                    API Key is stored server-side only and never exposed to storefront visitors.
                                </span>
                                <Button
                                    type="submit"
                                    disabled={savingOpenwa}
                                    size="sm"
                                    className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                    {savingOpenwa && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Save OpenWA Settings
                                </Button>
                            </div>
                        </form>

                        {/* Live OpenWA Session Status */}
                        {openwaHealth && (
                            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-slate-800">Live Server &amp; Session Status</span>
                                    <span className="text-slate-500">
                                        Config Source: <strong className="uppercase text-slate-700">{openwaHealth.source || "none"}</strong>
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                                        <p className="text-[10px] uppercase font-bold text-slate-400">Readiness (/api/health/ready)</p>
                                        <p className={`font-bold mt-0.5 flex items-center gap-1 ${openwaHealth.healthReady ? "text-emerald-700" : "text-red-600"}`}>
                                            {openwaHealth.healthReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                                            {openwaHealth.healthReady ? "Connected & Ready" : `Unavailable (${openwaHealth.healthStatusCode || "Err"})`}
                                        </p>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                                        <p className="text-[10px] uppercase font-bold text-slate-400">Target Session</p>
                                        <p className="font-mono font-bold text-slate-800 mt-0.5 truncate">
                                            {openwaHealth.sessionId || "Not set"}
                                        </p>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                                        <p className="text-[10px] uppercase font-bold text-slate-400">Session State (/api/sessions)</p>
                                        <p className="font-bold text-slate-800 mt-0.5">
                                            {openwaHealth.matchedSession
                                                ? `${openwaHealth.matchedSession.status}${openwaHealth.matchedSession.name ? ` (${openwaHealth.matchedSession.name})` : ""}${openwaHealth.matchedSession.phoneNumber ? ` • ${openwaHealth.matchedSession.phoneNumber}` : ""}`
                                                : openwaHealth.sessions?.length > 0
                                                ? `${openwaHealth.sessions.length} session(s) found (click Use ID below)`
                                                : "No active sessions"}
                                        </p>
                                    </div>
                                </div>
                                {Array.isArray(openwaHealth.sessions) && openwaHealth.sessions.length > 0 && (
                                    <div className="pt-2 space-y-1.5">
                                        <p className="text-[10px] uppercase font-bold text-slate-400">Detected OpenWA Sessions</p>
                                        <div className="space-y-1.5">
                                            {openwaHealth.sessions.map((s: any) => (
                                                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                                                    <div className="min-w-0">
                                                        <span className="font-bold text-slate-800">{s.name || s.pushName || "Session"}</span>
                                                        <span className="ml-2 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                                            {s.status}
                                                        </span>
                                                        {s.phoneNumber && (
                                                            <span className="ml-2 font-mono text-[11px] text-slate-600">{s.phoneNumber}</span>
                                                        )}
                                                        <p className="font-mono text-[11px] text-slate-500 truncate mt-0.5">{s.id}</p>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 text-xs"
                                                        onClick={() => {
                                                            setOpenwaSessionId(s.id)
                                                            toast({ title: "Session UUID selected", description: "Click 'Save OpenWA Settings' to persist." })
                                                        }}
                                                    >
                                                        Use This ID
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {openwaHealth.error && (
                                    <p className="text-red-600 font-medium pt-1">
                                        Status Notice: {openwaHealth.error}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Test Send Panel */}
                        <form onSubmit={handleSendTestWhatsApp} className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                                    <Send className="h-4 w-4 text-emerald-600" />
                                    Test Live WhatsApp Send
                                </span>
                                <span className="text-[11px] text-slate-500">Sends plain-text via OpenWA</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <Label htmlFor="testWaPhone" className="text-xs font-semibold">Recipient WhatsApp Number</Label>
                                    <Input
                                        id="testWaPhone"
                                        type="tel"
                                        placeholder="9876543210 or 919876543210"
                                        value={testPhone}
                                        onChange={(e) => setTestPhone(e.target.value)}
                                        className="font-mono text-sm"
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-1">
                                    <Label htmlFor="testWaMsg" className="text-xs font-semibold">Custom Test Message (Optional)</Label>
                                    <Textarea
                                        id="testWaMsg"
                                        rows={2}
                                        placeholder="Leave blank to send default OpenWA connectivity test message..."
                                        value={testMessage}
                                        onChange={(e) => setTestMessage(e.target.value)}
                                        className="text-xs"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end">
                                <Button
                                    type="submit"
                                    disabled={sendingTestWa}
                                    size="sm"
                                    variant="outline"
                                    className="gap-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                >
                                    {sendingTestWa ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    Send Test WhatsApp
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
