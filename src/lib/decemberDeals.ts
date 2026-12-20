/**
 * Massive December Deals / Combo Deals rules.
 *
 * Mirrors the live campaign helpers: the server supplies the campaign config
 * and prices, while this module classifies a selection into a combo tier,
 * reads the combo URL, and calculates the client-side preview prices/extra
 * discount. The server remains authoritative for the final combo quote.
 */

export const HERO_TOUR_IDS = [
  'cmt8hjkii00bo646phdiznmrr',
  'cmt8ij61a00oc646p0sq1d8xq',
  'cmud56vnk00ftqggg0re7h3wn',
  'cmt8hizsj00bk646ppg06lw18',
] as const

export const HERO_TOUR_LABELS: Record<string, string> = {
  cmt8hjkii00bo646phdiznmrr: 'Cape Coast & Kakum',
  cmt8ij61a00oc646p0sq1d8xq: 'Accra City Tour',
  cmud56vnk00ftqggg0re7h3wn: 'Shai Hills Safari',
  cmt8hizsj00bk646ppg06lw18: 'Boti Falls & Aburi',
}

const HERO_TOUR_SET = new Set<string>(HERO_TOUR_IDS)

export const DEFAULT_HERO_STANDARD_PRICES: Record<string, number> = {
  cmt8hjkii00bo646phdiznmrr: 80,
  cmt8ij61a00oc646p0sq1d8xq: 30,
  cmud56vnk00ftqggg0re7h3wn: 75,
  cmt8hizsj00bk646ppg06lw18: 70,
}

const DEFAULT_HERO_PRICING: Record<string, HeroPricing> = {
  cmt8hjkii00bo646phdiznmrr: {
    standardAdultPrice: 80,
    comboAdultPrice: 70,
    originalAdultPrice: 90,
    comboDiscountPercentage: 22,
  },
  cmt8ij61a00oc646p0sq1d8xq: {
    standardAdultPrice: 30,
    comboAdultPrice: 25.2,
    originalAdultPrice: 35,
    comboDiscountPercentage: 28,
  },
  cmud56vnk00ftqggg0re7h3wn: {
    standardAdultPrice: 75,
    comboAdultPrice: 64.8,
    originalAdultPrice: 80,
    comboDiscountPercentage: 19,
  },
  cmt8hizsj00bk646ppg06lw18: {
    standardAdultPrice: 70,
    comboAdultPrice: 64.8,
    originalAdultPrice: 80,
    comboDiscountPercentage: 19,
  },
}

export const DECEMBER_DEALS_START = '2026-12-01T00:00:00.000Z'
export const DECEMBER_DEALS_END = '2027-01-10T23:59:59.999Z'

export interface HeroPricing {
  standardAdultPrice: number
  comboAdultPrice: number
  originalAdultPrice: number
  comboDiscountPercentage: number
}

export interface ComboTier {
  key: 'COMBO' | 'SPECIAL' | 'SUPER_SALE' | string
  name: string
  description: string
  heroCount: number
  extraCount: number
  discountPct: number
  discountOn: string
  nextTourDiscountPct?: number
}

export const DEFAULT_COMBO_TIERS: ComboTier[] = [
  {
    key: 'COMBO',
    name: 'Combo Deal',
    description: 'Pick any 2 hero tours and book them together at their December Sale prices.',
    heroCount: 2,
    extraCount: 0,
    discountPct: 0,
    discountOn: 'none',
  },
  {
    key: 'SPECIAL',
    name: 'TravioGhana Special',
    description:
      'Pick any 3 hero tours and book them at their December Sale prices. Optionally add any other tour operated by Expedition-Go Tours for 1.5% off that fourth tour.',
    heroCount: 3,
    extraCount: 1,
    discountPct: 1.5,
    discountOn: 'extra',
  },
  {
    key: 'SUPER_SALE',
    name: 'TravioGhana Super Sale',
    description:
      'Book all 4 hero tours at December Sale prices and unlock 3% off your next other tour operated by Expedition-Go Tours with the same email, valid until 10 January 2027.',
    heroCount: 4,
    extraCount: 0,
    discountPct: 0,
    discountOn: 'none',
    nextTourDiscountPct: 3,
  },
]

export interface DecemberDealsConfig {
  campaign: {
    slug: string
    title: string
    startDate: string
    endDate: string
    active: boolean
  }
  heroTourIds: string[]
  heroPricing: Record<string, HeroPricing>
  tiers: ComboTier[]
  pickupForWholeCombo: boolean
  checkoutEnabled: boolean
}

export const DEFAULT_DECEMBER_DEALS_CONFIG: DecemberDealsConfig = {
  campaign: {
    slug: 'december-deals',
    title: 'TravioGhana Massive December Deals',
    startDate: DECEMBER_DEALS_START,
    endDate: DECEMBER_DEALS_END,
    active: true,
  },
  heroTourIds: [...HERO_TOUR_IDS],
  heroPricing: DEFAULT_HERO_PRICING,
  tiers: DEFAULT_COMBO_TIERS,
  pickupForWholeCombo: true,
  checkoutEnabled: true,
}

export function isHeroTourId(id: unknown): id is string {
  return typeof id === 'string' && HERO_TOUR_SET.has(id)
}

export function getHeroStandardPrice(id: unknown): number | null {
  if (typeof id !== 'string') return null
  return Object.prototype.hasOwnProperty.call(DEFAULT_HERO_STANDARD_PRICES, id)
    ? DEFAULT_HERO_STANDARD_PRICES[id]
    : null
}

function positiveNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

function normalizeHeroPricing(
  raw: unknown,
  fallback: HeroPricing,
): HeroPricing {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const standardAdultPrice = positiveNumber(r.standardAdultPrice) ?? fallback.standardAdultPrice
  const comboAdultPrice = positiveNumber(r.comboAdultPrice) ?? fallback.comboAdultPrice
  const originalRaw = positiveNumber(r.originalAdultPrice) ?? fallback.originalAdultPrice
  const originalAdultPrice = originalRaw >= comboAdultPrice ? originalRaw : fallback.originalAdultPrice
  const discountRaw = r.comboDiscountPercentage == null ? NaN : Number(r.comboDiscountPercentage)
  const computed = originalAdultPrice > comboAdultPrice
    ? Math.round(((originalAdultPrice - comboAdultPrice) / originalAdultPrice) * 100)
    : 0
  return {
    standardAdultPrice,
    comboAdultPrice,
    originalAdultPrice,
    comboDiscountPercentage:
      Number.isFinite(discountRaw) && discountRaw >= 0 && discountRaw <= 100 ? discountRaw : computed,
  }
}

function normalizeHeroPricingMap(raw: unknown): Record<string, HeroPricing> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Record<string, HeroPricing> = {}
  for (const id of HERO_TOUR_IDS) {
    out[id] = normalizeHeroPricing(source[id], DEFAULT_HERO_PRICING[id])
  }
  return out
}

export function getHeroPricing(
  id: string,
  pricing?: Record<string, HeroPricing> | null,
): HeroPricing | null {
  if (!isHeroTourId(id)) return null
  const raw = pricing && typeof pricing === 'object' ? pricing[id] : undefined
  return normalizeHeroPricing(raw, DEFAULT_HERO_PRICING[id])
}

export function heroPulseDelay(id: unknown): string | null {
  const index = HERO_TOUR_IDS.findIndex((heroId) => heroId === id)
  return index >= 0 ? `${index * 0.45}s` : null
}

export function isWithinWindow(
  now = Date.now(),
  start = DECEMBER_DEALS_START,
  end = DECEMBER_DEALS_END,
): boolean {
  return now >= new Date(start).getTime() && now <= new Date(end).getTime()
}

export function isCampaignActive(config: DecemberDealsConfig, now = Date.now()): boolean {
  return isWithinWindow(now, config.campaign.startDate, config.campaign.endDate)
}

export function isDefaultSaleActive(now = Date.now()): boolean {
  return isWithinWindow(now)
}

export function normalizeDecemberDealsConfig(raw: unknown): DecemberDealsConfig {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {}
  const source = value.campaign && typeof value.campaign === 'object' ? value.campaign : {}
  const campaignStart = source.startDate || DECEMBER_DEALS_START
  const campaignEnd = source.endDate || DECEMBER_DEALS_END
  const heroTourIds = Array.isArray(value.heroTourIds) && value.heroTourIds.length > 0
    ? value.heroTourIds.map(String)
    : [...HERO_TOUR_IDS]
  const tiers = Array.isArray(value.tiers) && value.tiers.length > 0
    ? value.tiers.map((tier: ComboTier) => ({ ...tier }))
    : DEFAULT_COMBO_TIERS
  return {
    campaign: {
      slug: source.slug || DEFAULT_DECEMBER_DEALS_CONFIG.campaign.slug,
      title: source.title || DEFAULT_DECEMBER_DEALS_CONFIG.campaign.title,
      startDate: campaignStart,
      endDate: campaignEnd,
      active: source.active ?? isWithinWindow(Date.now(), campaignStart, campaignEnd),
    },
    heroTourIds,
    heroPricing: normalizeHeroPricingMap(value.heroPricing),
    tiers,
    pickupForWholeCombo: value.pickupForWholeCombo !== false,
    checkoutEnabled: value.checkoutEnabled !== false,
  }
}

export type ComboClassification =
  | { ok: true; tier: ComboTier; extraTourId?: string }
  | { ok: false; reason: string }

export function classifyComboSelection(
  tourIds: string[],
  config: DecemberDealsConfig = DEFAULT_DECEMBER_DEALS_CONFIG,
): ComboClassification {
  const ids = tourIds.filter(Boolean)
  if (ids.length < 2) {
    return { ok: false, reason: 'Choose at least two hero tours to build a combo.' }
  }
  if (ids.length > 4) {
    return { ok: false, reason: 'A combo can include at most four tours.' }
  }
  if (new Set(ids).size !== ids.length) {
    return { ok: false, reason: 'Each tour can only be selected once in a combo.' }
  }
  const heroSet = new Set(config.heroTourIds)
  const hero = ids.filter((id) => heroSet.has(id))
  const extra = ids.filter((id) => !heroSet.has(id))
  const tierFor = (key: string) =>
    config.tiers.find((tier) => tier.key === key) ||
    DEFAULT_COMBO_TIERS.find((tier) => tier.key === key) as ComboTier

  if (hero.length === 4 && extra.length === 0) {
    return { ok: true, tier: tierFor('SUPER_SALE') }
  }
  if (hero.length === 3 && extra.length <= 1) {
    return {
      ok: true,
      tier: tierFor('SPECIAL'),
      ...(extra.length === 1 ? { extraTourId: extra[0] } : {}),
    }
  }
  if (hero.length === 2 && extra.length === 0) {
    return { ok: true, tier: tierFor('COMBO') }
  }
  return { ok: false, reason: 'This selection is not one of the December combo deals.' }
}

export const SAME_DATE_COMBO_ERROR =
  "Each tour in the combo must be on a different date. You can't choose the same date for all packages."

/** Return the first duplicated travel date (YYYY-MM-DD) across the combo, if any. */
export function findSameDateConflict(
  tourIds: string[],
  datesByTour: Record<string, string | undefined>,
): string | null {
  const seen = new Set<string>()
  for (const id of tourIds) {
    const date = datesByTour[id]?.slice(0, 10)
    if (!date) continue
    if (seen.has(date)) return date
    seen.add(date)
  }
  return null
}

export function orderedComboTourIds(
  tourIds: Array<string | null | undefined>,
  config: DecemberDealsConfig = DEFAULT_DECEMBER_DEALS_CONFIG,
): string[] {
  const selected = new Set(tourIds.filter(Boolean) as string[])
  const heroSet = new Set(config.heroTourIds)
  const heroes = config.heroTourIds.filter((id) => selected.has(id))
  const extras = Array.from(selected).filter((id) => !heroSet.has(id))
  return [...heroes, ...extras]
}

export function comboIdsParam(
  tourIds: Array<string | null | undefined>,
  config: DecemberDealsConfig = DEFAULT_DECEMBER_DEALS_CONFIG,
): string {
  return orderedComboTourIds(tourIds, config).map(encodeURIComponent).join(',')
}

export function buildComboShareUrl(
  tourIds: Array<string | null | undefined>,
  config: DecemberDealsConfig = DEFAULT_DECEMBER_DEALS_CONFIG,
  baseUrl = 'https://www.expeditiongotours.com',
): string {
  const base = (baseUrl || 'https://www.expeditiongotours.com').replace(/\/+$/, '')
  const url = new URL('/december-deals', base)
  url.searchParams.set('combo', comboIdsParam(tourIds, config))
  return url.toString()
}

function decodeParam(value: string): string {
  let current = value
  for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(current); i += 1) {
    try {
      const decoded = decodeURIComponent(current)
      if (decoded === current) break
      current = decoded
    } catch {
      break
    }
  }
  return current
}

export interface ParsedComboParam {
  heroTourIds: string[]
  extraTourId: string | null
  tourIds: string[]
  classification: ComboClassification & { ok: true }
}

export function parseComboParam(
  rawParam: string | null | undefined,
  config: DecemberDealsConfig = DEFAULT_DECEMBER_DEALS_CONFIG,
): ParsedComboParam | null {
  if (!rawParam) return null
  const ids = decodeParam(rawParam).split(',').map((id) => id.trim()).filter(Boolean)
  if (ids.length === 0 || new Set(ids).size !== ids.length) return null
  const classification = classifyComboSelection(ids, config)
  if (!classification.ok) return null
  const heroSet = new Set(config.heroTourIds)
  const heroTourIds = config.heroTourIds.filter((id) => ids.includes(id) && heroSet.has(id))
  const extraTourId = classification.extraTourId ?? null
  return {
    heroTourIds,
    extraTourId,
    tourIds: extraTourId ? [...heroTourIds, extraTourId] : heroTourIds,
    classification: classification as ComboClassification & { ok: true },
  }
}

export interface ComboDiscountAllocation {
  discount: number
  shares: Record<string, number>
}

function roundMoney(value: number): number {
  return Math.round((Number(value) + 2 ** -52) * 100) / 100
}

function moneyCents(value: number): number {
  return Math.round(Number(value || 0) * 100)
}

/** Allocate the Special extra-tour discount to that one tour, in integer cents. */
export function allocateComboDiscount(
  classification: ComboClassification,
  items: { tourId: string; afterOfferTotal: number }[],
): ComboDiscountAllocation {
  const shares: Record<string, number> = Object.fromEntries(items.map((item) => [item.tourId, 0]))
  if (!classification.ok || !classification.tier) return { discount: 0, shares }
  const tier = classification.tier
  if (tier.key === 'COMBO' || tier.key === 'SUPER_SALE' || tier.discountPct <= 0) {
    return { discount: 0, shares }
  }
  if (tier.key === 'SPECIAL') {
    const extra = items.find((item) => item.tourId === classification.extraTourId)
    if (!extra) return { discount: 0, shares }
    const cents = Math.round((moneyCents(extra.afterOfferTotal) * tier.discountPct) / 100)
    shares[extra.tourId] = cents / 100
    return { discount: cents / 100, shares }
  }
  return { discount: 0, shares }
}

export interface PricingOfferLike {
  discountType?: string | null
  fixedDiscountValue?: number | null
  discountPercentage?: number | null
  startDate?: string | null
  endDate?: string | null
}

export function isSpecialOfferActive(offer: PricingOfferLike | null | undefined, now = Date.now()): boolean {
  if (!offer || typeof offer !== 'object') return false
  if (offer.startDate && now < new Date(offer.startDate).getTime()) return false
  if (offer.endDate) {
    const end = new Date(offer.endDate).getTime()
    if (!Number.isFinite(end) || end <= now) return false
  }
  return true
}

export function computeBestSpecialOfferDiscount(
  offers: PricingOfferLike[] | null | undefined,
  fullPrice: number,
  now = Date.now(),
): number {
  if (!Array.isArray(offers) || fullPrice <= 0) return 0
  let best = 0
  for (const offer of offers) {
    if (!isSpecialOfferActive(offer, now)) continue
    let amount = 0
    if (offer.discountType === 'FIXED_AMOUNT' && offer.fixedDiscountValue != null) {
      amount = Math.min(offer.fixedDiscountValue, fullPrice)
    } else if (offer.discountPercentage != null) {
      amount = (fullPrice * offer.discountPercentage) / 100
    }
    if (amount > best) best = amount
  }
  return roundMoney(Math.min(best, fullPrice))
}

function priceFromTour(tour: { priceValue?: number | null; price?: string | number | null }): number {
  if (
    typeof tour.priceValue === 'number' &&
    Number.isFinite(tour.priceValue) &&
    tour.priceValue > 0
  ) {
    return tour.priceValue
  }
  const parsed = Number(String(tour.price || '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

export interface HeroPriceBreakdown {
  original: number
  saleDiscount: number
  afterOffer: number
  hasOffer: boolean
}

/** Hero tour price when in a combo, or ordinary price + active offer otherwise. */
export function computeHeroPriceBreakdown(
  tour: { priceValue?: number | null; price?: string | number | null; specialOffers?: PricingOfferLike[] },
  comboPricing?: HeroPricing | null,
): HeroPriceBreakdown {
  if (comboPricing) {
    const combo = Math.max(0, roundMoney(comboPricing.comboAdultPrice))
    const original = comboPricing.originalAdultPrice > 0
      ? roundMoney(comboPricing.originalAdultPrice)
      : combo
    const saleDiscount = original > combo ? roundMoney(original - combo) : 0
    return {
      original,
      saleDiscount,
      afterOffer: combo,
      hasOffer: saleDiscount > 0 && combo < original,
    }
  }
  const original = priceFromTour(tour)
  const saleDiscount = computeBestSpecialOfferDiscount(tour.specialOffers, original)
  return {
    original,
    saleDiscount,
    afterOffer: Math.max(0, roundMoney(original - saleDiscount)),
    hasOffer: saleDiscount > 0,
  }
}

export interface SuperSaleBreakdown extends HeroPriceBreakdown {
  rewardPercent: number
  rewardDiscount: number
  afterReward: number
}

export function computeSuperSalePricing(
  tour: { priceValue?: number | null; price?: string | number | null; specialOffers?: PricingOfferLike[] },
  rewardPercent = 3,
): SuperSaleBreakdown {
  const base = computeHeroPriceBreakdown(tour)
  const pct = Number(rewardPercent)
  const rewardPercentValue = Number.isFinite(pct) ? Math.max(0, pct) : 0
  const cents = Math.round(base.afterOffer * 100)
  const discountCents = Math.min(cents, Math.round((cents * rewardPercentValue) / 100))
  return {
    ...base,
    rewardPercent: rewardPercentValue,
    rewardDiscount: discountCents / 100,
    afterReward: Math.max(0, (cents - discountCents) / 100),
  }
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function formatUsd(value: number): string {
  return USD.format(Number.isFinite(value) ? value : 0)
}

export function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
