import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (path: string) => readFileSync(join(process.cwd(), 'src', path), 'utf8')

/**
 * The December Deals banner is sticky under the fixed navbar. It used to pin
 * to `var(--navbar-height, 72px)`, but that variable is never defined and the
 * navbar is 64px at every breakpoint — leaving an 8px strip between the two
 * where the page's tour cards showed through while scrolling.
 */
describe('December Deals banner sticky offset', () => {
  it('pins to the real navbar height so no gap opens above the banner', () => {
    const navbarCss = read('components/Navbar.css')
    const navbarHeightMatch = navbarCss.match(/\.navbar\s*\{[^}]*?\bheight:\s*(\d+)px/s)
    expect(navbarHeightMatch).not.toBeNull()
    const navbarHeight = Number(navbarHeightMatch![1])

    const bannerCss = read('components/DecemberDealsBanner.css')
    expect(bannerCss).not.toContain('--navbar-height')
    const topMatch = bannerCss.match(/\.ddb\s*\{[^}]*?\btop:\s*var\(--navbar-offset,\s*(\d+)px\)/s)
    expect(topMatch).not.toBeNull()
    expect(Number(topMatch![1])).toBe(navbarHeight)
  })

  it('does not reference the undefined --navbar-height variable when scrolling to anchors', () => {
    expect(read('pages/DecemberDealsPage.css')).not.toContain('--navbar-height')
  })
})
