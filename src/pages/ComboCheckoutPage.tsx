import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  CreditCard,
  Crown,
  Info,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import SEO from '../components/SEO'
import Footer from '../components/Footer'
import OptimizedImage from '@/components/shared/OptimizedImage'
import LocationPicker from '../components/booking/LocationPicker'
import PhoneField from '../components/booking/PhoneField'
import CheckoutElements, { type CheckoutElementsHandle } from '../components/booking/CheckoutElements'
import { CalendarPicker } from '../components/ui/apple-calendar-picker'
import { useAuthUser } from '../hooks/useAuthUser'
import { useExpeditionTour, type TourDetailData } from '../hooks/useExpeditionTours'
import { usePaymentCapabilities, useTourAvailability } from '../hooks/useExpeditionBookings'
import {
  useComboGroup,
  useComboPaymentIntent,
  useComboPaypalApproval,
  useComboQuote,
  useCaptureComboPaypal,
  useConfirmCombo,
  useDecemberDealsConfig,
  useReleaseCombo,
  type ComboQuoteInputItem,
} from '../hooks/useDecemberDeals'
import { useTravelerSelection } from '../hooks/useTravelerSelection'
import type { DayAvailability } from '../lib/tourAvailability'
import { setGuestToken } from '../lib/api'
import { buildE164Phone, isValidPhoneInput } from '../lib/phone'
import { resolveMethod } from '../lib/paymentSelection'
import { distanceMeters, pickupZoneStatus, type PickupAreaShape } from '../lib/pickupZone'
import {
  classifyComboSelection,
  findSameDateConflict,
  formatUsd,
  HERO_TOUR_LABELS,
  isCampaignActive,
  SAME_DATE_COMBO_ERROR,
  toDateInput,
  type ComboClassification,
  type DecemberDealsConfig,
} from '../lib/decemberDeals'
import visaLogo from '../assets/icons/card-brands/visa.svg'
import mastercardLogo from '../assets/icons/card-brands/mastercard.svg'
import amexLogo from '../assets/icons/card-brands/amex.svg'
import discoverLogo from '../assets/icons/card-brands/discover.svg'
import paypalMark from '../assets/payments/paypal-logo.svg'
import paypalWordmark from '../assets/payments/paypal-wordmark.svg'
import './ComboCheckoutPage.css'

// ─── Helpers ────────────────────────────────────────────────────────────────

function numberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function findSearchOrigin(tours: TourDetailData[]): { lat: number; lng: number } | null {
  for (const tour of tours) {
    const lat = numberOrNull(tour.meetingPointLat)
    const lng = numberOrNull(tour.meetingPointLng)
    if (lat != null && lng != null) return { lat, lng }
  }
  for (const tour of tours) {
    for (const area of (tour.pickupAreas ?? []) as PickupAreaShape[]) {
      const lat = numberOrNull(area.lat)
      const lng = numberOrNull(area.lng)
      if (lat != null && lng != null) return { lat, lng }
      const first = area.polygon?.[0]
      const pLat = numberOrNull(first?.[0])
      const pLng = numberOrNull(first?.[1])
      if (pLat != null && pLng != null) return { lat: pLat, lng: pLng }
    }
    for (const loc of tour.pickupLocations ?? []) {
      const lat = numberOrNull(loc.lat)
      const lng = numberOrNull(loc.lng)
      if (lat != null && lng != null) return { lat, lng }
    }
  }
  return null
}

function guestsLabel(count: number): string {
  return `${count} ${count === 1 ? 'guest' : 'guests'}`
}

function totalGuests(travelers: Record<string, unknown> | undefined | null): number {
  if (!travelers || typeof travelers !== 'object') return 0
  return Object.values(travelers).reduce<number>(
    (sum, value) =>
      typeof value === 'number' && Number.isFinite(value) && value > 0 ? sum + value : sum,
    0,
  )
}

interface GuestInfo {
  travelersPayload: Record<string, number>
  totalTravelers: number
  valid: boolean
}

function allTravelersValid(tours: TourDetailData[], infoByTour: Record<string, GuestInfo>): boolean {
  return tours.length > 0 && tours.every((tour) => infoByTour[tour.id]?.valid === true)
}

function buildQuoteItems(
  tours: TourDetailData[],
  dates: Record<string, string>,
  guestInfo: Record<string, GuestInfo>,
  getOption: (tour: TourDetailData) => string | undefined,
): ComboQuoteInputItem[] {
  return tours.map((tour) => ({
    tourId: tour.id,
    travelDate: dates[tour.id] || '',
    optionId: getOption(tour) || undefined,
    travelers: guestInfo[tour.id]?.travelersPayload || {},
  }))
}

function buildConfirmItems(
  tours: TourDetailData[],
  dates: Record<string, string>,
  guestInfo: Record<string, GuestInfo>,
  getOption: (tour: TourDetailData) => string | undefined,
  extras: {
    phoneNumber: string
    location?: string
    details: { name: string; ageGroup: string }[]
  },
) {
  return tours.map((tour) => ({
    tourId: tour.id,
    travelDate: dates[tour.id],
    optionId: getOption(tour),
    travelers: {
      ...(guestInfo[tour.id]?.travelersPayload || {}),
      phoneNumber: extras.phoneNumber,
      ...(extras.location ? { location: extras.location } : {}),
      details: extras.details,
    },
  }))
}

function formatShortDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

interface DateBounds {
  minDate: Date
  maxDate: Date
  minKey: string
  maxKey: string
  minLabel: string
  maxLabel: string
}

function getDateBounds(config: DecemberDealsConfig): DateBounds {
  const toLocalDate = (iso: string) => {
    const [y, m, d] = new Date(iso).toISOString().slice(0, 10).split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const minDate = toLocalDate(config.campaign.startDate)
  const maxDate = toLocalDate(config.campaign.endDate)
  const format = (date: Date) =>
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return {
    minDate,
    maxDate,
    minKey: toDateInput(minDate),
    maxKey: toDateInput(maxDate),
    minLabel: format(minDate),
    maxLabel: format(maxDate),
  }
}

function sellableOptions(tour: TourDetailData) {
  return (Array.isArray(tour.options) ? tour.options : []).filter((option) => !option.isPrivate)
}

type PickupStatus = 'in_area' | 'outside' | 'excluded' | 'no_coords'

function tourRequiresPickup(tour: TourDetailData): boolean {
  if (tour.meetingMode === 'meeting_point' || tour.meetingMode === 'none') return false
  return (
    tour.meetingMode === 'pickup' ||
    tour.pickupIncluded === true ||
    (tour.pickupAreas?.length ?? 0) > 0 ||
    (tour.pickupLocations?.length ?? 0) > 0 ||
    tour.pickupType != null
  )
}

function pickupStatusFor(
  tour: TourDetailData,
  addressName: string,
  coords: { lat: number; lng: number } | null,
): PickupStatus {
  if (!coords) return 'no_coords'
  const areas = (tour.pickupAreas || []) as PickupAreaShape[]
  if (areas.length > 0) {
    const status = pickupZoneStatus({ name: addressName, lat: coords.lat, lng: coords.lng }, areas)
    return status === 'in_area' || status === 'outside' || status === 'excluded' ? status : 'outside'
  }
  const locations = tour.pickupLocations || []
  const matches = locations.some((location) => {
    const lat = location.lat
    const lng = location.lng
    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      return distanceMeters(coords.lat, coords.lng, lat, lng) <= 200
    }
    return Boolean(location.name) && addressName.toLowerCase().includes(String(location.name).toLowerCase())
  })
  return matches ? 'in_area' : 'outside'
}

function isHoldPast(expiresAt?: string | null): boolean {
  if (!expiresAt) return false
  const deadline = new Date(expiresAt).getTime()
  return !Number.isFinite(deadline) || deadline <= Date.now()
}

function useHoldExpired(expiresAt?: string | null): boolean {
  const deadline = expiresAt ?? null
  const [state, setState] = useState(() => ({
    deadline,
    expired: isHoldPast(deadline),
  }))
  // Adjust when the deadline prop arrives/changes (React's render-time state
  // adjustment) so an already-lapsed hold never flashes the payment form.
  if (state.deadline !== deadline) {
    setState({ deadline, expired: isHoldPast(deadline) })
  }
  const expired = state.deadline === deadline ? state.expired : isHoldPast(deadline)

  useEffect(() => {
    if (!deadline || expired) return
    const remaining = new Date(deadline).getTime() - Date.now()
    if (remaining <= 0) return
    const timer = window.setTimeout(() => {
      setState({ deadline, expired: true })
    }, remaining)
    return () => window.clearTimeout(timer)
  }, [deadline, expired])

  return expired
}

function useHoldCountdown(expiresAt?: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [expiresAt])
  if (!expiresAt) return { minutes: 0, seconds: 0, expired: false }
  const end = new Date(expiresAt).getTime()
  const remaining = Number.isFinite(end) ? Math.max(0, end - now) : 0
  return {
    minutes: Math.floor(remaining / 60_000),
    seconds: Math.floor((remaining % 60_000) / 1000),
    expired: remaining <= 0,
  }
}

// ─── Date picker per tour ───────────────────────────────────────────────────

function ComboDatePicker({
  tour,
  value,
  onChange,
  disabled,
  bounds,
}: {
  tour: TourDetailData
  value?: string
  onChange: (value: string) => void
  disabled?: boolean
  bounds: DateBounds
}) {
  const [open, setOpen] = useState(false)
  const clampMonth = useCallback(
    (date: Date) => {
      const target = new Date(date.getFullYear(), date.getMonth(), 1)
      const min = new Date(bounds.minDate.getFullYear(), bounds.minDate.getMonth(), 1)
      const max = new Date(bounds.maxDate.getFullYear(), bounds.maxDate.getMonth(), 1)
      return target < min ? min : target > max ? max : target
    },
    [bounds.minDate, bounds.maxDate],
  )
  const [visible, setVisible] = useState(() => {
    const base = value ? new Date(`${value}T00:00:00`) : new Date()
    const target = clampMonth(base)
    return { year: target.getFullYear(), month: target.getMonth() }
  })
  const monthStart = `${visible.year}-${String(visible.month + 1).padStart(2, '0')}-01`
  const monthEnd = toDateInput(new Date(visible.year, visible.month + 1, 0))
  const { data, isLoading } = useTourAvailability(tour.id, monthStart, monthEnd)
  const statusByDate = useMemo(() => {
    const map = new Map<string, string>()
    for (const day of data ?? []) map.set(day.date, day.status)
    return map
  }, [data])
  const selectedDate = value ? new Date(`${value}T00:00:00`) : null
  const outOfRangeMessage = `December Deals travel dates are ${bounds.minLabel} – ${bounds.maxLabel}`
  const footerMessage = `December Deals travel dates: ${bounds.minLabel} – ${bounds.maxLabel}`

  return (
    <div className="dc-date">
      <button
        type="button"
        className={`dc-date-btn${value ? ' has-value' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        disabled={disabled}
      >
        <CalendarDays size={16} aria-hidden="true" />
        <span>{value ? formatShortDate(value) : 'Choose a date'}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <CalendarPicker
          isOpen={open}
          onClose={() => setOpen(false)}
          selectedDate={selectedDate}
          onDateSelect={(date) => {
            const key = toDateInput(date)
            if (key < bounds.minKey || key > bounds.maxKey) return
            onChange(key)
            setOpen(false)
          }}
          getAvailability={(date): DayAvailability => {
            const key = toDateInput(date)
            if (key < bounds.minKey || key > bounds.maxKey) return 'blocked'
            return (statusByDate.get(key) as DayAvailability | undefined) ?? (isLoading ? 'blocked' : 'available')
          }}
          minDate={bounds.minDate}
          maxDate={bounds.maxDate}
          outOfRangeMessage={outOfRangeMessage}
          footer={<p className="dc-date-range-note">{footerMessage}</p>}
          loading={isLoading}
          onMonthChange={(year, month) => setVisible({ year, month })}
        />
      )}
    </div>
  )
}

// ─── Tour card ──────────────────────────────────────────────────────────────

function ComboTourCard({
  tour,
  index,
  isExtra,
  discountPct,
  date,
  onDateChange,
  chosenOption,
  onOptionChange,
  disabled,
  bounds,
  onGuestsChange,
  image,
}: {
  tour: TourDetailData
  index: number
  isExtra: boolean
  discountPct?: number
  date?: string
  onDateChange: (date: string) => void
  chosenOption?: string
  onOptionChange: (optionId: string) => void
  disabled?: boolean
  bounds: DateBounds
  onGuestsChange: (tourId: string, info: GuestInfo) => void
  image?: string
}) {
  const {
    travelerOptions,
    increment,
    decrement,
    canIncrementCount,
    canDecrementCount,
    travelersPayload,
    totalTravelers,
    mixIssues,
  } = useTravelerSelection(tour, { defaultAdultCount: 1 })
  const valid = totalTravelers >= 1 && mixIssues.length === 0
  const options = sellableOptions(tour)

  useEffect(() => {
    onGuestsChange(tour.id, { travelersPayload, totalTravelers, valid })
  }, [tour.id, travelersPayload, totalTravelers, valid, onGuestsChange])

  const kicker = isExtra ? `Fourth tour · ${discountPct}% off` : HERO_TOUR_LABELS[tour.id] || `Hero tour ${index + 1}`
  const meta = [tour.location, tour.duration, tour.category].filter(Boolean).join(' · ')

  return (
    <article className="dc-tour-card">
      <div className="dc-tour-head">
        <div className="dc-tour-thumb">
          {image ? (
            <OptimizedImage src={image} alt="" width={72} height={72} sizes="72px" loading="lazy" />
          ) : null}
        </div>
        <div className="dc-tour-info">
          <p className="dc-tour-kicker">{kicker}</p>
          <h3 className="dc-tour-title">{tour.title}</h3>
          <p className="dc-tour-meta">{meta}</p>
        </div>
      </div>

      <div className="dc-tour-fields">
        <div className="dc-field">
          <span className="dc-field-label">Date</span>
          <ComboDatePicker
            tour={tour}
            value={date}
            onChange={onDateChange}
            disabled={disabled}
            bounds={bounds}
          />
        </div>
        {options.length > 1 && (
          <label className="dc-field dc-field-select">
            <span className="dc-field-label">Option</span>
            <select
              value={chosenOption || ''}
              onChange={(e) => onOptionChange(e.target.value)}
              disabled={disabled}
            >
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="dc-tour-guests">
        <div className="dc-tour-guests-head">
          <span className="dc-field-label">Guests for this tour</span>
          <span className="dc-tour-guests-total">{guestsLabel(totalTravelers)}</span>
        </div>
        <div className="dc-travelers">
          {travelerOptions.map((option) => (
            <div className="dc-traveler-row" key={option.key}>
              <div className="dc-traveler-copy">
                <p className="dc-traveler-label">{option.label}</p>
                <p className="dc-traveler-age">{[option.age, option.price].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="dc-stepper">
                <button
                  type="button"
                  onClick={() => decrement(option.key)}
                  disabled={!canDecrementCount(option.key) || disabled}
                  aria-label={`Remove ${option.label} for ${tour.title}`}
                >
                  <Minus size={15} />
                </button>
                <span aria-live="polite">{option.count}</span>
                <button
                  type="button"
                  onClick={() => increment(option.key)}
                  disabled={!canIncrementCount(option.key) || disabled}
                  aria-label={`Add ${option.label} for ${tour.title}`}
                >
                  <Plus size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {mixIssues.length > 0 && (
          <p className="dc-inline-warning" role="alert">
            <AlertTriangle size={15} aria-hidden="true" /> {mixIssues[0].message}
          </p>
        )}
      </div>

      {isExtra && discountPct != null && (
        <p className="dc-tour-note">
          Your TravioGhana Special discount of {discountPct}% applies to this tour only.
        </p>
      )}
    </article>
  )
}

// ─── Message / loading shells ───────────────────────────────────────────────

function MessagePage({
  title,
  body,
  backTo,
  backLabel,
  busy = false,
}: {
  title: string
  body: string
  backTo?: string
  backLabel?: string
  busy?: boolean
}) {
  return (
    <div className="dc-page dc-message-page">
      <SEO title="December Deals checkout" robots="noindex, nofollow" />
      <div className="dc-message-card">
        <span className="dc-message-icon" aria-hidden="true">
          {busy ? <Loader2 size={24} className="dc-spin" /> : <AlertTriangle size={24} />}
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
        {backTo && (
          <Link to={backTo} className="dc-btn dc-btn-primary">
            {backLabel || 'Back to December Deals'}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
      <Footer />
    </div>
  )
}

// ─── Page root ──────────────────────────────────────────────────────────────

export default function ComboCheckoutPage() {
  const [searchParams] = useSearchParams()
  const groupId = searchParams.get('group')
  const { config } = useDecemberDealsConfig()
  const active = isCampaignActive(config)

  if (groupId && searchParams.get('paypal') === 'cancelled') {
    return <CancelledPaypal groupId={groupId} tours={searchParams.get('tours')} />
  }
  if (groupId) {
    return <ComboPaymentPage groupId={groupId} />
  }
  if (!config.checkoutEnabled || !active) {
    return (
      <MessagePage
        title="Combo checkout is not available"
        body="The Massive December Deals combo checkout is not open right now. Browse the December Deals to see the current offers."
        backTo="/december-deals"
        backLabel="Back to December Deals"
      />
    )
  }
  return <ComboCheckoutFlow config={config} />
}

function ComboCheckoutFlow({ config }: { config: DecemberDealsConfig }) {
  const [searchParams] = useSearchParams()
  const ids = useMemo(
    () =>
      (searchParams.get('tours') || '')
        .split(',')
        .map((id) => decodeURIComponent(id.trim()))
        .filter(Boolean),
    [searchParams],
  )
  const classification = useMemo(() => classifyComboSelection(ids, config), [ids, config])

  const tour0 = useExpeditionTour(ids[0])
  const tour1 = useExpeditionTour(ids[1])
  const tour2 = useExpeditionTour(ids[2])
  const tour3 = useExpeditionTour(ids[3])
  const queries = [tour0, tour1, tour2, tour3]
  const tours = ids
    .map((_, index) => queries[index]?.data)
    .filter((tour): tour is TourDetailData => Boolean(tour))
  const isLoading = ids.slice(0, 4).some((_, index) => queries[index]?.isLoading)
  const isError = ids.slice(0, 4).some((_, index) => queries[index]?.isError)

  if (ids.length === 0 || !classification.ok) {
    return (
      <MessagePage
        title="This combo needs a little adjusting"
        body={
          !classification.ok && classification.reason
            ? classification.reason
            : 'Choose 2 hero tours for the Combo Deal, 3 hero tours for TravioGhana Special (with an optional 4th tour for 1.5% off it), or all 4 hero tours to unlock TravioGhana Super Sale’s next-tour 3% reward.'
        }
        backTo="/december-deals"
        backLabel="Build your combo"
      />
    )
  }
  if (isLoading || tours.length < ids.length) {
    if (isError) {
      return (
        <MessagePage
          title="We couldn’t load one of your tours"
          body="One of the selected tours is unavailable right now. Please try again or build your combo again."
          backTo="/december-deals"
          backLabel="Back to December Deals"
        />
      )
    }
    return (
      <div className="dc-page dc-loading-page" role="status" aria-live="polite">
        <SEO title="December Deals checkout" robots="noindex, nofollow" />
        <Loader2 size={26} className="dc-spin" aria-hidden="true" />
        <p>Preparing your December combo…</p>
      </div>
    )
  }
  return <ComboCheckoutForm tours={tours} classification={classification} config={config} />
}

function ComboCheckoutForm({
  tours,
  classification,
  config,
}: {
  tours: TourDetailData[]
  classification: ComboClassification & { ok: true }
  config: DecemberDealsConfig
}) {
  const navigate = useNavigate()
  const user = useAuthUser()
  const bounds = useMemo(() => getDateBounds(config), [config])
  const [dates, setDates] = useState<Record<string, string>>({})
  const [chosenOptions, setChosenOptions] = useState<Record<string, string>>({})
  const [leadName, setLeadName] = useState(() => user?.name || '')
  const [leadEmail, setLeadEmail] = useState(() => user?.email || '')
  const [countryCode, setCountryCode] = useState('+233')
  const [phone, setPhone] = useState('')
  const [pickupMode, setPickupMode] = useState<'now' | 'later'>('now')
  const [pickupAddress, setPickupAddress] = useState('')
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [guestInfo, setGuestInfo] = useState<Record<string, GuestInfo>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const capabilities = usePaymentCapabilities('USD', 'now')
  const paypalAvailable = !!capabilities.data?.paypal.available
  const [paymentChoice, setPaymentChoice] = useState<'card' | 'paypal'>('card')
  const paymentMethod = resolveMethod(paymentChoice, paypalAvailable)

  const confirmCombo = useConfirmCombo()

  const handleGuestsChange = useCallback((tourId: string, info: GuestInfo) => {
    setGuestInfo((prev) => {
      const existing = prev[tourId]
      if (
        existing &&
        existing.totalTravelers === info.totalTravelers &&
        existing.valid === info.valid &&
        JSON.stringify(existing.travelersPayload) === JSON.stringify(info.travelersPayload)
      ) {
        return prev
      }
      return { ...prev, [tourId]: info }
    })
  }, [])

  const pickupTours = useMemo(() => tours.filter(tourRequiresPickup), [tours])
  const pickupOrigin = useMemo(() => findSearchOrigin(pickupTours), [pickupTours])
  const pickupStatuses = useMemo(() => {
    const out: Record<string, PickupStatus> = {}
    for (const tour of pickupTours) out[tour.id] = pickupStatusFor(tour, pickupAddress, pickupCoords)
    return out
  }, [pickupTours, pickupAddress, pickupCoords])
  const excludedTours = pickupTours.filter((tour) => pickupStatuses[tour.id] === 'excluded')
  const outsideTours = pickupTours.filter((tour) => pickupStatuses[tour.id] === 'outside')
  const hasPickupCoords = pickupAddress.trim().length >= 3 && pickupCoords != null
  const hasExcluded = excludedTours.length > 0
  const pickupCompleteForPayload = pickupMode === 'later' || !hasPickupCoords
  const pickupBlocksCheckout = pickupTours.length > 0 && hasExcluded

  const selectedOptionId = useCallback(
    (tour: TourDetailData) => {
      const options = sellableOptions(tour)
      if (options.length === 0) return undefined
      const chosen = chosenOptions[tour.id]
      if (chosen && options.some((option) => option.id === chosen)) return chosen
      if (tour.defaultOptionId && options.some((option) => option.id === tour.defaultOptionId)) {
        return tour.defaultOptionId
      }
      return options[0]?.id
    },
    [chosenOptions],
  )

  const allDatesChosen = tours.every((tour) => !!dates[tour.id])
  const allDatesInBounds = tours.every((tour) => {
    const date = dates[tour.id]
    return !!date && date >= bounds.minKey && date <= bounds.maxKey
  })
  const tourIds = useMemo(() => tours.map((tour) => tour.id), [tours])
  const dateConflict = useMemo(() => findSameDateConflict(tourIds, dates), [tourIds, dates])
  const noDateConflict = dateConflict == null
  const datesReady = allDatesChosen && allDatesInBounds && noDateConflict
  const travelersReady = allTravelersValid(tours, guestInfo)
  const quoteItems = useMemo(
    () => buildQuoteItems(tours, dates, guestInfo, selectedOptionId),
    [tours, dates, guestInfo, selectedOptionId],
  )
  const quoteEnabled = datesReady && travelersReady
  const quoteQuery = useComboQuote(quoteItems, quoteEnabled)
  const quote = quoteEnabled ? quoteQuery.data : undefined
  const quoteFetching = quoteEnabled && quoteQuery.isFetching
  const quoteError = quoteEnabled
    ? quoteQuery.error instanceof Error
      ? quoteQuery.error.message
      : quoteQuery.error
        ? 'Could not price this combo. Please try again.'
        : null
    : null

  const nameOk = leadName.trim().length > 1
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail.trim())
  const phoneOk = phone.trim().length > 0 && isValidPhoneInput(countryCode, phone)
  const contactOk = nameOk && emailOk && phoneOk
  const phoneE164 = phoneOk ? buildE164Phone(countryCode, phone) : null

  const canSubmit =
    quoteEnabled &&
    Boolean(quote) &&
    !quoteFetching &&
    !quoteError &&
    contactOk &&
    !pickupBlocksCheckout &&
    !confirmCombo.isPending

  const pickupPayload = useMemo(() => {
    if (pickupTours.length === 0) return undefined
    if (pickupCompleteForPayload) return { pickupLater: true as const }
    if (!pickupCoords) return undefined
    return {
      address: {
        name: pickupAddress.trim(),
        address: pickupAddress.trim(),
        lat: pickupCoords.lat,
        lng: pickupCoords.lng,
      },
      ...(outsideTours.length > 0 || pickupTours.some((tour) => pickupStatuses[tour.id] !== 'in_area')
        ? { skipValidation: true }
        : {}),
    }
  }, [
    pickupTours,
    pickupCompleteForPayload,
    pickupCoords,
    pickupAddress,
    outsideTours,
    pickupStatuses,
  ])

  const handleContinue = async () => {
    if (!canSubmit || !quote || !phoneE164 || confirmCombo.isPending || submittingRef.current) return
    submittingRef.current = true
    setSubmitError(null)
    const travelerExtras = {
      phoneNumber: phoneE164,
      ...(!pickupCompleteForPayload && pickupAddress.trim()
        ? { location: pickupAddress.trim() }
        : {}),
      details: [{ name: leadName.trim(), ageGroup: 'adult' }],
    }
    try {
      const result = await confirmCombo.mutateAsync({
        items: buildConfirmItems(tours, dates, guestInfo, selectedOptionId, travelerExtras),
        ...(pickupPayload ? { pickup: pickupPayload } : {}),
        paymentProvider: paymentMethod === 'paypal' ? 'paypal' : 'stripe',
        leadTraveler: { name: leadName.trim(), email: leadEmail.trim(), phone: phoneE164 },
        specialRequests: '',
      })
      if (result.payment?.guestToken) setGuestToken(result.payment.guestToken)
      if (paymentMethod === 'paypal') {
        if (result.payment?.provider !== 'paypal' || !result.payment.approvalUrl) {
          throw new Error('PayPal could not be started. Please try again or choose Stripe.')
        }
        window.location.assign(result.payment.approvalUrl)
        return
      }
      if (result.payment?.provider === 'paypal') {
        throw new Error('Stripe payment could not be started. Please try again.')
      }
      if (!result.payment?.groupId) {
        throw new Error('Stripe payment could not be started. Please try again.')
      }
      navigate(`/december-deals/checkout?group=${encodeURIComponent(result.payment.groupId)}`, {
        replace: true,
      })
    } catch (err) {
      submittingRef.current = false
      setSubmitError(
        err instanceof Error ? err.message : 'Could not start payment. Please try again.',
      )
    }
  }

  const tierName = classification.tier?.name || 'Combo Deal'

  return (
    <div className="dc-page">
      <SEO title="December Deals checkout" robots="noindex, nofollow" />
      <header className="dc-topbar">
        <div className="dc-topbar-inner">
          <Link to="/december-deals" className="dc-back-link" aria-label="Back to December Deals">
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Back</span>
          </Link>
          <span className="dc-topbar-title">{tierName}</span>
          <span className="dc-topbar-step">
            <ShieldCheck size={15} aria-hidden="true" /> Secure checkout
          </span>
        </div>
      </header>
      <main className="dc-shell">
        <div className="dc-head">
          <p className="dc-eyebrow">Massive December Deals</p>
          <h1 className="dc-title">Plan your December combo</h1>
          <p className="dc-lead">
            Pick a date and guests for each tour, confirm your pickup (now or later), then pay once
            for the whole combo. Combo savings are applied on top of each tour’s existing December
            Sale price.
          </p>
        </div>

        <div className="dc-layout">
          <div className="dc-main">
            <section className="dc-block" aria-labelledby="dc-dates-title">
              <h2 className="dc-block-title" id="dc-dates-title">
                <span>1</span> Pick dates &amp; guests
              </h2>
              <p className="dc-block-sub">
                Each experience must be on a different day. Choose a date and guest count for every
                tour in your {tierName}; guests can differ per tour. Travel dates must fall between{' '}
                {bounds.minLabel} and {bounds.maxLabel}.
              </p>
              {!noDateConflict && (
                <p className="dc-inline-warning" role="alert">
                  <AlertTriangle size={15} aria-hidden="true" /> {SAME_DATE_COMBO_ERROR}
                </p>
              )}
              <div className="dc-tour-list">
                {tours.map((tour, index) => {
                  const isExtra =
                    classification.tier?.key === 'SPECIAL' && tour.id === classification.extraTourId
                  const image = tour.coverPhoto || tour.images?.[0] || ''
                  return (
                    <ComboTourCard
                      key={tour.id}
                      tour={tour}
                      index={index}
                      isExtra={isExtra}
                      discountPct={isExtra ? classification.tier?.discountPct : undefined}
                      image={image}
                      date={dates[tour.id]}
                      onDateChange={(value) => {
                        setDates((prev) => ({ ...prev, [tour.id]: value }))
                        setSubmitError(null)
                      }}
                      chosenOption={selectedOptionId(tour)}
                      onOptionChange={(value) =>
                        setChosenOptions((prev) => ({ ...prev, [tour.id]: value }))
                      }
                      disabled={confirmCombo.isPending}
                      bounds={bounds}
                      onGuestsChange={handleGuestsChange}
                    />
                  )
                })}
              </div>
            </section>

            {pickupTours.length > 0 && (
              <section className="dc-block dc-pickup-block" aria-labelledby="dc-pickup-title">
                <h2 className="dc-block-title" id="dc-pickup-title">
                  <span>2</span> Pickup location
                </h2>
                <p className="dc-block-sub">
                  Choose one pickup location for the whole combo now, or choose later and add it
                  before your tour. We check a chosen address against the pickup area of every
                  pickup-enabled tour in your selection.
                </p>
                <div className="dc-pickup-options" role="radiogroup" aria-label="Pickup timing">
                  <label className={`dc-pickup-option${pickupMode === 'now' ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="dc-pickup-choice"
                      className="pickup-radio shrink-0"
                      checked={pickupMode === 'now'}
                      onChange={() => {
                        setPickupMode('now')
                        setSubmitError(null)
                      }}
                      disabled={confirmCombo.isPending}
                    />
                    <span className="dc-pickup-option-copy">
                      <strong>Choose now</strong>
                      <span>
                        Find your hotel or pickup address and check it against every pickup-enabled
                        tour.
                      </span>
                    </span>
                  </label>
                  <label
                    className={`dc-pickup-option${pickupMode === 'later' ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="dc-pickup-choice"
                      className="pickup-radio shrink-0"
                      checked={pickupMode === 'later'}
                      onChange={() => {
                        setPickupMode('later')
                        setPickupAddress('')
                        setPickupCoords(null)
                        setSubmitError(null)
                      }}
                      disabled={confirmCombo.isPending}
                    />
                    <span className="dc-pickup-option-copy">
                      <strong>Choose later</strong>
                      <span>Add your pickup location before your tour from your booking.</span>
                    </span>
                  </label>
                </div>

                {pickupMode === 'now' ? (
                  <>
                    <div className="dc-pickup-field">
                      <p className="dc-field-label dc-pickup-field-label">Pickup address</p>
                      <div className="dc-pickup-picker">
                        <LocationPicker
                          value={pickupAddress}
                          onChange={(value) => {
                            setPickupAddress(value)
                            if (!value.trim()) setPickupCoords(null)
                          }}
                          onCoordsChange={(lat, lng) => {
                            setPickupCoords(
                              lat != null && lng != null ? { lat, lng } : null,
                            )
                          }}
                          placeholder="Search your hotel or pickup address"
                          valid={hasPickupCoords && !hasExcluded && outsideTours.length === 0}
                          outOfZone={outsideTours.length > 0}
                          error={
                            hasExcluded
                              ? 'This address is in an excluded pickup area for one of your tours. Please choose another pickup location.'
                              : undefined
                          }
                          confirmed={pickupTours.every((tour) => pickupStatuses[tour.id] === 'in_area')}
                          searchOrigin={pickupOrigin}
                          alwaysShowGoogleSearch
                        />
                      </div>
                      <p className="dc-pickup-tip">
                        Can’t find your hotel or landmark? Type at least 3 characters, then choose{' '}
                        <strong>Search Google Maps</strong> in the suggestion list.
                      </p>
                      {!hasPickupCoords && (
                        <p className="dc-pickup-tip dc-pickup-tip-optional">
                          No pickup location selected yet — you can still pay now and add it from
                          your booking later.
                        </p>
                      )}
                    </div>
                    <ul className="dc-pickup-status-list">
                      {pickupTours.map((tour) => {
                        const status = pickupStatuses[tour.id]
                        const text =
                          status === 'in_area'
                            ? 'Address is inside the pickup area'
                            : status === 'outside'
                              ? 'Outside the usual pickup area — your confirmed address will be shared with the operator'
                              : status === 'excluded'
                                ? 'This address is excluded from pickup for this tour'
                                : 'No pickup address selected yet — you can add it after booking'
                        return (
                          <li className={`dc-pickup-status is-${status}`} key={tour.id}>
                            <span className="dc-pickup-status-icon" aria-hidden="true">
                              {status === 'in_area' ? (
                                <Check size={13} strokeWidth={3} />
                              ) : (
                                <AlertTriangle size={13} />
                              )}
                            </span>
                            <span className="dc-pickup-status-copy">
                              <span className="dc-pickup-status-tour">{tour.title}</span>
                              <span className="dc-pickup-status-text">{text}</span>
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="dc-pickup-later-note" role="status">
                    <Info size={15} aria-hidden="true" />
                    <span>
                      Add your pickup location 24 hours before your activity (ideally sooner) so each
                      operator can accommodate you. You can add it from your booking after payment.
                    </span>
                  </p>
                )}
              </section>
            )}

            <section className="dc-block" aria-labelledby="dc-contact-title">
              <h2 className="dc-block-title" id="dc-contact-title">
                <span>{pickupTours.length > 0 ? '3' : '2'}</span> Lead traveler details
              </h2>
              <p className="dc-block-sub">
                We’ll send all booking confirmations to this contact. Your phone number is shared
                with the operator for pickup coordination.
              </p>
              <div className="dc-contact-grid">
                <label className="dc-field">
                  <span className="dc-field-label">Full name</span>
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="Your full name"
                    autoComplete="name"
                    required
                  />
                </label>
                <label className="dc-field">
                  <span className="dc-field-label">Email address</span>
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                  />
                </label>
                <div className="dc-field dc-phone-field">
                  <span className="dc-field-label">Phone (WhatsApp)</span>
                  <PhoneField
                    size="compact"
                    countryCode={countryCode}
                    phone={phone}
                    onChange={({ countryCode: nextCode, phone: nextPhone }) => {
                      setCountryCode(nextCode)
                      setPhone(nextPhone)
                    }}
                    placeholder="24 123 4567"
                    autoComplete="tel-national"
                    ariaLabel="Phone (WhatsApp)"
                  />
                </div>
              </div>
            </section>

            <section className="dc-block" aria-labelledby="dc-payment-title">
              <h2 className="dc-block-title" id="dc-payment-title">
                <span>{pickupTours.length > 0 ? '4' : '3'}</span> Payment method
              </h2>
              <p className="dc-block-sub">
                Choose how you’d like to pay for your December combo. Stripe and PayPal are handled
                as separate secure payment methods.
              </p>
              <div className="dc-payment-options" role="radiogroup" aria-label="Payment method">
                <label
                  className={`dc-payment-option${paymentMethod === 'card' ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="dc-payment-method"
                    className="pickup-radio shrink-0"
                    checked={paymentMethod === 'card'}
                    onChange={() => {
                      setPaymentChoice('card')
                      setSubmitError(null)
                    }}
                    disabled={confirmCombo.isPending}
                  />
                  <CreditCard
                    className={`dc-payment-option-icon${paymentMethod === 'card' ? ' is-active' : ''}`}
                    size={24}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span className="dc-payment-option-copy">
                    <strong>Credit or Debit Card</strong>
                    <span>Powered by Stripe</span>
                  </span>
                  <span className="dc-payment-card-brands" aria-hidden="true">
                    <img src={visaLogo} alt="Visa" />
                    <img src={mastercardLogo} alt="Mastercard" />
                    <img src={amexLogo} alt="American Express" />
                    <img src={discoverLogo} alt="Discover" />
                  </span>
                </label>
                {paypalAvailable && (
                  <label
                    className={`dc-payment-option${paymentMethod === 'paypal' ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="dc-payment-method"
                      className="pickup-radio shrink-0"
                      checked={paymentMethod === 'paypal'}
                      onChange={() => {
                        setPaymentChoice('paypal')
                        setSubmitError(null)
                      }}
                      disabled={confirmCombo.isPending}
                    />
                    <img
                      src={paypalMark}
                      alt=""
                      aria-hidden="true"
                      className="dc-payment-paypal-mark"
                    />
                    <span className="dc-payment-option-copy">
                      <strong>PayPal</strong>
                      <span>Pay securely with your PayPal account</span>
                    </span>
                    <img
                      src={paypalWordmark}
                      alt="PayPal"
                      className="dc-payment-paypal-wordmark"
                    />
                  </label>
                )}
              </div>
            </section>
          </div>

          <aside className="dc-summary" aria-live="polite">
            <div className="dc-summary-head">
              <p className="dc-summary-kicker">{tierName}</p>
              <h2 className="dc-summary-title">Your combo</h2>
            </div>
            <ul className="dc-summary-tours">
              {tours.map((tour) => {
                const priced = quote?.items.find((item) => item.tourId === tour.id)
                const isExtra =
                  classification.tier?.key === 'SPECIAL' && tour.id === classification.extraTourId
                const info = guestInfo[tour.id]
                return (
                  <li className="dc-summary-tour" key={tour.id}>
                    <span className="dc-summary-tour-name">
                      {tour.title}
                      {isExtra ? <em> · 4th tour</em> : null}
                    </span>
                    <span className="dc-summary-tour-meta">
                      {[dates[tour.id] ? formatShortDate(dates[tour.id]) : 'Date not chosen', info ? guestsLabel(info.totalTravelers) : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {priced && (
                      <span className="dc-summary-tour-price">
                        {priced.pricing.comboDiscount > 0 && (
                          <span className="dc-summary-tag">
                            −{formatUsd(priced.pricing.comboDiscount)}
                          </span>
                        )}
                        {formatUsd(priced.pricing.total)}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="dc-summary-lines">
              {!allDatesChosen && (
                <p className="dc-summary-hint">Choose a date for each tour to see your live price.</p>
              )}
              {allDatesChosen && !allDatesInBounds && (
                <p className="dc-summary-hint">
                  Dates must be within the December Deals window: {bounds.minLabel} –{' '}
                  {bounds.maxLabel}.
                </p>
              )}
              {allDatesChosen && allDatesInBounds && !noDateConflict && (
                <p className="dc-summary-hint">
                  Choose a different date for each tour to see your live price.
                </p>
              )}
              {datesReady && !travelersReady && (
                <p className="dc-summary-hint">
                  Fix the guest selection for each tour to continue.
                </p>
              )}
              {quoteFetching && quoteEnabled && (
                <p className="dc-summary-hint dc-summary-loading">
                  <Loader2 size={14} className="dc-spin" aria-hidden="true" /> Updating live price…
                </p>
              )}
              {quoteEnabled && pickupBlocksCheckout && (
                <p className="dc-summary-hint">
                  Choose another pickup address or select “Choose later” to continue.
                </p>
              )}
              {quoteError && (
                <p className="dc-inline-warning" role="alert">
                  <AlertTriangle size={15} aria-hidden="true" /> {quoteError}
                </p>
              )}
              {quote && (
                <>
                  <div className="dc-summary-line">
                    <span>Subtotal before offers</span>
                    <span>{formatUsd(quote.totals.subtotal)}</span>
                  </div>
                  {quote.totals.saleDiscount > 0 && (
                    <div className="dc-summary-line dc-summary-line-save">
                      <span>December Sale savings</span>
                      <span>−{formatUsd(quote.totals.saleDiscount)}</span>
                    </div>
                  )}
                  {quote.totals.comboDiscount > 0 && (
                    <div className="dc-summary-line dc-summary-line-save">
                      <span>{quote.tier.name} discount</span>
                      <span>−{formatUsd(quote.totals.comboDiscount)}</span>
                    </div>
                  )}
                  <div className="dc-summary-total">
                    <span>Total due today</span>
                    <strong>{formatUsd(quote.totals.total)}</strong>
                  </div>
                </>
              )}
            </div>
            {classification.tier?.key === 'SUPER_SALE' && (
              <p className="dc-summary-unlock">
                <Crown size={14} aria-hidden="true" />
                After payment, unlock a one-time 3% reward on your next other tour operated by
                Expedition-Go Tours using the same signed-in email. Valid until 10 January 2027.
              </p>
            )}
            {submitError && (
              <p className="dc-submit-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" /> {submitError}
              </p>
            )}
            <button
              type="button"
              className="dc-btn dc-btn-primary dc-pay-btn"
              disabled={!canSubmit}
              onClick={handleContinue}
              aria-busy={confirmCombo.isPending}
            >
              {confirmCombo.isPending ? (
                <>
                  <Loader2 size={17} className="dc-spin" aria-hidden="true" />{' '}
                  {paymentMethod === 'paypal'
                    ? 'Redirecting to PayPal…'
                    : 'Preparing secure payment…'}
                </>
              ) : (
                <>
                  {paymentMethod === 'paypal' ? 'Continue with PayPal' : 'Continue to payment'}
                  {quote ? ` · ${formatUsd(quote.totals.total)}` : ''}
                </>
              )}
            </button>
            <p className="dc-summary-note">
              <ShieldCheck size={14} aria-hidden="true" />{' '}
              {paymentMethod === 'paypal'
                ? 'You’ll pay once securely with PayPal.'
                : 'You’ll pay once on the next step with Stripe.'}{' '}
              Each tour gets its own booking reference. Offer ends{' '}
              {new Date(config.campaign.endDate).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              .
            </p>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  )
}

// ─── PayPal cancel handler ──────────────────────────────────────────────────

function CancelledPaypal({ groupId, tours }: { groupId: string; tours: string | null }) {
  const navigate = useNavigate()
  const release = useReleaseCombo()
  const firedRef = useRef(false)

  useEffect(() => {
    if (firedRef.current) return
    firedRef.current = true
    release
      .mutateAsync(groupId)
      .catch(() => {})
      .finally(() => {
        const target = tours
          ? `/december-deals/checkout?tours=${encodeURIComponent(tours)}`
          : '/december-deals'
        navigate(target, { replace: true })
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, tours])

  return (
    <div className="dc-page dc-loading-page" role="status" aria-live="polite">
      <SEO title="December Deals checkout" robots="noindex, nofollow" />
      <Loader2 size={26} className="dc-spin" aria-hidden="true" />
      <p>Cancelling PayPal payment…</p>
    </div>
  )
}

// ─── Group payment page ─────────────────────────────────────────────────────

function ComboPaymentPage({ groupId }: { groupId: string }) {
  const navigate = useNavigate()
  const { data: group, isLoading, isError, error } = useComboGroup(groupId, { poll: true })
  const paymentIntent = useComboPaymentIntent()
  const capturePaypal = useCaptureComboPaypal()
  const releaseCombo = useReleaseCombo()
  const holdExpired = useHoldExpired(group?.expiresAt)
  const countdown = useHoldCountdown(group?.status === 'HOLDING' ? group.expiresAt : null)
  const [elementsState, setElementsState] = useState({ ready: false, complete: false })
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const elementsHandleRef = useRef<CheckoutElementsHandle | null>(null)
  const processingRef = useRef(false)
  const paypalCapturedRef = useRef(false)

  const status = group?.status

  useEffect(() => {
    if (status === 'PAID') {
      navigate(`/december-deals/confirmation?group=${encodeURIComponent(groupId)}`, {
        replace: true,
      })
    }
  }, [status, groupId, navigate])

  const providerLabel = String(
    group?.paymentProvider || group?.payment?.provider || '',
  ).toUpperCase()
  const isPaypal = providerLabel === 'PAYPAL'
  const paypalOrderId = group?.payment?.paypalOrderId || null
  const approval = useComboPaypalApproval(
    isPaypal && group?.status === 'HOLDING' ? groupId : null,
  )
  const orderStatus = approval.data?.orderStatus ?? null
  const shouldCapturePaypal = Boolean(
    isPaypal &&
      group?.status === 'HOLDING' &&
      paypalOrderId &&
      (orderStatus === 'APPROVED' || orderStatus === 'COMPLETED'),
  )

  useEffect(() => {
    if (!shouldCapturePaypal || !paypalOrderId || paypalCapturedRef.current) return
    paypalCapturedRef.current = true
    capturePaypal.mutate({ orderId: paypalOrderId, groupId })
  }, [shouldCapturePaypal, paypalOrderId, groupId, capturePaypal])

  const returnUrl = useMemo(
    () => `${window.location.origin}/december-deals/confirmation?group=${encodeURIComponent(groupId)}`,
    [groupId],
  )

  // Lazy: runs only when CheckoutElements.confirm() is invoked from the Pay
  // button (never on mount). No PaymentIntent exists until the traveller has
  // submitted a complete payment form.
  const createClientSecret = useCallback(async () => {
    const result = await paymentIntent.mutateAsync(groupId)
    if (!result.clientSecret) {
      throw new Error('Payment could not be started. Please try again.')
    }
    return result.clientSecret
  }, [paymentIntent, groupId])

  const handleReady = useCallback((handle: CheckoutElementsHandle) => {
    elementsHandleRef.current = handle
  }, [])
  const handleStateChange = useCallback((state: { ready: boolean; complete: boolean }) => {
    setElementsState(state)
  }, [])
  const handleElementsError = useCallback((message: string) => {
    setPaymentError(message)
  }, [])

  const handlePay = useCallback(async () => {
    if (
      !elementsHandleRef.current ||
      processingRef.current ||
      processing ||
      holdExpired ||
      !group ||
      group.status !== 'HOLDING'
    ) {
      return
    }
    processingRef.current = true
    setProcessing(true)
    setPaymentError(null)
    const result = await elementsHandleRef.current.confirm()
    if (result.error) {
      setPaymentError(result.error.message || 'Payment could not be completed. Please try again.')
      setProcessing(false)
      processingRef.current = false
      return
    }
    navigate(`/december-deals/confirmation?group=${encodeURIComponent(groupId)}`)
  }, [processing, holdExpired, group, groupId, navigate])

  const handleBack = useCallback(async () => {
    if (group?.status === 'HOLDING') {
      const released = await releaseCombo.mutateAsync(groupId).catch(() => null)
      const releasedStatus =
        released && typeof released === 'object' && 'status' in released
          ? String((released as { status?: unknown }).status || '')
          : ''
      if (releasedStatus === 'PAID' || releasedStatus === 'REFUNDED') {
        navigate(`/december-deals/confirmation?group=${encodeURIComponent(groupId)}`, {
          replace: true,
        })
        return
      }
    }
    navigate('/december-deals')
  }, [group?.status, groupId, releaseCombo, navigate])

  if (isLoading && !group) {
    return (
      <div className="dc-page dc-loading-page" role="status" aria-live="polite">
        <SEO title="December Deals secure payment" robots="noindex, nofollow" />
        <Loader2 size={26} className="dc-spin" aria-hidden="true" />
        <p>Preparing your secure payment…</p>
      </div>
    )
  }
  if (isError || !group) {
    return (
      <MessagePage
        title="We couldn’t open that checkout"
        body={
          error instanceof Error
            ? error.message
            : 'This checkout session may have expired. Please build your combo again.'
        }
        backTo="/december-deals"
        backLabel="Back to December Deals"
      />
    )
  }
  if (group.status === 'PAID') {
    return (
      <div className="dc-page dc-loading-page" role="status" aria-live="polite">
        <SEO title="December Deals secure payment" robots="noindex, nofollow" />
        <Loader2 size={26} className="dc-spin" aria-hidden="true" />
        <p>Payment confirmed — taking you to your confirmation…</p>
      </div>
    )
  }
  if (group.status === 'EXPIRED' || holdExpired) {
    return (
      <MessagePage
        title="Your hold has expired"
        body="The seats we were holding for your combo have been released. No payment was taken — please build your combo again to continue."
        backTo="/december-deals"
        backLabel="Build your combo again"
      />
    )
  }
  if (group.status === 'REFUNDED') {
    return (
      <MessagePage
        title="We couldn’t complete your combo"
        body="One of the tours in your combo became unavailable, so your payment has been refunded in full. Please choose again or contact support."
        backTo="/december-deals"
        backLabel="Back to December Deals"
      />
    )
  }

  const total = group.pricing.total
  const tierName =
    group.tier === 'SUPER_SALE'
      ? 'TravioGhana Super Sale'
      : group.tier === 'SPECIAL'
        ? 'TravioGhana Special'
        : 'Combo Deal'
  const payDisabled =
    isPaypal || !elementsState.ready || !elementsState.complete || processing || holdExpired
  const paypalBusy = Boolean(
    isPaypal &&
      group.status === 'HOLDING' &&
      (approval.isLoading ||
        capturePaypal.isPending ||
        shouldCapturePaypal ||
        (capturePaypal.data as { status?: string } | undefined)?.status === 'PROCESSING'),
  )
  const approvalError = approval.error instanceof Error
    ? approval.error.message
    : approval.error
      ? 'Could not reach PayPal. Please try again.'
      : null
  const captureError = capturePaypal.error instanceof Error
    ? capturePaypal.error.message
    : capturePaypal.error
      ? 'Could not confirm the PayPal payment. Please try again.'
      : null

  return (
    <div className="dc-page dc-payment-page">
      <SEO title="December Deals secure payment" robots="noindex, nofollow" />
      <header className="dc-topbar">
        <div className="dc-topbar-inner">
          <button
            type="button"
            className="dc-back-link"
            onClick={handleBack}
            aria-label="Cancel payment and go back to December Deals"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>Back</span>
          </button>
          <span className="dc-topbar-title">Secure payment</span>
          <span className="dc-topbar-step">
            <ShieldCheck size={15} aria-hidden="true" />{' '}
            {isPaypal ? 'PayPal secured' : 'Stripe secured'}
          </span>
        </div>
      </header>
      <main className="dc-pay-shell">
        <div className="dc-pay-card">
          <div className="dc-pay-head">
            <p className="dc-eyebrow">{tierName}</p>
            <h1 className="dc-title">Complete your booking</h1>
            <p className="dc-lead">
              {isPaypal
                ? `Your tours are held for you. Complete your payment with PayPal to confirm all ${group.items.length} experiences with one payment.`
                : `Your tours are held for you. Enter your card details to confirm all ${group.items.length} experiences with one payment.`}
            </p>
          </div>
          <div className="dc-pay-grid">
            <div className="dc-pay-summary">
              <h2 className="dc-block-title">Order summary</h2>
              <ul className="dc-pay-items">
                {group.items.map((item) => {
                  const guests = totalGuests(item.travelers)
                  return (
                    <li className="dc-pay-item" key={item.tourId}>
                      <div className="dc-pay-item-thumb">
                        {item.coverPhoto ? (
                          <OptimizedImage
                            src={item.coverPhoto}
                            alt=""
                            width={64}
                            height={56}
                            sizes="64px"
                            loading="lazy"
                            className="dc-pay-item-img"
                          />
                        ) : (
                          <span className="dc-pay-item-thumb-fallback" aria-hidden="true">
                            <CalendarDays size={18} />
                          </span>
                        )}
                      </div>
                      <div className="dc-pay-item-main">
                        <span className="dc-pay-item-title">{item.title}</span>
                        <span className="dc-pay-item-meta">
                          {formatShortDate(String(item.travelDate).slice(0, 10))}
                          {guests > 0 ? ` · ${guestsLabel(guests)}` : ''}
                          {item.pricing.comboDiscount > 0
                            ? ` · −${formatUsd(item.pricing.comboDiscount)} combo saving`
                            : ''}
                        </span>
                      </div>
                      <span className="dc-pay-item-price">
                        {item.pricing.total == null ? '' : formatUsd(item.pricing.total)}
                      </span>
                    </li>
                  )
                })}
              </ul>
              <div className="dc-summary-total dc-pay-total">
                <span>Total due today</span>
                <strong>{formatUsd(total)}</strong>
              </div>
              {group.leadTraveler?.email && (
                <p className="dc-pay-contact">
                  Confirmation will be sent to <strong>{group.leadTraveler.email}</strong>
                </p>
              )}
            </div>
            <div className="dc-pay-form">
              <div className="dc-pay-hold">
                <Clock size={15} aria-hidden="true" />
                <span>
                  Your seats are held for{' '}
                  <strong>
                    {countdown.minutes}:{String(countdown.seconds).padStart(2, '0')}
                  </strong>
                </span>
              </div>

              {isPaypal ? (
                <div className="dc-paypal-panel">
                  <span className="dc-field-label">Pay with PayPal</span>
                  {paypalBusy ? (
                    <p className="dc-inline-warning">
                      <Loader2 size={14} className="dc-spin" aria-hidden="true" />{' '}
                      {shouldCapturePaypal ||
                      (capturePaypal.data as { status?: string } | undefined)?.status === 'PROCESSING'
                        ? 'Confirming your PayPal payment…'
                        : 'Preparing PayPal payment…'}
                    </p>
                  ) : captureError ? (
                    <div className="dc-submit-error" role="alert">
                      <span>
                        <AlertTriangle size={15} aria-hidden="true" /> {captureError}
                      </span>
                      <button
                        type="button"
                        className="dc-back-link"
                        onClick={() => {
                          paypalCapturedRef.current = false
                          capturePaypal.reset()
                          void approval.refetch()
                        }}
                      >
                        Try again
                      </button>
                    </div>
                  ) : approvalError ? (
                    <div className="dc-submit-error" role="alert">
                      <span>
                        <AlertTriangle size={15} aria-hidden="true" /> {approvalError}
                      </span>
                      <button
                        type="button"
                        className="dc-back-link"
                        onClick={() => void approval.refetch()}
                      >
                        Try again
                      </button>
                    </div>
                  ) : approval.data?.approvalUrl ? (
                    <>
                      <p className="dc-paypal-copy">
                        Your PayPal order is ready. Continue to PayPal to approve the{' '}
                        {formatUsd(total)} payment.
                      </p>
                      <a
                        href={approval.data.approvalUrl}
                        className="dc-btn dc-btn-primary dc-pay-btn"
                      >
                        Continue to PayPal
                      </a>
                    </>
                  ) : (
                    <p className="dc-inline-warning">
                      <Loader2 size={14} className="dc-spin" aria-hidden="true" /> Preparing PayPal
                      payment…
                    </p>
                  )}
                  <p className="dc-summary-note">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Payments are processed securely by PayPal. By paying you agree to each tour’s
                    cancellation policy and our terms.
                  </p>
                </div>
              ) : (
                <>
                  <div className="dc-element-wrap">
                    <span className="dc-field-label">Card / payment method</span>
                    {/* Deferred mode: mounts with amount + currency only; the
                        PaymentIntent is created on submit, not page load. */}
                    <CheckoutElements
                      amount={Math.round(total * 100)}
                      currency={String(
                        group.currency || group.pricing.currency || 'USD',
                      ).toLowerCase()}
                      setupFutureUsage={group.savePaymentMethod ? 'off_session' : undefined}
                      createClientSecret={createClientSecret}
                      returnUrl={returnUrl}
                      email={group.leadTraveler?.email || undefined}
                      onReady={handleReady}
                      onStateChange={handleStateChange}
                      onError={handleElementsError}
                    />
                  </div>
                  {paymentError && (
                    <p className="dc-submit-error" role="alert">
                      <AlertTriangle size={15} aria-hidden="true" /> {paymentError}
                    </p>
                  )}
                  <button
                    type="button"
                    className="dc-btn dc-btn-primary dc-pay-btn"
                    disabled={payDisabled}
                    onClick={handlePay}
                    aria-busy={processing}
                  >
                    {processing ? (
                      <>
                        <Loader2 size={17} className="dc-spin" aria-hidden="true" /> Processing…
                      </>
                    ) : (
                      <>Pay {formatUsd(total)}</>
                    )}
                  </button>
                  <p className="dc-summary-note">
                    <ShieldCheck size={14} aria-hidden="true" />
                    Payments are processed securely by Stripe. By paying you agree to each tour’s
                    cancellation policy and our terms.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
