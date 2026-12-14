import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string | { defaultValue?: string }) => {
      const translations: Record<string, string> = {
        'tourDetail.itineraryPreview': 'Itinerary Preview',
        'tourDetail.admissionTicketIncluded': 'Admission ticket included',
        'tourDetail.viewFullItinerary': 'See full itinerary',
        'tourDetail.seeLess': 'See less',
      }
      if (translations[key]) return translations[key]
      if (typeof fallback === 'string') return fallback
      return fallback?.defaultValue ?? key
    },
  }),
}))

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
}))

import TourItineraryPreview from './TourItineraryPreview'

const ITINERARY = [
  {
    day: 1,
    title: 'Cape Coast Castle',
    locationCity: 'Cape Coast',
    locationCountry: 'Ghana',
    description: 'Walk through history.',
    duration: 2,
    durationUnit: 'hour' as const,
    admissionIncluded: 'yes' as const,
  },
]

describe('TourItineraryPreview download action', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the download button beside the title and calls the handler', () => {
    const onDownload = vi.fn()
    render(<TourItineraryPreview itinerary={ITINERARY} onDownload={onDownload} />)

    const button = screen.getByRole('button', { name: 'Download itinerary' })
    expect(button).toHaveAttribute('aria-busy', 'false')
    expect(button).not.toBeDisabled()

    fireEvent.click(button)
    expect(onDownload).toHaveBeenCalledTimes(1)
  })

  it('shows the preparing state and disables the button while generating', () => {
    const onDownload = vi.fn()
    render(<TourItineraryPreview itinerary={ITINERARY} onDownload={onDownload} downloading />)

    const button = screen.getByRole('button', { name: 'Preparing PDF…' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    fireEvent.click(button)
    expect(onDownload).not.toHaveBeenCalled()
  })

  it('omits the download button when no handler is supplied or the itinerary is empty', () => {
    const { rerender } = render(<TourItineraryPreview itinerary={ITINERARY} />)
    expect(screen.queryByRole('button', { name: 'Download itinerary' })).toBeNull()

    rerender(<TourItineraryPreview itinerary={[]} onDownload={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Download itinerary' })).toBeNull()
  })
})
