import { useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react'
import SEO from '../components/SEO'
import Footer from '../components/Footer'
import { useComboGroup, useCaptureComboPaypal } from '../hooks/useDecemberDeals'
import { formatUsd } from '../lib/decemberDeals'
import './ComboCheckoutPage.css'

const TIER_LABELS: Record<string, string> = {
  COMBO: 'Combo Deal',
  SPECIAL: 'TravioGhana Special',
  SUPER_SALE: 'TravioGhana Super Sale',
}

function PaymentMessage({
  title,
  body,
  back,
  backLabel,
  busy = false,
}: {
  title: string
  body: string
  back?: string
  backLabel?: string
  busy?: boolean
}) {
  return (
    <div className="dc-page dc-message-page">
      <SEO title="December Deals payment" robots="noindex, nofollow" />
      <div className="dc-message-card">
        <span className="dc-message-icon" aria-hidden="true">
          {busy ? <Loader2 size={24} className="dc-spin" /> : <AlertTriangle size={24} />}
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
        {back && (
          <Link to={back} className="dc-btn dc-btn-primary">
            {backLabel || 'Back to December Deals'}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
      <Footer />
    </div>
  )
}

/**
 * PayPal return route — /december-deals/paypal/return?group=...&token=...
 *
 * Capture is idempotent; the page captures once (or lets the webhook win),
 * polls the combo group, and moves to the confirmation page once PAID.
 */
export default function ComboPaypalReturnPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const groupId = searchParams.get('group') || ''
  const token = searchParams.get('token') || searchParams.get('orderId') || ''
  const { data: group, isLoading, isError, error } = useComboGroup(groupId || null, { poll: true })
  const capture = useCaptureComboPaypal()
  const captureFiredRef = useRef(false)
  const navigatedRef = useRef(false)

  const paypalOrderId = token || group?.payment?.paypalOrderId || ''

  useEffect(() => {
    if (!groupId || !paypalOrderId || group?.status === 'PAID' || captureFiredRef.current) return
    captureFiredRef.current = true
    capture.mutate({ orderId: paypalOrderId, groupId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, paypalOrderId, group?.status])

  useEffect(() => {
    if (group?.status !== 'PAID' || navigatedRef.current) return
    navigatedRef.current = true
    navigate(`/december-deals/confirmation?group=${encodeURIComponent(groupId)}`, { replace: true })
  }, [group?.status, groupId, navigate])

  if (!groupId) {
    return (
      <PaymentMessage
        title="We couldn’t find that payment"
        body="The link from PayPal didn’t include a combo reference. Nothing has been charged twice — head back to the December Deals to review your combo."
        back="/december-deals"
      />
    )
  }
  if (isLoading && !group) {
    return (
      <PaymentMessage
        busy
        title="Confirming your payment"
        body="Loading your December combo…"
      />
    )
  }
  if (isError || !group) {
    return (
      <PaymentMessage
        title="We couldn’t load this combo payment"
        body={
          error instanceof Error
            ? error.message
            : 'This checkout session may not exist or has expired.'
        }
        back="/december-deals"
      />
    )
  }
  if (group.status === 'EXPIRED') {
    return (
      <PaymentMessage
        title="Your hold has expired"
        body="The seats we were holding for your combo were released before PayPal confirmed the payment. No payment was taken."
        back="/december-deals"
      />
    )
  }
  if (group.status === 'REFUNDED') {
    return (
      <PaymentMessage
        title="Your payment has been refunded"
        body={
          capture.error instanceof Error
            ? capture.error.message
            : 'This combo could not be completed after payment, so your PayPal payment has been refunded in full.'
        }
        back="/december-deals"
      />
    )
  }
  if (group.status === 'PAID') {
    return (
      <PaymentMessage
        busy
        title="Payment confirmed"
        body="Taking you to your confirmation…"
      />
    )
  }

  const captureError = capture.error instanceof Error
    ? capture.error.message
    : capture.error
      ? 'We could not confirm the PayPal payment. Please try again.'
      : null
  if (captureError) {
    const tours = group.items.map((item) => item.tourId).join(',')
    return (
      <PaymentMessage
        title="Payment couldn’t be completed"
        body={captureError}
        back={`/december-deals/checkout?tours=${encodeURIComponent(tours)}`}
        backLabel="Back to combo checkout"
      />
    )
  }

  const tierName = (group.tier && TIER_LABELS[group.tier]) || 'December combo'
  return (
    <PaymentMessage
      busy
      title="Confirming your PayPal payment"
      body={`${tierName} · ${group.items.length} tour${group.items.length === 1 ? '' : 's'} · ${formatUsd(
        group.pricing.total,
      )}. PayPal is confirming this payment — this usually takes a few seconds, please keep this page open.`}
    />
  )
}
