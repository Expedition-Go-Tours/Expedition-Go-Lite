import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  group: {
    data: undefined as unknown,
    isLoading: false,
    isError: false,
    error: null as unknown,
  },
  capture: {
    mutate: vi.fn(),
    error: null as unknown,
  },
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mocks.navigate }
})

vi.mock('../components/Footer', () => ({ default: () => null }))
vi.mock('../components/SEO', () => ({ default: () => null }))

vi.mock('../hooks/useDecemberDeals', () => ({
  useComboGroup: () => mocks.group,
  useCaptureComboPaypal: () => mocks.capture,
}))

import ComboPaypalReturnPage from './ComboPaypalReturnPage'

function renderReturn(search = '?group=g1&token=ORDER-1') {
  return render(
    <MemoryRouter initialEntries={[`/december-deals/paypal/return${search}`]}>
      <ComboPaypalReturnPage />
    </MemoryRouter>,
  )
}

const holdingGroup = (overrides: Record<string, unknown> = {}) => ({
  status: 'HOLDING',
  expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
  paymentProvider: 'PAYPAL',
  payment: { provider: 'paypal', paypalOrderId: 'ORDER-1' },
  tier: 'COMBO',
  items: [
    { tourId: 't1', title: 'Cape Coast', travelDate: '2026-12-20', travelers: { adults: 1 }, pricing: { total: 70, comboDiscount: 0 } },
    { tourId: 't2', title: 'Accra', travelDate: '2026-12-21', travelers: { adults: 1 }, pricing: { total: 25.2, comboDiscount: 0 } },
  ],
  pricing: { total: 95.2, currency: 'USD' },
  bookings: [],
  ...overrides,
})

beforeEach(() => {
  mocks.navigate.mockReset()
  mocks.group.data = holdingGroup()
  mocks.group.isLoading = false
  mocks.group.isError = false
  mocks.group.error = null
  mocks.capture.mutate.mockReset()
  mocks.capture.error = null
})

afterEach(() => {
  cleanup()
})

describe('ComboPaypalReturnPage', () => {
  it('captures once on return and polls while confirming', async () => {
    renderReturn()

    expect(screen.getByText('Confirming your PayPal payment')).toBeInTheDocument()
    expect(screen.getByText(/Combo Deal · 2 tours · \$95\.20/)).toBeInTheDocument()
    await waitFor(() =>
      expect(mocks.capture.mutate).toHaveBeenCalledWith({ orderId: 'ORDER-1', groupId: 'g1' }),
    )
    expect(mocks.capture.mutate).toHaveBeenCalledTimes(1)
  })

  it('redirects to confirmation once the group is PAID', async () => {
    mocks.group.data = holdingGroup({ status: 'PAID' })
    renderReturn()

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/december-deals/confirmation?group=g1', {
        replace: true,
      }),
    )
    expect(mocks.capture.mutate).not.toHaveBeenCalled()
  })

  it('shows a recovery link back to combo checkout when capture fails', () => {
    mocks.capture.error = new Error('PayPal could not capture this payment')
    renderReturn()

    expect(screen.getByText('Payment couldn’t be completed')).toBeInTheDocument()
    expect(screen.getByText('PayPal could not capture this payment')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Back to combo checkout/i })
    expect(link).toHaveAttribute(
      'href',
      '/december-deals/checkout?tours=t1%2Ct2',
    )
  })

  it('reports an expired hold honestly', () => {
    mocks.group.data = holdingGroup({ status: 'EXPIRED' })
    renderReturn()

    expect(screen.getByText('Your hold has expired')).toBeInTheDocument()
    expect(screen.getByText(/No payment was taken/i)).toBeInTheDocument()
  })

  it('handles a return link without a combo reference', () => {
    renderReturn('?token=ORDER-1')

    expect(screen.getByText('We couldn’t find that payment')).toBeInTheDocument()
  })
})
