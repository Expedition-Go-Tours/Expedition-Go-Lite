/**
 * Client-side itinerary PDF generator, ported from the Travio Ghana tour
 * detail page and rebranded for the Expedition-Go storefront.
 *
 * jsPDF and the font/wordmark assets are only fetched when the reader clicks
 * "Download itinerary"; nothing here touches the initial page bundle.
 */

import type { jsPDF as JsPdf } from 'jspdf'
import {
  ACCOMMODATION_TYPE_LABELS,
  formatItineraryDuration,
  type DayLogisticsMap,
  type ItineraryDay,
} from '../../lib/tourTypes'
import type { PickupAreaShape, PickupLocationShape } from '../../lib/pickupZone'
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../../lib/support'
import { STOREFRONT_SITE, storefrontTourUrl } from '../../lib/tourPath'
import dmSansRegularUrl from '../../assets/fonts/pdf/DMSans-Regular.ttf?url'
import dmSansBoldUrl from '../../assets/fonts/pdf/DMSans-Bold.ttf?url'
import manropeBoldUrl from '../../assets/fonts/pdf/Manrope-Bold.ttf?url'
import wordmarkUrl from '../../assets/expo-wordmark.png?url'

const BRAND_NAME = 'Expedition-Go Tours'
const BRAND_DOMAIN = STOREFRONT_SITE.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
const BRAND_SHORT_DOMAIN = BRAND_DOMAIN.replace(/^www\./i, '')

export interface ItineraryPdfTour {
  id: string
  slug?: string | null
  title: string
  description?: string | null
  shortDescription?: string | null
  duration?: string | null
  location?: string | null
  languages?: string[] | null
  difficulty?: string | null
  rating?: number | null
  reviewCount?: number | null
  price?: number | null
  itinerary?: ItineraryDay[] | null
  highlights?: string[] | null
  included?: string[] | null
  excluded?: string[] | null
  pickupIncluded?: boolean
  meetingMode?: 'meeting_point' | 'pickup' | 'none'
  pickupType?: 'area' | 'address'
  pickupAreas?: PickupAreaShape[] | null
  pickupLocations?: PickupLocationShape[] | null
  pickupDescription?: string | null
  meetingPoint?: string | null
  meetingPointAddress?: string | null
  meetingPointDescription?: string | null
  arrivalTimeType?: 'none' | '5min' | '10min' | '15min' | '30min' | 'notified' | 'custom'
  arrivalTimeCustom?: string | null
  dropoffOption?: 'same_location' | 'different_location' | 'none' | 'service'
  dropoffLocation?: string | null
  dropoffLocationAddress?: string | null
  dropoffDescription?: string | null
  supplierName?: string | null
  cancellationPolicy?: string | null
  accommodationIncluded?: boolean
  dayLogistics?: DayLogisticsMap
}

export interface ItineraryPdfOptions {
  rating?: number
  reviewCount?: number
}

export interface ItineraryPdfNode {
  title: string
  lines: string[]
  note: string
}

export interface ItineraryPdfStop {
  number: string
  title: string
  location: string
  description: string
  meta: string[]
}

export interface ItineraryPdfDay {
  day: number
  stops: ItineraryPdfStop[]
  logistics: string[]
}

export interface ItineraryPdfSummaryItem {
  label: string
  value: string
}

export interface ItineraryPdfModel {
  title: string
  intro: string
  meta: string[]
  summary: ItineraryPdfSummaryItem[]
  highlights: string[]
  start: ItineraryPdfNode | null
  days: ItineraryPdfDay[]
  end: ItineraryPdfNode | null
  included: string[]
  excluded: string[]
  priceLabel: string | null
  bookingUrl: string
  isMultiDay: boolean
}

// ---------------------------------------------------------------------------
// Model builder
// ---------------------------------------------------------------------------

function cleanText(value?: string | null): string {
  return (value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function cleanList(values?: ReadonlyArray<string | null | undefined> | null): string[] {
  return (values || []).map((value) => cleanText(value)).filter(Boolean)
}

function normalizeDifficulty(value?: string | null): string {
  const trimmed = (value || '').trim()
  if (!trimmed) return ''
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase()
}

function arrivalLabel(tour: ItineraryPdfTour): string {
  if (tour.arrivalTimeType === 'custom') {
    return tour.arrivalTimeCustom ? `Arrive by ${tour.arrivalTimeCustom}` : ''
  }
  switch (tour.arrivalTimeType) {
    case '5min':
      return 'Arrive 5 minutes before the start'
    case '10min':
      return 'Arrive 10 minutes before the start'
    case '15min':
      return 'Arrive 15 minutes before the start'
    case '30min':
      return 'Arrive 30 minutes before the start'
    case 'notified':
      return 'Arrival time will be confirmed'
    default:
      return ''
  }
}

function buildStartNode(tour: ItineraryPdfTour): ItineraryPdfNode | null {
  if (tour.meetingMode === 'pickup') {
    const source: Array<{ name?: string; address?: string }> = tour.pickupType === 'area'
      ? (tour.pickupAreas ?? [])
      : (tour.pickupLocations ?? [])
    const names = source.map((item) => cleanText(item.name || item.address)).filter(Boolean)
    const lines = names.slice(0, 4)
    if (names.length > 4) {
      const remaining = names.length - 4
      lines.push(`+ ${remaining} more pickup area${remaining === 1 ? '' : 's'}`)
    }
    return {
      title: 'Pickup',
      lines: lines.length > 0 ? lines : ['Pickup details are confirmed after booking.'],
      note: cleanText(tour.pickupDescription),
    }
  }

  if (tour.meetingMode === 'meeting_point') {
    const point = cleanText(tour.meetingPoint)
    const address = cleanText(tour.meetingPointAddress)
    const lines = [
      point,
      address && address !== point && !point.includes(address) ? address : '',
    ].filter(Boolean)
    return {
      title: 'Meeting point',
      lines: lines.length > 0 ? lines : ['Meeting point details are confirmed after booking.'],
      note: arrivalLabel(tour) || cleanText(tour.meetingPointDescription),
    }
  }

  if (tour.pickupIncluded) {
    return {
      title: 'Pickup',
      lines: ['Pickup is included. The exact time and place are confirmed after booking.'],
      note: '',
    }
  }

  return null
}

function buildEndNode(tour: ItineraryPdfTour): ItineraryPdfNode | null {
  if (tour.dropoffOption === 'same_location') {
    return {
      title: 'End point',
      lines: [
        tour.meetingMode === 'pickup'
          ? 'Returns to the pickup point'
          : 'Returns to the meeting point',
      ],
      note: '',
    }
  }

  if (tour.dropoffOption === 'different_location') {
    const location = cleanText(tour.dropoffLocation)
    const address = cleanText(tour.dropoffLocationAddress)
    const lines = [
      location,
      address && address !== location && !location.includes(address) ? address : '',
    ].filter(Boolean)
    if (lines.length === 0) return null
    return {
      title: 'Drop-off',
      lines,
      note: cleanText(tour.dropoffDescription),
    }
  }

  return null
}

function buildStopMeta(stop: ItineraryDay): string[] {
  const meta: string[] = []
  const duration = formatItineraryDuration(stop.duration, stop.durationUnit)
  if (duration) meta.push(duration)

  if (stop.activityName) {
    meta.push(cleanText(stop.activityName))
  } else if (stop.admissionIncluded === 'no') {
    meta.push('Admission paid separately')
  } else if (stop.admissionIncluded === 'passby') {
    meta.push('Pass by')
  } else if (!stop.additionalFee) {
    meta.push('Admission included')
  }

  if (stop.accommodation) meta.push(`Accommodation: ${cleanText(stop.accommodation)}`)

  if (Array.isArray(stop.meals) && stop.meals.length > 0) {
    const meals = stop.meals.map((meal) => cleanText(meal)).filter(Boolean)
    if (meals.length > 0) meta.push(`Meals: ${meals.join(', ')}`)
  }

  return meta.filter(Boolean)
}

function buildDayLogistics(tour: ItineraryPdfTour, day: number, isMultiDay: boolean): string[] {
  const entry = tour.dayLogistics?.[String(day)]
  const lines: string[] = []

  if (isMultiDay && tour.accommodationIncluded) {
    const label = entry?.accommodation
      ? ACCOMMODATION_TYPE_LABELS[entry.accommodation] ?? ''
      : ''
    lines.push(label ? `Overnight: ${label}` : 'Overnight accommodation included')
  }

  const meals = (Array.isArray(entry?.meals) ? entry.meals : [])
    .map((meal) => [meal?.type, meal?.format ? `(${meal.format})` : ''].filter(Boolean).join(' ').trim())
    .filter(Boolean)
  if (meals.length > 0) lines.push(`Meals: ${meals.join(', ')}`)

  return lines
}

function buildIntro(tour: ItineraryPdfTour): string {
  const short = cleanText(tour.shortDescription)
  if (short) return short
  const description = cleanText(tour.description)
  if (description.length <= 320) return description
  return `${description.slice(0, 317).trimEnd()}…`
}

function buildSummary(tour: ItineraryPdfTour): ItineraryPdfSummaryItem[] {
  const pickupAreas = (tour.pickupAreas ?? [])
    .map((area) => cleanText(area.name || area.address))
    .filter(Boolean)
  const pickupOrMeeting = tour.meetingMode === 'pickup'
    ? (pickupAreas.length > 0 ? pickupAreas.slice(0, 2).join(', ') : 'Hotel pickup included')
    : tour.meetingMode === 'meeting_point'
      ? (cleanText(tour.meetingPoint) || 'Meeting point')
      : ''
  const languages = cleanList(tour.languages).join(', ') || 'English'
  const items: ItineraryPdfSummaryItem[] = []

  if (pickupOrMeeting) {
    items.push({
      label: tour.meetingMode === 'pickup' ? 'Pickup' : 'Meeting point',
      value: pickupOrMeeting,
    })
  }

  const supplier = cleanText(tour.supplierName)
  if (supplier) items.push({ label: 'Supplier', value: supplier })

  const cancellation = cleanText(tour.cancellationPolicy)
  if (cancellation) items.push({ label: 'Cancellation', value: cancellation })

  items.push({ label: 'Languages', value: languages })
  return items
}

export function buildItineraryPdfModel(
  tour: ItineraryPdfTour,
  options: ItineraryPdfOptions = {},
): ItineraryPdfModel {
  const rating = options.rating ?? tour.rating ?? 0
  const reviewCount = options.reviewCount ?? tour.reviewCount ?? 0
  const stops = (tour.itinerary ?? []).filter(
    (stop) => Boolean(stop?.title || stop?.locationName || stop?.description),
  )
  const dayNumbers = Array.from(new Set(stops.map((stop) => stop.day || 1))).sort((a, b) => a - b)
  const isMultiDay = dayNumbers.some((day) => day > 1)

  const days: ItineraryPdfDay[] = dayNumbers.map((day) => {
    let stopNumber = 0
    return {
      day,
      stops: stops
        .filter((stop) => (stop.day || 1) === day)
        .map((stop) => ({
          number: String(++stopNumber),
          title: cleanText(stop.locationName || stop.title) || 'Stop',
          location: [cleanText(stop.locationCity), cleanText(stop.locationCountry)]
            .filter(Boolean)
            .join(', '),
          description: cleanText(stop.description),
          meta: buildStopMeta(stop),
        })),
      logistics: buildDayLogistics(tour, day, isMultiDay),
    }
  })

  const price = tour.price ?? 0
  const meta = [
    cleanText(tour.duration),
    cleanText(tour.location),
    cleanList(tour.languages).join(', ') || 'English',
    normalizeDifficulty(tour.difficulty),
    rating > 0 ? `${rating.toFixed(1)}/5${reviewCount > 0 ? ` (${reviewCount})` : ''}` : '',
    price > 0 ? `From $${Math.round(price)}` : '',
  ].filter(Boolean)

  return {
    title: cleanText(tour.title) || 'Tour itinerary',
    intro: buildIntro(tour),
    meta,
    summary: buildSummary(tour),
    highlights: cleanList(tour.highlights).slice(0, 6),
    start: buildStartNode(tour),
    days,
    end: buildEndNode(tour),
    included: cleanList(tour.included),
    excluded: cleanList(tour.excluded),
    priceLabel: price > 0 ? `From $${Math.round(price)} per adult` : null,
    bookingUrl: storefrontTourUrl(tour.id, tour.slug),
    isMultiDay,
  }
}

export function itineraryPdfFileName(title: string): string {
  const cleaned = (title || '')
    .replace(/[\\/:*?"<>|\n\r\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${BRAND_NAME} - ${cleaned || 'Tour'} - Itinerary.pdf`
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

interface PdfAssets {
  dmSansRegular: string
  dmSansBold: string
  manropeBold: string
  wordmarkDataUrl: string
}

let pdfAssetsPromise: Promise<PdfAssets> | null = null

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 32768
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

async function fetchAssetBase64(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load PDF asset (${response.status}): ${url}`)
  return arrayBufferToBase64(await response.arrayBuffer())
}

function loadPdfAssets(): Promise<PdfAssets> {
  if (!pdfAssetsPromise) {
    pdfAssetsPromise = Promise.all([
      fetchAssetBase64(dmSansRegularUrl),
      fetchAssetBase64(dmSansBoldUrl),
      fetchAssetBase64(manropeBoldUrl),
      fetchAssetBase64(wordmarkUrl),
    ]).then(([dmSansRegular, dmSansBold, manropeBold, wordmarkBase64]) => ({
      dmSansRegular,
      dmSansBold,
      manropeBold,
      wordmarkDataUrl: `data:image/png;base64,${wordmarkBase64}`,
    })).catch((error) => {
      pdfAssetsPromise = null
      throw error
    })
  }
  return pdfAssetsPromise
}

// ---------------------------------------------------------------------------
// PDF drawing
// ---------------------------------------------------------------------------

const PAGE_WIDTH = 210
const PAGE_HEIGHT = 297
const MARGIN_X = 16
const MARGIN_TOP = 16
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
const CONTENT_BOTTOM = PAGE_HEIGHT - 24

type Rgb = [number, number, number]

const GREEN: Rgb = [23, 146, 55]
const DARK_GREEN: Rgb = [15, 61, 46]
const GOLD: Rgb = [224, 168, 0]
const INK: Rgb = [15, 23, 42]
const GRAY: Rgb = [100, 116, 139]
const BORDER: Rgb = [226, 232, 240]
const LIGHT_GREEN: Rgb = [241, 248, 244]
const WHITE: Rgb = [255, 255, 255]
const RED: Rgb = [220, 38, 38]
const CTA_MUTED: Rgb = [214, 232, 220]

function setText(doc: JsPdf, font: string, style: string, size: number, color: Rgb): void {
  doc.setFont(font, style)
  doc.setFontSize(size)
  doc.setTextColor(color[0], color[1], color[2])
}

function wrap(doc: JsPdf, text: string, width: number): string[] {
  return text ? (doc.splitTextToSize(text, width) as string[]) : []
}

function registerFonts(doc: JsPdf, assets: PdfAssets): void {
  doc.addFileToVFS('DMSans-Regular.ttf', assets.dmSansRegular)
  doc.addFont('DMSans-Regular.ttf', 'DMSans', 'normal')
  doc.addFileToVFS('DMSans-Bold.ttf', assets.dmSansBold)
  doc.addFont('DMSans-Bold.ttf', 'DMSans', 'bold')
  doc.addFileToVFS('Manrope-Bold.ttf', assets.manropeBold)
  doc.addFont('Manrope-Bold.ttf', 'Manrope', 'bold')
  doc.setFont('DMSans', 'normal')
}

function drawHeader(doc: JsPdf, assets: PdfAssets): void {
  const image = doc.getImageProperties(assets.wordmarkDataUrl)
  const logoHeight = 17.33
  const logoWidth = image.height > 0 ? logoHeight * (image.width / image.height) : 52
  doc.addImage(assets.wordmarkDataUrl, 'PNG', MARGIN_X, 12, logoWidth, logoHeight)

  setText(doc, 'DMSans', 'bold', 8, GREEN)
  doc.setCharSpace(0.55)
  doc.text('TOUR ITINERARY', PAGE_WIDTH - MARGIN_X, 18, { align: 'right' })
  doc.setCharSpace(0)
  setText(doc, 'DMSans', 'normal', 8, GRAY)
  doc.text(BRAND_SHORT_DOMAIN, PAGE_WIDTH - MARGIN_X, 23, { align: 'right' })
  doc.setDrawColor(GOLD[0], GOLD[1], GOLD[2])
  doc.setLineWidth(0.8)
  doc.line(MARGIN_X, 35, PAGE_WIDTH - MARGIN_X, 35)
}

function drawMetaChips(doc: JsPdf, meta: string[], y: number): number {
  if (meta.length === 0) return y
  let cursorX = MARGIN_X
  let cursorY = y
  setText(doc, 'DMSans', 'bold', 8, GREEN)
  for (const label of meta) {
    const width = doc.getTextWidth(label) + 6
    if (cursorX + width > PAGE_WIDTH - MARGIN_X) {
      cursorX = MARGIN_X
      cursorY += 9
    }
    doc.setFillColor(LIGHT_GREEN[0], LIGHT_GREEN[1], LIGHT_GREEN[2])
    doc.roundedRect(cursorX, cursorY, width, 7, 3.5, 3.5, 'F')
    doc.setTextColor(GREEN[0], GREEN[1], GREEN[2])
    doc.text(label, cursorX + 3, cursorY + 4.8)
    cursorX += width + 2
  }
  return cursorY + 7 + 5
}

function drawSummary(doc: JsPdf, summary: ItineraryPdfSummaryItem[], y: number): number {
  const items = summary.slice(0, 4)
  if (items.length === 0) return y
  const columnWidth = (CONTENT_WIDTH - 6) / 2
  const cardHeight = Math.ceil(items.length / 2) * 17 + 5
  doc.setFillColor(LIGHT_GREEN[0], LIGHT_GREEN[1], LIGHT_GREEN[2])
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, cardHeight, 3, 3, 'F')

  items.forEach((item, index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    const x = 22 + column * 92
    const lineY = y + 6 + row * 17
    setText(doc, 'DMSans', 'bold', 6.8, GRAY)
    doc.setCharSpace(0.35)
    doc.text(item.label.toUpperCase(), x, lineY)
    doc.setCharSpace(0)
    setText(doc, 'DMSans', 'normal', 9, INK)
    wrap(doc, item.value, columnWidth - 10)
      .slice(0, 2)
      .forEach((line, lineIndex) => doc.text(line, x, lineY + 4.7 + lineIndex * 4.1))
  })

  return y + cardHeight + 6
}

function drawSectionHeading(doc: JsPdf, label: string, y: number): number {
  const upper = label.toUpperCase()
  setText(doc, 'Manrope', 'bold', 11.5, DARK_GREEN)
  doc.text(upper, MARGIN_X, y)
  const ruleWidth = Math.min(doc.getTextWidth(upper) + 4, 40)
  doc.setDrawColor(GOLD[0], GOLD[1], GOLD[2])
  doc.setLineWidth(0.7)
  doc.line(MARGIN_X, y + 2.1, MARGIN_X + ruleWidth, y + 2.1)
  return y + 7.5
}

function drawCheckIcon(doc: JsPdf, x: number, y: number): void {
  doc.setDrawColor(GREEN[0], GREEN[1], GREEN[2])
  doc.setLineWidth(0.5)
  doc.line(x, y - 0.5, x + 1.2, y + 0.7)
  doc.line(x + 1.2, y + 0.7, x + 3.4, y - 2.2)
}

function drawCrossIcon(doc: JsPdf, x: number, y: number): void {
  doc.setDrawColor(RED[0], RED[1], RED[2])
  doc.setLineWidth(0.5)
  doc.line(x, y - 2, x + 2.8, y + 0.6)
  doc.line(x + 2.8, y - 2, x, y + 0.6)
}

function drawHighlights(doc: JsPdf, model: ItineraryPdfModel, y: number): number {
  if (model.highlights.length === 0) return y
  let cursorY = y
  if (cursorY + 20 > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = MARGIN_TOP
  }
  cursorY = drawSectionHeading(doc, 'Highlights', cursorY)

  for (const highlight of model.highlights) {
    setText(doc, 'DMSans', 'normal', 9.2, INK)
    const lines = wrap(doc, highlight, CONTENT_WIDTH - 8)
    if (cursorY + lines.length * 4.5 > CONTENT_BOTTOM) {
      doc.addPage()
      cursorY = MARGIN_TOP
    }
    drawCheckIcon(doc, 17, cursorY)
    lines.forEach((line, index) => doc.text(line, 23, cursorY + index * 4.5))
    cursorY += lines.length * 4.5 + 1.2
  }

  return cursorY + 4
}

function drawTimelineNode(
  doc: JsPdf,
  node: ItineraryPdfNode,
  kind: 'start' | 'end',
  y: number,
): number {
  setText(doc, 'DMSans', 'normal', 8.6, GRAY)
  const lines = node.lines.flatMap((line) => wrap(doc, line, CONTENT_WIDTH - 20)).slice(0, 5)
  const noteLines = node.note ? wrap(doc, node.note, CONTENT_WIDTH - 20).slice(0, 2) : []
  const height = 8 + lines.length * 4 + noteLines.length * 4
  let cursorY = y
  if (cursorY + height > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = 18
  }

  doc.setFillColor(...(kind === 'start' ? GREEN : DARK_GREEN))
  doc.circle(21, cursorY + 1, 3, 'F')
  doc.setFillColor(WHITE[0], WHITE[1], WHITE[2])
  doc.circle(21, cursorY + 1, 1, 'F')

  setText(doc, 'DMSans', 'bold', 9, INK)
  doc.text(node.title, 28, cursorY + 2.4)

  let lineY = cursorY + 7
  setText(doc, 'DMSans', 'normal', 8.5, GRAY)
  for (const line of lines) {
    doc.text(line, 28, lineY)
    lineY += 4
  }
  if (noteLines.length > 0) {
    setText(doc, 'DMSans', 'normal', 8, GRAY)
    for (const line of noteLines) {
      doc.text(line, 28, lineY)
      lineY += 3.8
    }
  }
  return lineY + 3
}

function drawStop(doc: JsPdf, stop: ItineraryPdfStop, y: number): number {
  const width = CONTENT_WIDTH - 12
  setText(doc, 'Manrope', 'bold', 10.5, INK)
  const titleLines = wrap(doc, stop.title, width)
  setText(doc, 'DMSans', 'normal', 8.3, GRAY)
  const locationLines = stop.location ? wrap(doc, stop.location, width) : []
  setText(doc, 'DMSans', 'bold', 7.8, GREEN)
  const metaLines = stop.meta.length > 0 ? wrap(doc, stop.meta.join('   ·   '), width) : []
  setText(doc, 'DMSans', 'normal', 9, INK)
  const descriptionLines = stop.description ? wrap(doc, stop.description, width) : []

  const height = titleLines.length * 5
    + locationLines.length * 3.8
    + metaLines.length * 3.9
    + 3
  let cursorY = y
  if (cursorY + height + Math.min(descriptionLines.length, 2) * 4.5 > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = 18
  }

  const dotY = cursorY
  const startPage = doc.getCurrentPageInfo().pageNumber
  doc.setFillColor(GREEN[0], GREEN[1], GREEN[2])
  doc.circle(20, cursorY + 1, 3.6, 'F')
  setText(doc, 'DMSans', 'bold', 8, WHITE)
  doc.text(stop.number, 20, cursorY + 2.3, { align: 'center' })

  let lineY = cursorY + 3
  setText(doc, 'Manrope', 'bold', 10.5, INK)
  for (const line of titleLines) {
    doc.text(line, 28, lineY)
    lineY += 5
  }
  if (locationLines.length > 0) {
    setText(doc, 'DMSans', 'normal', 8.3, GRAY)
    for (const line of locationLines) {
      doc.text(line, 28, lineY)
      lineY += 3.8
    }
  }
  if (metaLines.length > 0) {
    setText(doc, 'DMSans', 'bold', 7.8, GREEN)
    for (const line of metaLines) {
      doc.text(line, 28, lineY)
      lineY += 3.9
    }
    lineY += 0.6
  }
  if (descriptionLines.length > 0) {
    setText(doc, 'DMSans', 'normal', 9, INK)
    descriptionLines.forEach((line) => {
      if (lineY > CONTENT_BOTTOM - 2) {
        doc.addPage()
        lineY = 20
        setText(doc, 'DMSans', 'normal', 7.4, GRAY)
        doc.text(`${stop.title} (continued)`, 28, lineY)
        lineY += 5
        setText(doc, 'DMSans', 'normal', 9, INK)
      }
      doc.text(line, 28, lineY)
      lineY += 4.5
    })
  }

  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2])
  doc.setLineWidth(0.3)
  if (doc.getCurrentPageInfo().pageNumber === startPage) {
    doc.line(20, dotY + 5, 20, Math.max(dotY + 6, lineY - 3))
  }
  doc.setLineWidth(0.2)
  doc.line(28, lineY + 1.2, PAGE_WIDTH - MARGIN_X, lineY + 1.2)
  return lineY + 6
}

function drawLogistics(doc: JsPdf, lines: string[], y: number): number {
  if (lines.length === 0) return y
  let cursorY = y
  setText(doc, 'DMSans', 'bold', 8, GREEN)
  for (const line of lines) {
    const wrapped = wrap(doc, line, CONTENT_WIDTH - 8)
    if (cursorY + wrapped.length * 4 > CONTENT_BOTTOM) {
      doc.addPage()
      cursorY = MARGIN_TOP
    }
    for (const part of wrapped) {
      doc.text(part, 20, cursorY)
      cursorY += 4
    }
  }
  return cursorY + 2
}

function drawItinerary(doc: JsPdf, model: ItineraryPdfModel, y: number): number {
  let cursorY = y
  if (cursorY + 25 > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = MARGIN_TOP
  }
  cursorY = drawSectionHeading(doc, 'Your itinerary', cursorY)

  model.days.forEach((day, dayIndex) => {
    if (model.isMultiDay) {
      if (cursorY + 40 > CONTENT_BOTTOM) {
        doc.addPage()
        cursorY = MARGIN_TOP
      }
      doc.setFillColor(DARK_GREEN[0], DARK_GREEN[1], DARK_GREEN[2])
      doc.roundedRect(MARGIN_X, cursorY, CONTENT_WIDTH, 9, 2, 2, 'F')
      setText(doc, 'Manrope', 'bold', 10.5, WHITE)
      doc.text(`Day ${day.day}`, 21, cursorY + 6.2)
      cursorY += 13
    }

    cursorY = drawLogistics(doc, day.logistics, cursorY)
    if (dayIndex === 0 && model.start) {
      cursorY = drawTimelineNode(doc, model.start, 'start', cursorY)
    }
    for (const stop of day.stops) {
      cursorY = drawStop(doc, stop, cursorY)
    }
    if (dayIndex === model.days.length - 1 && model.end) {
      cursorY = drawTimelineNode(doc, model.end, 'end', cursorY)
    }
  })

  return cursorY
}

function drawIncluded(doc: JsPdf, model: ItineraryPdfModel, y: number): number {
  if (model.included.length === 0 && model.excluded.length === 0) return y

  const columnTextWidth = (CONTENT_WIDTH - 6) / 2 - 7
  setText(doc, 'DMSans', 'normal', 8.8, INK)
  const includedLines = model.included.map((item) => wrap(doc, item, columnTextWidth))
  const excludedLines = model.excluded.map((item) => wrap(doc, item, columnTextWidth))
  const measure = (groups: string[][]) => groups.reduce((total, group) => total + group.length * 4.2 + 1.3, 0)
  const columnHeight = Math.max(measure(includedLines), measure(excludedLines))

  let cursorY = y
  if (cursorY + 10 + columnHeight > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = MARGIN_TOP
  }
  cursorY = drawSectionHeading(doc, "What's included", cursorY)
  setText(doc, 'DMSans', 'bold', 8.5, GREEN)
  doc.text('INCLUDED', MARGIN_X, cursorY)
  setText(doc, 'DMSans', 'bold', 8.5, RED)
  doc.text('NOT INCLUDED', 108, cursorY)
  cursorY += 5

  const startY = cursorY
  const drawColumn = (groups: string[][], x: number, positive: boolean) => {
    let lineY = startY
    for (const group of groups) {
      if (lineY > CONTENT_BOTTOM) break
      if (positive) drawCheckIcon(doc, x + 1, lineY)
      else drawCrossIcon(doc, x + 1, lineY)
      setText(doc, 'DMSans', 'normal', 8.8, INK)
      for (const line of group) {
        doc.text(line, x + 6, lineY)
        lineY += 4.2
      }
      lineY += 1.3
    }
  }

  drawColumn(includedLines, MARGIN_X, true)
  drawColumn(excludedLines, 108, false)
  return startY + columnHeight + 4
}

function drawCta(doc: JsPdf, model: ItineraryPdfModel, y: number): number {
  if (!model.bookingUrl) return y
  let cursorY = y
  if (cursorY + 24 > CONTENT_BOTTOM) {
    doc.addPage()
    cursorY = MARGIN_TOP
  }
  doc.setFillColor(DARK_GREEN[0], DARK_GREEN[1], DARK_GREEN[2])
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_WIDTH, 18, 3, 3, 'F')
  setText(doc, 'Manrope', 'bold', 10, WHITE)
  doc.text('Ready to experience it?', 21, cursorY + 6.5)
  setText(doc, 'DMSans', 'normal', 8.5, CTA_MUTED)
  doc.text(model.priceLabel || `Book online at ${BRAND_SHORT_DOMAIN}`, 21, cursorY + 12)
  setText(doc, 'DMSans', 'bold', 8.5, WHITE)
  doc.textWithLink(`Book at ${BRAND_SHORT_DOMAIN} →`, PAGE_WIDTH - MARGIN_X - 5, cursorY + 9.5, {
    align: 'right',
    url: model.bookingUrl,
  })
  return cursorY + 22
}

function drawFooters(doc: JsPdf): void {
  const totalPages = doc.getNumberOfPages()
  const formattedPhone = SUPPORT_PHONE.replace(/(\+\d{3})(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3 $4')

  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    doc.setPage(pageNumber)
    const footerY = PAGE_HEIGHT - 14
    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2])
    doc.setLineWidth(0.3)
    doc.line(MARGIN_X, footerY - 4, PAGE_WIDTH - MARGIN_X, footerY - 4)
    setText(doc, 'DMSans', 'normal', 7.3, GRAY)
    doc.text(`${BRAND_NAME} · ${BRAND_DOMAIN}`, MARGIN_X, footerY)
    doc.text(`${SUPPORT_EMAIL} · ${formattedPhone}`, MARGIN_X, 286.6)
    doc.text(`Page ${pageNumber} of ${totalPages}`, PAGE_WIDTH - MARGIN_X, footerY, { align: 'right' })
  }
}

function drawItineraryDocument(doc: JsPdf, model: ItineraryPdfModel, assets: PdfAssets): void {
  registerFonts(doc, assets)
  drawHeader(doc, assets)

  let cursorY = 44
  setText(doc, 'Manrope', 'bold', 19, INK)
  wrap(doc, model.title, CONTENT_WIDTH).slice(0, 3).forEach((line) => {
    doc.text(line, MARGIN_X, cursorY)
    cursorY += 7.4
  })

  if (model.intro) {
    cursorY += 1
    setText(doc, 'DMSans', 'normal', 9.4, GRAY)
    wrap(doc, model.intro, CONTENT_WIDTH).slice(0, 4).forEach((line) => {
      doc.text(line, MARGIN_X, cursorY)
      cursorY += 4.6
    })
  }

  cursorY += 3
  cursorY = drawMetaChips(doc, model.meta, cursorY)
  cursorY = drawSummary(doc, model.summary, cursorY)
  cursorY = drawHighlights(doc, model, cursorY)
  cursorY = drawItinerary(doc, model, cursorY)
  cursorY = drawIncluded(doc, model, cursorY)
  drawCta(doc, model, cursorY)
  drawFooters(doc)
}

export async function downloadItineraryPdf(
  tour: ItineraryPdfTour,
  options: ItineraryPdfOptions = {},
): Promise<void> {
  const model = buildItineraryPdfModel(tour, options)
  const [{ jsPDF }, assets] = await Promise.all([import('jspdf'), loadPdfAssets()])
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
  drawItineraryDocument(doc, model, assets)
  doc.setProperties({
    title: `${model.title} — Tour itinerary`,
    subject: `${BRAND_NAME} tour itinerary`,
    author: BRAND_NAME,
    creator: BRAND_NAME,
    keywords: `${BRAND_NAME}, tour, itinerary`,
  })
  doc.save(itineraryPdfFileName(model.title))
}
