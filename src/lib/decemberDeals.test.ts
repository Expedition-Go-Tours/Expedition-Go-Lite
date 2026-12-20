import { describe, expect, it } from 'vitest'
import {
  allocateComboDiscount,
  buildComboShareUrl,
  classifyComboSelection,
  comboIdsParam,
  computeBestSpecialOfferDiscount,
  computeHeroPriceBreakdown,
  computeSuperSalePricing,
  DECEMBER_DEALS_END,
  DECEMBER_DEALS_START,
  DEFAULT_DECEMBER_DEALS_CONFIG,
  findSameDateConflict,
  formatUsd,
  getHeroPricing,
  getHeroStandardPrice,
  HERO_TOUR_IDS,
  isCampaignActive,
  isDefaultSaleActive,
  isHeroTourId,
  isSpecialOfferActive,
  normalizeDecemberDealsConfig,
  orderedComboTourIds,
  parseComboParam,
  SAME_DATE_COMBO_ERROR,
  toDateInput,
} from './decemberDeals'

const [CAPE_COAST, ACCRA, SHAI, BOTI] = HERO_TOUR_IDS
const EXTRA = 'tour-extra-operator'

describe('December Deals campaign helpers', () => {
  it('identifies the four hero tours and their standard prices', () => {
    expect(isHeroTourId(CAPE_COAST)).toBe(true)
    expect(isHeroTourId(EXTRA)).toBe(false)
    expect(getHeroStandardPrice(CAPE_COAST)).toBe(80)
    expect(getHeroStandardPrice(ACCRA)).toBe(30)
    expect(getHeroStandardPrice(EXTRA)).toBeNull()
  })

  it('normalizes a missing or partial config onto the defaults', () => {
    const fallback = normalizeDecemberDealsConfig(null)
    expect(fallback.campaign.slug).toBe('december-deals')
    expect(fallback.heroTourIds).toEqual([...HERO_TOUR_IDS])
    expect(fallback.heroPricing[CAPE_COAST]).toMatchObject({
      standardAdultPrice: 80,
      comboAdultPrice: 70,
      originalAdultPrice: 90,
    })
    expect(fallback.tiers.map((tier) => tier.key)).toEqual(['COMBO', 'SPECIAL', 'SUPER_SALE'])
    expect(fallback.pickupForWholeCombo).toBe(true)
    expect(fallback.checkoutEnabled).toBe(true)

    const custom = normalizeDecemberDealsConfig({
      campaign: { title: 'Custom', active: false },
      heroPricing: { [CAPE_COAST]: { comboAdultPrice: 50, standardAdultPrice: 60, originalAdultPrice: 70 } },
      pickupForWholeCombo: false,
      checkoutEnabled: false,
    })
    expect(custom.campaign.title).toBe('Custom')
    expect(custom.campaign.active).toBe(false)
    expect(custom.heroPricing[CAPE_COAST]?.comboAdultPrice).toBe(50)
    expect(custom.heroPricing[CAPE_COAST].comboDiscountPercentage).toBe(29)
    expect(custom.pickupForWholeCombo).toBe(false)
    expect(custom.checkoutEnabled).toBe(false)
  })

  it('checks the campaign window inclusively', () => {
    const start = new Date(DECEMBER_DEALS_START).getTime()
    const end = new Date(DECEMBER_DEALS_END).getTime()
    expect(isCampaignActive(DEFAULT_DECEMBER_DEALS_CONFIG, start)).toBe(true)
    expect(isCampaignActive(DEFAULT_DECEMBER_DEALS_CONFIG, end)).toBe(true)
    expect(isCampaignActive(DEFAULT_DECEMBER_DEALS_CONFIG, start - 1)).toBe(false)
    expect(isCampaignActive(DEFAULT_DECEMBER_DEALS_CONFIG, end + 1)).toBe(false)
    expect(isDefaultSaleActive(start)).toBe(true)
    expect(isDefaultSaleActive(end + 1)).toBe(false)
  })
})

describe('combo tier classification', () => {
  it('classifies 2 hero tours as the Combo Deal', () => {
    const result = classifyComboSelection([CAPE_COAST, ACCRA])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.tier.key).toBe('COMBO')
      expect(result.extraTourId).toBeUndefined()
    }
  })

  it('classifies 3 hero tours as Special, with an optional eligible fourth tour', () => {
    const three = classifyComboSelection([CAPE_COAST, ACCRA, SHAI])
    expect(three.ok && three.tier.key).toBe('SPECIAL')
    if (three.ok) expect(three.extraTourId).toBeUndefined()

    const withExtra = classifyComboSelection([CAPE_COAST, ACCRA, SHAI, EXTRA])
    expect(withExtra.ok).toBe(true)
    if (withExtra.ok) {
      expect(withExtra.tier.key).toBe('SPECIAL')
      expect(withExtra.extraTourId).toBe(EXTRA)
    }
  })

  it('classifies all 4 hero tours as Super Sale with the 3% next-tour reward', () => {
    const result = classifyComboSelection([CAPE_COAST, ACCRA, SHAI, BOTI])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.tier.key).toBe('SUPER_SALE')
      expect(result.tier.nextTourDiscountPct).toBe(3)
    }
  })

  it('rejects invalid selections', () => {
    expect(classifyComboSelection([CAPE_COAST]).ok).toBe(false)
    expect(classifyComboSelection([CAPE_COAST, EXTRA]).ok).toBe(false)
    expect(classifyComboSelection([CAPE_COAST, ACCRA, EXTRA]).ok).toBe(false)
    expect(classifyComboSelection([CAPE_COAST, ACCRA, SHAI, EXTRA, 'another']).ok).toBe(false)
    expect(classifyComboSelection([CAPE_COAST, CAPE_COAST]).ok).toBe(false)
    expect(classifyComboSelection([CAPE_COAST, ACCRA, SHAI, BOTI, EXTRA]).ok).toBe(false)
  })

  it('detects duplicate travel dates across the combo', () => {
    expect(
      findSameDateConflict([CAPE_COAST, ACCRA], {
        [CAPE_COAST]: '2026-12-10',
        [ACCRA]: '2026-12-10',
      }),
    ).toBe('2026-12-10')
    expect(
      findSameDateConflict([CAPE_COAST, ACCRA], {
        [CAPE_COAST]: '2026-12-10',
        [ACCRA]: '2026-12-11',
      }),
    ).toBeNull()
    expect(findSameDateConflict([CAPE_COAST, ACCRA], { [CAPE_COAST]: '2026-12-10' })).toBeNull()
    expect(SAME_DATE_COMBO_ERROR).toMatch(/different date/i)
  })
})

describe('combo links and ordering', () => {
  it('orders selected tours with heroes first, then extras', () => {
    expect(orderedComboTourIds([EXTRA, SHAI, CAPE_COAST, ACCRA])).toEqual([
      CAPE_COAST,
      ACCRA,
      SHAI,
      EXTRA,
    ])
    expect(comboIdsParam([EXTRA, ACCRA, CAPE_COAST])).toBe(`${CAPE_COAST},${ACCRA},${EXTRA}`)
  })

  it('builds a local share URL and parses it back', () => {
    const url = buildComboShareUrl([ACCRA, CAPE_COAST], DEFAULT_DECEMBER_DEALS_CONFIG, 'https://www.expeditiongotours.com/')
    expect(url).toBe(
      `https://www.expeditiongotours.com/december-deals?combo=${CAPE_COAST}%2C${ACCRA}`,
    )
    const param = new URL(url).searchParams.get('combo')
    const parsed = parseComboParam(param)
    expect(parsed?.heroTourIds).toEqual([CAPE_COAST, ACCRA])
    expect(parsed?.classification.tier.key).toBe('COMBO')
  })

  it('accepts plain, single-encoded and double-encoded combo params', () => {
    const plain = `${CAPE_COAST},${ACCRA}`
    expect(parseComboParam(plain)?.tourIds).toEqual([CAPE_COAST, ACCRA])
    expect(parseComboParam(encodeURIComponent(plain))?.tourIds).toEqual([CAPE_COAST, ACCRA])
    expect(parseComboParam(encodeURIComponent(encodeURIComponent(plain)))?.tourIds).toEqual([
      CAPE_COAST,
      ACCRA,
    ])
  })

  it('parses a Special combo with its fourth tour', () => {
    const parsed = parseComboParam(`${CAPE_COAST},${ACCRA},${SHAI},${EXTRA}`)
    expect(parsed?.heroTourIds).toEqual([CAPE_COAST, ACCRA, SHAI])
    expect(parsed?.extraTourId).toBe(EXTRA)
    expect(parsed?.classification.tier.key).toBe('SPECIAL')
  })

  it('rejects missing, duplicate, unknown and invalid combos', () => {
    expect(parseComboParam(null)).toBeNull()
    expect(parseComboParam('')).toBeNull()
    expect(parseComboParam(`${CAPE_COAST},${CAPE_COAST}`)).toBeNull()
    expect(parseComboParam(`${CAPE_COAST},${ACCRA},${EXTRA}`)).toBeNull()
    expect(parseComboParam(`${CAPE_COAST},${ACCRA},${SHAI},${BOTI},${EXTRA}`)).toBeNull()
  })
})

describe('combo pricing helpers', () => {
  it('allocates the Special 1.5% discount to the fourth tour only', () => {
    const classification = classifyComboSelection([CAPE_COAST, ACCRA, SHAI, EXTRA])
    const allocation = allocateComboDiscount(classification, [
      { tourId: CAPE_COAST, afterOfferTotal: 70 },
      { tourId: ACCRA, afterOfferTotal: 25.2 },
      { tourId: SHAI, afterOfferTotal: 64.8 },
      { tourId: EXTRA, afterOfferTotal: 100 },
    ])
    expect(allocation.discount).toBe(1.5)
    expect(allocation.shares[EXTRA]).toBe(1.5)
    expect(allocation.shares[CAPE_COAST]).toBe(0)
  })

  it('rounds the Special discount to cents and applies none for Combo/Super Sale', () => {
    const special = classifyComboSelection([CAPE_COAST, ACCRA, SHAI, EXTRA])
    const rounded = allocateComboDiscount(special, [
      { tourId: CAPE_COAST, afterOfferTotal: 70 },
      { tourId: ACCRA, afterOfferTotal: 25.2 },
      { tourId: SHAI, afterOfferTotal: 64.8 },
      { tourId: EXTRA, afterOfferTotal: 64.8 },
    ])
    expect(rounded.discount).toBe(0.97)

    const superSale = classifyComboSelection([CAPE_COAST, ACCRA, SHAI, BOTI])
    expect(
      allocateComboDiscount(superSale, [
        { tourId: CAPE_COAST, afterOfferTotal: 70 },
        { tourId: ACCRA, afterOfferTotal: 25.2 },
      ]).discount,
    ).toBe(0)

    const combo = classifyComboSelection([CAPE_COAST, ACCRA])
    expect(
      allocateComboDiscount(combo, [
        { tourId: CAPE_COAST, afterOfferTotal: 70 },
        { tourId: ACCRA, afterOfferTotal: 25.2 },
      ]).discount,
    ).toBe(0)
  })

  it('uses the combo December Sale price only when combo pricing is passed', () => {
    const comboPricing = getHeroPricing(CAPE_COAST, DEFAULT_DECEMBER_DEALS_CONFIG.heroPricing)
    expect(computeHeroPriceBreakdown({ priceValue: 90 }, comboPricing)).toEqual({
      original: 90,
      saleDiscount: 20,
      afterOffer: 70,
      hasOffer: true,
    })
    expect(computeHeroPriceBreakdown({ priceValue: 80 }, null)).toEqual({
      original: 80,
      saleDiscount: 0,
      afterOffer: 80,
      hasOffer: false,
    })
  })

  it('applies active special offers to ordinary tour prices', () => {
    const now = new Date('2026-12-15T12:00:00.000Z').getTime()
    const offers = [
      {
        discountType: 'PERCENTAGE',
        discountPercentage: 10,
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2027-01-01T00:00:00.000Z',
      },
      {
        discountType: 'FIXED_AMOUNT',
        fixedDiscountValue: 15,
        startDate: null,
        endDate: null,
      },
      {
        discountType: 'PERCENTAGE',
        discountPercentage: 50,
        startDate: '2025-01-01T00:00:00.000Z',
        endDate: '2025-12-31T00:00:00.000Z',
      },
    ]
    expect(isSpecialOfferActive(offers[0], now)).toBe(true)
    expect(isSpecialOfferActive(offers[2], now)).toBe(false)
    expect(computeBestSpecialOfferDiscount(offers, 100, now)).toBe(15)
    expect(computeHeroPriceBreakdown({ priceValue: 100, specialOffers: offers })).toMatchObject({
      original: 100,
      saleDiscount: 15,
      afterOffer: 85,
      hasOffer: true,
    })
  })

  it('stacks the 3% Super Sale reward after existing offers', () => {
    const result = computeSuperSalePricing(
      {
        priceValue: 100,
        specialOffers: [{ discountType: 'PERCENTAGE', discountPercentage: 10 }],
      },
      3,
    )
    expect(result.afterOffer).toBe(90)
    expect(result.rewardPercent).toBe(3)
    expect(result.rewardDiscount).toBe(2.7)
    expect(result.afterReward).toBe(87.3)
  })

  it('formats USD and local date keys', () => {
    expect(formatUsd(25.2)).toBe('$25.20')
    expect(formatUsd(64.8)).toBe('$64.80')
    expect(toDateInput(new Date(2026, 11, 5))).toBe('2026-12-05')
  })
})
