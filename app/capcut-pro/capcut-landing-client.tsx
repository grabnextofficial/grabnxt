"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Zap,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
  ZoomIn,
  ChevronDown,
  Play,
  Monitor,
  Smartphone,
  Check,
  Tag,
  MessageCircle,
  Gift,
  Star,
  ShieldCheck,
} from "lucide-react"
import { useCart } from "@/contexts/cart-context"
import { Product } from "@/lib/types"
import { CAPCUT_BONUS_FALLBACKS } from "@/lib/capcut-offer"
import { trackViewContent, trackAddToCart } from "@/lib/pixel"
import { getVideoInfo } from "@/lib/video-utils"
import { saveScopedCoupon, readScopedCoupon, clearScopedCoupon } from "@/lib/coupon-session"
import { ProductDiscountPopup } from "@/components/product-discount-popup"
import { toast } from "@/hooks/use-toast"

interface ScreenItem {
  src: string
  label: string
}

const ANDROID_SCREENS: ScreenItem[] = [
  { src: "/images/capcut-pro/win-editor-3.webp", label: "Live Timeline & 4K Export" },
  { src: "/images/capcut-pro/mobile-editor-6.webp", label: "Pro Auto Captions" },
  { src: "/images/capcut-pro/mobile-editor-2.webp", label: "AutoCut AI Reels" },
  { src: "/images/capcut-pro/mobile-editor-5.webp", label: "AI Background Cutout" },
  { src: "/images/capcut-pro/mobile-editor-1.webp", label: "AI Video & Photo Magic" },
  { src: "/images/capcut-pro/mobile-editor-4.webp", label: "AI Voice & Dialogue" },
  { src: "/images/capcut-pro/mobile-editor-3.webp", label: "AI Auto Translator" },
  { src: "/products/1794910741174-capcut_pro_.webp", label: "CapCut Pro Ultra APK" },
]

const WINDOWS_SCREENS: ScreenItem[] = [
  { src: "/images/capcut-pro/win-live-editor.jpg", label: "Multi-Track Timeline & Color Wheels" },
  { src: "/images/capcut-pro/win-editor-1.webp", label: "Windows Pro Effects Workspace" },
  { src: "/images/capcut-pro/capcut-pc-1.webp", label: "Pro Color Grading Studio" },
  { src: "/images/capcut-pro/capcut-pc-2.webp", label: "Filters, Transitions & Text FX" },
]

const WHATSAPP_PROOFS: ScreenItem[] = [
  { src: "/products/1794910433034-user_feedback_2.webp", label: "Lifetime Access Activated" },
  { src: "/products/1794910408954-user_feedback_.webp", label: "Direct Drive + APK Link" },
  { src: "/images/capcut-pro/proof-wa-1.jpg", label: "Android Working Smoothly" },
  { src: "/images/capcut-pro/proof-wa-2.jpg", label: "No VPN Issue Fixed" },
  { src: "/images/capcut-pro/proof-wa-3.jpg", label: "Fast Support Resolved" },
  { src: "/images/capcut-pro/proof-wa-4.jpg", label: "All Pro Features Unlocked" },
]

const BONUS_PREVIEWS = [
  { src: "/images/capcut-pro/bonus-fx.webp", label: "2,000+ FX" },
  { src: "/images/capcut-pro/bonus-transitions.webp", label: "800+ Transitions" },
  { src: "/images/capcut-pro/bonus-luts.webp", label: "200+ LUTs" },
  { src: "/images/capcut-pro/bonus-sfx.webp", label: "3,000+ SFX" },
]

const USER_REVIEWS = [
  {
    name: "Arjun Verma",
    city: "Lucknow",
    device: "Android + Windows",
    text: "Pehle har baar VPN connect karna padta tha aur export fail hota tha. Ye bina VPN ke mast chal raha hai phone aur laptop dono pe!",
  },
  {
    name: "Riya Sharma",
    city: "Mumbai",
    device: "Android Mobile",
    text: "Got the download link in 10 seconds after UPI payment. Auto Captions and all Pro effects are unlocked with zero watermark.",
  },
  {
    name: "Mohit Patel",
    city: "Ahmedabad",
    device: "Windows PC",
    text: "Windows 11 pe CapCut Pro smooth chal raha hai without VPN, aur saath me Filmora 15 + 70GB editing bundle free mil gaya. Total paisa vasool!",
  },
  {
    name: "Karanpreet Singh",
    city: "Chandigarh",
    device: "Android + Windows",
    text: "Best deal for reel creators. No monthly fee — one-time payment and WhatsApp support helped me install in 2 minutes.",
  },
  {
    name: "Sneha Nair",
    city: "Kochi",
    device: "Windows PC",
    text: "Everything works genuinely — 4K 60fps export, LUTs, and the sound effects bundle are super useful for my daily client reels.",
  },
  {
    name: "Deepak Yadav",
    city: "Jaipur",
    device: "Android Mobile",
    text: "Bhai sach me bina VPN ke open ho gaya! Old app delete karke install kiya aur saare Pro templates aur effects chal rahe hain.",
  },
]

const FAQS = [
  {
    q: "Does CapCut Pro work in India without VPN?",
    a: "Yes — both Windows & Android versions run smoothly in India without any VPN.",
  },
  {
    q: "Do I get both Windows PC and Android Mobile?",
    a: "Yes — one order unlocks both Windows Desktop and Android Pro files.",
  },
  {
    q: "Are the 70GB+ Editing Bundle & Filmora 15 AI really FREE?",
    a: "Yes — both bonuses (worth ₹5,499) are included free in your instant delivery link.",
  },
  {
    q: "How fast will I get access after UPI payment?",
    a: "Instantly on the order confirmation page + Email + WhatsApp.",
  },
]

const RECENT_BUYERS = [
  { name: "Aarav S.", city: "Mumbai", time: "Just now" },
  { name: "Rohan K.", city: "Delhi", time: "2m ago" },
  { name: "Priya M.", city: "Bengaluru", time: "4m ago" },
  { name: "Vikash T.", city: "Jaipur", time: "6m ago" },
]

function ZoomModal({
  images,
  startIdx,
  onClose,
}: {
  images: ScreenItem[]
  startIdx: number
  onClose: () => void
}) {
  const [idx, setIdx] = useState(startIdx)
  const go = useCallback(
    (d: number) => setIdx((i) => (i + d + images.length) % images.length),
    [images.length]
  )

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowLeft") go(-1)
      if (e.key === "ArrowRight") go(1)
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [onClose, go])

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/92 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        className="absolute top-3 right-3 h-10 w-10 bg-white/15 hover:bg-white/25 text-white rounded-full flex items-center justify-center z-20"
        aria-label="Close preview"
      >
        <X className="h-5 w-5" />
      </button>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              go(-1)
            }}
            className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 h-10 w-10 bg-white/15 hover:bg-white/25 text-white rounded-full flex items-center justify-center z-20"
            aria-label="Previous image"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              go(1)
            }}
            className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 h-10 w-10 bg-white/15 hover:bg-white/25 text-white rounded-full flex items-center justify-center z-20"
            aria-label="Next image"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div
        className="max-h-[82vh] max-w-[94vw] flex flex-col items-center gap-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={images[idx]?.src}
          alt={images[idx]?.label || "Screenshot preview"}
          className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
        />
        <span className="px-3.5 py-1 rounded-full bg-white/10 text-white text-xs font-semibold">
          {images[idx]?.label} ({idx + 1}/{images.length})
        </span>
      </div>
    </div>
  )
}

export function CapcutLandingClient({
  initialProduct,
  bonusProducts = CAPCUT_BONUS_FALLBACKS,
}: {
  initialProduct: Product
  bonusProducts?: Product[]
}) {
  const router = useRouter()
  const { replaceCartWithBonuses } = useCart()

  // Hide global floating store widgets when CapCut landing funnel is active (works on both /capcut-pro and /products/capcut-pro)
  useEffect(() => {
    document.body.dataset.capcutLanding = "1"
    return () => {
      delete document.body.dataset.capcutLanding
    }
  }, [])

  // Live product state synced with DB / Admin Panel
  const [liveProduct, setLiveProduct] = useState<Product>(initialProduct)
  const [heroMedia, setHeroMedia] = useState<"combo" | "video">("combo")
  const [zoomData, setZoomData] = useState<{ images: ScreenItem[]; startIdx: number } | null>(null)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [isCheckingOut, setIsCheckingOut] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/products/${encodeURIComponent(initialProduct.slug || initialProduct.id)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !data.id) return
        setLiveProduct((prev) => ({
          ...prev,
          ...data,
          price: data.price !== undefined && data.price !== null ? Number(data.price) : prev.price,
          originalPrice:
            data.originalPrice !== undefined && data.originalPrice !== null
              ? Number(data.originalPrice)
              : null,
          enableDiscountPopup: Boolean(data.enableDiscountPopup),
          discountPopupType: data.discountPopupType || prev.discountPopupType || "percentage",
          discountPopupPercent: Number(data.discountPopupPercent ?? prev.discountPopupPercent ?? 50),
          discountPopupAmount: Number(data.discountPopupAmount ?? prev.discountPopupAmount ?? 0),
          discountPopupCoupon: data.discountPopupCoupon || prev.discountPopupCoupon || "SAVE50",
          discountPopupTimerMinutes: Number(
            data.discountPopupTimerMinutes ?? prev.discountPopupTimerMinutes ?? 10
          ),
          discountPopupDelaySeconds: Number(
            data.discountPopupDelaySeconds ?? prev.discountPopupDelaySeconds ?? 30
          ),
          discountPopupHeadline: data.discountPopupHeadline ?? prev.discountPopupHeadline ?? "",
          metaPixelId: data.metaPixelId ?? prev.metaPixelId,
          videoUrl: data.videoUrl || prev.videoUrl,
        }))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [initialProduct.id, initialProduct.slug])

  // Top urgency countdown (15 min rolling session timer)
  const [timeLeft, setTimeLeft] = useState(14 * 60 + 47)
  useEffect(() => {
    const key = "gn_capcut_offer_timer"
    let end = Date.now() + 15 * 60 * 1000
    try {
      const saved = sessionStorage.getItem(key)
      if (saved && Number(saved) > Date.now()) end = Number(saved)
      else sessionStorage.setItem(key, String(end))
    } catch {}

    const tick = () => {
      const rem = Math.max(0, Math.floor((end - Date.now()) / 1000))
      setTimeLeft(rem)
      if (rem <= 0) {
        end = Date.now() + 15 * 60 * 1000
        try {
          sessionStorage.setItem(key, String(end))
        } catch {}
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  const minsStr = String(Math.floor(timeLeft / 60)).padStart(2, "0")
  const secsStr = String(timeLeft % 60).padStart(2, "0")

  // Desktop verified buyer toast
  const [buyerIdx, setBuyerIdx] = useState(0)
  const [buyerVisible, setBuyerVisible] = useState(false)
  const [buyerDismissed, setBuyerDismissed] = useState(false)

  useEffect(() => {
    if (buyerDismissed) return
    const t0 = setTimeout(() => setBuyerVisible(true), 5000)
    const interval = setInterval(() => {
      setBuyerVisible(false)
      setTimeout(() => {
        setBuyerIdx((i) => (i + 1) % RECENT_BUYERS.length)
        setBuyerVisible(true)
      }, 600)
    }, 18000)
    return () => {
      clearTimeout(t0)
      clearInterval(interval)
    }
  }, [buyerDismissed])

  useEffect(() => {
    if (!buyerVisible) return
    const hide = setTimeout(() => setBuyerVisible(false), 5000)
    return () => clearTimeout(hide)
  }, [buyerVisible, buyerIdx])

  // Meta Pixel resolution
  const [resolvedPixel, setResolvedPixel] = useState<string | null>(null)
  useEffect(() => {
    let pixel: string | null = null
    try {
      const sp = new URLSearchParams(window.location.search)
      const urlPixel = sp.get("pixel") || sp.get("pixel_id") || sp.get("fb_pixel")
      if (urlPixel && urlPixel.trim().length > 4) {
        pixel = urlPixel.trim()
      } else {
        const stored = sessionStorage.getItem("grabnext_active_pixel")
        if (stored && stored.trim().length > 4) pixel = stored.trim()
      }
    } catch {}
    if (!pixel && liveProduct.metaPixelId) pixel = liveProduct.metaPixelId
    if (pixel) {
      try {
        sessionStorage.setItem("grabnext_active_pixel", pixel)
      } catch {}
      setResolvedPixel(pixel)
    }
  }, [liveProduct.metaPixelId])

  useEffect(() => {
    try {
      trackViewContent(
        {
          content_name: liveProduct.title,
          content_ids: [liveProduct.id],
          contents: [{ id: liveProduct.id, quantity: 1, item_price: liveProduct.price }],
          value: liveProduct.price,
          currency: "INR",
        },
        undefined,
        resolvedPixel
      )
    } catch {}
  }, [liveProduct.id, liveProduct.title, liveProduct.price, resolvedPixel])

  // Admin-controlled discount popup & scoped coupon
  const [showDiscountPopup, setShowDiscountPopup] = useState(false)
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string
    discountedPrice: number
    savings: number
  } | null>(null)
  const appliedRef = useRef(appliedDiscount)
  appliedRef.current = appliedDiscount

  useEffect(() => {
    if (!liveProduct.enableDiscountPopup) {
      setShowDiscountPopup(false)
      setAppliedDiscount(null)
      return
    }
    const saved = readScopedCoupon([liveProduct.id, liveProduct.slug || "capcut-pro"])
    if (!saved?.code) return

    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: saved.code,
        cartTotal: liveProduct.price,
        items: [{ productId: liveProduct.id, slug: liveProduct.slug, price: liveProduct.price, quantity: 1 }],
        couponProductId: liveProduct.id,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.valid) {
          const savings = Math.min(liveProduct.price, Math.max(0, Math.round(Number(data.discountAmount) || 0)))
          setAppliedDiscount({
            code: String(data.code || saved.code).toUpperCase(),
            savings,
            discountedPrice: Math.max(1, liveProduct.price - savings),
          })
        } else {
          clearScopedCoupon()
          setAppliedDiscount(null)
        }
      })
      .catch(() => {})
  }, [liveProduct.id, liveProduct.slug, liveProduct.price, liveProduct.enableDiscountPopup])

  useEffect(() => {
    if (!liveProduct.enableDiscountPopup) return
    const delaySec = Math.max(3, Number(liveProduct.discountPopupDelaySeconds || 30))
    const timer = setTimeout(() => {
      if (!appliedRef.current) setShowDiscountPopup(true)
    }, delaySec * 1000)
    return () => clearTimeout(timer)
  }, [liveProduct.id, liveProduct.enableDiscountPopup, liveProduct.discountPopupDelaySeconds])

  const handleClaimDiscount = (info: {
    code: string
    discountedPrice: number
    savings: number
  }) => {
    setAppliedDiscount({
      code: info.code,
      discountedPrice: info.discountedPrice,
      savings: info.savings,
    })
    setShowDiscountPopup(false)
    saveScopedCoupon(info.code, liveProduct.id)
    toast({
      title: `Coupon ${info.code} Applied!`,
      description: `Instant ₹${info.savings} OFF unlocked — Now ₹${info.discountedPrice}!`,
    })
  }

  const basePrice = Number(liveProduct.price)
  const displayPrice = appliedDiscount ? appliedDiscount.discountedPrice : basePrice
  const compareAtPrice =
    liveProduct.originalPrice && liveProduct.originalPrice > displayPrice
      ? Number(liveProduct.originalPrice)
      : Math.max(basePrice * 2, 999)
  const discountPct =
    compareAtPrice > displayPrice
      ? Math.round(((compareAtPrice - displayPrice) / compareAtPrice) * 100)
      : 0
  const totalStackValue = compareAtPrice + 2999 + 2500

  const handleBuyNow = () => {
    if (isCheckingOut) return
    setIsCheckingOut(true)
    const resolvedBonuses =
      Array.isArray(bonusProducts) && bonusProducts.length > 0
        ? bonusProducts
        : CAPCUT_BONUS_FALLBACKS
    replaceCartWithBonuses(liveProduct, resolvedBonuses, false)
    try {
      trackAddToCart(
        {
          content_name: liveProduct.title,
          content_ids: [liveProduct.id],
          contents: [{ id: liveProduct.id, quantity: 1, item_price: displayPrice }],
          value: displayPrice,
          currency: "INR",
        },
        undefined,
        resolvedPixel
      )
    } catch {}
    router.push("/checkout")
  }

  const videoInfo = getVideoInfo(liveProduct.videoUrl)
  const currentBuyer = RECENT_BUYERS[buyerIdx]
  const whatsappHelpUrl = `https://wa.me/917500167987?text=${encodeURIComponent(
    "Hi GrabNext, I want CapCut Pro (Windows + Android, Without VPN) + Free Editing Bundle & Filmora 15!"
  )}`

  return (
    <div className="min-h-screen bg-[#fdfbf7] text-slate-900 font-sans selection:bg-purple-600 selection:text-white pb-20 md:pb-0">
      {/* 1. COMPACT TOP OFFER BAR (NO WEBSITE HEADER) */}
      <div className="sticky top-0 z-40 bg-gradient-to-r from-purple-700 via-pink-600 to-orange-500 text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 flex items-center justify-center gap-2 sm:gap-4 text-[11px] sm:text-xs font-bold">
          <span className="inline-flex items-center gap-1 bg-white/15 px-2 py-0.5 rounded-full shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-ping" />
            NO VPN • +2 FREE BONUSES
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <span>Ends in</span>
            <span className="inline-flex items-center gap-1 font-mono bg-slate-950/75 text-amber-300 px-1.5 py-0.5 rounded">
              <Clock className="h-3 w-3" />
              {minsStr}:{secsStr}
            </span>
          </span>
          <button
            type="button"
            onClick={handleBuyNow}
            className="hidden sm:inline-flex items-center gap-1 bg-white text-purple-800 hover:bg-amber-300 hover:text-slate-950 px-3 py-0.5 rounded-full text-[11px] font-black transition-colors cursor-pointer"
          >
            Get Access ₹{displayPrice} →
          </button>
        </div>
      </div>

      {/* 2. HERO SECTION (CLEAR FOR FRESH VISITORS + FULL DESKTOP WIDTH) */}
      <section className="bg-gradient-to-b from-white via-[#fdfbf7] to-purple-50/40 pt-4 pb-6 sm:pt-8 sm:pb-10 border-b border-purple-100">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-center">
            {/* Left Info & CTA */}
            <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-3">
              <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-extrabold uppercase tracking-wide">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Works in India • Instant Digital Delivery
              </span>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-950 leading-[1.15]">
                CapCut Pro{" "}
                <span className="bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 bg-clip-text text-transparent">
                  Without VPN
                </span>{" "}
                for Android &amp; Windows
              </h1>

              <p className="text-xs sm:text-sm font-semibold text-slate-600 max-w-md">
                Use CapCut Pro smoothly in India with zero VPN. All Pro effects, 4K 60fps export &amp; 2 Free Bonuses included.
              </p>

              {/* Compact What's Included Chips */}
              <div className="flex flex-wrap justify-center lg:justify-start gap-1.5">
                {["Android APK + Windows PC", "No VPN Needed", "4K No Watermark", "2 Free Bonuses"].map(
                  (chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-800 text-[11px] font-bold px-2.5 py-1 rounded-lg"
                    >
                      <Check className="h-3 w-3 text-emerald-600 stroke-[3]" />
                      {chip}
                    </span>
                  )
                )}
              </div>

              {/* Mobile-Inline Hero Preview */}
              <div className="w-full lg:hidden pt-1">
                <HeroMediaCard
                  heroMedia={heroMedia}
                  setHeroMedia={setHeroMedia}
                  videoInfo={videoInfo}
                  onZoom={() =>
                    setZoomData({
                      images: [
                        { src: "/images/capcut-pro/hero-combo.jpg", label: "CapCut Pro Windows + Android (No VPN)" },
                        ...ANDROID_SCREENS,
                        ...WINDOWS_SCREENS,
                      ],
                      startIdx: 0,
                    })
                  }
                />
              </div>

              {/* Compact Price + Transparent Satisfaction Seal */}
              <div className="w-full bg-white border border-purple-200 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
                <div className="text-left">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-slate-950">
                      ₹{displayPrice}
                    </span>
                    {compareAtPrice > displayPrice && (
                      <span className="text-sm text-slate-400 line-through font-bold">
                        ₹{compareAtPrice}
                      </span>
                    )}
                    {discountPct > 0 && (
                      <span className="bg-emerald-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded">
                        {discountPct}% OFF
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-purple-700 leading-tight mt-0.5">
                    {appliedDiscount
                      ? `Coupon ${appliedDiscount.code} Applied • Lifetime Access`
                      : "One-Time Payment • + 70GB Bundle & Filmora 15 FREE"}
                  </p>
                </div>

                <img
                  src="/images/capcut-pro/satisfaction-badge.png"
                  alt="100% Customer Satisfaction Guarantee"
                  className="h-11 w-11 sm:h-12 sm:w-12 object-contain shrink-0"
                />
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isCheckingOut}
                className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 hover:brightness-105 active:scale-[0.99] text-white font-black text-sm sm:text-base shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Zap className="h-4 w-4 sm:h-5 sm:w-5 fill-amber-300 text-amber-300 shrink-0" />
                <span>
                  {isCheckingOut
                    ? "OPENING CHECKOUT..."
                    : `GET INSTANT ACCESS • ₹${displayPrice}`}
                </span>
              </button>

              {/* Transparent UPI Payment Strip + Transparent Trust Badges Strip */}
              <div className="w-full flex flex-col items-center lg:items-start gap-2.5 pt-0.5">
                <img
                  src="/images/capcut-pro/upi-badges-clean.png"
                  alt="Paytm, GPay, UPI, PhonePe, Visa, RuPay Accepted"
                  className="w-full max-w-[250px] h-auto object-contain"
                />
                <img
                  src="/images/capcut-pro/trust-badges-strip.png"
                  alt="100% Safe Checkout, Instant Digital Delivery, Lifetime Validity No VPN, 4.9 Rated"
                  className="w-full max-w-[300px] sm:max-w-[350px] h-auto object-contain"
                />
              </div>
            </div>

            {/* Desktop Hero Visual Column */}
            <div className="hidden lg:block lg:col-span-7">
              <HeroMediaCard
                heroMedia={heroMedia}
                setHeroMedia={setHeroMedia}
                videoInfo={videoInfo}
                isDesktop
                onZoom={() =>
                  setZoomData({
                    images: [
                      { src: "/images/capcut-pro/hero-combo.jpg", label: "CapCut Pro Windows + Android (No VPN)" },
                      ...ANDROID_SCREENS,
                      ...WINDOWS_SCREENS,
                    ],
                    startIdx: 0,
                  })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. STRUGGLING WITH VPN? -> NOW USE WITHOUT VPN SECTION */}
      <section className="py-7 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-6 lg:p-8">
          <div className="text-center space-y-1.5 mb-4 sm:mb-6">
            <span className="inline-block bg-rose-50 border border-rose-200 text-rose-700 text-[10px] sm:text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full">
              No More &ldquo;No Internet Connection&rdquo; Errors
            </span>
            <h2 className="text-lg sm:text-2xl lg:text-3xl font-black text-slate-950">
              Struggling to Connect VPN? Now Edit Without VPN!
            </h2>
          </div>

          <button
            type="button"
            onClick={() =>
              setZoomData({
                images: [
                  {
                    src: "/images/capcut-pro/vpn-vs-novpn.png",
                    label: "Before: Using VPN vs Now: CapCut Pro Without VPN",
                  },
                ],
                startIdx: 0,
              })
            }
            className="group relative block w-full max-w-5xl mx-auto rounded-2xl overflow-hidden cursor-zoom-in"
          >
            <img
              src="/images/capcut-pro/vpn-vs-novpn.png"
              alt="Before using VPN vs Now CapCut Pro running smoothly in India without VPN"
              loading="lazy"
              className="w-full h-auto object-contain rounded-2xl group-hover:scale-[1.01] transition-transform duration-300"
            />
            <span className="absolute top-2 right-2 bg-slate-950/70 text-white text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
              <ZoomIn className="h-3 w-3" /> Zoom
            </span>
          </button>
        </div>
      </section>

      {/* 4. ANDROID MOBILE LIVE SCREENSHOTS (SEPARATE SECTION) */}
      <section className="py-6 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-lg sm:text-2xl font-black text-slate-950 leading-tight">
                Android Mobile Live Screenshots
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                Swipe on phone or tap any screen to zoom
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black bg-emerald-600 text-white px-2.5 py-0.5 rounded-full shrink-0">
            ANDROID APK • NO VPN
          </span>
        </div>

        {/* Mobile: horizontal swipe strip | Desktop: full-width 4-col grid */}
        <div className="flex lg:grid lg:grid-cols-4 gap-3.5 overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-2 scrollbar-hide">
          {ANDROID_SCREENS.map((shot, idx) => (
            <button
              key={shot.src}
              type="button"
              onClick={() => setZoomData({ images: ANDROID_SCREENS, startIdx: idx })}
              className="w-[165px] sm:w-[190px] lg:w-auto shrink-0 snap-start group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-emerald-400 transition-all text-left flex flex-col cursor-zoom-in"
            >
              <div className="relative w-full h-56 sm:h-64 lg:h-72 bg-slate-950 overflow-hidden">
                <img
                  src={shot.src}
                  alt={shot.label}
                  loading="lazy"
                  className="w-full h-full object-contain p-1.5 group-hover:scale-[1.03] transition-transform duration-300"
                />
                <span className="absolute bottom-2 right-2 bg-black/65 text-white p-1 rounded-full">
                  <ZoomIn className="h-3 w-3" />
                </span>
              </div>
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex items-center justify-between gap-1">
                <span className="font-bold text-[11px] sm:text-xs text-slate-900 line-clamp-1">
                  {shot.label}
                </span>
                <span className="text-[10px] font-black text-emerald-600 shrink-0">PRO</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 5. WINDOWS PC LIVE SCREENSHOTS (SEPARATE SECTION) */}
      <section className="py-6 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-200/70">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Monitor className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-lg sm:text-2xl font-black text-slate-950 leading-tight">
                Windows PC Live Screenshots
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                Full desktop multi-track editor • Tap to zoom
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black bg-blue-600 text-white px-2.5 py-0.5 rounded-full shrink-0">
            WINDOWS 10/11
          </span>
        </div>

        {/* Mobile: horizontal swipe strip | Desktop: clean 2x2 wide grid */}
        <div className="flex sm:grid sm:grid-cols-2 gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-2 scrollbar-hide">
          {WINDOWS_SCREENS.map((shot, idx) => (
            <button
              key={shot.src}
              type="button"
              onClick={() => setZoomData({ images: WINDOWS_SCREENS, startIdx: idx })}
              className="w-[285px] sm:w-auto shrink-0 snap-start group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-blue-400 transition-all text-left flex flex-col cursor-zoom-in"
            >
              <div className="relative w-full aspect-video bg-slate-950 overflow-hidden">
                <img
                  src={shot.src}
                  alt={shot.label}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
                <span className="absolute bottom-2 right-2 bg-black/70 text-white p-1.5 rounded-full">
                  <ZoomIn className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-1">
                  {shot.label}
                </span>
                <span className="text-[10px] font-black text-blue-600 shrink-0">PC PRO ✓</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 6. FREE BONUSES VALUE STACK (FULL DESKTOP GRID + COMPACT MOBILE) */}
      <section className="py-8 sm:py-12 bg-gradient-to-b from-purple-50/70 via-white to-orange-50/40 border-y border-purple-100 px-3.5 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="text-center space-y-1.5">
            <span className="inline-flex items-center gap-1 bg-emerald-600 text-white text-[10px] sm:text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full">
              <Gift className="h-3.5 w-3.5" /> Free Bonuses Worth ₹5,499
            </span>
            <h2 className="text-xl sm:text-3xl font-black text-slate-950">
              Get 2 Pro Bonuses FREE With CapCut Pro Today
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Combo Stack Visual + Total Summary */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-white rounded-2xl border-2 border-purple-500 shadow-lg p-4 sm:p-5">
              <img
                src="/images/capcut-pro/combo-bonus-stack.jpg"
                alt="CapCut Pro + Free 70GB Video Editing Bundle + Free Filmora 15 AI"
                loading="lazy"
                className="w-full h-auto rounded-xl object-contain border border-purple-100"
              />

              <div className="space-y-1.5 text-xs sm:text-sm font-bold text-slate-700">
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span>1. CapCut Pro (Android + Windows, No VPN)</span>
                  <span className="line-through text-slate-400">₹{compareAtPrice}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span>2. 70GB+ Mega Video Editing Bundle</span>
                  <span className="text-emerald-600 font-black">FREE (₹2,999)</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span>3. Filmora 15 + AI Features (2026)</span>
                  <span className="text-emerald-600 font-black">FREE (₹2,500)</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-500 font-bold">Total Value ₹{totalStackValue}</span>
                  <span className="text-2xl font-black text-purple-700">
                    Today: ₹{displayPrice}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleBuyNow}
                className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 hover:brightness-105 text-white font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
                <span>UNLOCK ALL 3 AT ₹{displayPrice}</span>
              </button>
            </div>

            {/* Right: Bonus #1 + Bonus #2 */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Bonus #1: 70GB+ Editing Bundle (/editing) */}
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs overflow-hidden flex flex-col">
                <div className="bg-emerald-600 text-white px-4 py-2 flex items-center justify-between text-xs font-black">
                  <span>🎁 BONUS #1: 70GB+ BUNDLE</span>
                  <span className="bg-amber-300 text-slate-950 px-2 py-0.5 rounded-full text-[10px]">
                    FREE
                  </span>
                </div>

                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-2 gap-2">
                    <img
                      src="/images/capcut-pro/editing-bundle-hero.webp"
                      alt="70GB Editing Bundle"
                      loading="lazy"
                      className="w-full h-28 sm:h-32 object-contain bg-slate-50 rounded-xl border border-slate-100 p-1"
                    />
                    <img
                      src="/products/1789566947867-product-cf1b233a.webp"
                      alt="30+ Asset Packs"
                      loading="lazy"
                      className="w-full h-28 sm:h-32 object-contain bg-slate-50 rounded-xl border border-slate-100 p-1"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {BONUS_PREVIEWS.map((b) => (
                      <div key={b.label} className="rounded-lg border border-slate-200 overflow-hidden bg-white">
                        <img src={b.src} alt={b.label} loading="lazy" className="w-full aspect-square object-cover" />
                        <span className="block text-[9px] font-bold text-slate-800 text-center py-1 px-0.5 truncate">
                          {b.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                    <span className="font-bold text-slate-600">10,000+ Fonts • Overlays</span>
                    <Link href="/editing" target="_blank" className="font-extrabold text-purple-600 hover:underline">
                      Preview Bundle →
                    </Link>
                  </div>
                </div>
              </div>

              {/* Bonus #2: Filmora 15 + AI Features */}
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-xs overflow-hidden flex flex-col">
                <div className="bg-purple-600 text-white px-4 py-2 flex items-center justify-between text-xs font-black">
                  <span>🎁 BONUS #2: FILMORA 15 AI</span>
                  <span className="bg-amber-300 text-slate-950 px-2 py-0.5 rounded-full text-[10px]">
                    FREE
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col items-center justify-between gap-3">
                  <img
                    src="/images/capcut-pro/filmora-15-box.webp"
                    alt="Filmora 15 + AI Features"
                    loading="lazy"
                    className="w-full max-h-56 object-contain rounded-xl"
                  />

                  <div className="w-full grid grid-cols-2 gap-1.5">
                    {["Windows + Android", "AI Smart Cutout", "4K Export", "Pre-Activated"].map((feat) => (
                      <span
                        key={feat}
                        className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] sm:text-[11px] font-extrabold text-center py-1.5 rounded-lg"
                      >
                        ✓ {feat}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. VERIFIED WHATSAPP PROOFS */}
      <section className="py-7 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg sm:text-2xl font-black text-slate-950">
              Verified WhatsApp Proofs
            </h2>
            <p className="text-[11px] font-semibold text-slate-500">
              Real customer delivery &amp; setup screenshots
            </p>
          </div>
          <span className="text-[10px] font-black bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full shrink-0">
            4,800+ USERS
          </span>
        </div>

        <div className="flex lg:grid lg:grid-cols-6 gap-3 overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-2 scrollbar-hide">
          {WHATSAPP_PROOFS.map((proof, idx) => (
            <button
              key={proof.src}
              type="button"
              onClick={() => setZoomData({ images: WHATSAPP_PROOFS, startIdx: idx })}
              className="w-[145px] lg:w-auto shrink-0 snap-start group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:border-emerald-400 transition-all flex flex-col cursor-zoom-in"
            >
              <div className="relative w-full h-44 lg:h-52 bg-slate-100 overflow-hidden">
                <img
                  src={proof.src}
                  alt={proof.label}
                  loading="lazy"
                  className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                />
                <span className="absolute bottom-1.5 right-1.5 bg-black/65 text-white p-1 rounded-full">
                  <ZoomIn className="h-3 w-3" />
                </span>
              </div>
              <span className="px-2 py-1.5 text-[10px] font-extrabold text-emerald-700 text-center bg-emerald-50/70 border-t border-emerald-100 w-full truncate">
                ✔ {proof.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 8. USER REVIEWS (ENGLISH + HINGLISH MIX) */}
      <section className="py-7 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-200/70">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg sm:text-2xl font-black text-slate-950">
              Customer Reviews (4.9★ Rated)
            </h2>
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
              Verified Indian creators using Android &amp; Windows without VPN
            </p>
          </div>
          <div className="flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 rounded-full text-[11px] font-extrabold">
            <ShieldCheck className="h-3.5 w-3.5" /> 100% Verified Buyers
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {USER_REVIEWS.map((rev) => (
            <div
              key={rev.name}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-100 px-2 py-0.5 rounded-full">
                    {rev.device}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                  &ldquo;{rev.text}&rdquo;
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                <span className="font-black text-slate-900">
                  {rev.name} <span className="font-semibold text-slate-400">• {rev.city}</span>
                </span>
                <span className="font-bold text-emerald-600">✔ Verified</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 9. TRANSPARENT TRUST & GUARANTEE BAR */}
      <section className="py-7 sm:py-10 bg-white border-y border-slate-200 px-3.5 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-4">
          <div className="flex items-center justify-center gap-5">
            <img
              src="/images/capcut-pro/guarantee-seal.png"
              alt="100% Verified Guarantee"
              loading="lazy"
              className="h-16 w-16 sm:h-20 sm:w-20 object-contain"
            />
            <img
              src="/images/capcut-pro/satisfaction-badge.png"
              alt="100% Satisfaction Guarantee"
              loading="lazy"
              className="h-16 w-16 sm:h-20 sm:w-20 object-contain"
            />
          </div>

          <img
            src="/images/capcut-pro/trust-badges-strip.png"
            alt="Safe Checkout, Instant Delivery, Lifetime Validity, 4.9 Rated"
            loading="lazy"
            className="w-full max-w-[300px] sm:max-w-[380px] h-auto object-contain"
          />

          <button
            type="button"
            onClick={handleBuyNow}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 hover:brightness-105 text-white font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
            <span>GET CAPCUT PRO + 2 FREE BONUSES • ₹{displayPrice}</span>
          </button>
        </div>
      </section>

      {/* 10. COMPACT FAQ */}
      <section className="py-7 sm:py-10 px-3.5 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <h2 className="text-lg sm:text-2xl font-black text-center text-slate-950 mb-4">
          Quick Questions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx
            return (
              <div key={faq.q} className="bg-white border border-slate-200 rounded-xl overflow-hidden h-fit">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left font-bold text-xs sm:text-sm text-slate-900 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-purple-600" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-3 text-xs text-slate-600 border-t border-slate-100 pt-2">
                    {faq.a}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 11. MINIMAL FOOTER */}
      <footer className="bg-slate-900 text-slate-300 py-7 px-4 border-t border-slate-800">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-2.5">
          <img src="/logo.webp" alt="GrabNext" className="h-7 w-auto object-contain brightness-110" />
          <div className="flex flex-wrap justify-center gap-3 text-[11px] font-semibold text-slate-400">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <span>•</span>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <span>•</span>
            <Link href="/refund" className="hover:text-white">Refund Policy</Link>
            <span>•</span>
            <a href={whatsappHelpUrl} target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400">
              WhatsApp Support
            </a>
          </div>
          <p className="text-[10px] text-slate-500">
            © {new Date().getFullYear()} GrabNext Digital Store • XPay Secured
          </p>
        </div>
      </footer>

      {/* FLOATING WHATSAPP */}
      <a
        href={whatsappHelpUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-16 md:bottom-5 right-3.5 z-40 flex items-center gap-1.5 bg-[#25D366] hover:bg-[#1ebe5a] text-white font-extrabold text-xs px-3 py-2 rounded-full shadow-lg border border-white/40 transition-transform hover:scale-105"
      >
        <MessageCircle className="h-4 w-4 fill-white text-white" />
        <span className="hidden sm:inline">WhatsApp Help</span>
      </a>

      {/* DESKTOP VERIFIED BUYER TOAST */}
      {!buyerDismissed && buyerVisible && (
        <div className="hidden md:flex fixed bottom-5 left-5 z-40 max-w-[270px] bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-2.5 shadow-xl items-center gap-2.5">
          <img
            src="/products/1789566923095-product-c5c2cd16.webp"
            alt="CapCut Pro"
            className="h-9 w-9 rounded-lg object-contain bg-slate-50 shrink-0"
          />
          <div className="min-w-0 pr-3">
            <p className="text-[11px] font-bold text-slate-900 truncate">
              {currentBuyer.name} • {currentBuyer.city}
            </p>
            <p className="text-[10px] font-semibold text-purple-700 truncate">
              CapCut Pro + 2 Free Bonuses
            </p>
            <span className="text-[9px] font-bold text-emerald-600">
              ✔ Verified • {currentBuyer.time}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBuyerDismissed(true)}
            className="absolute top-1.5 right-1.5 text-slate-400 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* STICKY MOBILE BUY BAR */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-purple-200 px-3 py-2 shadow-[0_-4px_18px_rgba(15,23,42,0.1)] flex items-center justify-between gap-2.5">
        <div className="flex flex-col">
          <span className="text-[9px] font-black text-emerald-600 uppercase flex items-center gap-0.5">
            <Tag className="h-2.5 w-2.5" /> +2 Free Bonuses
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-black text-slate-950">₹{displayPrice}</span>
            {compareAtPrice > displayPrice && (
              <span className="text-[11px] text-slate-400 line-through font-bold">₹{compareAtPrice}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={handleBuyNow}
          className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white font-black text-xs shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
        >
          <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
          <span>BUY NOW • ₹{displayPrice}</span>
        </button>
      </div>

      {/* ZOOM LIGHTBOX */}
      {zoomData && (
        <ZoomModal
          images={zoomData.images}
          startIdx={zoomData.startIdx}
          onClose={() => setZoomData(null)}
        />
      )}

      {/* ADMIN-CONTROLLED PRODUCT DISCOUNT POPUP */}
      {liveProduct.enableDiscountPopup && (
        <ProductDiscountPopup
          product={liveProduct}
          isOpen={showDiscountPopup}
          onClose={() => setShowDiscountPopup(false)}
          onClaim={handleClaimDiscount}
        />
      )}
    </div>
  )
}

function HeroMediaCard({
  heroMedia,
  setHeroMedia,
  videoInfo,
  onZoom,
  isDesktop = false,
}: {
  heroMedia: "combo" | "video"
  setHeroMedia: (m: "combo" | "video") => void
  videoInfo: ReturnType<typeof getVideoInfo>
  onZoom: () => void
  isDesktop?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => setHeroMedia("combo")}
          className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 transition-all cursor-pointer ${
            heroMedia === "combo"
              ? "bg-slate-900 text-white shadow-xs"
              : "bg-white text-slate-700 border border-slate-200"
          }`}
        >
          <Monitor className="h-3.5 w-3.5" /> Devices Preview
        </button>
        {videoInfo && (
          <button
            type="button"
            onClick={() => setHeroMedia("video")}
            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 transition-all cursor-pointer ${
              heroMedia === "video"
                ? "bg-red-600 text-white shadow-xs"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Live Demo Video
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl p-1.5 sm:p-2.5 border border-slate-200 shadow-lg">
        {heroMedia === "combo" ? (
          <button
            type="button"
            onClick={onZoom}
            className="group relative block w-full overflow-hidden rounded-xl cursor-zoom-in"
          >
            <img
              src="/images/capcut-pro/hero-combo.jpg"
              alt="CapCut Pro Windows and Android Without VPN"
              className={`w-full object-cover rounded-xl ${
                isDesktop ? "max-h-[420px]" : "max-h-[240px] sm:max-h-[340px]"
              }`}
            />
            <span className="absolute top-2 right-2 bg-slate-950/75 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
              <ZoomIn className="h-3 w-3" /> Zoom
            </span>
          </button>
        ) : (
          videoInfo && (
            <div className="flex justify-center bg-slate-950 rounded-xl p-2">
              <div className="w-full max-w-[240px] aspect-[9/16] rounded-lg overflow-hidden">
                <iframe
                  src={videoInfo.embedUrl}
                  title="CapCut Pro Without VPN Demo"
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          )
        )}
      </div>
    </div>
  )
}
