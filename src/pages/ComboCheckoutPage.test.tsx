import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const handlers: Record<string, (payload?: unknown) => void> = {}
  const paymentElement = {
    mount: vi.fn(),
    unmount: vi.fn(),
    destroy: vi.fn(),
    on: vi.fn((event: string, cb: (payload?: unknown) => void) => {
      handlers[event] = cb
    }),
  }
  const elements = {
    create: vi.fn((type?: string) => {
      void type
      return paymentElement
    }),
    submit: vi.fn(async () => ({})),
  }
  const stripe = {
    elements: vi.fn((options?: unknown) => {
      void options
      return elements
    }),
    confirmPayment: vi.fn(async (params?: unknown) => {
      void params
      return {}
    }),
  }
  return {
    handlers,
    paymentElement,
    elements,
    stripe,
    navigate: vi.fn(),
    search: '',
    toursById: {} as Record<string, unknown>,
    pickDates: [] as Date[],
    quote: { data: undefined as unknown, isFetching: false, error: null as unknown },
    quoteCalls: [] as Array<{ items: unknown; enabled: boolean }>,
    confirmCombo: { mutateAsync: vi.fn(), isPending: false },
    paymentIntent: {
      mutateAsync: vi.fn(async () => ({ clientSecret: 'secret-1' })),
      isPending: false,
    },
    group: {
      data: undefined as unknown,
      isLoading: false,
      isError: false,
      error: null as unknown,
    },
    approval: {
      data: undefined as unknown,
      isLoading: false,
      isError: false,
      error: null as unknown,
      refetch: vi.fn(),
    },
    capture: {
      mutate: vi.fn(),
      mutateAsync: vi.fn(),
      reset: vi.fn(),
      data: undefined as unknown,
      isPending: false,
      isError: false,
      error: null as unknown,
    },
    release: { mutateAsync: vi.fn(async () => ({ status: 'EXPIRED' })) },
    paypalAvailable: false,
  }
})

vi.mock('../lib/stripe', () => ({
  getStripePromise: vi.fn(async () => mocks.stripe),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
    useSearchParams: () => [new URLSearchParams(mocks.search), vi.fn()],
  }
})

vi.mock('../components/Footer', () => ({ default: () => null }))
vi.mock('../components/SEO', () => ({ default: () => null }))
vi.mock('@/components/shared/OptimizedImage', () => ({
  default: ({
    src,
    alt,
    width,
    height,
    widths,
    crop,
    sizes,
    className,
  }: {
    src?: string
    alt?: string
    width?: number
    height?: number
    widths?: number[]
    crop?: string
    sizes?: string
    className?: string
  }) => (
    <img
      src={src}
      alt={alt}
      className={className}
      data-width={width}
      data-height={height}
      data-widths={JSON.stringify(widths ?? [])}
      data-crop={crop}
      data-sizes={sizes}
    />
  ),
}))
vi.mock('../hooks/useAuthUser', () => ({ useAuthUser: () => null }))
vi.mock('../components/ui/apple-calendar-picker', () => ({
  CalendarPicker: ({
    isOpen,
    onDateSelect,
  }: {
    isOpen: boolean
    onDateSelect: (date: Date) => void
  }) =>
    isOpen ? (
      <button
        type="button"
        onClick={() =>
          onDateSelect(mocks.pickDates.shift() ?? new Date(2026, 11, 21))
        }
      >
        pick-date
      </button>
    ) : null,
}))

vi.mock('../hooks/useExpeditionTours', () => ({
  useExpeditionTour: (id: string | undefined) => ({
    data: id ? mocks.toursById[id] : undefined,
    isLoading: false,
    isError: false,
  }),
}))

vi.mock('../hooks/useExpeditionBookings', () => ({
  usePaymentCapabilities: () => ({
    data: { paypal: { available: mocks.paypalAvailable } },
  }),
  useTourAvailability: () => ({ data: [], isLoading: false }),
}))

vi.mock('../hooks/useTravelerSelection', () => ({
  useTravelerSelection: () => ({
    travelerOptions: [{ key: 'adult', label: 'Adult', age: '', price: '$70', count: 1 }],
    increment: vi.fn(),
    decrement: vi.fn(),
    canIncrementCount: () => true,
    canDecrementCount: () => true,
    travelersPayload: { adults: 1 },
    totalTravelers: 1,
    mixIssues: [],
  }),
}))

vi.mock('../hooks/useDecemberDeals', () => ({
  useDecemberDealsConfig: () => ({
    config: {
      campaign: {
        slug: 'december-deals',
        title: 'TravioGhana Massive December Deals',
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2027-01-10T23:59:59.999Z',
        active: true,
      },
      heroTourIds: ['tour-1', 'tour-2', 'tour-3', 'tour-4'],
      heroPricing: {},
      tiers: [],
      pickupForWholeCombo: true,
      checkoutEnabled: true,
    },
    isFallback: false,
    isLoading: false,
  }),
  useComboQuote: (items: unknown, enabled: boolean) => {
    mocks.quoteCalls.push({ items, enabled })
    return mocks.quote
  },
  useConfirmCombo: () => mocks.confirmCombo,
  useComboPaymentIntent: () => mocks.paymentIntent,
  useComboGroup: () => mocks.group,
  useComboPaypalApproval: () => mocks.approval,
  useCaptureComboPaypal: () => mocks.capture,
  useReleaseCombo: () => mocks.release,
}))

import ComboCheckoutPage from './ComboCheckoutPage'

function tour(id: string, title: string) {
  return {
    id,
    title,
    slug: id,
    location: 'Accra, Ghana',
    duration: '1 day',
    category: 'Tour',
    description: '',
    coverPhoto: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`,
    photos: [],
    images: [],
    price: 70,
    startingPrice: 70,
    currency: 'USD',
    pricingModel: 'perPerson',
    pricingApproach: 'dependsOnAge',
    travelerPricing: [{ label: 'Adult', price: 70, minAge: null, maxAge: null }],
    groupSizePricing: [],
    minParticipants: 1,
    maxParticipants: 20,
    options: [],
    defaultOptionId: null,
    meetingMode: 'none',
    pickupIncluded: false,
    pickupAreas: [],
    pickupLocations: [],
    pickupType: 'area',
  }
}

function activeGroup(overrides: Record<string, unknown> = {}) {
  return {
    status: 'HOLDING',
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    paymentProvider: 'STRIPE',
    tier: 'COMBO',
    items: [
      {
        tourId: 'tour-1',
        title: 'Cape Coast & Kakum',
        coverPhoto: 'https://res.cloudinary.com/demo/image/upload/v1/tour.jpg',
        travelDate: '2026-12-15',
        travelers: { adults: 1 },
        pricing: { currency: 'USD', total: 70, comboDiscount: 0 },
      },
      {
        tourId: 'tour-2',
        title: 'Accra City Tour',
        coverPhoto: null,
        travelDate: '2026-12-16',
        travelers: { adults: 1 },
        pricing: { currency: 'USD', total: 25.2, comboDiscount: 0 },
      },
    ],
    pricing: { total: 95.2, currency: 'USD', comboDiscount: 0 },
    leadTraveler: { name: 'Ama Mensah', email: 'ama@example.com', phone: '+233241234567' },
    pickup: null,
    bookings: [],
    currency: 'USD',
    ...overrides,
  }
}

function renderPage(search: string) {
  mocks.search = search
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/december-deals/checkout${search}`]}>
        <ComboCheckoutPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function resetMocks() {
  mocks.handlers.ready = undefined as never
  mocks.handlers.change = undefined as never
  mocks.paymentElement.mount.mockClear()
  mocks.paymentElement.unmount.mockClear()
  mocks.paymentElement.destroy.mockClear()
  mocks.paymentElement.on.mockClear()
  mocks.elements.create.mockClear()
  mocks.elements.submit.mockReset()
  mocks.elements.submit.mockResolvedValue({})
  mocks.stripe.elements.mockClear()
  mocks.stripe.confirmPayment.mockReset()
  mocks.stripe.confirmPayment.mockResolvedValue({})
  mocks.navigate.mockReset()
  mocks.confirmCombo.mutateAsync.mockReset()
  mocks.confirmCombo.isPending = false
  mocks.paymentIntent.mutateAsync.mockReset()
  mocks.paymentIntent.mutateAsync.mockResolvedValue({ clientSecret: 'secret-1' })
  mocks.quote.data = undefined
  mocks.quoteCalls = []
  mocks.pickDates = []
  mocks.group.data = undefined
  mocks.group.isLoading = false
  mocks.group.isError = false
  mocks.group.error = null
  mocks.approval.data = undefined
  mocks.approval.isLoading = false
  mocks.approval.isError = false
  mocks.approval.error = null
  mocks.capture.mutate.mockReset()
  mocks.capture.reset.mockReset()
  mocks.capture.data = undefined
  mocks.capture.isPending = false
  mocks.capture.isError = false
  mocks.capture.error = null
  mocks.release.mutateAsync.mockReset()
  mocks.release.mutateAsync.mockResolvedValue({ status: 'EXPIRED' })
  mocks.paypalAvailable = false
  mocks.toursById = { 'tour-1': tour('tour-1', 'Cape Coast & Kakum'), 'tour-2': tour('tour-2', 'Accra City Tour') }
  sessionStorage.clear()
}

describe('ComboCheckoutPage payment lifecycle', () => {
  beforeEach(() => {
    resetMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('does not call combo/confirm or create a PaymentIntent when the checkout form loads', async () => {
    renderPage('?tours=tour-1,tour-2')
    expect(await screen.findByText('Plan your December combo')).toBeInTheDocument()

    expect(mocks.confirmCombo.mutateAsync).not.toHaveBeenCalled()
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()
    expect(mocks.elements.submit).not.toHaveBeenCalled()
    expect(mocks.stripe.confirmPayment).not.toHaveBeenCalled()

    // Tour thumbnails use the responsive c_limit srcset.
    const thumb = document.querySelector('.dc-tour-thumb img')
    expect(thumb?.getAttribute('data-widths')).toBe('[72,144]')
    expect(thumb?.getAttribute('data-crop')).toBe('limit')

    // Stripe card-network logos render as inline SVGs, not asset images.
    const brands = document.querySelector('.dc-payment-card-brands')
    expect(brands?.querySelectorAll('svg')).toHaveLength(4)
    expect(brands?.querySelector('img')).toBeNull()
  })

  it('quotes dates and submits combo/confirm only when Continue to payment is clicked', async () => {
    mocks.pickDates = [new Date(2026, 11, 21), new Date(2026, 11, 22)]
    mocks.quote.data = {
      tier: { key: 'COMBO', name: 'Combo Deal', discountPct: 0, heroCount: 2, extraCount: 0 },
      items: [
        {
          tourId: 'tour-1',
          title: 'Cape Coast & Kakum',
          pricing: { total: 70, comboDiscount: 0, saleDiscount: 20, subtotal: 90 },
        },
        {
          tourId: 'tour-2',
          title: 'Accra City Tour',
          pricing: { total: 25.2, comboDiscount: 0, saleDiscount: 9.8, subtotal: 35 },
        },
      ],
      totals: { subtotal: 125, saleDiscount: 29.8, discount: 0, comboDiscount: 0, total: 95.2, currency: 'USD' },
    }
    mocks.confirmCombo.mutateAsync.mockResolvedValue({
      payment: { provider: 'stripe', groupId: 'grp-new', guestToken: 'guest-new' },
    })

    renderPage('?tours=tour-1,tour-2')
    await screen.findByText('Plan your December combo')

    // Pick a distinct date for each tour via the CalendarPicker stub.
    fireEvent.click(document.querySelectorAll('.dc-date-btn')[0])
    fireEvent.click(await screen.findByRole('button', { name: 'pick-date' }))
    fireEvent.click(document.querySelectorAll('.dc-date-btn')[1])
    fireEvent.click(await screen.findByRole('button', { name: 'pick-date' }))

    await waitFor(() =>
      expect(mocks.quoteCalls.some((call) => call.enabled)).toBe(true),
    )
    expect(mocks.confirmCombo.mutateAsync).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Ama Mensah' } })
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'ama@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Phone (WhatsApp)'), {
      target: { value: '241234567' },
    })

    const continueButton = await screen.findByRole('button', {
      name: /Continue to payment/i,
    })
    await waitFor(() => expect(continueButton).not.toBeDisabled())
    expect(mocks.confirmCombo.mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(continueButton)

    await waitFor(() => expect(mocks.confirmCombo.mutateAsync).toHaveBeenCalledTimes(1))
    const payload = mocks.confirmCombo.mutateAsync.mock.calls[0][0] as {
      items: Array<{ tourId: string; travelDate: string; travelers: Record<string, unknown> }>
      paymentProvider: string
      leadTraveler: { name: string; email: string; phone: string }
      pickup?: unknown
    }
    expect(payload.items.map((item) => [item.tourId, item.travelDate])).toEqual([
      ['tour-1', '2026-12-21'],
      ['tour-2', '2026-12-22'],
    ])
    expect(payload.items[0].travelers).toMatchObject({
      adults: 1,
      phoneNumber: '+233241234567',
      details: [{ name: 'Ama Mensah', ageGroup: 'adult' }],
    })
    expect(payload.paymentProvider).toBe('stripe')
    expect(payload.leadTraveler).toEqual({
      name: 'Ama Mensah',
      email: 'ama@example.com',
      phone: '+233241234567',
    })
    expect(payload.pickup).toBeUndefined()
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        '/december-deals/checkout?group=grp-new',
        { replace: true },
      ),
    )
    expect(sessionStorage.getItem('travio_guest_token')).toBe('guest-new')
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()
  })

  it('blocks the same date for two tours and never enables the quote', async () => {
    mocks.pickDates = [new Date(2026, 11, 21), new Date(2026, 11, 21)]
    renderPage('?tours=tour-1,tour-2')
    await screen.findByText('Plan your December combo')

    fireEvent.click(document.querySelectorAll('.dc-date-btn')[0])
    fireEvent.click(await screen.findByRole('button', { name: 'pick-date' }))
    fireEvent.click(document.querySelectorAll('.dc-date-btn')[1])
    fireEvent.click(await screen.findByRole('button', { name: 'pick-date' }))

    expect(
      await screen.findByText(
        "Each tour in the combo must be on a different date. You can't choose the same date for all packages.",
      ),
    ).toBeInTheDocument()
    expect(mocks.quoteCalls.every((call) => !call.enabled)).toBe(true)
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Continue to payment/i }),
      ).toBeDisabled(),
    )
  })

  it('mounts the payment element without creating an intent, then creates exactly one when paying', async () => {
    mocks.group.data = activeGroup()
    renderPage('?group=grp-1')

    expect(await screen.findByText('Complete your booking')).toBeInTheDocument()
    const payThumb = document.querySelector('.dc-pay-item-thumb img')
    expect(payThumb?.getAttribute('data-widths')).toBe('[64,128]')
    expect(payThumb?.getAttribute('data-crop')).toBe('limit')
    await waitFor(() => expect(mocks.stripe.elements).toHaveBeenCalled())
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()
    expect(mocks.stripe.elements.mock.calls[0][0]).toMatchObject({
      mode: 'payment',
      amount: 9520,
      currency: 'usd',
    })

    act(() => {
      mocks.handlers.ready?.()
      mocks.handlers.change?.({ complete: true })
    })

    // Still no PaymentIntent after the element becomes ready/complete.
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()

    const payButton = await screen.findByRole('button', { name: /Pay \$95\.20/i })
    expect(payButton).not.toBeDisabled()

    fireEvent.click(payButton)
    fireEvent.click(payButton)

    await waitFor(() => expect(mocks.paymentIntent.mutateAsync).toHaveBeenCalledTimes(1))
    expect(mocks.paymentIntent.mutateAsync).toHaveBeenCalledWith('grp-1')
    await waitFor(() => expect(mocks.stripe.confirmPayment).toHaveBeenCalledTimes(1))
    expect(mocks.stripe.confirmPayment).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: 'secret-1' }),
    )
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        '/december-deals/confirmation?group=grp-1',
      ),
    )
  })

  it('never calls payment-intent for a PayPal group', async () => {
    mocks.group.data = activeGroup({
      paymentProvider: 'PAYPAL',
      payment: { provider: 'paypal', paypalOrderId: 'ORDER-1' },
    })
    mocks.approval.data = {
      orderStatus: 'CREATED',
      approvalUrl: 'https://www.paypal.com/checkoutnow?token=ORDER-1',
    }
    renderPage('?group=grp-1')

    expect(await screen.findByText('Complete your booking')).toBeInTheDocument()
    const link = await screen.findByRole('link', { name: 'Continue to PayPal' })
    expect(link).toHaveAttribute('href', 'https://www.paypal.com/checkoutnow?token=ORDER-1')
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()
    expect(mocks.stripe.elements).not.toHaveBeenCalled()
  })

  it('does not create an intent or show a pay form when the hold has expired', async () => {
    mocks.group.data = activeGroup({
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    })
    renderPage('?group=grp-1')

    expect(await screen.findByText('Your hold has expired')).toBeInTheDocument()
    expect(mocks.paymentIntent.mutateAsync).not.toHaveBeenCalled()
    expect(mocks.stripe.elements).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Pay \$/i })).toBeNull()
  })
})
