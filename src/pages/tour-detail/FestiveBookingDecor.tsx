import type { CSSProperties } from 'react'

interface FestiveDot {
  tone: 'red' | 'green' | 'gold' | 'white'
  x: string
  y: string
  dx: string
  dy: string
  size: number
  duration: string
  delay: string
}

const DOTS: FestiveDot[] = [
  { tone: 'red', x: '7%', y: '24%', dx: '18px', dy: '-22px', size: 6, duration: '9s', delay: '-2s' },
  { tone: 'green', x: '91%', y: '34%', dx: '-20px', dy: '18px', size: 7, duration: '11s', delay: '-5s' },
  { tone: 'gold', x: '27%', y: '12%', dx: '14px', dy: '16px', size: 5, duration: '9.5s', delay: '-3s' },
  { tone: 'white', x: '68%', y: '8%', dx: '-16px', dy: '14px', size: 4, duration: '10.5s', delay: '-7s' },
  { tone: 'red', x: '16%', y: '78%', dx: '16px', dy: '-18px', size: 5, duration: '10s', delay: '-1s' },
  { tone: 'green', x: '84%', y: '74%', dx: '-14px', dy: '-20px', size: 6, duration: '12s', delay: '-6s' },
  { tone: 'red', x: '94%', y: '56%', dx: '-18px', dy: '-14px', size: 5, duration: '8.5s', delay: '-4s' },
  { tone: 'green', x: '5%', y: '52%', dx: '20px', dy: '12px', size: 6, duration: '11.5s', delay: '-8s' },
  { tone: 'red', x: '38%', y: '92%', dx: '12px', dy: '-16px', size: 5, duration: '10.8s', delay: '-2.5s' },
  { tone: 'green', x: '62%', y: '90%', dx: '-14px', dy: '-12px', size: 6, duration: '9.2s', delay: '-5.5s' },
  { tone: 'gold', x: '48%', y: '18%', dx: '18px', dy: '20px', size: 4, duration: '12.5s', delay: '-9s' },
  { tone: 'red', x: '74%', y: '46%', dx: '-12px', dy: '18px', size: 4, duration: '13s', delay: '-3.5s' },
]

export function FestiveDots() {
  return (
    <div className="booking-widget-dots" aria-hidden="true">
      {DOTS.map((dot, index) => (
        <span
          key={`${dot.tone}-${index}`}
          className={`booking-widget-dot booking-widget-dot--${dot.tone}`}
          style={
            {
              '--dot-x': dot.x,
              '--dot-y': dot.y,
              '--dot-dx': dot.dx,
              '--dot-dy': dot.dy,
              '--dot-size': `${dot.size}px`,
              '--dot-duration': dot.duration,
              '--dot-delay': dot.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

export function BookingSanta() {
  return (
    <div className="booking-widget-santa" aria-hidden="true">
      <svg
        className="booking-widget-santa-svg"
        viewBox="0 0 128 128"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="booking-santa-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e04a3a" />
            <stop offset="1" stopColor="#b72c21" />
          </linearGradient>
          <linearGradient id="booking-santa-white" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e7eef0" />
          </linearGradient>
        </defs>
        <path d="M22 128c2-24 16-40 38-40s36 16 38 40z" fill="url(#booking-santa-red)" />
        <path d="M50 128v-31c4-4 12-4 16 0v31z" fill="url(#booking-santa-white)" opacity="0.96" />
        <rect x="22" y="111" width="76" height="10" fill="#1e293b" opacity="0.88" />
        <rect x="52" y="108" width="16" height="16" rx="3" fill="#f0b81f" stroke="#b7790a" strokeWidth="1.5" />
        <g className="booking-widget-santa-mitten">
          <path
            d="M86 98c11-5 18-16 22-29"
            fill="none"
            stroke="url(#booking-santa-red)"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <circle cx="108" cy="62" r="9.5" fill="url(#booking-santa-white)" stroke="#e3eaec" strokeWidth="1" />
          <path
            d="M103 55c4-8 14-8 17-1 2 4 1 8-1 11-3 4-9 4-14 1-3-2-4-6-2-11z"
            fill="url(#booking-santa-red)"
          />
          <path d="M118 49c4-2 7 0 7 4s-3 6-7 5" fill="url(#booking-santa-red)" />
        </g>
        <circle cx="35" cy="68" r="6" fill="#f3b898" />
        <circle cx="81" cy="68" r="6" fill="#f3b898" />
        <ellipse cx="58" cy="68" rx="22" ry="20" fill="#f7c9aa" />
        <path
          d="M35 68c-2 15 3 29 12 39 5 6 9 8 11 8s6-2 11-8c9-10 14-24 12-39-4 7-9 11-14 13-2 9-6 14-9 14s-7-5-9-14c-5-2-10-6-14-13z"
          fill="url(#booking-santa-white)"
          stroke="#dce5e7"
          strokeWidth="1"
        />
        <circle cx="43" cy="73" r="5" fill="#ee9b91" opacity="0.65" />
        <circle cx="73" cy="73" r="5" fill="#ee9b91" opacity="0.65" />
        <circle cx="49" cy="63" r="2.3" fill="#24312b" />
        <circle cx="67" cy="63" r="2.3" fill="#24312b" />
        <circle cx="48.2" cy="62.2" r="0.8" fill="#ffffff" />
        <circle cx="66.2" cy="62.2" r="0.8" fill="#ffffff" />
        <ellipse cx="58" cy="69" rx="5" ry="4.2" fill="#e88672" />
        <path d="M58 71c-5-5-14-6-20-1 4 6 13 8 20 4z" fill="url(#booking-santa-white)" />
        <path d="M58 71c5-5 14-6 20-1-4 6-13 8-20 4z" fill="url(#booking-santa-white)" />
        <path
          d="M33 45C37 25 53 8 76 7c16-1 28 4 39 11-15 0-26 8-33 23-17-4-33-3-49 1z"
          fill="url(#booking-santa-red)"
        />
        <path
          d="M38 41c6-13 17-22 31-26-8 8-13 17-16 29-5-1-10-2-15-3z"
          fill="#a6281f"
          opacity="0.35"
        />
        <path
          d="M29 49c0-7 7-11 13-8 4-6 12-8 19-4 6-4 14-2 17 4 6-2 12 2 12 8 0 5-4 8-9 8H38c-5 0-9-3-9-8z"
          fill="url(#booking-santa-white)"
          stroke="#e3eaec"
          strokeWidth="1"
        />
        <circle
          className="booking-widget-santa-pom"
          cx="117"
          cy="18"
          r="10"
          fill="url(#booking-santa-white)"
          stroke="#e3eaec"
          strokeWidth="1"
        />
        <path d="M20 28l2.4 5.6L28 36l-5.6 2.4L20 44l-2.4-5.6L12 36l5.6-2.4z" fill="#f0b81f" opacity="0.9" />
      </svg>
    </div>
  )
}
