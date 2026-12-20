import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  group: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    error: null as unknown,
  },
}))

vi.mock('../components/Footer', () => ({ default: () => null }))
vi.mock('../components/SEO', () => ({ default: () => null }))
vi.mock('../hooks/useDecemberDeals', () => ({
  useComboGroup: () => mocks.group,
}))

import ComboConfirmationPage from './ComboConfirmationPage'

function renderConfirm(search = '?group=g1') {
  return render(
    <MemoryRouter initialEntries={[`/december-deals/confirmation${search}`]}>
      <ComboConfirmationPage />
    </MemoryRouter>,
  )
}

function paidGroup(overrides: Record<string, unknown> = {}) {
  return {
    status: 'PAID',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    paymentProvider: 'STRIPE',
    tier: 'SUPER_SALE',
    items: [],
    pricing: { total: 224.8, comboDiscount: 52, currency: 'USD' },
    leadTraveler: { name: 'Ama', email: 'ama@example.com', phone: '+233241234567' },
    pickup: { pickupLater: false, address: { name: 'Kotoka Airport', address: 'Kotoka Airport, Accra' } },
    bookings: [
      {
        id: 'b1',
        tourId: 't1',
        title: 'Cape Coast Castle, Elmina Castle & Kakum National Park Tour',
        travelDate: '2026-12-20',
        travelers: { adults: 2 },
        bookingNumber: 'EXP-1',
        total: 140,
        status: 'CONFIRMED',
      },
      {
        id: 'b2',
        tourId: 't2',
        title: 'Accra Guided City Tour',
        travelDate: '2026-12-21',
        travelers: { adults: 2 },
        bookingNumber: 'EXP-2',
        total: 84.8,
        status: 'CONFIRMED',
      },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  mocks.group.data = paidGroup()
  mocks.group.isLoading = false
  mocks.group.isError = false
  mocks.group.error = null
})

afterEach(() => {
  cleanup()
})

describe('ComboConfirmationPage', () => {
  it('shows the booked combo with bookings, totals, pickup and the Super Sale reward', () => {
    renderConfirm()

    expect(screen.getByText('Your December combo is booked.')).toBeInTheDocument()
    expect(screen.getByText('TravioGhana Super Sale')).toBeInTheDocument()
    expect(screen.getByText(/We’ve sent your confirmation to ama@example\.com/)).toBeInTheDocument()
    expect(screen.getByText('Ref EXP-1')).toBeInTheDocument()
    expect(screen.getByText('Ref EXP-2')).toBeInTheDocument()
    expect(screen.getByText('Your Super Sale reward is unlocked')).toBeInTheDocument()
    expect(screen.getByText('ama@example.com')).toBeInTheDocument()
    expect(screen.getByText('Kotoka Airport')).toBeInTheDocument()
    expect(screen.getAllByText('$224.80').length).toBeGreaterThan(0)
    expect(screen.getByText('−$52.00')).toBeInTheDocument()
  })

  it('hides the Super Sale reward card for other tiers', () => {
    mocks.group.data = paidGroup({ tier: 'COMBO' })
    renderConfirm()

    expect(screen.getByText('Combo Deal')).toBeInTheDocument()
    expect(screen.queryByText('Your Super Sale reward is unlocked')).toBeNull()
  })

  it('shows a pending state while payment is still HOLDING', () => {
    mocks.group.data = paidGroup({ status: 'HOLDING', paymentProvider: 'PAYPAL' })
    renderConfirm()

    expect(screen.getByText('Confirming your payment…')).toBeInTheDocument()
    expect(screen.getByText(/waiting for PayPal/i)).toBeInTheDocument()
  })

  it('reports an expired hold and a refunded payment', () => {
    mocks.group.data = paidGroup({ status: 'EXPIRED' })
    const { unmount } = renderConfirm()
    expect(screen.getByText('Your hold expired')).toBeInTheDocument()
    expect(screen.getByText(/No payment was taken/)).toBeInTheDocument()
    unmount()

    mocks.group.data = paidGroup({ status: 'REFUNDED' })
    renderConfirm()
    expect(screen.getByText('Your payment has been refunded')).toBeInTheDocument()
    expect(screen.getByText(/refunded your payment in full/)).toBeInTheDocument()
  })

  it('handles a missing group reference and loading/error states', () => {
    const first = renderConfirm('')
    expect(screen.getByText('No booking reference found')).toBeInTheDocument()
    first.unmount()

    mocks.group.data = undefined
    mocks.group.isLoading = true
    const second = renderConfirm()
    expect(screen.getByText('Loading your booking…')).toBeInTheDocument()
    second.unmount()

    mocks.group.isLoading = false
    mocks.group.isError = true
    mocks.group.error = new Error('This booking link has expired')
    renderConfirm()
    expect(screen.getByText('We couldn’t load this booking')).toBeInTheDocument()
    expect(screen.getByText('This booking link has expired')).toBeInTheDocument()
  })
})
