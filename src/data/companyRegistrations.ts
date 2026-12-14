import graLogo from '../assets/registrations/gra-logo.png'
import gtaLogo from '../assets/registrations/gta-logo.png'
import dpcLogo from '../assets/registrations/dpc-logo.png'
import icoLogo from '../assets/registrations/ico-logo.svg'

export interface CompanyRegistration {
  id: string
  institution: string
  description: string
  reference: string
  logoSrc: string
  logoAlt: string
  logoWidth: number
  logoHeight: number
  certificate: {
    title: string
    previewSrc: string
    previewAlt: string
    previewWidth: number
    previewHeight: number
    pdfSrc: string
    details: string[]
  }
}

/**
 * Official company registrations shown on the About page.
 *
 * Logo sources:
 *   - GRA: official Ghana Revenue Authority emblem (transparent PNG).
 *   - GTA: official Ghana Tourism Authority logo (transparent PNG).
 *   - DPC: official Data Protection Commission (Ghana) logo (transparent PNG).
 *   - ICO: official Information Commissioner's Office mark (vector, dark blue).
 *
 * Registration references and dates match the supplied certificates; do not
 * edit them without checking the documents.
 */
export const COMPANY_REGISTRATIONS: CompanyRegistration[] = [
  {
    id: 'gra',
    institution: 'Ghana Revenue Authority',
    description: 'Tax Registration',
    reference: 'TIN C0062656392',
    logoSrc: graLogo,
    logoAlt: 'Ghana Revenue Authority logo',
    logoWidth: 419,
    logoHeight: 420,
    certificate: {
      title: 'Ghana Revenue Authority — Certificate of Registration',
      previewSrc: '/certificates/gra-certificate-preview.webp',
      previewAlt: 'Ghana Revenue Authority Certificate of Registration for Expedition-Go Tours Ltd',
      previewWidth: 1236,
      previewHeight: 1600,
      pdfSrc: '/certificates/gra-certificate-of-registration.pdf',
      details: [
        'Registered taxpayer: Expedition-Go Tours Ltd',
        'Taxpayer Identification Number (TIN): C0062656392',
        'Issued: 18 February 2023',
      ],
    },
  },
  {
    id: 'gta',
    institution: 'Ghana Tourism Authority',
    description: 'Tourism Registration & Licensing',
    reference: 'Licence No. GATT00012224',
    logoSrc: gtaLogo,
    logoAlt: 'Ghana Tourism Authority logo',
    logoWidth: 328,
    logoHeight: 300,
    certificate: {
      title: 'Ghana Tourism Authority — Travel and Tour Licence',
      previewSrc: '/certificates/gta-licence-preview.webp',
      previewAlt: 'Ghana Tourism Authority Travel and Tour Licence for Expedition-Go Tours Ltd',
      previewWidth: 1600,
      previewHeight: 1130,
      pdfSrc: '/certificates/gta-travel-and-tour-licence.pdf',
      details: [
        'Licence holder: Expedition-Go Tours Ltd',
        'Licence No.: GATT00012224',
        'Grade: Tours Operator',
        'Valid: 1 January 2026 – 31 December 2026',
      ],
    },
  },
  {
    id: 'dpc',
    institution: 'Data Protection Commission',
    description: 'Data Protection Registration',
    reference: 'Ref PROV2609580',
    logoSrc: dpcLogo,
    logoAlt: 'Data Protection Commission Ghana logo',
    logoWidth: 332,
    logoHeight: 440,
    certificate: {
      title: 'Data Protection Commission — Certificate of Registration',
      previewSrc: '/certificates/dpc-certificate-preview.webp',
      previewAlt: 'Data Protection Commission Ghana Certificate of Registration for Expedition-Go Tours Ltd',
      previewWidth: 1131,
      previewHeight: 1600,
      pdfSrc: '/certificates/dpc-certificate-of-registration.pdf',
      details: [
        'Registered under the Data Protection Act, 2012 (Act 843)',
        'Registration reference: PROV2609580',
        'Registered: 26 September 2026',
        'Expires: 25 September 2028',
      ],
    },
  },
  {
    id: 'ico',
    institution: "Information Commissioner's Office",
    description: 'UK Data Protection Registration',
    reference: 'Ref ZC163854',
    logoSrc: icoLogo,
    logoAlt: "Information Commissioner's Office (ICO) logo",
    logoWidth: 153,
    logoHeight: 90,
    certificate: {
      title: "Information Commissioner's Office — Data Protection Registration Certificate",
      previewSrc: '/certificates/ico-certificate-preview.webp',
      previewAlt: "ICO Data Protection Registration Certificate for Expedition-Go Tours Ltd",
      previewWidth: 1130,
      previewHeight: 1600,
      pdfSrc: '/certificates/ico-data-protection-registration.pdf',
      details: [
        'Registered data controller: Expedition-Go Tours Ltd',
        'Registration reference: ZC163854',
        'Date registered: 2 June 2026',
        'Registration expires: 1 June 2027',
      ],
    },
  },
]
