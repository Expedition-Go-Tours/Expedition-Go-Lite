import { describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import OptimizedImage from './OptimizedImage'

const CLOUDINARY =
  'https://res.cloudinary.com/demo/image/upload/v1790110559/user-photos/portrait.png'

function renderImage(props: Partial<Parameters<typeof OptimizedImage>[0]>) {
  const { container, unmount } = render(
    <OptimizedImage src={CLOUDINARY} alt="Tour" {...props} />,
  )
  const img = container.querySelector('img') as HTMLImageElement
  cleanup()
  return { img, unmount }
}

function srcSetWidths(srcSet: string | null): string[] {
  return (srcSet || '').split(', ').map((candidate) => candidate.split(' ')[1])
}

describe('OptimizedImage responsive widths', () => {
  it('uses explicit widths for srcSet, sorted and deduped, while preserving the crop ratio', () => {
    const { img } = renderImage({
      width: 300,
      height: 400,
      widths: [900, 450, 300, 600, 750, 450, 0, Number.NaN, -10],
      fit: 'crop',
      gravity: 'auto',
      sizes: '(max-width: 760px) 92vw, 300px',
    })

    expect(srcSetWidths(img.getAttribute('srcset'))).toEqual([
      '300w',
      '450w',
      '600w',
      '750w',
      '900w',
    ])
    const srcSet = img.getAttribute('srcset') || ''
    expect(srcSet).toContain('c_crop,g_auto,w_300,h_400,q_auto:good,f_auto')
    expect(srcSet).toContain('c_crop,g_auto,w_900,h_1200,q_auto:good,f_auto')
    expect(img.getAttribute('sizes')).toBe('(max-width: 760px) 92vw, 300px')
    expect(img.getAttribute('src')).toContain('w_600,h_800,q_auto:good,f_auto')
  })

  it('falls back to [width, width * 2] when widths are omitted or contain no valid entries', () => {
    const fallback = renderImage({ width: 320, height: 250 })
    expect(srcSetWidths(fallback.img.getAttribute('srcset'))).toEqual(['320w', '640w'])

    const invalid = renderImage({
      width: 320,
      height: 250,
      widths: [0, -5, Number.NaN, Number.POSITIVE_INFINITY],
    })
    expect(srcSetWidths(invalid.img.getAttribute('srcset'))).toEqual(['320w', '640w'])
  })

  it('supports c_limit thumbnails with explicit widths', () => {
    const { img } = renderImage({
      width: 72,
      height: 72,
      widths: [72, 144],
      crop: 'limit',
      sizes: '72px',
      priority: true,
    })

    expect(srcSetWidths(img.getAttribute('srcset'))).toEqual(['72w', '144w'])
    expect(img.getAttribute('srcset')).toContain('c_limit,w_72,h_72,q_auto:good,f_auto')
    expect(img.getAttribute('srcset')).toContain('c_limit,w_144,h_144,q_auto:good,f_auto')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('fetchpriority')).toBe('high')
  })

  it('leaves non-Cloudinary sources untouched even when widths are passed', () => {
    const { img } = renderImage({
      src: 'https://example.com/photo.jpg',
      width: 300,
      widths: [300, 600],
    })
    expect(img.getAttribute('src')).toBe('https://example.com/photo.jpg')
    expect(img.getAttribute('srcset')).toBeNull()
  })
})
