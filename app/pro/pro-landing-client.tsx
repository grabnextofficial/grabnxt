"use client"

import { useState, useEffect, useRef, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus_Jakarta_Sans, Manrope } from "next/font/google"
import {
  ArrowRight,
  Blend,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Film,
  Infinity as InfinityIcon,
  LayoutTemplate,
  Mail,
  Menu,
  Monitor,
  Plus,
  ShieldOff,
  Smartphone,
  Sparkles,
  UserX,
  Wand2,
  X,
  Zap,
  ZoomIn,
} from "lucide-react"
import { useCart } from "@/contexts/cart-context"
import { Product } from "@/lib/types"
import { trackViewContent, trackAddToCart } from "@/lib/pixel"
import { saveScopedCoupon, readScopedCoupon, clearScopedCoupon } from "@/lib/coupon-session"
import { ProductDiscountPopup } from "@/components/product-discount-popup"
import { toast } from "@/hooks/use-toast"
import "./pro.css"

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
})

const NAV_LINKS: [string, string][] = [
  ["Home", "#home"],
  ["Features", "#features"],
  ["How It Works", "#how-it-works"],
  ["Compatibility", "#compatibility"],
  ["FAQ", "#faq"],
]

const GALLERY_ITEMS = [
  { src: "/images/pro/pro_features.webp", title: "All Pro Features Unlocked" },
  { src: "/images/pro/ai_tools.webp", title: "AI Editing Tools" },
  { src: "/images/capcut-pro/win-live-editor.jpg", title: "Premium Effects" },
  { src: "/images/pro/templates.webp", title: "Trending Templates" },
  { src: "/images/pro/export_screen.webp", title: "No Export Errors" },
]

const USER_PROOF_ITEMS = [
  {
    src: "/images/capcut-pro/proof-wa-1.jpg",
    alt: "Customer review about Android installation and fast setup",
  },
  {
    src: "/images/capcut-pro/proof-wa-2.jpg",
    alt: "Customer review confirming CapCut Pro works smoothly without VPN",
  },
  {
    src: "/products/1794910408954-user_feedback_.webp",
    alt: "Customer review about direct installation link and instant support",
  },
]

// WebGL Chroma Key constants matching the green screen phone mockup
const VIDEO_W = 480
const VIDEO_H = 854
const CHROMA_KEY_RGB: [number, number, number] = [87 / 255, 239 / 255, 34 / 255]
const VERT_SRC = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.)*.5,(1.-p.y)*.5);gl_Position=vec4(p,0.,1.);}`
const FRAG_SRC = `precision mediump float;varying vec2 uv;uniform sampler2D t;uniform vec3 k;
vec2 cc(vec3 c){return vec2(-.169*c.r-.331*c.g+.5*c.b,.5*c.r-.419*c.g-.081*c.b);}
void main(){vec3 c=texture2D(t,uv).rgb;float d=distance(cc(c),cc(k));
float a=smoothstep(.10,.20,d);
float spill=c.g-max(c.r,c.b);if(spill>0.){c.g=max(c.r,c.b)+spill*a*.15;}
gl_FragColor=vec4(c*a,a);}`

function ChromaKeyPhoneMockup({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return

    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true })
    if (!gl) {
      setWebglFailed(true)
      return
    }

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }

    const program = gl.createProgram()
    const vs = compileShader(gl.VERTEX_SHADER, VERT_SRC)
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!program || !vs || !fs) {
      setWebglFailed(true)
      return
    }

    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    gl.useProgram(program)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const posLoc = gl.getAttribLocation(program, "p")
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
    gl.uniform3fv(gl.getUniformLocation(program, "k"), CHROMA_KEY_RGB)

    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.viewport(0, 0, VIDEO_W, VIDEO_H)

    let rafId = 0
    let active = true

    const renderFrame = () => {
      if (!active) return
      if (video.readyState >= 2) {
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        } catch {}
      }
      const anyVideo = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number
      }
      if (anyVideo.requestVideoFrameCallback) {
        anyVideo.requestVideoFrameCallback(renderFrame)
      } else {
        rafId = requestAnimationFrame(renderFrame)
      }
    }
    renderFrame()

    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        video.play().catch(() => {})
      } else {
        video.pause()
      }
    })
    observer.observe(canvas)

    return () => {
      active = false
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [])

  return (
    <div
      className={`${className.includes("absolute") ? "" : "relative"} shrink-0 aspect-[480/854] ${className}`}
    >
      <video
        ref={videoRef}
        src="/images/pro/phone_mockup_greenscreen.mp4"
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        className={
          webglFailed
            ? "block h-full w-full rounded-[1.8rem] object-cover shadow-2xl"
            : "pointer-events-none absolute h-px w-px opacity-0"
        }
        aria-hidden={!webglFailed}
      />
      {!webglFailed && (
        <canvas
          ref={canvasRef}
          width={VIDEO_W}
          height={VIDEO_H}
          role="img"
          aria-label="CapCut Pro on Android preview"
          className="block h-full w-full [filter:drop-shadow(0_24px_30px_rgba(0,0,0,0.6))]"
        />
      )}
    </div>
  )
}

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight + 60) {
      setShown(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true)
          observer.disconnect()
        }
      },
      { rootMargin: "0px 0px -40px 0px", threshold: 0.05 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      data-shown={shown ? "true" : undefined}
      style={{ transitionDelay: `${delay}ms` }}
      className={`pro-reveal ${className}`}
    >
      {children}
    </div>
  )
}

function SectionHeading({
  eyebrow,
  title,
  sub,
  center = true,
}: {
  eyebrow: string
  title: ReactNode
  sub?: string
  center?: boolean
}) {
  return (
    <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-xl"}>
      <p className="mb-4 text-xs font-bold uppercase tracking-[0.25em] text-[var(--pro-cyan)]">
        {eyebrow}
      </p>
      <h2
        className="text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl"
        style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
      >
        {title}
      </h2>
      {sub && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--pro-muted-fg)] sm:text-base">
          {sub}
        </p>
      )}
    </Reveal>
  )
}

function LaptopMockup({ priority = false }: { priority?: boolean }) {
  return (
    <div className="relative">
      <div className="rounded-t-2xl border border-[var(--pro-border)] bg-[var(--pro-surface)] p-2 pro-shadow-card sm:p-3">
        <img
          src="/images/pro/pro_features.webp"
          alt="CapCut Pro desktop editor with Pro features"
          width={1600}
          height={900}
          fetchPriority={priority ? "high" : undefined}
          loading={priority ? undefined : "lazy"}
          className="aspect-[16/9] w-full rounded-lg object-cover"
        />
      </div>
      <div className="mx-auto h-3 w-[108%] -translate-x-[3.7%] rounded-b-2xl bg-gradient-to-b from-[#1e2744] to-[var(--pro-surface)]" />
    </div>
  )
}

function BrandLogo({ heightClass = "h-11 sm:h-12" }: { heightClass?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-white/95 px-2.5 py-1.5 shadow-sm ${heightClass}`}>
      <img
        src="/logo.webp"
        alt="GrabNext"
        width={180}
        height={48}
        className="block h-full w-auto object-contain"
      />
    </span>
  )
}

function CtaButton({
  children,
  onClick,
  size = "md",
  className = "",
}: {
  children: ReactNode
  onClick: () => void
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const sizeClass =
    size === "sm"
      ? "h-10 px-5 text-sm"
      : size === "lg"
      ? "h-14 sm:h-15 px-8 text-base"
      : "h-13 px-6 text-sm"

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
      className={`group inline-flex cursor-pointer items-center justify-center gap-2 rounded-full pro-bg-cta font-bold tracking-tight text-white pro-shadow-glow transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 ${sizeClass} ${className}`}
    >
      <span>{children}</span>
      <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
    </button>
  )
}

export function ProLandingClient({ initialProduct }: { initialProduct: Product }) {
  const router = useRouter()
  const { replaceCart } = useCart()

  const [liveProduct, setLiveProduct] = useState<Product>(initialProduct)
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [showStickyBar, setShowStickyBar] = useState(false)
  const [galleryIdx, setGalleryIdx] = useState<number | null>(null)
  const [reviewIdx, setReviewIdx] = useState<number | null>(null)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [isCheckingOut, setIsCheckingOut] = useState(false)

  // Admin-controlled discount popup & scoped coupon state
  const [showDiscountPopup, setShowDiscountPopup] = useState(false)
  const [appliedDiscount, setAppliedDiscount] = useState<{
    code: string
    discountedPrice: number
    savings: number
  } | null>(null)
  const appliedRef = useRef(appliedDiscount)
  appliedRef.current = appliedDiscount

  // Hide global GrabNext floating bars cleanly
  useEffect(() => {
    document.body.dataset.capcutLanding = "1"
    return () => {
      delete document.body.dataset.capcutLanding
    }
  }, [])

  // Sync live product pricing & admin settings from API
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
              : prev.originalPrice,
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
        }))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [initialProduct.id, initialProduct.slug])

  // Header scroll glass + mobile sticky CTA bar visibility
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20)
      setShowStickyBar(window.scrollY > 600)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Meta Pixel resolution & ViewContent tracking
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

  // Admin-controlled coupon restore & delayed popup trigger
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

  // Keyboard navigation for Gallery Lightbox
  useEffect(() => {
    if (galleryIdx === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGalleryIdx(null)
      if (e.key === "ArrowRight") setGalleryIdx((i) => ((i ?? 0) + 1) % GALLERY_ITEMS.length)
      if (e.key === "ArrowLeft")
        setGalleryIdx((i) => ((i ?? 0) - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [galleryIdx])

  // Keyboard navigation for Customer Feedback Lightbox
  useEffect(() => {
    if (reviewIdx === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReviewIdx(null)
      if (e.key === "ArrowRight") setReviewIdx((i) => ((i ?? 0) + 1) % USER_PROOF_ITEMS.length)
      if (e.key === "ArrowLeft")
        setReviewIdx((i) => ((i ?? 0) - 1 + USER_PROOF_ITEMS.length) % USER_PROOF_ITEMS.length)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [reviewIdx])

  const basePrice = Number(liveProduct.price) || 149
  const displayPrice = appliedDiscount ? appliedDiscount.discountedPrice : basePrice
  const compareAtPrice =
    liveProduct.originalPrice && liveProduct.originalPrice > displayPrice
      ? Number(liveProduct.originalPrice)
      : Math.max(basePrice * 4, 2600)

  const priceFormatted = `₹${displayPrice.toLocaleString("en-IN")}`
  const compareFormatted = `₹${compareAtPrice.toLocaleString("en-IN")}`

  const handleBuyNow = () => {
    if (isCheckingOut) return
    setIsCheckingOut(true)
    replaceCart(liveProduct, 1, false)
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

  const faqs: [string, string][] = [
    [
      "What is included in CapCut Pro?",
      "CapCut Pro access with premium effects and transitions, AI editing tools, auto captions, cinematic filters, professional templates, and an installation guide for Windows and Android.",
    ],
    [
      "Does this version work without VPN?",
      "Yes. The supplied version is set up to be used without any VPN configuration.",
    ],
    [
      "Is login required?",
      "No. The supplied version can be used without the usual login process.",
    ],
    [
      "Which devices are supported?",
      "Windows PCs and laptops, and Android smartphones. Performance depends on your device's hardware.",
    ],
    [
      "Does it support Windows and Android?",
      "Yes, your purchase includes access for both Windows and Android.",
    ],
    [
      "How will I receive the product?",
      "After successful payment, you'll receive instant access instructions and the step-by-step installation guide directly on screen and via email/WhatsApp.",
    ],
    [
      "How do I install CapCut Pro?",
      "Follow the step-by-step installation guide sent after checkout. It covers both Windows and Android in under 2 minutes.",
    ],
    [
      "Is there any monthly subscription?",
      `No. It's a one-time payment of ${priceFormatted} with lifetime access as described in this offer.`,
    ],
    [
      "What if I face an installation issue?",
      "Message our WhatsApp support (+91 75001 67987) or email support@grabnext.com with your order details and our team will resolve it quickly.",
    ],
  ]

  const heroPillars = [
    {
      num: "01",
      title: "NO VPN REQUIRED",
      desc: "Direct access without complicated VPN configurations.",
      Icon: ShieldOff,
    },
    {
      num: "02",
      title: "NO LOGIN REQUIRED",
      desc: "Get started without the usual login hassle.",
      Icon: UserX,
    },
    {
      num: "03",
      title: "ALL PRO FEATURES",
      desc: "Explore premium effects, transitions, AI tools and templates.",
      Icon: Sparkles,
    },
  ]

  const tickerItems = [
    { Icon: ShieldOff, label: "No VPN Required" },
    { Icon: UserX, label: "No Login Required" },
    { Icon: InfinityIcon, label: "Lifetime Access" },
    { Icon: Monitor, label: "Windows & Android" },
    { Icon: Download, label: "Direct Installation" },
  ]

  const featuresGrid = [
    {
      Icon: Sparkles,
      title: "Premium Effects",
      desc: "Explore premium effects, ready-made shake effects and creative visual styles for your videos.",
    },
    {
      Icon: Wand2,
      title: "Advanced AI Tools",
      desc: "Use AI-powered editing capabilities to simplify your video editing workflow.",
    },
    {
      Icon: Captions,
      title: "Auto Captions",
      desc: "Create captions and subtitles to make your videos more engaging.",
    },
    {
      Icon: Blend,
      title: "Smooth Transitions",
      desc: "Give your videos a professional touch with smooth transitions and creative effects.",
    },
    {
      Icon: Film,
      title: "Cinematic Filters",
      desc: "Enhance your footage with cinematic filters and professional visual treatments.",
    },
    {
      Icon: LayoutTemplate,
      title: "Professional Templates",
      desc: "Get access to ready-to-use templates and creative resources.",
    },
  ]

  const advantageCards = [
    {
      Icon: ShieldOff,
      title: "Works Without VPN",
      desc: "Forget complicated VPN configurations. Get direct access through the supplied installation process.",
    },
    {
      Icon: UserX,
      title: "No Login Required",
      desc: "Skip the usual login process and get started with the supplied version.",
    },
    {
      Icon: Download,
      title: "Direct Installation",
      desc: "Follow the simple installation guide and start editing on your compatible device.",
    },
  ]

  const pricingChecklist = [
    "CapCut Pro Access",
    "No VPN Required",
    "No Login Required",
    "Premium Effects & Transitions",
    "AI Editing Tools",
    "Auto Captions",
    "Cinematic Filters",
    "Professional Templates",
    "Windows & Android Support",
    "Installation Guide",
    "Lifetime Access",
  ]

  return (
    <div
      className={`pro-theme min-h-screen overflow-x-clip ${manrope.className} ${plusJakarta.variable}`}
      style={{ fontFamily: "var(--font-manrope), ui-sans-serif, system-ui, sans-serif" }}
    >
      {/* 1. GLASS STICKY HEADER */}
      <header
        className={`fixed inset-x-0 top-0 z-50 px-3 transition-all duration-500 ${
          scrolled ? "pt-3" : "pt-5"
        }`}
      >
        <nav
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl px-3 py-2.5 transition-all duration-500 sm:px-4 ${
            scrolled ? "pro-glass pro-shadow-card" : "border border-transparent"
          }`}
        >
          <a href="#home" className="shrink-0" aria-label="GrabNext home">
            <BrandLogo heightClass="h-11 sm:h-12" />
          </a>

          <ul className="hidden items-center gap-7 lg:flex">
            {NAV_LINKS.map(([label, href]) => (
              <li key={href}>
                <a
                  href={href}
                  className="text-sm font-medium text-[var(--pro-muted-fg)] transition-colors hover:text-white"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2">
            <span className="hidden sm:block">
              <CtaButton size="sm" onClick={handleBuyNow}>
                Get Lifetime Access – {priceFormatted}
              </CtaButton>
            </span>
            <button
              type="button"
              onClick={handleBuyNow}
              className="inline-flex h-10 items-center rounded-full pro-bg-cta px-4 text-sm font-bold text-white shadow-md sm:hidden"
            >
              Buy {priceFormatted}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-full pro-glass text-white lg:hidden"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="mx-auto mt-2 max-w-6xl rounded-2xl pro-glass p-3 pro-shadow-card lg:hidden">
            {NAV_LINKS.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-xl px-4 py-3 font-medium text-[var(--pro-muted-fg)] hover:bg-white/5 hover:text-white"
              >
                {label}
              </a>
            ))}
            <CtaButton
              className="mt-2 w-full"
              onClick={() => {
                setMobileMenuOpen(false)
                handleBuyNow()
              }}
            >
              Get Lifetime Access – {priceFormatted}
            </CtaButton>
          </div>
        )}
      </header>

      <main>
        {/* 2. HERO SECTION */}
        <section id="home" className="relative overflow-hidden pb-16 pt-28 sm:pt-36 lg:pt-40">
          <div className="pointer-events-none absolute inset-0 pro-ambient" />
          <div className="pointer-events-none absolute inset-0 pro-grid-lines opacity-65" />

          <div className="relative mx-auto grid max-w-6xl gap-14 px-5 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <Reveal>
                <span className="inline-flex items-center gap-2 rounded-full border border-[rgba(56,189,248,0.35)] bg-[rgba(124,58,237,0.14)] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.2em] text-[#e9d5ff] pro-animate-pulse-glow">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--pro-highlight)]" />
                  {" "}LIMITED-TIME LAUNCH OFFER
                </span>
              </Reveal>

              <Reveal delay={80}>
                <div className="mt-6 flex items-center gap-3">
                  <img
                    src="/images/pro/capcut_pro_icon.png"
                    alt="CapCut Pro"
                    width={768}
                    height={768}
                    className="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20"
                  />
                  <span
                    className="text-sm font-bold text-[var(--pro-muted-fg)]"
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                  >
                    CapCut Pro · Windows & Android
                  </span>
                </div>

                <h1
                  className="mt-5 text-[2.55rem] font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-[4.25rem]"
                  style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                >
                  CAPCUT PRO.
                  <br />
                  LIFETIME.
                  <br />
                  <span className="pro-text-gradient">WITHOUT THE HASSLE.</span>
                </h1>
              </Reveal>

              <Reveal delay={160}>
                <p
                  className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-lg font-bold sm:text-xl"
                  style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                >
                  {["No VPN.", "No Login Required.", "All Pro Features Unlocked."].map((item) => (
                    <span key={item} className="inline-flex items-center gap-1.5">
                      <Check className="h-5 w-5 text-[var(--pro-highlight)]" />
                      {item}
                    </span>
                  ))}
                </p>
                <p className="mt-5 max-w-xl leading-relaxed text-[var(--pro-muted-fg)]">
                  Get access to premium CapCut editing features, powerful AI tools, professional
                  effects and advanced editing resources. Install directly on your Windows PC or
                  Android device and start creating.
                </p>
              </Reveal>

              <Reveal delay={240}>
                <div className="mt-8 flex flex-wrap items-end gap-x-5 gap-y-2">
                  <span className="text-xl font-semibold text-[var(--pro-muted-fg)] line-through decoration-red-500/80 decoration-2">
                    {compareFormatted}
                  </span>
                  <span
                    className="text-5xl font-extrabold leading-none text-[var(--pro-highlight)]"
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                  >
                    {priceFormatted}{" "}
                    <span className="text-lg font-bold text-white">ONLY</span>
                  </span>
                </div>
                <p className="mt-2 text-xs font-bold tracking-[0.18em] text-[var(--pro-muted-fg)]">
                  ONE-TIME PAYMENT | LIFETIME ACCESS
                </p>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <CtaButton size="lg" onClick={handleBuyNow}>
                    GET CAPCUT PRO NOW
                  </CtaButton>
                  <a
                    href="#features"
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    className="inline-flex h-14 sm:h-15 items-center justify-center rounded-full pro-glass px-8 font-bold text-white transition-colors hover:bg-white/10"
                  >
                    Explore Features
                  </a>
                </div>
                <p className="mt-4 text-sm text-[var(--pro-muted-fg)]">
                  Windows + Android | Direct Installation | Instant Email Delivery
                </p>
              </Reveal>
            </div>

            <Reveal delay={200} className="relative lg:pl-4">
              <div className="absolute -inset-10 rounded-full bg-[rgba(124,58,237,0.28)] blur-3xl" />
              <div className="relative pr-10 sm:pr-16">
                <LaptopMockup priority />
                <ChromaKeyPhoneMockup className="absolute -bottom-[60px] -right-[4%] w-[34%] max-w-[186px] pro-animate-float" />
                <span className="pro-glass absolute -left-2 top-6 hidden rounded-full px-3 py-1.5 text-xs font-semibold text-white sm:inline-flex sm:items-center sm:gap-1.5">
                  <Wand2 className="h-3.5 w-3.5 text-[var(--pro-cyan)]" /> AI Tools
                </span>
                <span className="pro-glass absolute -left-4 bottom-10 hidden rounded-full px-3 py-1.5 text-xs font-semibold text-white sm:inline-flex sm:items-center sm:gap-1.5">
                  <Captions className="h-3.5 w-3.5 text-[var(--pro-cyan)]" /> Auto Captions
                </span>
                <span
                  style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                  className="absolute -top-5 right-14 inline-flex items-center gap-1.5 rounded-xl pro-bg-cta px-3 py-2 text-xs font-extrabold text-white pro-shadow-glow sm:text-sm"
                >
                  <Zap className="h-4 w-4 text-[var(--pro-highlight)]" /> CapCut PRO
                </span>
              </div>
            </Reveal>
          </div>

          <div className="relative mx-auto mt-24 grid max-w-6xl gap-4 px-5 md:grid-cols-3">
            {heroPillars.map(({ num, title, desc, Icon }, idx) => (
              <Reveal key={num} delay={idx * 90}>
                <div className="pro-card-hover pro-glass h-full rounded-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-[rgba(124,58,237,0.18)] text-[var(--pro-cyan)]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span
                      className="text-sm font-bold text-[var(--pro-muted-fg)]"
                      style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    >
                      {num}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-extrabold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--pro-muted-fg)]">{desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* 3. TICKER STRIP */}
        <div className="border-y border-[var(--pro-border)] bg-[rgba(13,18,34,0.75)]">
          <div className="pro-no-scrollbar mx-auto flex max-w-6xl overflow-x-auto px-5 py-5 md:justify-between">
            {tickerItems.map(({ Icon, label }, idx) => (
              <div
                key={label}
                className={`flex shrink-0 items-center gap-2.5 px-5 text-sm font-semibold md:px-0 ${
                  idx ? "border-l border-[var(--pro-border)] md:border-0" : ""
                }`}
              >
                <Icon className="h-4 w-4 text-[var(--pro-cyan)]" /> {label}
              </div>
            ))}
          </div>
        </div>

        {/* 4. FEATURES SECTION */}
        <section id="features" className="mx-auto max-w-6xl px-5 py-24 sm:py-32">
          <SectionHeading
            eyebrow="Features"
            title={
              <>
                Everything You Need.
                <br />
                <span className="pro-text-gradient">All Pro Features in One Place.</span>
              </>
            }
            sub="Take your video editing experience further with premium effects, AI-powered tools and professional editing resources."
          />

          <div className="mt-16 grid gap-px overflow-hidden rounded-3xl border border-[var(--pro-border)] bg-[var(--pro-border)] sm:grid-cols-2 lg:grid-cols-3">
            {featuresGrid.map(({ Icon, title, desc }, idx) => (
              <Reveal key={title} delay={(idx % 3) * 80} className="h-full">
                <div className="group h-full bg-[var(--pro-bg)] p-8 transition-colors duration-500 hover:bg-[var(--pro-surface)]">
                  <Icon className="h-6 w-6 text-[var(--pro-cyan)] transition-transform duration-500 group-hover:-translate-y-1" />
                  <h3 className="mt-6 text-xl font-bold">{title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--pro-muted-fg)]">{desc}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <p className="mt-6 text-center text-xs text-[var(--pro-muted-fg)]">
            High-quality video export up to 4K, where supported by your device.
          </p>
        </section>

        {/* 5. BIGGEST ADVANTAGE SECTION */}
        <section className="relative overflow-hidden bg-[var(--pro-surface)] py-24 sm:py-32">
          <div className="pointer-events-none absolute -right-40 top-0 h-[500px] w-[500px] rounded-full bg-[rgba(124,58,237,0.22)] blur-3xl" />
          <div className="pointer-events-none absolute -left-40 bottom-0 h-[420px] w-[420px] rounded-full bg-[rgba(34,211,238,0.12)] blur-3xl" />

          <div className="relative mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="mb-5 text-xs font-bold uppercase tracking-[0.25em] text-[var(--pro-highlight)]">
                The biggest advantage
              </p>
              <h2
                className="text-5xl font-extrabold leading-[0.95] sm:text-7xl lg:text-8xl"
                style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
              >
                NO VPN.
                <br />
                NO LOGIN.
                <br />
                <span className="pro-text-gradient">JUST INSTALL & EDIT.</span>
              </h2>
            </Reveal>

            <div className="mt-16 grid gap-5 lg:grid-cols-3">
              {advantageCards.map(({ Icon, title, desc }, idx) => (
                <Reveal key={title} delay={idx * 100} className="h-full">
                  <div className="pro-card-hover relative h-full overflow-hidden rounded-3xl border border-[var(--pro-border)] bg-[var(--pro-bg)] p-8 sm:p-10">
                    <span
                      style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                      className="absolute -right-3 -top-6 text-[7rem] font-extrabold leading-none text-white/[0.04]"
                    >
                      0{idx + 1}
                    </span>
                    <span className="grid h-16 w-16 place-items-center rounded-2xl pro-bg-cta pro-shadow-glow">
                      <Icon className="h-8 w-8 text-white" />
                    </span>
                    <h3 className="mt-8 text-2xl font-extrabold sm:text-3xl">{title}</h3>
                    <p className="mt-3 leading-relaxed text-[var(--pro-muted-fg)]">{desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 6. INSIDE THE APP GALLERY */}
        <section className="mx-auto max-w-6xl px-5 py-24 sm:py-32">
          <SectionHeading
            eyebrow="Inside the app"
            title={
              <>
                Take a Look at <span className="pro-text-gradient">What&apos;s Inside</span>
              </>
            }
            sub="Real screenshots of the editing interface, effects, AI tools, templates and export screen."
          />

          <div className="mt-14 grid gap-4 md:grid-cols-6">
            {GALLERY_ITEMS.map((item, idx) => (
              <Reveal
                key={item.title}
                delay={(idx % 3) * 80}
                className={idx < 2 ? "md:col-span-3" : "md:col-span-2"}
              >
                <button
                  type="button"
                  onClick={() => setGalleryIdx(idx)}
                  aria-label={`Open screenshot: ${item.title}`}
                  className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--pro-border)] bg-[var(--pro-surface)] text-left pro-shadow-card"
                >
                  <img
                    src={item.src}
                    alt={item.title}
                    loading="lazy"
                    width={1600}
                    height={900}
                    className="aspect-[16/9] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--pro-bg)]/95 to-transparent p-4 pt-12">
                    <p
                      className="text-sm font-bold text-white"
                      style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    >
                      {item.title}
                    </p>
                  </div>
                </button>
              </Reveal>
            ))}

            <Reveal delay={160} className="md:col-span-2">
              <div className="flex h-full items-center gap-4 rounded-2xl border border-[var(--pro-border)] bg-[var(--pro-surface)] p-4">
                <ChromaKeyPhoneMockup className="w-36" />
                <div>
                  <p
                    className="text-sm font-bold text-white"
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                  >
                    Android Preview
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--pro-muted-fg)]">
                    Mobile editing experience with the same Pro tools, effects and captions.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 7. COMPATIBILITY SECTION */}
        <section id="compatibility" className="relative bg-[var(--pro-surface)] py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <SectionHeading
              eyebrow="Compatibility"
              title={
                <>
                  Your Editing Tools. <span className="pro-text-gradient">Your Device.</span>
                </>
              }
              sub="Get CapCut Pro access on supported Windows PCs and Android devices."
            />

            <div className="mt-14 grid gap-5 md:grid-cols-2">
              <Reveal className="h-full">
                <div className="pro-card-hover flex h-full flex-col overflow-hidden rounded-3xl border border-[var(--pro-border)] bg-[var(--pro-bg)]">
                  <div className="p-8">
                    <Monitor className="h-7 w-7 text-[var(--pro-cyan)]" />
                    <h3 className="mt-4 text-2xl font-extrabold">Windows</h3>
                    <ul className="mt-5 space-y-3">
                      {[
                        "Windows PC and Laptop",
                        "Direct Installation",
                        "Installation Guide Included",
                        "Premium Editing Experience",
                      ].map((txt) => (
                        <li key={txt} className="flex items-center gap-3 text-sm">
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-[rgba(124,58,237,0.22)]">
                            <Check className="h-3 w-3 text-[var(--pro-cyan)]" />
                          </span>
                          {txt}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-auto px-8 pb-0">
                    <LaptopMockup />
                  </div>
                </div>
              </Reveal>

              <Reveal delay={100} className="h-full">
                <div className="pro-card-hover flex h-full flex-col overflow-hidden rounded-3xl border border-[var(--pro-border)] bg-[var(--pro-bg)] sm:flex-row md:flex-col lg:flex-row">
                  <div className="p-8">
                    <Smartphone className="h-7 w-7 text-[var(--pro-cyan)]" />
                    <h3 className="mt-4 text-2xl font-extrabold">Android</h3>
                    <ul className="mt-5 space-y-3">
                      {[
                        "Android Smartphone Support",
                        "Direct Installation",
                        "Mobile Editing Experience",
                        "Installation Guide Included",
                      ].map((txt) => (
                        <li key={txt} className="flex items-center gap-3 text-sm">
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-[rgba(124,58,237,0.22)]">
                            <Check className="h-3 w-3 text-[var(--pro-cyan)]" />
                          </span>
                          {txt}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-1 items-end justify-center px-6 pb-6 pt-2">
                    <ChromaKeyPhoneMockup className="w-48" />
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 8. HOW IT WORKS */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-24 sm:py-32">
          <SectionHeading
            eyebrow="How it works"
            title={
              <>
                Get Started in Just <span className="pro-text-gradient">3 Simple Steps</span>
              </>
            }
          />

          <ol className="relative mt-16 grid gap-10 md:grid-cols-3 md:gap-6">
            <div className="absolute left-7 top-7 h-[calc(100%-3.5rem)] w-px bg-gradient-to-b from-[var(--pro-primary)] via-[var(--pro-cyan)]/40 to-transparent md:left-[16%] md:right-[16%] md:h-px md:w-auto md:bg-gradient-to-r" />
            {[
              {
                Icon: CreditCard,
                title: "Place Your Order",
                desc: "Select the offer and complete your one-time payment securely.",
              },
              {
                Icon: Mail,
                title: "Receive Your Access",
                desc: "Receive the product access instructions and installation guide through email after successful payment.",
              },
              {
                Icon: Download,
                title: "Install & Start Editing",
                desc: "Follow the installation instructions on your compatible device and start using the product.",
              },
            ].map(({ Icon, title, desc }, idx) => (
              <Reveal key={title} delay={idx * 120}>
                <li className="relative flex gap-5 md:flex-col md:items-center md:text-center">
                  <span
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    className="relative z-10 grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[rgba(56,189,248,0.35)] bg-[var(--pro-surface)] text-lg font-extrabold text-[var(--pro-cyan)] pro-shadow-glow"
                  >
                    {idx + 1}
                  </span>
                  <div>
                    <Icon className="mb-3 hidden h-5 w-5 text-[var(--pro-muted-fg)] md:mx-auto md:block" />
                    <h3 className="text-xl font-bold">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--pro-muted-fg)] md:mx-auto md:max-w-xs">
                      {desc}
                    </p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* 9. PRICING SECTION */}
        <section id="pricing" className="relative overflow-hidden py-24 sm:py-32">
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgba(124,58,237,0.24)] blur-3xl" />

          <Reveal className="relative mx-auto max-w-4xl px-5">
            <div className="overflow-hidden rounded-[2rem] pro-glass pro-shadow-card">
              <div className="grid md:grid-cols-[1fr_1.1fr]">
                <div className="border-b border-[var(--pro-border)] p-8 sm:p-10 md:border-b-0 md:border-r">
                  <span className="inline-flex rounded-full bg-[var(--pro-highlight)] px-3 py-1 text-[11px] font-extrabold tracking-[0.18em] text-[var(--pro-highlight-fg)]">
                    LIMITED-TIME OFFER
                  </span>
                  <h2
                    className="mt-6 text-3xl font-extrabold leading-tight sm:text-4xl"
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                  >
                    Get CapCut Pro with Lifetime Access
                  </h2>

                  <div className="mt-8 flex items-end gap-4">
                    <span className="text-2xl font-semibold text-[var(--pro-muted-fg)] line-through decoration-red-500/80 decoration-2">
                      {compareFormatted}
                    </span>
                    <span
                      className="text-6xl sm:text-7xl font-extrabold leading-none text-white"
                      style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    >
                      {priceFormatted}
                    </span>
                  </div>

                  <p className="mt-3 text-xs font-bold tracking-[0.18em] text-[var(--pro-cyan)]">
                    ONE-TIME PAYMENT
                  </p>
                  <p className="mt-1 text-sm text-[var(--pro-muted-fg)]">
                    No monthly subscription.
                  </p>

                  <CtaButton className="mt-8 w-full whitespace-nowrap" onClick={handleBuyNow}>
                    GET INSTANT ACCESS – {priceFormatted}
                  </CtaButton>

                  <p className="mt-4 text-center text-xs text-[var(--pro-muted-fg)]">
                    Secure Payment | Instant Delivery | One-Time Payment
                  </p>

                  <div className="mt-6 rounded-xl bg-white p-2.5">
                    <img
                      src="/images/capcut-pro/upi-badges-clean.png"
                      alt="Pay securely via Paytm, Google Pay, UPI, PhonePe, Visa, RuPay, Mastercard"
                      loading="lazy"
                      width={1024}
                      height={109}
                      className="w-full object-contain"
                    />
                  </div>
                </div>

                <div className="p-8 sm:p-10">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--pro-muted-fg)]">
                    Everything included
                  </p>
                  <ul className="mt-6 grid gap-3.5">
                    {pricingChecklist.map((item) => (
                      <li key={item} className="flex items-center gap-3 text-sm font-medium">
                        <Check className="h-4 w-4 shrink-0 text-[var(--pro-highlight)]" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* 10. CUSTOMER FEEDBACK PROOFS (GRABNEXT USER PROOFS) */}
        <section id="reviews" className="bg-[var(--pro-surface)] py-24 sm:py-32">
          <div className="mx-auto max-w-6xl px-5">
            <SectionHeading
              eyebrow="Reviews"
              title={
                <>
                  Customer <span className="pro-text-gradient">Feedback</span>
                </>
              }
            />

            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {USER_PROOF_ITEMS.map((proof, idx) => (
                <Reveal key={proof.src} delay={idx * 80}>
                  <button
                    type="button"
                    onClick={() => setReviewIdx(idx)}
                    aria-label={`Open ${proof.alt}`}
                    className="group relative block w-full overflow-hidden rounded-2xl border border-[var(--pro-border)] bg-[#090d1a] p-0 pro-shadow-card transition-transform duration-300 hover:-translate-y-1"
                  >
                    <img
                      src={proof.src}
                      alt={proof.alt}
                      width={768}
                      height={768}
                      loading="lazy"
                      className="aspect-[4/5] w-full object-contain"
                    />
                    <span className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-[var(--pro-bg)]/85 text-white backdrop-blur">
                      <ZoomIn className="h-4 w-4" />
                    </span>
                  </button>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 11. FAQ SECTION (STICKY LEFT + ACCORDION RIGHT) */}
        <section
          id="faq"
          className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:py-32 lg:grid-cols-[0.8fr_1.2fr]"
        >
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              center={false}
              eyebrow="FAQ"
              title={
                <>
                  Questions? <span className="pro-text-gradient">Answered.</span>
                </>
              }
              sub="Can't find what you're looking for? Write to support@grabnext.com or ping us on WhatsApp."
            />
          </div>

          <div className="divide-y divide-[var(--pro-border)] border-y border-[var(--pro-border)]">
            {faqs.map(([q, a], idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                    className="flex w-full items-center justify-between gap-6 py-5 text-left font-bold text-white sm:text-lg"
                  >
                    {q}
                    <Plus
                      className={`h-5 w-5 shrink-0 text-[var(--pro-cyan)] transition-transform duration-300 ${
                        isOpen ? "rotate-45" : ""
                      }`}
                    />
                  </button>
                  <div
                    className={`grid transition-all duration-300 ${
                      isOpen ? "grid-rows-[1fr] pb-5 opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <p className="overflow-hidden pr-10 leading-relaxed text-[var(--pro-muted-fg)]">
                      {a}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* 12. FINAL CTA BANNER */}
        <section className="px-3 pb-24">
          <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] pro-bg-cta px-6 py-20 text-center sm:px-12 sm:py-24">
            <div className="pointer-events-none absolute inset-0 pro-grid-lines opacity-40" />
            <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[700px] -translate-x-1/2 rounded-full bg-white/20 blur-3xl" />

            <div className="relative">
              <h2
                className="mx-auto max-w-3xl text-4xl font-extrabold leading-[1.02] text-white sm:text-6xl"
                style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
              >
                Ready to Unlock Your Editing Potential?
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-white/90">
                Get premium editing features, advanced AI tools and a smoother editing workflow
                with CapCut Pro.
              </p>

              <div className="mt-8 flex flex-wrap justify-center gap-2">
                {["No VPN Required", "No Login Required", "Windows & Android", "Lifetime Access"].map(
                  (badge) => (
                    <span
                      key={badge}
                      className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-4 py-2 text-sm font-semibold text-white backdrop-blur"
                    >
                      <Check className="h-4 w-4 text-[var(--pro-highlight)]" />
                      {badge}
                    </span>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={handleBuyNow}
                style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
                className="mt-10 inline-flex h-16 cursor-pointer items-center gap-2 rounded-full bg-white px-10 text-lg font-extrabold text-[#090b16] pro-shadow-card transition-transform hover:-translate-y-0.5"
              >
                GET CAPCUT PRO – {priceFormatted}
              </button>
              <p className="mt-4 text-sm font-semibold text-white/90">
                One-Time Payment. Lifetime Access.
              </p>
            </div>
          </Reveal>
        </section>
      </main>

      {/* 13. FOOTER */}
      <footer className="border-t border-[var(--pro-border)] bg-[var(--pro-surface)] pb-28 pt-16 md:pb-10">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <BrandLogo heightClass="h-14" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--pro-muted-fg)]">
              GrabNext is an independent digital store offering creator software and editing
              resources that help creators edit faster and create better.
            </p>
          </div>

          <div>
            <p className="text-sm font-bold text-white">Quick Links</p>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--pro-muted-fg)]">
              {NAV_LINKS.map(([label, href]) => (
                <li key={href}>
                  <a href={href} className="hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-bold text-white">Other Links</p>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--pro-muted-fg)]">
              <li>
                <a href="mailto:support@grabnext.com" className="hover:text-white">
                  support@grabnext.com
                </a>
              </li>
              <li>
                <a
                  href="https://wa.me/917500167987"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  WhatsApp: +91 75001 67987
                </a>
              </li>
              <li>
                <Link href="/terms" className="hover:text-white">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/refund" className="hover:text-white">
                  Refund Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mx-auto mt-12 max-w-6xl border-t border-[var(--pro-border)] px-5 pt-6">
          <p className="text-xs text-[var(--pro-muted-fg)]">
            © {new Date().getFullYear()} GrabNext. All rights reserved.
          </p>
          <p className="mt-3 text-[10px] leading-relaxed text-[var(--pro-muted-fg)]/75">
            This site is not a part of the Facebook website or Facebook Inc. and is not endorsed by
            Facebook in any way. FACEBOOK is a trademark of Meta Platforms, Inc. Also GrabNext is an
            independent digital brand and is not affiliated with or endorsed by CapCut or ByteDance.
          </p>
        </div>
      </footer>

      {/* 14. MOBILE STICKY BOTTOM BAR */}
      <div
        className={`fixed inset-x-0 bottom-0 z-40 p-3 transition-transform duration-500 md:hidden ${
          showStickyBar ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="pro-glass pro-shadow-card flex items-center justify-between gap-3 rounded-2xl p-2.5 pl-4">
          <div className="min-w-0">
            <p
              className="text-xl font-extrabold leading-none text-white"
              style={{ fontFamily: "var(--font-jakarta), ui-sans-serif, system-ui, sans-serif" }}
            >
              {priceFormatted}{" "}
              <span className="text-xs font-semibold text-[var(--pro-muted-fg)] line-through">
                {compareFormatted}
              </span>
            </p>
            <p className="mt-1 truncate text-[11px] text-[var(--pro-muted-fg)]">
              One-time · Lifetime access
            </p>
          </div>
          <CtaButton size="sm" onClick={handleBuyNow} className="whitespace-nowrap shrink-0">
            Get Access
          </CtaButton>
        </div>
      </div>

      {/* GALLERY LIGHTBOX MODAL */}
      {galleryIdx !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={() => setGalleryIdx(null)}
          role="dialog"
          aria-modal="true"
          aria-label={GALLERY_ITEMS[galleryIdx]?.title}
        >
          <button
            type="button"
            onClick={() => setGalleryIdx(null)}
            className="pro-glass absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setGalleryIdx((galleryIdx - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length)
            }}
            className="pro-glass absolute left-3 grid h-11 w-11 place-items-center rounded-full text-white"
            aria-label="Previous"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <figure className="max-w-6xl" onClick={(e) => e.stopPropagation()}>
            <img
              src={GALLERY_ITEMS[galleryIdx]?.src}
              alt={GALLERY_ITEMS[galleryIdx]?.title}
              className="max-h-[80vh] w-auto rounded-xl pro-shadow-card"
            />
            <figcaption className="mt-3 text-center text-sm text-[var(--pro-muted-fg)]">
              {GALLERY_ITEMS[galleryIdx]?.title}
            </figcaption>
          </figure>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setGalleryIdx((galleryIdx + 1) % GALLERY_ITEMS.length)
            }}
            className="pro-glass absolute right-3 grid h-11 w-11 place-items-center rounded-full text-white"
            aria-label="Next"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* CUSTOMER FEEDBACK LIGHTBOX MODAL */}
      {reviewIdx !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 p-5 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Customer review"
          onClick={() => setReviewIdx(null)}
        >
          <button
            type="button"
            autoFocus
            onClick={() => setReviewIdx(null)}
            aria-label="Close review"
            className="pro-glass absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={USER_PROOF_ITEMS[reviewIdx]?.src}
            alt={USER_PROOF_ITEMS[reviewIdx]?.alt}
            className="max-h-[85dvh] max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* ADMIN-CONTROLLED DISCOUNT POPUP (IF ENABLED) */}
      <ProductDiscountPopup
        product={liveProduct}
        isOpen={showDiscountPopup}
        onClose={() => setShowDiscountPopup(false)}
        onClaim={handleClaimDiscount}
      />
    </div>
  )
}
