import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import OfficialRegistrations from './OfficialRegistrations'

beforeAll(() => {
  class IntersectionObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  vi.stubGlobal('IntersectionObserver', IntersectionObserverStub)
})

describe('OfficialRegistrations', () => {
  it('renders the heading, supporting copy and all four institutions', () => {
    render(<OfficialRegistrations />)

    expect(
      screen.getByRole('heading', { name: 'Our Official Registrations', level: 2 }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Our commitment to responsible business practices, regulatory compliance and traveller trust.',
      ),
    ).toBeInTheDocument()

    for (const [name, description, reference] of [
      ['Ghana Revenue Authority', 'Tax Registration', 'TIN C0062656392'],
      ['Ghana Tourism Authority', 'Tourism Registration & Licensing', 'Licence No. GATT00012224'],
      ['Data Protection Commission', 'Data Protection Registration', 'Ref PROV2609580'],
      ["Information Commissioner's Office", 'UK Data Protection Registration', 'Ref ZC163854'],
    ]) {
      expect(screen.getByText(name)).toBeInTheDocument()
      expect(screen.getByText(description)).toBeInTheDocument()
      expect(screen.getByText(reference)).toBeInTheDocument()
    }

    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(4)
    expect(screen.getByAltText('Ghana Revenue Authority logo')).toBeInTheDocument()
    expect(screen.getByAltText('Ghana Tourism Authority logo')).toBeInTheDocument()
    expect(screen.getByAltText('Data Protection Commission Ghana logo')).toBeInTheDocument()
    expect(screen.getByAltText("Information Commissioner's Office (ICO) logo")).toBeInTheDocument()
  })

  it('opens the certificate viewer, closes with Escape and restores focus', async () => {
    render(<OfficialRegistrations />)

    const trigger = screen.getByRole('button', { name: 'View Ghana Revenue Authority certificate' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(
      within(dialog).getByRole('heading', {
        name: 'Ghana Revenue Authority — Certificate of Registration',
      }),
    ).toBeInTheDocument()
    expect(within(dialog).getByText('Taxpayer Identification Number (TIN): C0062656392')).toBeInTheDocument()
    const pdfLink = within(dialog).getByRole('link', { name: /Open PDF/ })
    expect(pdfLink).toHaveAttribute('href', '/certificates/gra-certificate-of-registration.pdf')
    expect(
      within(dialog).getByAltText(
        'Ghana Revenue Authority Certificate of Registration for Expedition-Go Tours Ltd',
      ),
    ).toBeInTheDocument()

    const close = within(dialog).getByRole('button', { name: 'Close certificate viewer' })
    expect(close).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('shows each institution’s own certificate details', async () => {
    render(<OfficialRegistrations />)

    for (const [buttonName, title, detail] of [
      [
        'View Ghana Tourism Authority certificate',
        'Ghana Tourism Authority — Travel and Tour Licence',
        'Licence No.: GATT00012224',
      ],
      [
        'View Data Protection Commission certificate',
        'Data Protection Commission — Certificate of Registration',
        'Registration reference: PROV2609580',
      ],
      [
        "View Information Commissioner's Office certificate",
        "Information Commissioner's Office — Data Protection Registration Certificate",
        'Registration reference: ZC163854',
      ],
    ]) {
      fireEvent.click(screen.getByRole('button', { name: buttonName }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('heading', { name: title })).toBeInTheDocument()
      expect(within(dialog).getByText(detail)).toBeInTheDocument()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close certificate viewer' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
  })
})
