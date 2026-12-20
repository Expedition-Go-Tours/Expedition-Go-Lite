import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  Crown,
  Heart,
  HelpCircle,
  ListChecks,
  MapPin,
  PartyPopper,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  X,
} from 'lucide-react'
import Footer from '../components/Footer'
import SEO, {
  SITE_URL,
  buildBreadcrumbSchema,
  buildFAQSchema,
  buildItemListSchema,
} from '../components/SEO'
import OptimizedImage from '@/components/shared/OptimizedImage'
import FormattedPrice from '../components/FormattedPrice'
import BookingTransition, { warmBookingTransition } from '../components/BookingTransition'
import { useWishlist, toWishlistItem } from '../context/WishlistContext'
import { useCombinedTourStats } from '../hooks/useExternalReviews'
import {
  useDealCatalogue,
  useDealTourCard,
  useDealTourCards,
  useDecemberDealsConfig,
  dealTourCardQueryOptions,
  type DealTourCard,
} from '../hooks/useDecemberDeals'
import { isScrapedReviewSupplier } from '../lib/supplierIdentity'
import { tourHref } from '../lib/tourPath'
import { useHandoffHref } from '../lib/ssoHandoff'
import {
  allocateComboDiscount,
  buildComboShareUrl,
  classifyComboSelection,
  comboIdsParam,
  computeHeroPriceBreakdown,
  computeSuperSalePricing,
  formatUsd,
  getHeroPricing,
  getHeroStandardPrice,
  HERO_TOUR_LABELS,
  isDefaultSaleActive,
  isHeroTourId,
  parseComboParam,
  type ComboClassification,
  type ComboTier,
  type HeroPricing,
} from '../lib/decemberDeals'
import './DecemberDealsPage.css'

const SANTA_ANIMATION = '/animations/santaringsthebell.lottie'

const FAQ_ITEMS = [
  {
    question: 'What are the hero tours in the Massive December Deals?',
    answer:
      'The four hero tours are Cape Coast Castle, Elmina Castle & Kakum National Park Tour; Accra Guided City Tour; Accra: Shai Hills Safari & Akosombo Boat Cruise Day Tour; and From Accra: Waterfalls, Aburi Gardens & Cocoa Farm Tour (Boti Falls). Their December Sale prices apply when you book two or more hero tours together as a combo; a single hero tour booked on its own is at its standard price.',
  },
  {
    question: 'How do the combo deals work?',
    answer:
      'Combo Deal: pick any 2 hero tours and book them together at their December Sale prices. TravioGhana Special: pick any 3 hero tours and book them at their December Sale prices. Optionally add any other tour operated by Expedition-Go Tours to get 1.5% off that fourth tour. TravioGhana Super Sale: book all 4 hero tours at December Sale prices and unlock a one-time 3% reward on your next other tour operated by Expedition-Go Tours, booked while signed in with the same email, valid until 10 January 2027.',
  },
  {
    question: 'Can I book a single hero tour on its own?',
    answer:
      'Yes. Single hero tours are booked at their standard adult price with no December Sale or combo discount. The December Sale and combo prices apply only when you book at least two hero tours together as a combo.',
  },
  {
    question: 'Can I pick different dates for each tour in a combo?',
    answer:
      'Yes. Each tour in your combo has its own date selector, so you can spread the experiences across December and January. All four hero tours run on different days, so you can plan them at your own pace.',
  },
  {
    question: 'How does pickup work for a combo?',
    answer:
      'You confirm one shared pickup location for the whole combo before paying. We check that address against the pickup zone of every pickup-enabled tour in your combo. Tours that use a meeting point instead show their meeting point in the tour details.',
  },
  {
    question: 'When does the sale end?',
    answer:
      'The Massive December Deals combo offers are available until 10 January 2027 at 23:59 GMT. Each tour’s own December Sale offer may have its own end date.',
  },
  {
    question: 'How do I pay for a combo?',
    answer:
      'You pay once in a single secure Stripe checkout on this website. Every tour in your combo receives its own booking reference and confirmation email, and each booking follows that tour’s own cancellation policy.',
  },
]

function formatEndDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${id}`)
  } catch {
    /* ignore */
  }
}

function HeroCard({
  tour,
  label,
  index,
  priority,
  comboPricing,
}: {
  tour: DealTourCard
  label: string
  index: number
  priority?: boolean
  comboPricing?: HeroPricing | null
}) {
  const { isInWishlist, addToWishlist, removeFromWishlist } = useWishlist()
  const standardPrice = getHeroStandardPrice(tour.id)
  const snapshot = useMemo(
    () => ({
      ...tour,
      ...(standardPrice == null
        ? {}
        : {
            price: `$${standardPrice}`,
            priceValue: standardPrice,
            discount: undefined,
            specialOffers: undefined,
          }),
    }),
    [tour, standardPrice],
  )
  const wishlistItem = toWishlistItem(snapshot)
  const wishlisted = isInWishlist(wishlistItem.id)
  const stats = useCombinedTourStats({
    title: tour.title,
    location: tour.location,
    supplierName: tour.supplierName,
    rating: tour.rating,
    reviewCount: tour.reviews,
  })
  const rating = stats.reviewCount > 0 ? stats.rating.toFixed(1) : tour.rating || '0'
  const reviewCount = stats.reviewCount > 0 ? stats.reviewCount : tour.reviews
  const effectiveComboPricing =
    comboPricing ?? (isHeroTourId(tour.id) ? getHeroPricing(tour.id) : null)
  const price = computeHeroPriceBreakdown(tour, effectiveComboPricing)
  const salePrice = price.hasOffer && price.afterOffer > 0 && price.afterOffer < price.original
    ? price.afterOffer
    : null
  const pctOff = price.hasOffer && price.original > 0
    ? Math.round((price.saleDiscount / price.original) * 100)
    : 0
  const href = useHandoffHref(tourHref(tour.id, tour.slug))
  const pulse = isHeroTourId(tour.id) && isDefaultSaleActive() ? index * 0.45 : null

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (wishlisted) {
      removeFromWishlist(wishlistItem.id)
      toast.success('Removed from wishlist')
    } else {
      addToWishlist(wishlistItem)
      toast.success('Added to wishlist')
    }
  }

  const openTour = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest?.('a, button')) return
    window.open(href, '_blank', 'noopener')
  }

  return (
    <article
      className={`dh-card${pulse != null ? ' hero-tour-pulse-card' : ''}`}
      style={pulse != null ? ({ '--hero-pulse-delay': `${pulse}s` } as React.CSSProperties) : undefined}
      role="link"
      tabIndex={0}
      aria-label={`${tour.title} — ${label}`}
      data-tour-id={tour.id}
      onClick={openTour}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          window.open(href, '_blank', 'noopener')
        }
      }}
      onAuxClick={(e) => {
        if (!(e.target as HTMLElement).closest?.('a, button') && e.button === 1) {
          window.open(href, '_blank', 'noopener')
        }
      }}
    >
      <div className="dh-media" aria-hidden={!tour.image ? 'true' : undefined}>
        {tour.image ? (
          <OptimizedImage
            src={tour.image}
            alt={tour.title}
            width={300}
            height={400}
            widths={[300, 450, 600, 750, 900]}
            fit="crop"
            gravity="auto"
            sizes="(max-width: 760px) 92vw, (max-width: 1080px) 47vw, 300px"
            loading={priority ? 'eager' : 'lazy'}
            priority={priority}
            className="dh-img"
          />
        ) : (
          <span className="dh-img-placeholder" />
        )}
        <span className="dh-scrim" aria-hidden="true" />
      </div>
      <div className="dh-top">
        <span className="dh-kicker">
          <span className="dh-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="dh-kicker-label">{label}</span>
        </span>
        <div className="dh-top-right">
          {pctOff > 0 && (
            <span className="dh-sale-badge" title={`December Sale — ${pctOff}% off`}>
              −{pctOff}%
            </span>
          )}
          <button
            type="button"
            className={`dh-wishlist${wishlisted ? ' is-active' : ''}`}
            onClick={handleWishlist}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={wishlisted}
          >
            <Heart size={16} strokeWidth={2.2} fill={wishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="dh-content">
        {tour.location && (
          <p className="dh-location">
            <MapPin size={12} aria-hidden="true" />
            <span>{tour.location}</span>
          </p>
        )}
        <h3 className="dh-title">
          <a href={href} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
            {tour.title}
          </a>
        </h3>
        <div className="dh-facts">
          {tour.duration && (
            <span className="dh-fact">
              <Clock size={12} aria-hidden="true" />
              {tour.duration}
            </span>
          )}
          {rating && rating !== '0' && (
            <span className="dh-fact dh-rating">
              <Star size={12} fill="currentColor" aria-hidden="true" />
              <strong>{rating}</strong>
              {reviewCount > 0 && <em>({reviewCount})</em>}
            </span>
          )}
        </div>
        {price.original > 0 && (
          <div className="dh-price-row">
            <div className="dh-price">
              <span className="dh-price-from">From</span>
              {salePrice == null ? (
                <strong className="dh-price-now">
                  <FormattedPrice usdPrice={price.original} />
                </strong>
              ) : (
                <>
                  <s className="dh-price-strike">
                    <FormattedPrice usdPrice={price.original} />
                  </s>
                  <strong className="dh-price-now">
                    <FormattedPrice usdPrice={salePrice} />
                  </strong>
                </>
              )}
            </div>
            <span className="dh-go" aria-hidden="true">
              <ArrowUpRight size={17} strokeWidth={2.4} />
            </span>
          </div>
        )}
      </div>
    </article>
  )
}

function HeroMosaic({ tours }: { tours: DealTourCard[] }) {
  const tiles = [0, 1, 2, 3].map((index) => tours[index] || null)
  return (
    <div className="dd-mosaic" aria-hidden="true">
      {tiles.map((tour, index) => (
        <div className={`dd-mosaic-tile dd-mosaic-tile-${index + 1}`} key={tour?.id || index}>
          {tour?.image ? (
            <OptimizedImage
              src={tour.image}
              alt=""
              width={320}
              height={250}
              widths={[160, 240, 320, 480, 640]}
              fit="crop"
              gravity="auto"
              sizes="(max-width: 760px) 45vw, (max-width: 1080px) 300px, 260px"
              loading={index === 0 ? 'eager' : 'lazy'}
              priority={index === 0}
            />
          ) : (
            <span className="dd-mosaic-placeholder" />
          )}
          <span className="dd-mosaic-caption">
            {tour ? HERO_TOUR_LABELS[tour.id] || tour.title : ''}
          </span>
        </div>
      ))}
      <div className="dd-mosaic-stripe" />
    </div>
  )
}

function ComboCountdown({ days, hours, minutes, seconds, ended }: {
  days: number
  hours: number
  minutes: number
  seconds: number
  ended: boolean
}) {
  if (ended) {
    return <p className="dd-countdown-ended">This December deal has ended. Explore all our tours year-round.</p>
  }
  const tiles = [
    { label: 'Days', value: days },
    { label: 'Hours', value: hours },
    { label: 'Mins', value: minutes },
    { label: 'Secs', value: seconds },
  ]
  return (
    <div className="dd-countdown" role="timer" aria-label="Time left in the December Deals sale">
      {tiles.map((tile) => (
        <div className="dd-countdown-tile" key={tile.label}>
          <span className="dd-countdown-value">{String(tile.value).padStart(2, '0')}</span>
          <span className="dd-countdown-label">{tile.label}</span>
        </div>
      ))}
    </div>
  )
}

function tierIcon(key: string) {
  if (key === 'COMBO') return <Ticket size={22} />
  if (key === 'SPECIAL') return <Sparkles size={22} />
  return <Crown size={22} />
}

function tierValueLabel(tier: ComboTier) {
  if (tier.key === 'COMBO') return 'No extra discount'
  if (tier.key === 'SPECIAL') return `${tier.discountPct}% off optional 4th tour`
  return `${tier.nextTourDiscountPct ?? 3}% off next tour`
}

function tierComposition(tier: ComboTier) {
  if (tier.key === 'COMBO') return 'Any 2 hero tours'
  if (tier.key === 'SPECIAL') return 'Any 3 hero tours + optional 4th tour'
  return 'All 4 hero tours'
}

function tierDescription(tier: ComboTier) {
  if (tier.key === 'COMBO') {
    return 'Pick any 2 hero tours and book them together at their December Sale prices.'
  }
  if (tier.key === 'SPECIAL') {
    return 'Pick any 3 hero tours and book them at their December Sale prices. Optionally add any other tour operated by Expedition-Go Tours for 1.5% off that fourth tour.'
  }
  return 'Book all 4 hero tours at December Sale prices and unlock 3% off your next other tour operated by Expedition-Go Tours with the same email, valid until 10 January 2027.'
}

function comboRuleLabel(classification: ComboClassification): string {
  if (!classification.ok || !classification.tier) return ''
  if (classification.tier.key === 'COMBO') return 'No extra discount: December Sale prices'
  if (classification.tier.key === 'SPECIAL') {
    return classification.extraTourId
      ? '1.5% off your chosen fourth tour'
      : 'December Sale prices: add an optional fourth tour for 1.5% off it'
  }
  return 'Unlocks 3% off your next other tour operated by Expedition-Go Tours with the same email'
}

export default function DecemberDealsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { config, isFallback } = useDecemberDealsConfig()
  const { tours: heroTours, isLoading: heroesLoading } = useDealTourCards(config.heroTourIds)
  const { data: catalogue = [] } = useDealCatalogue(true)
  const { days, hours, minutes, seconds, ended } = useCountdownValue(config.campaign.endDate)

  const initialCombo = useMemo(() => {
    if (typeof window === 'undefined') return null
    try {
      return parseComboParam(new URLSearchParams(window.location.search).get('combo'), config)
    } catch {
      return null
    }
  }, [config])

  const initialInvalid = useMemo(() => {
    if (typeof window === 'undefined') return false
    try {
      const raw = new URLSearchParams(window.location.search).get('combo')
      return Boolean(raw && raw.trim() && !parseComboParam(raw, config))
    } catch {
      return false
    }
  }, [config])

  const [heroes, setHeroes] = useState<string[]>(() => initialCombo?.heroTourIds ?? [])
  const [extraId, setExtraId] = useState<string | null>(() => initialCombo?.extraTourId ?? null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle')
  const [transitioning, setTransitioning] = useState(false)
  const pendingPathRef = useRef<string | null>(null)
  const navigateDoneRef = useRef(false)
  const invalidToastShown = useRef(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (initialInvalid && !invalidToastShown.current) {
      invalidToastShown.current = true
      toast.error('That combo link is invalid or no longer available. Build a new combo below.')
    }
  }, [initialInvalid])

  useEffect(() => () => {
    if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current)
  }, [])

  const tourById = useMemo(() => new Map(heroTours.map((tour) => [tour.id, tour])), [heroTours])
  const heroSet = useMemo(() => new Set(config.heroTourIds), [config.heroTourIds])

  const { card: extraCard } = useDealTourCard(extraId)
  const extraEligible = Boolean(extraCard && isScrapedReviewSupplier(extraCard.supplierName))
  const selectedExtraId = extraCard && extraEligible ? extraId : null
  const extraInvalid = Boolean(extraId && extraCard && !extraEligible)

  useEffect(() => {
    if (extraInvalid) {
      toast.error('Only tours operated by Expedition-Go Tours qualify for the 1.5% fourth-tour discount.')
    }
  }, [extraInvalid])

  const selectedTourIds = useMemo(
    () => (heroes.length === 3 && selectedExtraId ? [...heroes, selectedExtraId] : heroes),
    [heroes, selectedExtraId],
  )
  const classification = useMemo(
    () => classifyComboSelection(selectedTourIds, config),
    [selectedTourIds, config],
  )

  const selectedItems = useMemo(() => {
    const items: {
      tourId: string
      title: string
      card: DealTourCard
      original: number
      saleDiscount: number
      afterOffer: number
      hasOffer: boolean
      isExtra?: boolean
    }[] = []
    for (const id of heroes) {
      const card = tourById.get(id)
      if (!card) continue
      items.push({
        tourId: id,
        title: card.title,
        card,
        ...computeHeroPriceBreakdown(card, getHeroPricing(id, config.heroPricing)),
      })
    }
    if (heroes.length === 3 && selectedExtraId && extraCard && extraEligible) {
      items.push({
        tourId: selectedExtraId,
        title: extraCard.title,
        card: extraCard,
        ...computeHeroPriceBreakdown(extraCard),
        isExtra: true,
      })
    }
    return items
  }, [heroes, tourById, selectedExtraId, extraCard, extraEligible, config.heroPricing])

  const totals = useMemo(() => {
    const allocation = allocateComboDiscount(
      classification,
      selectedItems.map((item) => ({ tourId: item.tourId, afterOfferTotal: item.afterOffer })),
    )
    const original = selectedItems.reduce((sum, item) => sum + item.original, 0)
    const saleDiscount = selectedItems.reduce((sum, item) => sum + item.saleDiscount, 0)
    const afterOffer = selectedItems.reduce((sum, item) => sum + item.afterOffer, 0)
    return {
      original,
      saleDiscount,
      afterOffer,
      comboDiscount: allocation.discount,
      shares: allocation.shares,
      total: Math.max(0, afterOffer - allocation.discount),
    }
  }, [classification, selectedItems])

  const toggleHero = (id: string) => {
    const next = heroes.includes(id) ? heroes.filter((heroId) => heroId !== id) : [...heroes, id]
    setHeroes(next)
    if (next.length !== 3) setExtraId(null)
    setPickerOpen(false)
  }

  const chooseExtra = (id: string) => {
    setExtraId(id)
    setPickerOpen(false)
    setSearch('')
  }

  const buildTier = (key: string) => {
    const ids = config.heroTourIds
    if (key === 'COMBO') setHeroes(ids.slice(0, 2))
    else if (key === 'SPECIAL') setHeroes(ids.slice(0, 3))
    else setHeroes(ids.slice(0, 4))
    setExtraId(null)
    setPickerOpen(false)
    window.requestAnimationFrame(() => scrollToId('combo-builder'))
  }

  const pickerTours = useMemo(() => {
    const q = search.trim().toLowerCase()
    return catalogue
      .filter((tour) => !heroSet.has(tour.id))
      .filter((tour) => isScrapedReviewSupplier(tour.supplierName))
      .filter((tour) => !heroes.includes(tour.id))
      .filter((tour) => !q || `${tour.title} ${tour.location || ''}`.toLowerCase().includes(q))
  }, [catalogue, heroSet, heroes, search])

  const comboParam = useMemo(
    () => (classification.ok && selectedTourIds.length > 0 ? comboIdsParam(selectedTourIds, config) : null),
    [classification.ok, selectedTourIds, config],
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const current = url.searchParams.get('combo')
    if (comboParam) {
      if (current === comboParam) return
      url.searchParams.set('combo', comboParam)
    } else {
      if (!url.searchParams.has('combo')) return
      url.searchParams.delete('combo')
    }
    try {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    } catch {
      /* ignore */
    }
  }, [comboParam])

  const checkoutIds = useMemo(() => {
    if (!classification.ok) return []
    const selected = config.heroTourIds.filter((id) => heroes.includes(id))
    return classification.extraTourId ? [...selected, classification.extraTourId] : selected
  }, [classification, config.heroTourIds, heroes])

  const checkoutAvailable = Boolean(
    classification.ok &&
      config.checkoutEnabled &&
      comboParam &&
      selectedItems.length >= 2 &&
      !transitioning,
  )
  const shareAvailable = Boolean(classification.ok && checkoutIds.length > 0 && classification.ok === true)
  const superSaleUnlocked = heroes.length === 4 && classification.ok && classification.tier?.key === 'SUPER_SALE'
  const superSalePercent =
    classification.ok && classification.tier?.nextTourDiscountPct
      ? classification.tier.nextTourDiscountPct
      : config.tiers.find((tier) => tier.key === 'SUPER_SALE')?.nextTourDiscountPct ?? 3

  const superSaleTours = useMemo(
    () =>
      catalogue
        .filter((tour) => !heroSet.has(tour.id))
        .filter((tour) => isScrapedReviewSupplier(tour.supplierName))
        .map((tour) => ({ tour, price: computeSuperSalePricing(tour, superSalePercent) })),
    [catalogue, heroSet, superSalePercent],
  )

  const prefetchCheckout = useCallback(
    (ids: string[]) => {
      void import('./ComboCheckoutPage').catch(() => {})
      for (const id of new Set(ids.filter(Boolean))) {
        void queryClient.prefetchQuery(dealTourCardQueryOptions(id)).catch(() => {})
      }
    },
    [queryClient],
  )

  const finishTransitionNavigation = useCallback(() => {
    if (navigateDoneRef.current) return
    navigateDoneRef.current = true
    const target = pendingPathRef.current
    pendingPathRef.current = null
    if (target) navigate(target)
  }, [navigate])

  const handleContinue = () => {
    if (!checkoutAvailable) return
    const encoded = comboIdsParam(checkoutIds, config)
    pendingPathRef.current = `/december-deals/checkout?tours=${encoded}`
    navigateDoneRef.current = false
    warmBookingTransition(SANTA_ANIMATION)
    prefetchCheckout(checkoutIds)
    setTransitioning(true)
  }

  useEffect(() => {
    if (!transitioning) return
    const watchdog = window.setTimeout(finishTransitionNavigation, 6000)
    return () => window.clearTimeout(watchdog)
  }, [transitioning, finishTransitionNavigation])

  const handleShare = async () => {
    if (!shareAvailable) return
    const url = buildComboShareUrl(checkoutIds, config, SITE_URL)
    const tierName = classification.ok && classification.tier?.name ? classification.tier.name : 'December combo'
    const names = selectedItems.map((item) =>
      item.isExtra ? item.title : HERO_TOUR_LABELS[item.tourId] || item.title,
    )
    const title = `${tierName} · TravioGhana Massive December Deals`
    const text = names.length
      ? `Check out this ${tierName} combo: ${names.join(' + ')}`
      : `Check out this ${tierName} on TravioGhana`
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url })
          return
        } catch (err) {
          if ((err as { name?: string })?.name === 'AbortError') return
        }
      }
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(url)
      setShareState('copied')
      toast.success('Combo link copied. Share it with your travel crew')
      if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setShareState('idle'), 2500)
    } catch {
      toast.error('Could not share this combo link. Please try again.')
    }
  }

  const faqJsonLd = useMemo(
    () => buildFAQSchema(FAQ_ITEMS.map(({ question, answer }) => ({ question, answer }))),
    [],
  )
  const itemListJsonLd = useMemo(
    () =>
      buildItemListSchema(
        heroTours.map((tour) => ({
          name: tour.title,
          url: `${SITE_URL}/tour/${encodeURIComponent(tour.id)}${tour.slug ? `/${encodeURIComponent(tour.slug)}` : ''}`,
          image: tour.image,
        })),
      ),
    [heroTours],
  )

  const endLabel = formatEndDate(config.campaign.endDate)

  return (
    <div className="dd-page">
      <SEO
        title="TravioGhana Massive December Deals | Save on Ghana's Signature Tours"
        description="TravioGhana Massive December Deals: save on Cape Coast & Kakum, Accra City, Shai Hills and Boti Falls tours, plus combo deals, and unlock 3% off your next other tour operated by Expedition-Go Tours when you book all 4 hero tours. Ends 10 January 2027."
        keywords="TravioGhana December deals, Ghana tour deals, Cape Coast tour discount, Accra city tour offer, Shai Hills tour, Boti Falls tour, Ghana combo tour deals, Christmas travel Ghana"
        canonical={`${SITE_URL}/december-deals`}
        image={heroTours[0]?.image || `${SITE_URL}/search-logo.png`}
        url={`${SITE_URL}/december-deals`}
        jsonLd={[
          buildBreadcrumbSchema([
            { name: 'Home', url: `${SITE_URL}/` },
            { name: 'Massive December Deals', url: `${SITE_URL}/december-deals` },
          ]),
          itemListJsonLd,
          faqJsonLd,
        ]}
      />
      <main>
        <section className="dd-hero">
          <div className="dd-kente-bar" aria-hidden="true" />
          <div className="dd-hero-inner">
            <div className="dd-hero-copy">
              <p className="dd-hero-kicker">
                <span>TravioGhana</span> · 1 December to {endLabel}
              </p>
              <h1 className="dd-hero-title">
                Massive
                <br />
                December
                <br />
                <span>Deals</span>
              </h1>
              <p className="dd-hero-lead">
                Four of Ghana’s signature experiences, with December Sale prices and combo savings
                when you book two or more together. One December. Four stories to tell.
              </p>
              <div className="dd-countdown-row">
                <span className="dd-countdown-label-top">Sale ends in</span>
                <ComboCountdown
                  days={days}
                  hours={hours}
                  minutes={minutes}
                  seconds={seconds}
                  ended={ended}
                />
              </div>
              <div className="dd-hero-actions">
                <a
                  href="#hero-products"
                  className="dd-btn dd-btn-gold"
                  onClick={(e) => {
                    e.preventDefault()
                    scrollToId('hero-products')
                  }}
                >
                  Explore the four tours
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a
                  href="#combo-builder"
                  className="dd-btn dd-btn-ghost"
                  onClick={(e) => {
                    e.preventDefault()
                    scrollToId('combo-builder')
                  }}
                >
                  Build your combo
                </a>
              </div>
            </div>
            <HeroMosaic tours={heroTours} />
          </div>
        </section>

        <section className="dd-trust-strip" aria-label="Why book with TravioGhana">
          <div className="dd-trust-item">
            <ShieldCheck size={19} aria-hidden="true" />
            <span>Secure checkout with Stripe</span>
          </div>
          <div className="dd-trust-item">
            <CalendarDays size={19} aria-hidden="true" />
            <span>Pick a different date for each tour</span>
          </div>
          <div className="dd-trust-item">
            <BadgeCheck size={19} aria-hidden="true" />
            <span>Local, verified operators</span>
          </div>
          <div className="dd-trust-item">
            <CreditCard size={19} aria-hidden="true" />
            <span>One payment, separate booking references</span>
          </div>
        </section>

        <section className="dd-section dd-hero-products" id="hero-products">
          <div className="dd-section-head">
            <p className="dd-eyebrow">
              <Sparkles size={15} aria-hidden="true" /> The Hero Products
            </p>
            <h2 className="dd-section-title">Four experiences worth December.</h2>
            <p className="dd-section-lead">
              From the castles of Cape Coast to the canopy of Kakum, the streets of Accra, the
              savannah of Shai Hills and the waterfalls of Boti. Book two or more hero tours
              together as a combo to unlock their December Sale prices.
            </p>
          </div>
          <div className="dd-hero-grid">
            {config.heroTourIds.map((id, index) => {
              const tour = tourById.get(id)
              return tour ? (
                <HeroCard
                  key={id}
                  tour={tour}
                  label={HERO_TOUR_LABELS[tour.id] || 'Hero tour'}
                  index={index}
                  priority={false}
                  comboPricing={getHeroPricing(tour.id, config.heroPricing)}
                />
              ) : (
                <div className="dd-card-skeleton" aria-hidden="true" key={`skeleton-${id}`} />
              )
            })}
            {heroesLoading && config.heroTourIds.length === 0 && (
              <div className="dd-card-skeleton" aria-hidden="true" />
            )}
          </div>
        </section>

        <section className="dd-combo-section" id="combo-deals">
          <div className="dd-section dd-combo-inner">
            <div className="dd-section-head dd-section-head-light">
              <p className="dd-eyebrow dd-eyebrow-gold">
                <Sparkles size={15} aria-hidden="true" /> Combo Deals
              </p>
              <h2 className="dd-section-title">The more you explore, the more you save.</h2>
              <p className="dd-section-lead">
                Mix and match the four hero tours. Special lets you book any 3 hero tours: add an
                optional fourth tour operated by Expedition-Go Tours and its 1.5% stacks on top of
                that tour’s existing December Sale price. Super Sale unlocks 3% off your next other
                tour operated by Expedition-Go Tours with the same email.
              </p>
            </div>

            <div className="dd-tier-grid">
              {config.tiers.map((tier) => {
                const active = classification.ok && classification.tier?.key === tier.key
                return (
                  <article className={`dd-tier-card${active ? ' is-active' : ''}`} key={tier.key}>
                    <div className="dd-tier-top">
                      <span className="dd-tier-icon">{tierIcon(tier.key)}</span>
                      <span className="dd-tier-value">{tierValueLabel(tier)}</span>
                    </div>
                    <h3 className="dd-tier-name">{tier.name}</h3>
                    <p className="dd-tier-composition">{tierComposition(tier)}</p>
                    <p className="dd-tier-desc">{tierDescription(tier)}</p>
                    <button type="button" className="dd-tier-cta" onClick={() => buildTier(tier.key)}>
                      Build this combo
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </article>
                )
              })}
            </div>

            <div className="dd-builder" id="combo-builder">
              <div className="dd-builder-head">
                <p className="dd-eyebrow dd-eyebrow-gold">
                  <ListChecks size={15} aria-hidden="true" /> Build your combo
                </p>
                <h3 className="dd-builder-title">Choose your hero experiences</h3>
                <p className="dd-builder-sub">
                  Select 2 hero tours for the Combo Deal, 3 for TravioGhana Special (with an
                  optional fourth Expedition-Go Tours tour for 1.5% off it), or all 4 to unlock
                  TravioGhana Super Sale’s next-tour 3% reward on another Expedition-Go Tours
                  experience.
                </p>
              </div>

              <div className={`dd-builder-layout${superSaleUnlocked ? ' dd-builder-layout-super' : ''}`}>
                <div className="dd-builder-main">
                  <div className="dd-hero-select-grid">
                    {heroTours.map((tour) => {
                      const selected = heroes.includes(tour.id)
                      const price = computeHeroPriceBreakdown(tour, getHeroPricing(tour.id, config.heroPricing))
                      return (
                        <button
                          type="button"
                          className={`dd-select-card${selected ? ' is-selected' : ''}`}
                          aria-pressed={selected}
                          onClick={() => toggleHero(tour.id)}
                          key={tour.id}
                        >
                          <span className="dd-select-media">
                            {tour.image ? (
                              <OptimizedImage
                                src={tour.image}
                                alt=""
                                width={124}
                                height={104}
                                widths={[124, 248]}
                                fit="crop"
                                gravity="auto"
                                sizes="(max-width: 760px) 104px, 124px"
                                loading="lazy"
                              />
                            ) : null}
                          </span>
                          <span className="dd-select-body">
                            <span className="dd-select-label">{HERO_TOUR_LABELS[tour.id] || 'Hero tour'}</span>
                            <span className="dd-select-title">{tour.title}</span>
                            <span className="dd-select-price">
                              {price.original > 0 ? (
                                <>
                                  {price.hasOffer ? <s>{formatUsd(price.original)}</s> : null}
                                  <strong>{formatUsd(price.afterOffer)}</strong>
                                </>
                              ) : (
                                'See live price'
                              )}
                            </span>
                          </span>
                          <span className="dd-select-check" aria-hidden="true">
                            {selected ? <Check size={14} strokeWidth={3} /> : null}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {superSaleUnlocked && (
                    <div className="dd-extra-panel dd-super-panel">
                      <div className="dd-extra-head">
                        <div>
                          <p className="dd-extra-title dd-super-title">
                            <Crown size={15} aria-hidden="true" />
                            <span>
                              Your <strong>TravioGhana Super Sale</strong> is unlocked: get{' '}
                              {superSalePercent}% off your next tour
                            </span>
                          </p>
                          <p className="dd-extra-sub">
                            Book all 4 hero tours at their December Sale prices. After payment,
                            you’ll get a one-time {superSalePercent}% reward on your next other
                            tour operated by Expedition-Go Tours, booked while signed in with the
                            same email, valid until 10 January 2027.
                          </p>
                        </div>
                      </div>
                      <div className="dd-super-tours">
                        <div className="dd-super-tours-head">
                          <span className="dd-super-tours-heading">
                            Expedition-Go tours eligible for {superSalePercent}% off
                          </span>
                          {superSaleTours.length > 0 && (
                            <span className="dd-super-tours-count">
                              {superSaleTours.length} tour{superSaleTours.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                        {superSaleTours.length === 0 ? (
                          <p className="dd-super-tours-empty">
                            Eligible Expedition-Go Tours experiences will appear here once our
                            catalogue loads.
                          </p>
                        ) : (
                          <ul
                            className="dd-super-tours-list"
                            data-lenis-prevent
                            aria-label={`Tours eligible for ${superSalePercent}% off`}
                          >
                            {superSaleTours.map(({ tour, price }) => (
                              <li className="dd-super-tour" key={tour.id}>
                                <span className="dd-super-tour-thumb">
                                  {tour.image ? (
                                    <OptimizedImage
                                      src={tour.image}
                                      alt=""
                                      width={88}
                                      height={88}
                                      widths={[88, 176]}
                                      fit="crop"
                                      gravity="auto"
                                      sizes="44px"
                                      loading="lazy"
                                    />
                                  ) : null}
                                </span>
                                <span className="dd-super-tour-info">
                                  <span className="dd-super-tour-title">{tour.title}</span>
                                  <span className="dd-super-tour-meta">
                                    {tour.location}
                                    {tour.duration ? ` · ${tour.duration}` : ''}
                                  </span>
                                </span>
                                <span className="dd-super-tour-price">
                                  {price.afterOffer > 0 ? (
                                    <>
                                      <span className="dd-super-tour-tag">{superSalePercent}% off</span>
                                      <span className="dd-super-tour-price-values">
                                        <s>{formatUsd(price.afterOffer)}</s>
                                        <strong>{formatUsd(price.afterReward)}</strong>
                                      </span>
                                    </>
                                  ) : (
                                    <span className="dd-super-tour-price-live">See live price</span>
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  {heroes.length === 3 && (
                    <div className="dd-extra-panel">
                      <div className="dd-extra-head">
                        <div>
                          <p className="dd-extra-title">
                            Your <strong>TravioGhana Special</strong> is ready. Add an optional
                            fourth tour for 1.5% off
                          </p>
                          <p className="dd-extra-sub">
                            You can continue to checkout with just your 3 hero tours at December
                            Sale prices. Or choose any other tour operated by Expedition-Go Tours
                            from our catalogue and get 1.5% off that fourth tour on top of its
                            current offers. Add the fourth hero tour above instead to unlock
                            TravioGhana Super Sale.
                          </p>
                        </div>
                      </div>
                      {selectedExtraId && extraCard && extraEligible ? (
                        <div className="dd-extra-selected">
                          <div className="dd-extra-selected-info">
                            <span className="dd-extra-tag">4th tour · 1.5% off</span>
                            <span className="dd-extra-selected-title">{extraCard.title}</span>
                            <span className="dd-extra-selected-meta">
                              {extraCard.location}{extraCard.duration ? ` · ${extraCard.duration}` : ''}
                            </span>
                          </div>
                          <div className="dd-extra-selected-actions">
                            <span className="dd-extra-selected-price">
                              {formatUsd(computeHeroPriceBreakdown(extraCard).afterOffer)}
                            </span>
                            <button
                              type="button"
                              className="dd-icon-btn"
                              onClick={() => {
                                setExtraId(null)
                                setSearch('')
                              }}
                              aria-label="Remove fourth tour"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="dd-picker-toggle"
                            onClick={() => setPickerOpen((open) => !open)}
                            aria-expanded={pickerOpen}
                            aria-controls="dd-tour-picker"
                          >
                            <Search size={16} aria-hidden="true" />
                            {pickerOpen ? 'Close tour picker' : 'Choose an optional fourth tour'}
                          </button>
                          <AnimatePresence initial={false}>
                            {pickerOpen && (
                              <motion.div
                                id="dd-tour-picker"
                                className="dd-picker"
                                initial={{ opacity: 0, y: -8, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -6, scale: 0.985 }}
                                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                              >
                                <label className="dd-picker-search">
                                  <Search size={16} aria-hidden="true" />
                                  <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search tours by name or destination"
                                    autoFocus
                                  />
                                </label>
                                {pickerTours.length > 0 && (
                                  <p className="dd-picker-count" aria-live="polite">
                                    {search.trim()
                                      ? `${pickerTours.length} matching tour${pickerTours.length === 1 ? '' : 's'}`
                                      : `${pickerTours.length} tours available`}
                                  </p>
                                )}
                                <ul className="dd-picker-list" data-lenis-prevent aria-label="Tours you can add">
                                  {pickerTours.length === 0 ? (
                                    <li className="dd-picker-empty">
                                      {catalogue.length === 0
                                        ? 'Loading tours…'
                                        : search.trim()
                                          ? 'No matching Expedition-Go Tours experiences found.'
                                          : 'No other Expedition-Go Tours experiences available.'}
                                    </li>
                                  ) : (
                                    pickerTours.map((tour) => {
                                      const price = computeHeroPriceBreakdown(tour)
                                      return (
                                        <li key={tour.id}>
                                          <button
                                            type="button"
                                            className="dd-picker-item"
                                            onClick={() => chooseExtra(tour.id)}
                                          >
                                            <span className="dd-picker-thumb">
                                              {tour.image ? (
                                                <OptimizedImage
                                                  src={tour.image}
                                                  alt=""
                                                  width={88}
                                                  height={88}
                                                  widths={[88, 176]}
                                                  fit="crop"
                                                  gravity="auto"
                                                  sizes="44px"
                                                  loading="lazy"
                                                />
                                              ) : null}
                                            </span>
                                            <span className="dd-picker-info">
                                              <span className="dd-picker-title">{tour.title}</span>
                                              <span className="dd-picker-meta">
                                                {tour.location}{tour.duration ? ` · ${tour.duration}` : ''}
                                              </span>
                                            </span>
                                            <span className="dd-picker-price">{formatUsd(price.afterOffer)}</span>
                                          </button>
                                        </li>
                                      )
                                    })
                                  )}
                                </ul>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </>
                      )}
                    </div>
                  )}

                  {heroes.length === 3 && !selectedExtraId && (
                    <p className="dd-builder-hint">
                      Your TravioGhana Special is ready to checkout with these 3 tours. Optionally
                      add another Expedition-Go Tours experience above for 1.5% off it, or select
                      the fourth hero tour to unlock TravioGhana Super Sale.
                    </p>
                  )}
                </div>

                <aside className="dd-summary" aria-live="polite">
                  <div className="dd-summary-top">
                    <p className="dd-summary-kicker">Your combo</p>
                    <h3 className="dd-summary-title">
                      {classification.ok && classification.tier
                        ? classification.tier.name
                        : heroes.length === 0
                          ? 'Start with two hero tours'
                          : 'Keep building your combo'}
                    </h3>
                    <p className="dd-summary-rule">
                      {classification.ok
                        ? comboRuleLabel(classification)
                        : classification.reason || 'Pick hero tours above to see your savings.'}
                    </p>
                  </div>
                  {selectedItems.length > 0 && (
                    <ul className="dd-summary-items">
                      {selectedItems.map((item) => (
                        <li className="dd-summary-item" key={item.tourId}>
                          <span className="dd-summary-item-name">
                            {item.isExtra ? item.card.title : HERO_TOUR_LABELS[item.tourId] || item.card.title}
                            {item.isExtra ? <em> · 4th tour</em> : null}
                          </span>
                          <span className="dd-summary-item-price">
                            {item.hasOffer ? <s>{formatUsd(item.original)}</s> : null}
                            {formatUsd(item.afterOffer)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <dl className="dd-summary-totals">
                    <div>
                      <dt>December Sale subtotal</dt>
                      <dd>{formatUsd(totals.afterOffer)}</dd>
                    </div>
                    {totals.comboDiscount > 0 && (
                      <div className="dd-summary-discount">
                        <dt>{classification.ok && classification.tier ? classification.tier.name : 'Combo'} discount</dt>
                        <dd>−{formatUsd(totals.comboDiscount)}</dd>
                      </div>
                    )}
                    <div className="dd-summary-total">
                      <dt>Combo total</dt>
                      <dd>{formatUsd(totals.total)}</dd>
                    </div>
                  </dl>
                  {classification.ok && classification.tier?.key === 'SUPER_SALE' && (
                    <p className="dd-summary-unlock">
                      <Crown size={13} aria-hidden="true" />
                      After payment, unlock a one-time 3% reward on your next other tour operated
                      by Expedition-Go Tours with the same signed-in email. Valid until 10 January
                      2027.
                    </p>
                  )}
                  <button
                    type="button"
                    className="dd-btn dd-btn-gold dd-summary-cta"
                    disabled={!checkoutAvailable}
                    onClick={handleContinue}
                    onPointerEnter={() => prefetchCheckout(checkoutIds)}
                    onFocus={() => prefetchCheckout(checkoutIds)}
                    onTouchStart={() => prefetchCheckout(checkoutIds)}
                  >
                    {comboParam
                      ? config.checkoutEnabled
                        ? 'Continue to combo checkout'
                        : 'Combo checkout opens soon'
                      : 'December deals have ended'}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="dd-summary-share"
                    onClick={handleShare}
                    disabled={!shareAvailable}
                    aria-label="Share this combo link"
                  >
                    {shareState === 'copied' ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <ArrowUpRight size={16} aria-hidden="true" />
                    )}
                    <span aria-live="polite">
                      {shareState === 'copied' ? 'Link copied' : 'Share this combo'}
                    </span>
                  </button>
                  <p className="dd-summary-note">
                    From-prices per adult, before your date and traveler selection. Final pricing,
                    dates and one shared pickup location are confirmed at checkout. Offer ends{' '}
                    {endLabel}.
                  </p>
                </aside>
              </div>
            </div>
          </div>
        </section>

        <section className="dd-section dd-how">
          <div className="dd-section-head">
            <p className="dd-eyebrow">
              <ListChecks size={15} aria-hidden="true" /> How it works
            </p>
            <h2 className="dd-section-title">Three steps to a December to remember.</h2>
          </div>
          <ol className="dd-steps">
            <li className="dd-step">
              <span className="dd-step-num">01</span>
              <h3>Pick your hero tours</h3>
              <p>
                Choose any two for the Combo Deal, three for TravioGhana Special (with an optional
                fourth tour for 1.5% off it), or all four to unlock TravioGhana Super Sale’s
                next-tour 3% reward.
              </p>
            </li>
            <li className="dd-step">
              <span className="dd-step-num">02</span>
              <h3>Plan dates, travelers &amp; pickup</h3>
              <p>
                Give each tour its own date, set your travelers, and confirm one shared pickup
                location for the whole combo before you pay.
              </p>
            </li>
            <li className="dd-step">
              <span className="dd-step-num">03</span>
              <h3>Pay once, get every ticket</h3>
              <p>
                One secure Stripe checkout covers the whole combo. Each tour gets its own booking
                reference and confirmation, with its own cancellation policy.
              </p>
            </li>
          </ol>
        </section>

        <section className="dd-section dd-faq" id="december-deals-faq">
          <div className="dd-section-head">
            <p className="dd-eyebrow">
              <HelpCircle size={15} aria-hidden="true" /> Good to know
            </p>
            <h2 className="dd-section-title">Massive December Deals: questions, answered.</h2>
          </div>
          <DealsFAQ />
          {isFallback && (
            <p className="dd-fallback-note">
              Live campaign details load from our booking system. Prices shown are based on the
              latest available tour data and are confirmed at checkout.
            </p>
          )}
        </section>

        <section className="dd-closing">
          <div className="dd-closing-inner">
            <div>
              <p className="dd-eyebrow dd-eyebrow-gold">
                <PartyPopper size={15} aria-hidden="true" /> Ready when you are
              </p>
              <h2 className="dd-closing-title">Give yourself a Ghanaian December.</h2>
              <p className="dd-closing-lead">
                Four signature experiences, one easy combo checkout, and extra savings when you
                book them together before {endLabel}.
              </p>
            </div>
            <div className="dd-closing-actions">
              <a
                href="#combo-builder"
                className="dd-btn dd-btn-gold"
                onClick={(e) => {
                  e.preventDefault()
                  scrollToId('combo-builder')
                }}
              >
                Build your combo
                <ArrowRight size={17} aria-hidden="true" />
              </a>
              <a
                href="#hero-products"
                className="dd-btn dd-btn-ghost"
                onClick={(e) => {
                  e.preventDefault()
                  scrollToId('hero-products')
                }}
              >
                See the hero tours
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <AnimatePresence>
        {transitioning && (
          <BookingTransition
            onDone={finishTransitionNavigation}
            animationSrc={SANTA_ANIMATION}
            durationMs={3000}
            caption="Preparing your combo checkout"
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function DealsFAQ() {
  const [openItems, setOpenItems] = useState<Set<number>>(() => new Set())
  const toggle = (index: number) => {
    setOpenItems((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }
  return (
    <div className="dd-faq-list">
      {FAQ_ITEMS.map((item, index) => {
        const open = openItems.has(index)
        return (
          <div className={`dd-faq-item${open ? ' dd-faq-item-open' : ''}`} key={item.question}>
            <h3 className="dd-faq-heading">
              <button
                type="button"
                id={`dd-faq-trigger-${index}`}
                className="dd-faq-trigger"
                aria-expanded={open}
                aria-controls={`dd-faq-panel-${index}`}
                onClick={() => toggle(index)}
              >
                <span>{item.question}</span>
                <span className="dd-faq-icon" aria-hidden="true" />
              </button>
            </h3>
            <div
              id={`dd-faq-panel-${index}`}
              className="dd-faq-panel"
              role="region"
              aria-labelledby={`dd-faq-trigger-${index}`}
              aria-hidden={!open}
            >
              <div className="dd-faq-panel-inner">
                <p>{item.answer}</p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function useCountdownValue(endDate: string) {
  // Kept inline to avoid an extra import cycle in the hot page file; mirrors useCountdown.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endDate])
  const end = new Date(endDate).getTime()
  const remaining = Number.isFinite(end) ? Math.max(0, end - now) : 0
  return {
    days: Math.floor(remaining / 86_400_000),
    hours: Math.floor((remaining % 86_400_000) / 3_600_000),
    minutes: Math.floor((remaining % 3_600_000) / 60_000),
    seconds: Math.floor((remaining % 60_000) / 1000),
    ended: remaining <= 0,
  }
}
