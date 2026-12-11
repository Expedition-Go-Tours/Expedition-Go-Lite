/**
 * Scroll-linked tour-detail tabs.
 *
 * All four panels are rendered in one column (mirroring the live storefront):
 * the tab bar is sticky in-page navigation, the active tab follows the scroll
 * position, and clicking a tab scrolls its panel under the bar.
 */

export type TourTabKey = 'overview' | 'additional' | 'reviews' | 'supplier'

export const TOUR_TAB_KEYS: readonly TourTabKey[] = [
  'overview',
  'additional',
  'reviews',
  'supplier',
]

export const TOUR_TAB_PANEL_IDS: Record<TourTabKey, string> = {
  overview: 'tour-tab-overview',
  additional: 'tour-tab-additional',
  reviews: 'tour-tab-reviews',
  supplier: 'tour-tab-supplier',
}

export function isTourTabKey(value: string): value is TourTabKey {
  return (TOUR_TAB_KEYS as readonly string[]).includes(value)
}

/**
 * Resolve a URL hash to a tab. Accepts both the tab key (`#reviews`) used by
 * in-app links and the panel id (`#tour-tab-reviews`) used by native anchors.
 */
export function resolveTourTabFromHash(hash: string | null | undefined): TourTabKey | null {
  if (!hash) return null
  const raw = hash.replace(/^#/, '')
  if (!raw) return null

  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // A malformed escape sequence is just an unknown hash — keep the raw text.
  }

  const byPanelId = (Object.entries(TOUR_TAB_PANEL_IDS) as [TourTabKey, string][])
    .find(([, id]) => id === decoded)
  if (byPanelId) return byPanelId[0]

  return isTourTabKey(decoded) ? decoded : null
}

/**
 * Pick the active tab from the panels' current viewport positions.
 *
 * - `threshold` is the navbar offset + tab-bar height + a small hysteresis.
 * - A panel counts once its top has crossed that line, so the active tab is
 *   the last one above it.
 * - At the document bottom the last tab is forced — the final panel is often
 *   shorter than the viewport and can never reach the threshold itself.
 */
export function resolveActiveTourTab(
  panels: ReadonlyArray<{ key: TourTabKey; top: number }>,
  threshold: number,
  atBottom = false,
): TourTabKey {
  if (atBottom) return 'supplier'

  let active: TourTabKey = 'overview'
  for (const { key, top } of panels) {
    if (top <= threshold) active = key
  }
  return active
}
