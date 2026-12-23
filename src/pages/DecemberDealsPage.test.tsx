import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const HEROES = [
  'cmt8hjkii00bo646phdiznmrr',
  'cmt8ij61a00oc646p0sq1d8xq',
  'cmud56vnk00ftqggg0re7h3wn',
  'cmt8hizsj00bk646ppg06lw18',
]
const EXTRA = 'extra-expedition-tour'
const OTHER_OPERATOR = 'other-operator-tour'
const OPERATOR = 'Expedition-Go Tours LTD'

function tourCard(id: string, title: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    title,
    slug: id,
    image: `https://img.test/${id}.jpg`,
    photos: [`https://img.test/${id}.jpg`],
    location: 'Accra, Ghana',
    duration: '1 day',
    rating: '4.9',
    reviews: 120,
    price: '$100',
    priceValue: 100,
    category: 'Tour',
    features: '',
    source: 'expedition-go',
    supplierName: OPERATOR,
    ...overrides,
  }
}

const cards = {
  [HEROES[0]]: tourCard(HEROES[0], 'Cape Coast Castle, Elmina Castle & Kakum National Park Tour'),
  [HEROES[1]]: tourCard(HEROES[1], 'Accra Guided City Tour'),
  [HEROES[2]]: tourCard(HEROES[2], 'Shai Hills Safari & Akosombo Boat Cruise Day Tour'),
  [HEROES[3]]: tourCard(HEROES[3], 'Waterfalls, Aburi Gardens & Cocoa Farm Tour'),
  [EXTRA]: tourCard(EXTRA, 'Extra Expedition-Go Experience'),
  [OTHER_OPERATOR]: tourCard(OTHER_OPERATOR, 'Other Operator Experience', {
    supplierName: 'Different Operator',
  }),
}

const mocks = vi.hoisted(() => ({
  cards: {} as Record<string, ReturnType<typeof tourCard>>,
  extraId: null as string | null,
  navigate: vi.fn(),
  warm: vi.fn(),
}))

vi.mock('../hooks/useDecemberDeals', async () => {
  const actual = await vi.importActual<typeof import('../lib/decemberDeals')>(
    '../lib/decemberDeals',
  )
  return {
    useDecemberDealsConfig: () => ({
      config: actual.DEFAULT_DECEMBER_DEALS_CONFIG,
      isFallback: false,
      isLoading: false,
    }),
    useDealTourCards: (ids: string[]) => ({
      tours: ids.map((id) => mocks.cards[id]).filter(Boolean),
      isLoading: false,
    }),
    useDealCatalogue: () => ({
      data: [mocks.cards[EXTRA], mocks.cards[OTHER_OPERATOR]].filter(Boolean),
    }),
    useDealTourCard: (id: string | null) => ({
      card: id ? mocks.cards[id] ?? null : null,
      isLoading: false,
    }),
    dealTourCardQueryOptions: (id: string) => ({
      queryKey: ['december-deals', 'tour-summary', id],
      queryFn: async () => mocks.cards[id] ?? null,
    }),
  }
})

vi.mock('../hooks/useExternalReviews', () => ({
  useCombinedTourStats: () => ({ rating: 4.9, reviewCount: 120, externalCount: 0 }),
}))

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    currency: { code: 'USD', symbol: '$' },
    convertPrice: (n: number) => n,
    formatPrice: (n: number) => `$${Math.round(n)}`,
    loading: false,
  }),
}))

vi.mock('../lib/ssoHandoff', () => ({
  useHandoffHref: (href: string) => href,
}))

vi.mock('../context/WishlistContext', () => ({
  useWishlist: () => ({
    isInWishlist: () => false,
    addToWishlist: vi.fn(),
    removeFromWishlist: vi.fn(),
  }),
  toWishlistItem: (tour: { id: string; title: string }) => ({ id: tour.id, title: tour.title }),
}))

vi.mock('../components/BookingTransition', () => ({
  default: () => null,
  warmBookingTransition: (...args: unknown[]) => mocks.warm(...args),
}))

vi.mock('../components/Footer', () => ({ default: () => null }))
vi.mock('../components/SEO', () => ({
  default: () => null,
  SITE_URL: 'https://www.expeditiongotours.com',
  buildBreadcrumbSchema: () => ({}),
  buildItemListSchema: () => ({}),
  buildFAQSchema: () => ({}),
}))
vi.mock('@/components/shared/OptimizedImage', () => ({
  default: ({
    alt,
    width,
    height,
    widths,
    sizes,
    fit,
    gravity,
    priority,
    className,
  }: {
    alt?: string
    width?: number
    height?: number
    widths?: number[]
    sizes?: string
    fit?: string
    gravity?: string
    priority?: boolean
    className?: string
  }) => (
    <img
      alt={alt}
      className={className}
      data-width={width}
      data-height={height}
      data-widths={JSON.stringify(widths ?? [])}
      data-sizes={sizes}
      data-fit={fit}
      data-gravity={gravity}
      data-priority={String(priority ?? false)}
    />
  ),
}))
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: Record<string, unknown>) => (
      <div {...(props as Record<string, unknown>) as React.HTMLAttributes<HTMLDivElement>}>
        {children as React.ReactNode}
      </div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  }
})

import DecemberDealsPage from './DecemberDealsPage'

function renderPage(search = '') {
  window.history.replaceState(null, '', `/december-deals${search}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/december-deals${search}`]}>
        <DecemberDealsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function selectedCard(index: number) {
  const cardsEls = document.querySelectorAll('.dd-select-card')
  fireEvent.click(cardsEls[index])
}

function summaryTitle() {
  return document.querySelector('.dd-summary-title')?.textContent
}

beforeEach(() => {
  mocks.cards = { ...cards }
  mocks.navigate.mockReset()
  mocks.warm.mockReset()
})

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe('DecemberDealsPage combo builder', () => {
  it('builds a 2-hero Combo Deal and syncs the combo query parameter', async () => {
    renderPage()

    selectedCard(0)
    selectedCard(1)

    expect(summaryTitle()).toBe('Combo Deal')
    expect(document.querySelector('.dd-summary-total dd')?.textContent).toBe('$95.20')
    await waitFor(() => {
      const combo = new URLSearchParams(window.location.search).get('combo')
      expect(combo).toBe(`${HEROES[0]},${HEROES[1]}`)
    })
    expect(screen.getByRole('button', { name: /Continue to combo checkout/i })).not.toBeDisabled()
  })

  it('restores a 3-hero Special from the URL, filters the fourth-tour picker, and applies 1.5%', async () => {
    renderPage(`?combo=${HEROES[0]},${HEROES[1]},${HEROES[2]}`)

    expect(summaryTitle()).toBe('TravioGhana Special')
    expect(screen.getByText(/Your TravioGhana Special is ready/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Choose an optional fourth tour/i }))
    expect(screen.getByText('Extra Expedition-Go Experience')).toBeInTheDocument()
    expect(screen.queryByText('Other Operator Experience')).toBeNull()

    fireEvent.click(screen.getByText('Extra Expedition-Go Experience'))
    expect(screen.getByText('4th tour · 1.5% off')).toBeInTheDocument()
    expect(screen.getByText('−$1.50')).toBeInTheDocument()
    expect(document.querySelector('.dd-summary-total dd')?.textContent).toBe('$258.50')
    await waitFor(() => {
      const combo = new URLSearchParams(window.location.search).get('combo')
      expect(combo).toBe(`${HEROES[0]},${HEROES[1]},${HEROES[2]},${EXTRA}`)
    })
  })

  it('unlocks the Super Sale panel with all 4 hero tours and lists eligible next tours', () => {
    renderPage(`?combo=${HEROES.join(',')}`)

    expect(summaryTitle()).toBe('TravioGhana Super Sale')
    expect(document.querySelector('.dd-super-title')?.textContent).toMatch(
      /Your TravioGhana Super Sale is unlocked/i,
    )
    expect(screen.getByText('Extra Expedition-Go Experience')).toBeInTheDocument()
    expect(screen.queryByText('Other Operator Experience')).toBeNull()
    expect(screen.getByText('$97.00')).toBeInTheDocument()
  })

  it('lets a tier card preselect that tier', () => {
    renderPage()

    const comboCard = screen.getByRole('heading', { name: 'Combo Deal' }).closest('.dd-tier-card')!
    fireEvent.click(comboCard.querySelector('.dd-tier-cta')!)

    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(2)
    expect(screen.getByRole('button', { name: /Continue to combo checkout/i })).not.toBeDisabled()
  })
})

describe('DecemberDealsPage images and hero pulse scope', () => {
  it('uses explicit responsive widths for hero cards, mosaic tiles and builder cards', () => {
    renderPage()

    const heroImgs = Array.from(document.querySelectorAll('.dh-card .dh-img'))
    expect(heroImgs).toHaveLength(4)
    for (const img of heroImgs) {
      expect(img.getAttribute('data-width')).toBe('300')
      expect(img.getAttribute('data-height')).toBe('400')
      expect(JSON.parse(img.getAttribute('data-widths') || '[]')).toEqual([
        300, 450, 600, 750, 900,
      ])
      expect(img.getAttribute('data-fit')).toBe('crop')
      expect(img.getAttribute('data-gravity')).toBe('auto')
    }

    const mosaicImgs = Array.from(document.querySelectorAll('.dd-mosaic-tile img'))
    expect(mosaicImgs).toHaveLength(4)
    for (const [index, img] of mosaicImgs.entries()) {
      expect(img.getAttribute('data-width')).toBe('320')
      expect(img.getAttribute('data-height')).toBe('250')
      expect(JSON.parse(img.getAttribute('data-widths') || '[]')).toEqual([
        160, 240, 320, 480, 640,
      ])
      expect(img.getAttribute('data-fit')).toBe('crop')
      expect(img.getAttribute('data-gravity')).toBe('auto')
      expect(img.getAttribute('data-priority')).toBe(String(index === 0))
    }

    const selectImgs = Array.from(document.querySelectorAll('.dd-select-media img'))
    expect(selectImgs).toHaveLength(4)
    for (const img of selectImgs) {
      expect(img.getAttribute('data-width')).toBe('124')
      expect(img.getAttribute('data-height')).toBe('104')
      expect(JSON.parse(img.getAttribute('data-widths') || '[]')).toEqual([124, 248])
      expect(img.getAttribute('data-sizes')).toBe('(max-width: 760px) 104px, 124px')
      expect(img.getAttribute('data-fit')).toBe('crop')
    }

    // Pulse class is only applied to the December Deals hero cards.
    expect(document.querySelectorAll('.dd-page .dh-card.hero-tour-pulse-card')).toHaveLength(4)
  })

  it('uses responsive widths for Super Sale and fourth-tour picker thumbnails', () => {
    renderPage(`?combo=${HEROES.join(',')}`)
    const superThumbs = Array.from(document.querySelectorAll('.dd-super-tour-thumb img'))
    expect(superThumbs.length).toBeGreaterThan(0)
    for (const img of superThumbs) {
      expect(JSON.parse(img.getAttribute('data-widths') || '[]')).toEqual([88, 176])
      expect(img.getAttribute('data-width')).toBe('88')
      expect(img.getAttribute('data-height')).toBe('88')
      expect(img.getAttribute('data-sizes')).toBe('44px')
    }
    cleanup()

    renderPage(`?combo=${HEROES[0]},${HEROES[1]},${HEROES[2]}`)
    fireEvent.click(screen.getByRole('button', { name: /Choose an optional fourth tour/i }))
    const pickerThumbs = Array.from(document.querySelectorAll('.dd-picker-thumb img'))
    expect(pickerThumbs.length).toBeGreaterThan(0)
    for (const img of pickerThumbs) {
      expect(JSON.parse(img.getAttribute('data-widths') || '[]')).toEqual([88, 176])
      expect(img.getAttribute('data-width')).toBe('88')
      expect(img.getAttribute('data-height')).toBe('88')
      expect(img.getAttribute('data-sizes')).toBe('44px')
    }
  })
})
