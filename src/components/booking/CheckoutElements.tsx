import { useEffect, useRef, useState } from 'react'
import type { Stripe, StripeElements, StripePaymentElement } from '@stripe/stripe-js'
import { getStripePromise } from '../../lib/stripe'
import {
  checkoutElementsOptions,
  checkoutPaymentModeOptions,
} from './checkoutAppearance'

export interface CheckoutElementsHandle {
  /** Calls stripe.confirmPayment on the mounted Payment Element. On success the
   *  browser is redirected to `returnUrl` by Stripe; on failure an error is
   *  returned for the page to display (never expose raw card data). */
  confirm: () => Promise<{ error?: { message?: string; code?: string } }>
}

interface CheckoutElementsProps {
  /** Immediate mode: the server already created the PaymentIntent. */
  clientSecret?: string
  customerSessionClientSecret?: string
  /**
   * Deferred mode (combo checkout): mount with amount + currency only, and
   * create the PaymentIntent secret when confirm() is invoked from a real
   * traveller action — never on mount.
   */
  createClientSecret?: () => Promise<string>
  amount?: number
  currency?: string
  setupFutureUsage?: 'off_session' | 'on_session'
  returnUrl: string
  email?: string
  onReady: (handle: CheckoutElementsHandle) => void
  onStateChange?: (state: { ready: boolean; complete: boolean }) => void
  onError?: (message: string) => void
}

const UNAVAILABLE = 'Secure payment is unavailable right now — please try again shortly.'

export default function CheckoutElements({
  clientSecret,
  customerSessionClientSecret,
  createClientSecret,
  amount,
  currency,
  setupFutureUsage,
  returnUrl,
  email,
  onReady,
  onStateChange,
  onError,
}: CheckoutElementsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fatal, setFatal] = useState<string | null>(null)
  const stripeRef = useRef<Stripe | null>(null)
  const elementsRef = useRef<StripeElements | null>(null)
  const elRef = useRef<StripePaymentElement | null>(null)
  const confirmPromiseRef = useRef<
    Promise<{ error?: { message?: string; code?: string } }> | null
  >(null)

  // Keep mutable callbacks in a ref so a parent re-render never re-mounts the
  // elements or turns a callback identity change into an extra API request.
  const callbacksRef = useRef({
    createClientSecret,
    returnUrl,
    email,
    onReady,
    onStateChange,
    onError,
  })
  useEffect(() => {
    callbacksRef.current = {
      createClientSecret,
      returnUrl,
      email,
      onReady,
      onStateChange,
      onError,
    }
  }, [createClientSecret, returnUrl, email, onReady, onStateChange, onError])

  useEffect(() => {
    let cancelled = false
    const container = containerRef.current
    const deferred = !clientSecret
    if (!container || (deferred && (amount == null || !currency))) return

    const publishState = (state: { ready: boolean; complete: boolean }) => {
      if (!cancelled) callbacksRef.current.onStateChange?.(state)
    }
    const fail = (message: string) => {
      if (cancelled) return
      setFatal(message)
      callbacksRef.current.onError?.(message)
    }

    const confirmParams = () => ({
      return_url: callbacksRef.current.returnUrl,
      payment_method_data: {
        // Save new cards in a redisplayable state so they appear as a saved
        // option on the next checkout.
        allow_redisplay: 'always' as const,
        ...(callbacksRef.current.email
          ? { billing_details: { email: callbacksRef.current.email } }
          : {}),
      },
    })

    getStripePromise()
      .then(async (stripe) => {
        if (cancelled) return
        if (!stripe) {
          fail(UNAVAILABLE)
          return
        }
        stripeRef.current = stripe

        let elements
        if (deferred) {
          elements = stripe.elements(checkoutPaymentModeOptions(amount!, currency!, setupFutureUsage))
        } else {
          elements = stripe.elements(checkoutElementsOptions(clientSecret!, customerSessionClientSecret))
        }
        if (cancelled) return
        elementsRef.current = elements

        const paymentElement = elements.create('payment')
        if (cancelled) {
          paymentElement.destroy()
          return
        }
        elRef.current = paymentElement
        paymentElement.mount(container)

        paymentElement.on('ready', () => publishState({ ready: true, complete: false }))
        paymentElement.on('change', (e) =>
          publishState({ ready: true, complete: Boolean(e.complete) }),
        )
        paymentElement.on('loaderror', (event) => {
          fail((event as { error?: { message?: string } })?.error?.message || UNAVAILABLE)
        })

        callbacksRef.current.onReady({
          confirm: () => {
            // Single-flight: a double-click (or repeated caller invocation)
            // must not create a second PaymentIntent or submit twice.
            if (confirmPromiseRef.current) return confirmPromiseRef.current
            const run = (async () => {
              const currentStripe = stripeRef.current
              const currentElements = elementsRef.current
              if (!currentStripe || !currentElements) {
                return { error: { message: UNAVAILABLE } }
              }
              try {
                let secret = clientSecret
                if (deferred) {
                  const submit = await currentElements.submit()
                  if (submit.error) {
                    return {
                      error: {
                        message: submit.error.message || UNAVAILABLE,
                        code: submit.error.code,
                      },
                    }
                  }
                  const create = callbacksRef.current.createClientSecret
                  if (!create) return { error: { message: UNAVAILABLE } }
                  try {
                    secret = await create()
                  } catch (err) {
                    return {
                      error: {
                        message:
                          err instanceof Error && err.message
                            ? err.message
                            : 'Could not start payment. Please try again.',
                      },
                    }
                  }
                  if (!secret) {
                    return { error: { message: 'Could not start payment. Please try again.' } }
                  }
                }

                const result = await currentStripe.confirmPayment({
                  elements: currentElements,
                  ...(deferred ? { clientSecret: secret } : {}),
                  confirmParams: confirmParams(),
                })
                // Stripe only returns when confirmation failed (success navigates away).
                if (result.error) {
                  return { error: { message: result.error.message, code: result.error.code } }
                }
                return {}
              } catch {
                return { error: { message: 'Payment could not be completed. Please try again.' } }
              }
            })()
            confirmPromiseRef.current = run
            const clear = () => {
              if (confirmPromiseRef.current === run) confirmPromiseRef.current = null
            }
            run.then(clear, clear)
            return run
          },
        })
      })
      .catch(() => {
        fail(UNAVAILABLE)
      })

    return () => {
      cancelled = true
      elRef.current?.unmount()
      elRef.current?.destroy()
      elRef.current = null
      elementsRef.current = null
      stripeRef.current = null
    }
  }, [clientSecret, customerSessionClientSecret, amount, currency, setupFutureUsage])

  return (
    <div>
      <div
        ref={containerRef}
        className="checkout-payment-element rounded-xl border border-[var(--bv-border)] bg-white p-1"
      />
      {fatal && (
        <p className="mt-2 text-xs font-medium text-rose-600" role="alert">
          {fatal}
        </p>
      )}
    </div>
  )
}
