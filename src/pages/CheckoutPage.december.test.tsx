import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  draft: {
    id: 'draft-1',
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    tour: {
      id: 'tour-1',
      title: 'Cape Coast Castle, Elmina Castle & Kakum National Park Tour',
      slug: 'cape-coast',
      coverPhoto: null,
      location: 'Accra, Ghana',
      durationMinutes: 660,
      description: null,
    },
    travelDate: '2026-12-20',
    selectedTime: null,
    party: { adults: 1, children: 0, infants: 0, total: 1 },
    leadTraveler: { name: 'Ama Mensah', email: 'ama@example.com', phone: '+233241234567' },
    promoCode: null,
    currency: 'USD',
    pricing: { subtotal: 100, total: 87, discount: 13, fees: 0, taxes: 0 },
    superSaleReward: { discount: 3, discountPercent: 3 },
    paymentIntentId: 'pi_1',
    clientSecret: 'secret-1',
    customerSessionClientSecret: null,
    payment: { provider: 'stripe', paypalOrderId: null },
  },
}))

vi.mock('../hooks/useExpeditionBookings', () => ({
  useCheckoutDraft: () => ({ data: mocks.draft, isLoading: false, isError: false }),
  useReleaseCheckoutDraft: () => ({ mutate: vi.fn() }),
  usePaypalApproval: () => ({ data: undefined }),
  useCapturePaypalPayment: () => ({
    mutate: vi.fn(),
    data: undefined,
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
  }),
  useBookingByPaypalOrder: () => ({ data: undefined }),
}))

vi.mock('../components/booking/CheckoutElements', () => ({
  default: () => <div data-testid="payment-element" />,
}))

vi.mock('../components/BookingTransition', () => ({
  default: () => null,
}))

import CheckoutPage from './CheckoutPage'

afterEach(() => {
  cleanup()
})

describe('CheckoutPage Super Sale reward', () => {
  it('splits the regular discount from the Super Sale reward row', () => {
    render(
      <MemoryRouter initialEntries={['/booking/checkout?draft=draft-1']}>
        <CheckoutPage />
      </MemoryRouter>,
    )

    const rewardLabel = screen.getAllByText('Super Sale reward (3%)')[0]
    const rewardRow = rewardLabel.closest('.co-row')
    expect(rewardRow).not.toBeNull()
    expect(rewardRow?.textContent).toContain('-$3')

    const discountRow = screen.getAllByText('Discount')[0].closest('.co-row')
    expect(discountRow).not.toBeNull()
    // 13 total discount - 3 Super Sale reward = 10 regular discount.
    expect(discountRow?.textContent).toContain('-$10')
    expect(discountRow?.textContent).not.toContain('-$13')

    expect(screen.getAllByText('$87')[0]).toBeInTheDocument()
  })
})
