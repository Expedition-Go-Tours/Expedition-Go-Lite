import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useCountdown } from '../hooks/useCountdown'
import { useDecemberDealsConfig } from '../hooks/useDecemberDeals'
import { isCampaignActive, type DecemberDealsConfig } from '../lib/decemberDeals'
import './DecemberDealsBanner.css'

function formatEndDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function CountdownTiles({
  endDate,
  endLabel,
  onEnded,
}: {
  endDate: string
  endLabel: string
  onEnded: () => void
}) {
  const { days, hours, minutes, seconds, ended } = useCountdown(endDate)
  useEffect(() => {
    if (ended) onEnded()
  }, [ended, onEnded])
  if (ended) return null
  const tiles = [
    { label: 'Days', value: days },
    { label: 'Hours', value: hours },
    { label: 'Mins', value: minutes },
    { label: 'Secs', value: seconds },
  ]
  return (
    <div className="ddb-timer-wrap">
      <span className="ddb-timer-kicker">Sale ends in</span>
      <div
        className="ddb-timer"
        role="timer"
        aria-label={`Time left in the December Deals sale — ends ${endLabel}`}
      >
        {tiles.map((tile) => (
          <div className="ddb-timer-tile" key={tile.label}>
            <span className="ddb-timer-value">{String(tile.value).padStart(2, '0')}</span>
            <span className="ddb-timer-unit">{tile.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Banner({ config }: { config: DecemberDealsConfig }) {
  const [ended, setEnded] = useState(false)
  if (ended) return null
  const endLabel = formatEndDate(config.campaign.endDate)
  return (
    <section className="ddb" aria-label="TravioGhana Massive December Deals">
      <div className="ddb-inner">
        <div className="ddb-copy">
          <span className="ddb-badge">Massive December Deals</span>
          <p className="ddb-title">Four signature experiences. Extra savings when you combo.</p>
          <p className="ddb-sub">
            Cape Coast &amp; Kakum, Accra City, Shai Hills and Boti Falls — December Sale prices,
            and when you book all four, unlock 3% off your next other Expedition-Go Tours tour with
            the same email. Ends {endLabel}.
          </p>
        </div>
        <CountdownTiles
          endDate={config.campaign.endDate}
          endLabel={endLabel}
          onEnded={() => setEnded(true)}
        />
        <Link to="/december-deals" className="ddb-cta" aria-label="See the December deals">
          <span className="ddb-cta-long">See the December deals</span>
          <span className="ddb-cta-short">See deals</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

/**
 * Sticky homepage banner for the Massive December Deals campaign. Hidden when
 * the campaign window is over or the live config can't confirm it is active.
 */
export default function DecemberDealsBanner() {
  const { config } = useDecemberDealsConfig()
  if (!isCampaignActive(config)) return null
  return <Banner config={config} />
}
