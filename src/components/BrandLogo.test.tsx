import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import BrandLogo from './BrandLogo'

function at(date: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(date))
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('BrandLogo', () => {
  it('renders the logo with the Santa hat during the December Deals window', () => {
    at('2026-12-21T12:00:00.000Z')
    const { container } = render(
      <BrandLogo className="nav-logo-img" alt="Expedition-Go Tours" />,
    )

    const wrapper = container.querySelector('.expo-logo')
    expect(wrapper).not.toBeNull()
    const img = wrapper?.querySelector('img')
    expect(img).toHaveAttribute('alt', 'Expedition-Go Tours')
    expect(img).toHaveClass('nav-logo-img')

    const hat = wrapper?.querySelector('svg.expo-logo-hat')
    expect(hat).not.toBeNull()
    expect(hat).toHaveAttribute('viewBox', '0 0 64 48')
    expect(hat).toHaveAttribute('aria-hidden', 'true')
    expect(hat).toHaveAttribute('focusable', 'false')
    // Live hat artwork: cone, fold, white fur band + shadow, pom-pom.
    expect(hat?.querySelectorAll('path')).toHaveLength(2)
    expect(hat?.querySelectorAll('rect')).toHaveLength(2)
    expect(hat?.querySelectorAll('circle')).toHaveLength(3)
    expect(wrapper?.querySelectorAll('.expo-logo-hat')).toHaveLength(1)
  })

  it('shows the hat on the campaign boundaries', () => {
    at('2026-12-01T00:00:00.000Z')
    const start = render(<BrandLogo />)
    expect(start.container.querySelector('.expo-logo-hat')).not.toBeNull()
    cleanup()

    at('2027-01-10T23:59:59.999Z')
    const end = render(<BrandLogo />)
    expect(end.container.querySelector('.expo-logo-hat')).not.toBeNull()
  })

  it('omits the hat outside the December Deals window', () => {
    at('2026-11-30T23:59:59.999Z')
    const before = render(<BrandLogo />)
    expect(before.container.querySelector('.expo-logo-hat')).toBeNull()
    expect(before.container.querySelector('img')).not.toBeNull()
    cleanup()

    at('2027-01-11T00:00:00.000Z')
    const after = render(<BrandLogo />)
    expect(after.container.querySelector('.expo-logo-hat')).toBeNull()
  })

  it('preserves alt, sizing attributes and class names for existing placements', () => {
    at('2026-12-21T12:00:00.000Z')
    const { container } = render(
      <BrandLogo
        className="h-[140px] w-auto sm:h-[110px]"
        alt="Expedition-GO"
        width={300}
        height={200}
      />,
    )
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('alt', 'Expedition-GO')
    expect(img).toHaveAttribute('width', '300')
    expect(img).toHaveAttribute('height', '200')
    expect(img).toHaveClass('h-[140px]', 'w-auto', 'sm:h-[110px]')
  })
})
