import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const stripeMock = vi.hoisted(() => {
  const handlers: Record<string, (event?: unknown) => void> = {}
  const paymentElement = {
    mount: vi.fn(),
    unmount: vi.fn(),
    destroy: vi.fn(),
    on: vi.fn((event: string, cb: (payload?: unknown) => void) => {
      handlers[event] = cb
    }),
  }
  const elements = {
    create: vi.fn(() => paymentElement),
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
  return { handlers, paymentElement, elements, stripe }
})

vi.mock('../../lib/stripe', () => ({
  getStripePromise: vi.fn(async () => stripeMock.stripe),
}))

import CheckoutElements, { type CheckoutElementsHandle } from './CheckoutElements'

function resetMocks() {
  stripeMock.handlers.ready = undefined as never
  stripeMock.handlers.change = undefined as never
  stripeMock.paymentElement.mount.mockClear()
  stripeMock.paymentElement.unmount.mockClear()
  stripeMock.paymentElement.destroy.mockClear()
  stripeMock.paymentElement.on.mockClear()
  stripeMock.elements.create.mockClear()
  stripeMock.elements.submit.mockReset()
  stripeMock.elements.submit.mockResolvedValue({})
  stripeMock.stripe.elements.mockClear()
  stripeMock.stripe.confirmPayment.mockReset()
  stripeMock.stripe.confirmPayment.mockResolvedValue({})
}

describe('CheckoutElements deferred Payment Element (combo checkout)', () => {
  beforeEach(() => {
    resetMocks()
  })

  it('mounts in payment mode and never creates a PaymentIntent on mount/ready', async () => {
    const createClientSecret = vi.fn(async () => 'secret-1')
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        amount={12345}
        currency="usd"
        createClientSecret={createClientSecret}
        returnUrl="https://www.expeditiongotours.com/december-deals/confirmation?group=g1"
        onReady={(h) => {
          handle = h
        }}
      />,
    )

    await waitFor(() => expect(handle).not.toBeNull())
    expect(stripeMock.stripe.elements).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'payment', amount: 12345, currency: 'usd' }),
    )
    expect(stripeMock.stripe.elements.mock.calls[0][0]).not.toHaveProperty('clientSecret')

    act(() => {
      stripeMock.handlers.ready?.()
      stripeMock.handlers.change?.({ complete: true })
    })

    expect(createClientSecret).not.toHaveBeenCalled()
    expect(stripeMock.elements.submit).not.toHaveBeenCalled()
    expect(stripeMock.stripe.confirmPayment).not.toHaveBeenCalled()
  })

  it('creates the secret on confirm, after elements.submit(), and confirms with it', async () => {
    const createClientSecret = vi.fn(async () => 'secret-1')
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        amount={5000}
        currency="usd"
        createClientSecret={createClientSecret}
        returnUrl="https://www.expeditiongotours.com/december-deals/confirmation?group=g1"
        onReady={(h) => {
          handle = h
        }}
      />,
    )
    await waitFor(() => expect(handle).not.toBeNull())
    expect(createClientSecret).not.toHaveBeenCalled()

    let result: { error?: { message?: string } } | undefined
    await act(async () => {
      result = await handle!.confirm()
    })

    expect(result).toEqual({})
    expect(stripeMock.elements.submit).toHaveBeenCalledTimes(1)
    expect(createClientSecret).toHaveBeenCalledTimes(1)
    expect(stripeMock.stripe.confirmPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: stripeMock.elements,
        clientSecret: 'secret-1',
        confirmParams: expect.objectContaining({
          return_url: 'https://www.expeditiongotours.com/december-deals/confirmation?group=g1',
        }),
      }),
    )
    // submit must happen before the intent is created.
    expect(stripeMock.elements.submit.mock.invocationCallOrder[0]).toBeLessThan(
      createClientSecret.mock.invocationCallOrder[0],
    )
  })

  it('single-flights concurrent confirm calls (double-click creates one intent)', async () => {
    let resolveIntent!: (secret: string) => void
    const createClientSecret = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveIntent = resolve
        }),
    )
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        amount={5000}
        currency="usd"
        createClientSecret={createClientSecret}
        returnUrl="https://www.expeditiongotours.com/december-deals/confirmation?group=g1"
        onReady={(h) => {
          handle = h
        }}
      />,
    )
    await waitFor(() => expect(handle).not.toBeNull())

    const first = handle!.confirm()
    const second = handle!.confirm()
    expect(second).toBe(first)
    await waitFor(() => expect(createClientSecret).toHaveBeenCalledTimes(1))
    expect(stripeMock.elements.submit).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveIntent('secret-once')
      await first
    })

    expect(createClientSecret).toHaveBeenCalledTimes(1)
    expect(stripeMock.stripe.confirmPayment).toHaveBeenCalledTimes(1)
  })

  it('does not confirm or create a secret when Payment Element validation fails', async () => {
    stripeMock.elements.submit.mockResolvedValue({
      error: { message: 'Your card number is incomplete.', code: 'incomplete_number' },
    })
    const createClientSecret = vi.fn(async () => 'secret-1')
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        amount={5000}
        currency="usd"
        createClientSecret={createClientSecret}
        returnUrl="https://example.test/return"
        onReady={(h) => {
          handle = h
        }}
      />,
    )
    await waitFor(() => expect(handle).not.toBeNull())

    let result: { error?: { message?: string; code?: string } } | undefined
    await act(async () => {
      result = await handle!.confirm()
    })

    expect(result?.error).toEqual({
      message: 'Your card number is incomplete.',
      code: 'incomplete_number',
    })
    expect(createClientSecret).not.toHaveBeenCalled()
    expect(stripeMock.stripe.confirmPayment).not.toHaveBeenCalled()
  })

  it('surfaces an error when creating the secret fails', async () => {
    const createClientSecret = vi.fn(async () => {
      throw new Error('Could not start payment')
    })
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        amount={5000}
        currency="usd"
        createClientSecret={createClientSecret}
        returnUrl="https://example.test/return"
        onReady={(h) => {
          handle = h
        }}
      />,
    )
    await waitFor(() => expect(handle).not.toBeNull())

    let result: { error?: { message?: string } } | undefined
    await act(async () => {
      result = await handle!.confirm()
    })
    expect(result?.error?.message).toBe('Could not start payment')
    expect(stripeMock.stripe.confirmPayment).not.toHaveBeenCalled()
  })

  it('keeps the existing immediate clientSecret flow working', async () => {
    const createClientSecret = vi.fn(async () => 'should-not-run')
    let handle: CheckoutElementsHandle | null = null

    render(
      <CheckoutElements
        clientSecret="existing-secret"
        createClientSecret={createClientSecret}
        returnUrl="https://example.test/return"
        onReady={(h) => {
          handle = h
        }}
      />,
    )
    await waitFor(() => expect(handle).not.toBeNull())
    expect(stripeMock.stripe.elements).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: 'existing-secret' }),
    )

    await act(async () => {
      await handle!.confirm()
    })

    expect(createClientSecret).not.toHaveBeenCalled()
    expect(stripeMock.elements.submit).not.toHaveBeenCalled()
    expect(stripeMock.stripe.confirmPayment).toHaveBeenCalledWith(
      expect.not.objectContaining({ clientSecret: expect.anything() }),
    )
  })
})
