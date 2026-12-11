import { describe, expect, it } from 'vitest'
import {
  TOUR_TAB_PANEL_IDS,
  resolveActiveTourTab,
  resolveTourTabFromHash,
} from './tourTabs'

describe('resolveTourTabFromHash', () => {
  it('returns null for empty or missing hashes', () => {
    expect(resolveTourTabFromHash('')).toBeNull()
    expect(resolveTourTabFromHash('#')).toBeNull()
    expect(resolveTourTabFromHash(null)).toBeNull()
    expect(resolveTourTabFromHash(undefined)).toBeNull()
  })

  it('returns the tab key for plain hashes', () => {
    expect(resolveTourTabFromHash('#overview')).toBe('overview')
    expect(resolveTourTabFromHash('#additional')).toBe('additional')
    expect(resolveTourTabFromHash('#reviews')).toBe('reviews')
    expect(resolveTourTabFromHash('#supplier')).toBe('supplier')
  })

  it('returns the tab key for panel-id hashes', () => {
    for (const [key, id] of Object.entries(TOUR_TAB_PANEL_IDS)) {
      expect(resolveTourTabFromHash(`#${id}`)).toBe(key)
    }
  })

  it('decodes URL-encoded hashes', () => {
    expect(resolveTourTabFromHash('#tour-tab-reviews')).toBe('reviews')
    expect(resolveTourTabFromHash('#tour-tab-%72eviews')).toBe('reviews')
  })

  it('ignores unknown and malformed hashes', () => {
    expect(resolveTourTabFromHash('#not-a-tab')).toBeNull()
    expect(resolveTourTabFromHash('#%E0%A4%A')).toBeNull()
  })
})

describe('resolveActiveTourTab', () => {
  const panels = [
    { key: 'overview' as const, top: 72 },
    { key: 'additional' as const, top: 1425 },
    { key: 'reviews' as const, top: 2955 },
    { key: 'supplier' as const, top: 3279 },
  ]

  it('defaults to overview when every panel is below the threshold', () => {
    expect(
      resolveActiveTourTab(
        panels.map((panel) => ({ ...panel, top: panel.top + 1000 })),
        140,
      ),
    ).toBe('overview')
  })

  it('activates the last panel above the threshold', () => {
    expect(resolveActiveTourTab(panels, 140)).toBe('overview')
    expect(
      resolveActiveTourTab(
        panels.map((panel, index) => ({ ...panel, top: index === 1 ? 140 : panel.top })),
        140,
      ),
    ).toBe('additional')
    expect(
      resolveActiveTourTab(
        panels.map((panel, index) => ({ ...panel, top: index === 2 ? 139 : panel.top })),
        140,
      ),
    ).toBe('reviews')
  })

  it('ignores panels without a measurable position', () => {
    expect(
      resolveActiveTourTab(
        panels.map((panel, index) => ({
          ...panel,
          top: index === 2 ? 139 : index === 3 ? Number.POSITIVE_INFINITY : panel.top,
        })),
        140,
      ),
    ).toBe('reviews')
  })

  it('forces the last tab at the document bottom', () => {
    expect(resolveActiveTourTab(panels, 140, true)).toBe('supplier')
  })
})
