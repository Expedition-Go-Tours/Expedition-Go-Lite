import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import LanguageCurrencyModal from './LanguageCurrencyModal'
import i18n from '../i18n/config'

const mocks = vi.hoisted(() => ({ setCurrency: vi.fn() }))

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currency: { code: 'USD', symbol: '$' }, setCurrency: mocks.setCurrency }),
  availableCurrencies: [
    { code: 'USD', symbol: '$', label: 'US Dollar' },
    { code: 'GHS', symbol: '₵', label: 'Ghanaian Cedi' },
  ],
}))

/**
 * The picker is one centred dialog at every width. It used to become a bottom
 * sheet below 640px (`items-end`, rounded top corners, slide-up), so the footer
 * opened a drawer from the bottom on phones while the desktop globe opened a
 * centred modal.
 */
describe('LanguageCurrencyModal', () => {
  beforeEach(() => {
    cleanup()
    mocks.setCurrency.mockReset()
    document.body.style.overflow = ''
  })

  it('is a centred dialog, never a bottom sheet', () => {
    const { container } = render(<LanguageCurrencyModal onClose={() => {}} />)

    const dialog = screen.getByRole('dialog')
    const overlay = dialog.parentElement as HTMLElement
    expect(overlay.className).toContain('items-center')
    expect(overlay.className).not.toContain('items-end')

    expect(dialog.className).toContain('rounded-2xl')
    expect(dialog.className).not.toContain('rounded-t-2xl')
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    // Portaled out of the render tree to the top-level stacking context.
    expect(container).toBeEmptyDOMElement()
    expect(overlay.parentElement).toBe(document.body)
  })

  it('portals out of the footer so the fixed navbar cannot cover the Close button', () => {
    const onClose = vi.fn()
    const { container } = render(
      <footer>
        <LanguageCurrencyModal onClose={onClose} initialTab="language" />
      </footer>,
    )

    const dialog = screen.getByRole('dialog')
    const overlay = dialog.parentElement as HTMLElement
    expect(container.contains(dialog)).toBe(false)
    expect(overlay.parentElement).toBe(document.body)
    // Above the fixed navbar (100), mobile menu (2201) and cookie banner (9500).
    expect(overlay.className).toContain('z-[9600]')

    // The language tab's Close button must be usable without switching tabs.
    const close = within(dialog).getByRole('button', { name: 'Close' })
    fireEvent.click(close)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps the Close button available on both tabs', () => {
    render(<LanguageCurrencyModal onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')

    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('Currency'))
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('closes on Escape', () => {
    const onClose = vi.fn()
    render(<LanguageCurrencyModal onClose={onClose} />)

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('locks the page behind it and restores the previous overflow', () => {
    document.body.style.overflow = 'scroll'
    const { unmount } = render(<LanguageCurrencyModal onClose={() => {}} />)
    expect(document.body.style.overflow).toBe('hidden')

    unmount()
    expect(document.body.style.overflow).toBe('scroll')
  })

  it('returns focus to whatever was focused before it opened', () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()

    const { unmount } = render(<LanguageCurrencyModal onClose={() => {}} />)
    expect(screen.getByRole('dialog')).toHaveFocus()

    unmount()
    expect(trigger).toHaveFocus()
    trigger.remove()
  })

  it('lists the full catalogue with the current language first', () => {
    render(<LanguageCurrencyModal onClose={() => {}} initialTab="language" />)

    const options = within(screen.getByTestId('language-grid')).getAllByRole('button')

    expect(options).toHaveLength(41)
    expect(options[0]).toHaveTextContent('English (United States)')
    expect(options[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('applies the chosen language and closes', () => {
    const onClose = vi.fn()
    const changeLanguage = vi.spyOn(i18n, 'changeLanguage').mockResolvedValue(undefined as never)
    render(<LanguageCurrencyModal onClose={onClose} initialTab="language" />)

    fireEvent.click(screen.getByText('Español (España)'))

    expect(changeLanguage).toHaveBeenCalledWith('es')
    expect(onClose).toHaveBeenCalled()
    changeLanguage.mockRestore()
  })

  it('applies the chosen currency and closes', () => {
    const onClose = vi.fn()
    render(<LanguageCurrencyModal onClose={onClose} initialTab="currency" />)

    fireEvent.click(screen.getByRole('button', { name: /GHS/ }))

    expect(mocks.setCurrency).toHaveBeenCalledWith('GHS')
    expect(onClose).toHaveBeenCalled()
  })

  it('uses the same responsive grid, typography and selected-first order as the language picker', () => {
    render(<LanguageCurrencyModal onClose={() => {}} initialTab="currency" />)

    const grid = screen.getByTestId('currency-grid')
    expect(grid).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'gap-x-8', 'gap-y-4', 'sm:gap-y-5')

    const buttons = within(grid).getAllByRole('button')
    expect(buttons[0]).toHaveTextContent('US Dollar (USD) $')
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
    expect(buttons[0]).toHaveClass('text-lg', 'font-semibold', 'leading-snug', 'sm:text-xl', 'text-blue-600')
    expect(buttons[1]).toHaveTextContent('Ghanaian Cedi (GHS) ₵')
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false')
    expect(buttons[1]).toHaveClass('text-lg', 'font-semibold', 'leading-snug', 'sm:text-xl')
  })

  it('shows each currency symbol beside its code and discloses whole-unit USD settlement', () => {
    render(<LanguageCurrencyModal onClose={() => {}} initialTab="currency" />)

    const usd = screen.getByRole('button', { name: /USD/ })
    const ghs = screen.getByRole('button', { name: /GHS/ })
    expect(within(usd).getByText('$')).toBeInTheDocument()
    expect(within(ghs).getByText('₵')).toBeInTheDocument()
    expect(screen.getByTestId('currency-rate-note')).toHaveTextContent(/whole units/i)
    expect(screen.getByTestId('currency-rate-note')).toHaveTextContent(/charged in USD/i)
  })

  it('switches between the language and currency tabs', () => {
    render(<LanguageCurrencyModal onClose={() => {}} />)

    // opens on language by default
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'Language')
    expect(screen.getByText('English (United States)')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Currency'))

    // The tab panel cross-fades (AnimatePresence mode="wait"), so assert the
    // synchronous signal here; the currency grid itself is covered by the
    // initialTab="currency" test above.
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'Currency')
  })
})
