import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  getAuthToken: vi.fn<() => Promise<string | null>>(async () => null),
  refreshAuthToken: vi.fn<() => Promise<string | null>>(async () => null),
  getApiBaseUrl: vi.fn(() => 'https://api.test'),
}))

vi.mock('./auth', () => auth)

import { fetchWithAuth, getGuestToken, setGuestToken } from './api'

describe('guest checkout token', () => {
  beforeEach(() => {
    sessionStorage.clear()
    auth.getAuthToken.mockReset()
    auth.getAuthToken.mockResolvedValue(null)
    auth.refreshAuthToken.mockReset()
    auth.refreshAuthToken.mockResolvedValue(null)
    vi.restoreAllMocks()
  })

  it('stores and reads the token from sessionStorage', () => {
    expect(getGuestToken()).toBeNull()
    setGuestToken('guest-abc')
    expect(sessionStorage.getItem('travio_guest_token')).toBe('guest-abc')
    expect(getGuestToken()).toBe('guest-abc')
    setGuestToken(null)
    expect(getGuestToken()).toBe('guest-abc')
  })

  it('attaches x-guest-token to API requests alongside the bearer token', async () => {
    auth.getAuthToken.mockResolvedValue('bearer-1')
    setGuestToken('guest-abc')
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await fetchWithAuth('/travioghana/checkout/combo/group-1', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.test/travioghana/checkout/combo/group-1')
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer bearer-1',
      'x-guest-token': 'guest-abc',
      'Content-Type': 'application/json',
    })
  })

  it('omits the header when no guest token is stored', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await fetchWithAuth('/travioghana/deals/december')

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>)['x-guest-token']).toBeUndefined()
  })

  it('keeps the guest token on the retry after a token refresh', async () => {
    auth.getAuthToken.mockResolvedValue('expired')
    auth.refreshAuthToken.mockResolvedValue('fresh')
    setGuestToken('guest-xyz')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await fetchWithAuth('/travioghana/checkout/combo/group-1/release', {
      method: 'POST',
      body: JSON.stringify({}),
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const retryInit = fetchMock.mock.calls[1][1] as RequestInit
    expect(retryInit.headers).toMatchObject({
      Authorization: 'Bearer fresh',
      'x-guest-token': 'guest-xyz',
    })
  })
})
