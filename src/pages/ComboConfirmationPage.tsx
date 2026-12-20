import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Check, Loader2 } from 'lucide-react'
import SEO from '../components/SEO'
import Footer from '../components/Footer'
import { useComboGroup, type ComboGroupBooking } from '../hooks/useDecemberDeals'
import { formatUsd } from '../lib/decemberDeals'
import './ComboCheckoutPage.css'

const TIER_LABELS: Record<string, string> = {
  COMBO: 'Combo Deal',
  SPECIAL: 'TravioGhana Special',
  SUPER_SALE: 'TravioGhana Super Sale',
}

function formatDay(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function travelersLabel(travelers: Record<string, number> | undefined): string {
  const entries: [string, string][] = [
    ['adults', 'adult'],
    ['children', 'child'],
    ['infants', 'infant'],
    ['seniors', 'senior'],
  ]
  const parts: string[] = []
  for (const [key, noun] of entries) {
    const count = travelers?.[key]
    if (typeof count === 'number' && count > 0) {
      parts.push(`${count} ${noun}${count === 1 ? '' : 's'}`)
    }
  }
  if (parts.length > 0) return parts.join(', ')
  const total = Object.values(travelers || {}).reduce<number>(
    (sum, value) => sum + (typeof value === 'number' && value > 0 ? value : 0),
    0,
  )
  return `${total} travelers`
}

function Message({
  title,
  body,
  icon = 'error',
}: {
  title: string
  body: string
  icon?: 'error' | 'warning' | 'busy'
}) {
  return (
    <div className="dc-page dc-message-page">
      <SEO title="December Deals confirmation" robots="noindex, nofollow" />
      <div className="dc-message-card">
        <span className="dc-message-icon" aria-hidden="true">
          {icon === 'busy' ? (
            <Loader2 size={24} className="dc-spin" />
          ) : icon === 'warning' ? (
            <AlertTriangle size={24} />
          ) : (
            <AlertTriangle size={24} />
          )}
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
        <Link to="/december-deals" className="dc-btn dc-btn-primary">
          Back to December Deals
        </Link>
      </div>
      <Footer />
    </div>
  )
}

function BookingRow({ booking }: { booking: ComboGroupBooking }) {
  return (
    <li className="dc-confirm-booking">
      <div className="dc-confirm-booking-main">
        <p className="dc-confirm-booking-title">{booking.title}</p>
        <p className="dc-confirm-booking-meta">
          {formatDay(booking.travelDate)} · {travelersLabel(booking.travelers)}
        </p>
        <p className="dc-confirm-booking-ref">Ref {booking.bookingNumber}</p>
      </div>
      <div className="dc-confirm-booking-side">
        <div className="dc-confirm-booking-total">{formatUsd(booking.total)}</div>
        <span className="dc-confirm-booking-status">{booking.status}</span>
      </div>
    </li>
  )
}

export default function ComboConfirmationPage() {
  const [searchParams] = useSearchParams()
  const groupId = searchParams.get('group')
  const { data: group, isLoading, isError, error } = useComboGroup(groupId, { poll: true })

  if (!groupId) {
    return (
      <Message
        title="No booking reference found"
        body="We couldn’t find which December combo to show. Check your confirmation email or contact support."
      />
    )
  }
  if (isLoading && !group) {
    return (
      <div className="dc-page dc-loading-page" role="status" aria-live="polite">
        <SEO title="December Deals confirmation" robots="noindex, nofollow" />
        <Loader2 size={26} className="dc-spin" aria-hidden="true" />
        <p>Loading your booking…</p>
      </div>
    )
  }
  if (isError || !group) {
    return (
      <Message
        title="We couldn’t load this booking"
        body={
          error instanceof Error
            ? error.message
            : 'This booking link may have expired. If you were charged, our team will be in touch — or contact support.'
        }
      />
    )
  }
  if (group.status === 'HOLDING') {
    const providerName = String(
      group.paymentProvider || group.payment?.provider || '',
    ).toUpperCase()
    const provider = providerName === 'PAYPAL' ? 'PayPal' : 'Stripe'
    return (
      <div className="dc-page">
        <SEO title="December Deals confirmation" robots="noindex, nofollow" />
        <main className="dc-confirm-shell">
          <div className="dc-confirm-waiting" role="status" aria-live="polite">
            <Loader2 size={28} className="dc-spin" aria-hidden="true" />
            <h1>Confirming your payment…</h1>
            <p>
              We’re waiting for {provider} to confirm your payment and release every booking in
              your combo. This page updates automatically — please keep it open.
            </p>
          </div>
        </main>
        <Footer />
      </div>
    )
  }
  if (group.status === 'EXPIRED' || group.status === 'REFUNDED') {
    const refunded = group.status === 'REFUNDED'
    return (
      <Message
        icon="warning"
        title={refunded ? 'Your payment has been refunded' : 'Your hold expired'}
        body={
          refunded
            ? 'One of the tours in your combo became unavailable before we could confirm it, so we refunded your payment in full. It can take a few business days to appear.'
            : 'The seats we were holding for your combo were released before payment was completed. No payment was taken.'
        }
      />
    )
  }

  const tierName = (group.tier && TIER_LABELS[group.tier]) || 'December combo'
  const email = group.leadTraveler?.email || null
  const pickupLater = !!group.pickup?.pickupLater
  const pickupAddress = group.pickup?.address
    ? [group.pickup.address.name, group.pickup.address.address].filter(
        (value, index, arr): value is string => Boolean(value) && arr.indexOf(value) === index,
      )[0]
    : null
  const pickupLabel = pickupLater
    ? 'To be chosen later'
    : pickupAddress || 'Shown on each tour booking'
  const plural = group.bookings.length === 1 ? '' : 's'
  const confirmNote = email
    ? `We’ve sent your confirmation to ${email}.`
    : 'Your confirmation email is on its way.'

  return (
    <div className="dc-page">
      <SEO title="December Deals confirmation" robots="noindex, nofollow" />
      <main className="dc-confirm-shell">
        <section className="dc-confirm-hero">
          <span className="dc-confirm-check" aria-hidden="true">
            <Check size={26} strokeWidth={3} />
          </span>
          <p className="dc-eyebrow" style={{ color: 'var(--dc-gold)' }}>
            Booking confirmed
          </p>
          <h1>Your December combo is booked.</h1>
          <p>
            {group.bookings.length} experience{plural} confirmed as part of your {tierName}.{' '}
            {confirmNote}
          </p>
        </section>

        {group.tier === 'SUPER_SALE' && (
          <section className="dc-confirm-card dc-confirm-reward">
            <h2>Your Super Sale reward is unlocked</h2>
            <p>
              You’ve earned{' '}
              <strong>3% off your next TravioGhana tour operated by Expedition-Go Tours</strong>{' '}
              (any other Expedition-Go Tours tour except the four hero tours) when you book while
              signed in with{' '}
              {email ? <strong>{email}</strong> : 'the same email you used for this Super Sale'}.
              Your one-time reward is valid until 10 January 2027.
            </p>
          </section>
        )}

        <section className="dc-confirm-card">
          <h2>Your bookings</h2>
          <ul className="dc-confirm-bookings">
            {group.bookings.map((booking) => (
              <BookingRow key={booking.id} booking={booking} />
            ))}
          </ul>
        </section>

        <section className="dc-confirm-card">
          <h2>Combo summary</h2>
          <div className="dc-confirm-meta-grid">
            <div className="dc-confirm-meta-item">
              <span>Package</span>
              <strong>{tierName}</strong>
            </div>
            <div className="dc-confirm-meta-item">
              <span>Total paid</span>
              <strong>{formatUsd(group.pricing.total)}</strong>
            </div>
            {(group.pricing.comboDiscount ?? 0) > 0 && (
              <div className="dc-confirm-meta-item">
                <span>Combo savings</span>
                <strong>−{formatUsd(group.pricing.comboDiscount ?? 0)}</strong>
              </div>
            )}
            <div className="dc-confirm-meta-item">
              <span>Pickup</span>
              <strong>{pickupLabel}</strong>
            </div>
          </div>
        </section>

        <div className="dc-confirm-actions">
          <Link to="/december-deals" className="dc-btn dc-btn-primary">
            Back to December Deals
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/tours" className="dc-btn dc-btn-secondary">
            Browse all experiences
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  )
}
