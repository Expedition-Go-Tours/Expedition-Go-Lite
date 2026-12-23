import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SpecialOfferData, TourDetailData } from '../../hooks/useExpeditionTours'

const apiMocks = vi.hoisted(() => ({
  fetchWithAuth: vi.fn(),
}))

vi.mock('../../lib/api', () => ({
  fetchWithAuth: apiMocks.fetchWithAuth,
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | { defaultValue?: string }) => {
      if (typeof options === 'string') return options
      return options?.defaultValue ?? key
    },
  }),
}))

vi.mock('../../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    currency: { code: 'USD', symbol: '$' },
    convertPrice: (n: number) => n,
    formatPrice: (n: number) => `$${Math.round(n)}`,
  }),
}))

vi.mock('../../lib/perfProfile', () => ({ shouldIdlePrefetch: () => false }))

// Replace the popover with a single action so the pricing quote effect can be
// exercised without navigating the real calendar UI.
vi.mock('../../components/ui/apple-calendar-picker', () => ({
  CalendarPicker: ({
    isOpen,
    onDateSelect,
  }: {
    isOpen: boolean
    onDateSelect: (date: Date) => void
  }) =>
    isOpen ? (
      <button type="button" onClick={() => onDateSelect(new Date(2026, 11, 20))}>
        pick-date
      </button>
    ) : null,
}))

import BookingWidget from './BookingWidget'

const CAPE_COAST = 'cmt8hjkii00bo646phdiznmrr'

const liveOffer: SpecialOfferData = {
  id: 'offer-1',
  name: 'Early bird',
  offerType: 'EARLY_BIRD',
  discountType: 'PERCENTAGE',
  discountPercentage: 10,
  fixedDiscountValue: null,
  startDate: null,
  endDate: null,
  promoCode: null,
  timeSlotMode: 'ALL_DAYS',
  specificWeekdays: [],
  capacityType: 'UNLIMITED',
  maxSpots: null,
  spotsSold: null,
  minQuantity: null,
  minSpendAmount: null,
  maxRedemptionsPerCustomer: null,
  stackable: false,
  earlyBirdAdvanceDays: null,
  lastMinuteWindowHours: null,
  targets: [],
}

function makeTour(overrides: Partial<TourDetailData> = {}): TourDetailData {
  return {
    id: CAPE_COAST,
    slug: 'cape-coast',
    title: 'Cape Coast Castle, Elmina Castle & Kakum National Park Tour',
    price: 90,
    startingPrice: 90,
    currency: 'USD',
    scheduleType: 'operatingHours',
    pricingModel: 'perPerson',
    pricingApproach: 'dependsOnAge',
    travelerPricing: [{ label: 'Adult', price: 90, minAge: null, maxAge: null }],
    ...overrides,
  } as unknown as TourDetailData
}

function renderWidget(tour: TourDetailData) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <BookingWidget tour={tour} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('BookingWidget December Deals integration', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T12:00:00.000Z'))
    apiMocks.fetchWithAuth.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('uses the standard adult price and hides December Sale offers for a hero tour', () => {
    const { container } = renderWidget(makeTour({ specialOffers: [liveOffer] }))

    const root = container.querySelector('.booking-widget-desktop')
    expect(root).toHaveClass('booking-widget-desktop--festive')
    expect(container.querySelector('.booking-widget-dots')).not.toBeNull()
    expect(container.querySelector('.booking-widget-santa')).not.toBeNull()

    // Standard adult price $80, not the $90 price with a 10% offer ($81).
    expect(container.querySelector('.booking-price-amount')?.textContent).toBe('$80')
    expect(screen.queryByText('Best price')).toBeNull()
  })

  it('keeps offers and the non-festive widget for non-hero tours', () => {
    const { container } = renderWidget(
      makeTour({ id: 'regular-tour', specialOffers: [liveOffer] }),
    )

    expect(container.querySelector('.booking-widget-desktop')).not.toHaveClass(
      'booking-widget-desktop--festive',
    )
    expect(container.querySelector('.booking-widget-santa')).toBeNull()
    expect(screen.getByText('Best price')).toBeInTheDocument()
    expect(container.querySelector('.booking-price-amount--promo')?.textContent).toBe('$81')
  })

  it('still uses the hero standard price outside the campaign, without festive decoration', () => {
    vi.setSystemTime(new Date('2027-03-01T12:00:00.000Z'))
    const { container } = renderWidget(makeTour({ specialOffers: [liveOffer] }))

    expect(container.querySelector('.booking-widget-desktop')).not.toHaveClass(
      'booking-widget-desktop--festive',
    )
    expect(container.querySelector('.booking-widget-santa')).toBeNull()
    expect(container.querySelector('.booking-price-amount')?.textContent).toBe('$80')
  })

  it('shows the Super Sale reward as its own savings row', async () => {
    apiMocks.fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          pricing: {
            currency: 'USD',
            subtotal: 100,
            fees: 0,
            discounts: 12.7,
            total: 87.3,
            superSaleReward: { discount: 2.7, discountPercent: 3 },
          },
        },
      }),
    } as unknown as Response)

    const { container } = renderWidget(makeTour())

    const dateTrigger = container.querySelector(
      '.booking-inline-date .booking-inline-trigger',
    ) as HTMLButtonElement
    fireEvent.click(dateTrigger)
    fireEvent.click(screen.getByRole('button', { name: 'pick-date' }))

    await waitFor(
      () => {
        expect(screen.getByText('Super Sale reward (3%)')).toBeInTheDocument()
      },
      { timeout: 2000 },
    )
    expect(screen.getByText('Special offer applied')).toBeInTheDocument()
    expect(apiMocks.fetchWithAuth).toHaveBeenCalledWith(
      '/travioghana/checkout/calculate',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
