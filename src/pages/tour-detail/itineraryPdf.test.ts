import { describe, expect, it } from 'vitest'
import {
  buildItineraryPdfModel,
  itineraryPdfFileName,
  type ItineraryPdfTour,
} from './itineraryPdf'

function baseTour(overrides: Partial<ItineraryPdfTour> = {}): ItineraryPdfTour {
  return {
    id: 'tour-1',
    slug: 'cape-coast-tour',
    title: 'Cape Coast Castle & Kakum Tour',
    shortDescription: '<p>Discover Ghana’s coast.</p>',
    duration: '6 hours',
    location: 'Accra, Ghana',
    languages: ['English'],
    difficulty: 'easy',
    price: 120,
    itinerary: [
      {
        day: 1,
        title: 'Cape Coast Castle',
        locationCity: 'Cape Coast',
        locationCountry: 'Ghana',
        description: 'Walk through history.',
        duration: 2,
        durationUnit: 'hour',
        admissionIncluded: 'yes',
      },
    ],
    highlights: ['Hotel pickup', 'Guided tour'],
    included: ['Entry fees'],
    excluded: ['Tips'],
    pickupIncluded: true,
    meetingMode: 'pickup',
    pickupType: 'area',
    pickupAreas: [{ name: 'Accra Central' }, { name: 'Airport Area' }],
    pickupDescription: 'Pickup from your hotel.',
    dropoffOption: 'same_location',
    supplierName: 'Expedition-Go Tours LTD',
    cancellationPolicy: 'Free cancellation up to 24 hours before start time',
    ...overrides,
  }
}

describe('buildItineraryPdfModel', () => {
  it('builds the day-tour model, meta chips, summary and booking URL', () => {
    const model = buildItineraryPdfModel(baseTour(), { rating: 4.8, reviewCount: 321 })

    expect(model.title).toBe('Cape Coast Castle & Kakum Tour')
    expect(model.intro).toBe('Discover Ghana’s coast.')
    expect(model.meta).toEqual([
      '6 hours',
      'Accra, Ghana',
      'English',
      'Easy',
      '4.8/5 (321)',
      'From $120',
    ])
    expect(model.summary).toEqual([
      { label: 'Pickup', value: 'Accra Central, Airport Area' },
      { label: 'Supplier', value: 'Expedition-Go Tours LTD' },
      { label: 'Cancellation', value: 'Free cancellation up to 24 hours before start time' },
      { label: 'Languages', value: 'English' },
    ])
    expect(model.highlights).toEqual(['Hotel pickup', 'Guided tour'])
    expect(model.start).toEqual({
      title: 'Pickup',
      lines: ['Accra Central', 'Airport Area'],
      note: 'Pickup from your hotel.',
    })
    expect(model.end).toEqual({
      title: 'End point',
      lines: ['Returns to the pickup point'],
      note: '',
    })
    expect(model.days).toEqual([
      {
        day: 1,
        stops: [
          {
            number: '1',
            title: 'Cape Coast Castle',
            location: 'Cape Coast, Ghana',
            description: 'Walk through history.',
            meta: ['2h', 'Admission included'],
          },
        ],
        logistics: [],
      },
    ])
    expect(model.included).toEqual(['Entry fees'])
    expect(model.excluded).toEqual(['Tips'])
    expect(model.priceLabel).toBe('From $120 per adult')
    expect(model.bookingUrl).toBe('https://www.expeditiongotours.com/tour/tour-1/cape-coast-tour')
    expect(model.isMultiDay).toBe(false)
  })

  it('uses pickup locations when the tour is in address mode', () => {
    const model = buildItineraryPdfModel(baseTour({
      pickupType: 'address',
      pickupAreas: [],
      pickupLocations: [{ name: 'Independence Square', address: 'Accra' }],
    }))

    expect(model.start?.lines).toEqual(['Independence Square'])
    expect(model.summary[0]).toEqual({ label: 'Pickup', value: 'Hotel pickup included' })
  })

  it('caps pickup areas at four lines and adds a remainder line', () => {
    const model = buildItineraryPdfModel(baseTour({
      pickupAreas: [
        { name: 'Area 1' },
        { name: 'Area 2' },
        { name: 'Area 3' },
        { name: 'Area 4' },
        { name: 'Area 5' },
        { name: 'Area 6' },
      ],
    }))

    expect(model.start?.lines).toEqual(['Area 1', 'Area 2', 'Area 3', 'Area 4', '+ 2 more pickup areas'])
  })

  it('builds meeting-point and different drop-off nodes with the arrival note', () => {
    const model = buildItineraryPdfModel(baseTour({
      meetingMode: 'meeting_point',
      meetingPoint: 'Oasis Park',
      meetingPointAddress: '12 Oxford St, Accra',
      meetingPointDescription: 'Look for the guide.',
      arrivalTimeType: '15min',
      pickupAreas: [],
      dropoffOption: 'different_location',
      dropoffLocation: 'Kotoka Airport',
      dropoffLocationAddress: 'Terminal 3',
      dropoffDescription: 'Drop at departures.',
    }))

    expect(model.summary[0]).toEqual({ label: 'Meeting point', value: 'Oasis Park' })
    expect(model.start).toEqual({
      title: 'Meeting point',
      lines: ['Oasis Park', '12 Oxford St, Accra'],
      note: 'Arrive 15 minutes before the start',
    })
    expect(model.end).toEqual({
      title: 'Drop-off',
      lines: ['Kotoka Airport', 'Terminal 3'],
      note: 'Drop at departures.',
    })
  })

  it('builds multi-day grouping, per-day numbering and overnight/meal logistics', () => {
    const model = buildItineraryPdfModel(baseTour({
      itinerary: [
        { day: 1, title: 'Shai Hills', locationCity: 'Accra', locationCountry: 'Ghana', description: 'Safari', duration: 2, durationUnit: 'hour', admissionIncluded: 'yes' },
        { day: 1, title: 'Lake Volta', locationCity: 'Akosombo', locationCountry: 'Ghana', description: 'Boat cruise', duration: 1, durationUnit: 'hour', admissionIncluded: 'passby' },
        { day: 2, title: 'Wli Falls', locationCity: 'Hohoe', locationCountry: 'Ghana', description: 'Waterfall hike', duration: 3, durationUnit: 'hour', admissionIncluded: 'no' },
      ],
      accommodationIncluded: true,
      dayLogistics: {
        '1': { accommodation: 'midrange', meals: [{ type: 'Dinner', format: 'Buffet' }] },
        '2': { meals: [{ type: 'Breakfast', format: '' }] },
      },
    }))

    expect(model.isMultiDay).toBe(true)
    expect(model.days).toHaveLength(2)
    expect(model.days[0].stops.map((stop) => stop.number)).toEqual(['1', '2'])
    expect(model.days[1].stops.map((stop) => stop.number)).toEqual(['1'])
    expect(model.days[0].logistics).toEqual([
      'Overnight: Midrange hotel (3 stars)',
      'Meals: Dinner (Buffet)',
    ])
    expect(model.days[1].logistics).toEqual([
      'Overnight accommodation included',
      'Meals: Breakfast',
    ])
    expect(model.days[0].stops[1].meta).toEqual(['1h', 'Pass by'])
    expect(model.days[1].stops[0].meta).toEqual(['3h', 'Admission paid separately'])
  })

  it('strips HTML and truncates a long fallback description', () => {
    const longDescription = 'word '.repeat(80)
    const model = buildItineraryPdfModel(baseTour({
      title: '<b>Cape Coast</b> & Kakum',
      shortDescription: null,
      description: longDescription,
    }))

    expect(model.title).toBe('Cape Coast & Kakum')
    expect(model.intro.endsWith('…')).toBe(true)
    expect(model.intro.length).toBeLessThanOrEqual(318)
  })

  it('omits rating and price fields when they are zero and limits highlights to six', () => {
    const model = buildItineraryPdfModel(baseTour({
      price: 0,
      rating: 0,
      reviewCount: 0,
      languages: [],
      highlights: ['1', '2', '3', '4', '5', '6', '7'],
    }))

    expect(model.meta).toEqual(['6 hours', 'Accra, Ghana', 'English', 'Easy'])
    expect(model.priceLabel).toBeNull()
    expect(model.highlights).toEqual(['1', '2', '3', '4', '5', '6'])
  })
})

describe('itineraryPdfFileName', () => {
  it('replaces invalid filename characters and uses the Expedition-Go prefix', () => {
    expect(itineraryPdfFileName('Cape Coast: Castle / Tour?')).toBe(
      'Expedition-Go Tours - Cape Coast Castle Tour - Itinerary.pdf',
    )
  })

  it('falls back to Tour for an empty title', () => {
    expect(itineraryPdfFileName('')).toBe('Expedition-Go Tours - Tour - Itinerary.pdf')
  })

  it('caps the title at 80 characters', () => {
    expect(itineraryPdfFileName('a'.repeat(100))).toBe(
      `Expedition-Go Tours - ${'a'.repeat(80)} - Itinerary.pdf`,
    )
  })
})
