import logoSrc from '../assets/expo_trans.png'
import { isDefaultSaleActive } from '../lib/decemberDeals'
import './BrandLogo.css'

interface BrandLogoProps {
  /** Sizing class applied to the logo image (preserves existing layout rules). */
  className?: string
  alt?: string
  width?: number
  height?: number
}

/**
 * The Expedition-Go brand logo with the seasonal Santa hat overlay.
 *
 * The hat is anchored to the upper-left rim of the circular Expedition seal
 * (measured from expo_trans.png: emblem bounds x=4–77, y=65–139 in 300×200)
 * and scales proportionally across every logo placement.
 */
export default function BrandLogo({
  className = '',
  alt = 'Expedition-Go Tours',
  width,
  height,
}: BrandLogoProps) {
  const festive = isDefaultSaleActive()

  return (
    <span className="expo-logo">
      <img
        src={logoSrc}
        alt={alt}
        className={className}
        width={width}
        height={height}
      />
      {festive && (
        <svg
          className="expo-logo-hat"
          viewBox="0 0 64 48"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M9 35C12 24 23 12 42 4c4 9 7 20 12 31z" fill="#c93b2e" />
          <path
            d="M9 35c4-10 13-20 27-27-7 9-11 18-11 27z"
            fill="#a6281f"
            opacity="0.55"
          />
          <rect x="5" y="32" width="54" height="12" rx="6" fill="#ffffff" />
          <rect
            x="8"
            y="40.6"
            width="48"
            height="2.6"
            rx="1.3"
            fill="#dbe4df"
          />
          <circle cx="46" cy="9" r="7" fill="#ffffff" />
          <circle cx="43.5" cy="6.5" r="3.4" fill="#ffffff" />
          <circle cx="45" cy="11" r="4.6" fill="#eef3f0" opacity="0.75" />
        </svg>
      )}
    </span>
  )
}
