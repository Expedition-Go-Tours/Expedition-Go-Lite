import { COUNTRY_CODES } from '../../lib/phone'

interface PhoneFieldProps {
  countryCode: string
  phone: string
  onChange: (value: { countryCode: string; phone: string }) => void
  placeholder?: string
  autoComplete?: string
  ariaLabel?: string
  disabled?: boolean
  size?: 'compact' | 'default'
}

/**
 * Compact country-calling-code + national-number input used by the combo
 * checkout. Keeps the same visual shell/classes as the existing booking phone
 * field while using the project's own country-code metadata.
 */
export default function PhoneField({
  countryCode,
  phone,
  onChange,
  placeholder = '24 123 4567',
  autoComplete = 'tel-national',
  ariaLabel = 'Phone',
  disabled = false,
  size = 'compact',
}: PhoneFieldProps) {
  return (
    <div className={`phone-number-field${size === 'compact' ? ' phone-number-field--compact' : ''}`}>
      <div className="phone-input-shell">
        <span className="phone-country-selector">
          <select
            className="phone-country-trigger"
            aria-label="Country calling code"
            value={countryCode}
            disabled={disabled}
            onChange={(e) => onChange({ countryCode: e.target.value, phone })}
          >
            {COUNTRY_CODES.map((country) => (
              <option key={`${country.value}-${country.label}`} value={country.value}>
                {country.value}
              </option>
            ))}
          </select>
        </span>
        <input
          type="tel"
          className="phone-national-input"
          value={phone}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-label={ariaLabel}
          disabled={disabled}
          inputMode="tel"
          onChange={(e) => onChange({ countryCode, phone: e.target.value })}
        />
      </div>
    </div>
  )
}
