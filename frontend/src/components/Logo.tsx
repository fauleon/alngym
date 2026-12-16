import { useId } from 'react'

/** Marca do app: "A" com barra em forma de halter sobre o gradiente da marca. */
export function Logo({ size = 54, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`lg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6a4cff" />
          <stop offset="0.55" stopColor="#4f7bff" />
          <stop offset="1" stopColor="#22c3ff" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="24" fill={`url(#lg${id})`} />
      <path d="M28 76 L50 22 L72 76" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="34" y1="58" x2="66" y2="58" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <rect x="24" y="49" width="9" height="18" rx="3" fill="#fff" />
      <rect x="67" y="49" width="9" height="18" rx="3" fill="#fff" />
    </svg>
  )
}
