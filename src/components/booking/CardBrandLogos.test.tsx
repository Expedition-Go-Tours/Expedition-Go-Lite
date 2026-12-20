import { describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import CardBrandLogos from './CardBrandLogos'

describe('CardBrandLogos', () => {
  it('renders the four Stripe card-network marks as inline SVGs', () => {
    const { container } = render(
      <CardBrandLogos className="dc-payment-card-brands" logoClassName="brand-mark" />,
    )

    const wrapper = container.querySelector('.dc-payment-card-brands')
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveAttribute('aria-hidden', 'true')

    const svgs = Array.from(container.querySelectorAll('svg'))
    expect(svgs).toHaveLength(4)
    expect(svgs.map((svg) => svg.getAttribute('viewBox'))).toEqual([
      '49 6.25 52.5 17.5',
      '11.25 3.75 126.25 22.75',
      '35 3.5 80 23',
      '35 7.5 79.75 14.25',
    ])
    expect(svgs.map((svg) => [svg.getAttribute('width'), svg.getAttribute('height')])).toEqual([
      ['36', '12'],
      ['66.6', '12'],
      ['41.7', '12'],
      ['67.2', '12'],
    ])
    for (const svg of svgs) {
      expect(svg).toHaveClass('brand-mark')
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      expect(svg).toHaveAttribute('focusable', 'false')
    }

    // No raster/asset images remain inside the brand row.
    expect(container.querySelector('img')).toBeNull()

    const fills = new Set(
      Array.from(container.querySelectorAll('path')).map((path) => path.getAttribute('fill')),
    )
    for (const fill of ['#1434CB', '#0A2540', '#FF5F00', '#EB001B', '#F79E1B', '#016FD0', '#FFA201']) {
      expect(fills.has(fill)).toBe(true)
    }
    cleanup()
  })

  it('works with default class names', () => {
    const { container } = render(<CardBrandLogos />)
    const wrapper = container.querySelector('span')
    expect(wrapper).toHaveAttribute('class', '')
    expect(container.querySelectorAll('svg')).toHaveLength(4)
    cleanup()
  })
})
