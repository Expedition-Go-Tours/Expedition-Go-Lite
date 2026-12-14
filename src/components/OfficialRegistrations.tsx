import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, type Variants } from 'framer-motion'
import { ArrowUpRight, ExternalLink, X } from 'lucide-react'
import BundledImage from './shared/BundledImage'
import { COMPANY_REGISTRATIONS, type CompanyRegistration } from '../data/companyRegistrations'
import './OfficialRegistrations.css'

const revealViewport = { once: true, margin: '-80px' } as const

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' } },
}

const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.04 } },
}

const itemFade: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: 'easeOut' } },
}

function CertificateDialog({
  registration,
  onClose,
}: {
  registration: CompanyRegistration | null
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)
  const open = registration != null

  useEffect(() => {
    if (!open) return
    previouslyFocused.current = document.activeElement as HTMLElement | null
    closeRef.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (!focusables || focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previouslyFocused.current?.focus()
    }
  }, [open, onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {registration && (
        <motion.div
          className="reg-modal-overlay"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            ref={panelRef}
            className="reg-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reg-modal-title"
            onClick={(event) => event.stopPropagation()}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
          >
            <div className="reg-modal-head">
              <div>
                <p className="reg-modal-kicker">{registration.institution}</p>
                <h2 id="reg-modal-title">{registration.certificate.title}</h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="reg-modal-close"
                onClick={onClose}
                aria-label="Close certificate viewer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="reg-modal-body">
              <div className="reg-modal-doc">
                <img
                  src={registration.certificate.previewSrc}
                  alt={registration.certificate.previewAlt}
                  width={registration.certificate.previewWidth}
                  height={registration.certificate.previewHeight}
                  loading="eager"
                  decoding="async"
                />
              </div>
              <aside className="reg-modal-meta">
                <p className="reg-modal-meta-label">Registration details</p>
                <ul>
                  {registration.certificate.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
                <a
                  className="reg-modal-pdf"
                  href={registration.certificate.pdfSrc}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open PDF <ExternalLink size={14} aria-hidden="true" />
                </a>
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export default function OfficialRegistrations() {
  const [active, setActive] = useState<CompanyRegistration | null>(null)
  const closeModal = useCallback(() => setActive(null), [])

  return (
    <>
      <motion.section
        id="registrations"
        className="about-registrations"
        aria-labelledby="registrations-heading"
        initial="hidden"
        whileInView="visible"
        viewport={revealViewport}
        variants={stagger}
      >
        <div className="about-container">
          <motion.div className="reg-head" variants={fadeUp}>
            <h2 className="reg-title" id="registrations-heading">
              Our Official Registrations
            </h2>
            <p className="reg-lead">
              Our commitment to responsible business practices, regulatory compliance and
              traveller trust.
            </p>
            <span className="reg-rule" aria-hidden="true" />
          </motion.div>

          <div className="reg-grid">
            {COMPANY_REGISTRATIONS.map((registration) => (
              <motion.div
                key={registration.id}
                className="reg-cell"
                variants={itemFade}
              >
                <button
                  type="button"
                  className={`reg-item reg-item--${registration.id}`}
                  onClick={() => setActive(registration)}
                  aria-haspopup="dialog"
                  aria-label={`View ${registration.institution} certificate`}
                >
                  <span className="reg-logo">
                    <BundledImage
                      src={registration.logoSrc}
                      alt={registration.logoAlt}
                      width={registration.logoWidth}
                      height={registration.logoHeight}
                      sizes="(max-width: 680px) 160px, 170px"
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <span className="reg-name">{registration.institution}</span>
                  <span className="reg-desc">{registration.description}</span>
                  <span className="reg-ref">{registration.reference}</span>
                  <span className="reg-view">
                    View certificate
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </span>
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <CertificateDialog registration={active} onClose={closeModal} />
    </>
  )
}
