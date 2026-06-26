import type { ProviderId } from '../../models'

export interface ProviderIconProps {
  provider: ProviderId
  size?: number
  className?: string
}

/**
 * Brand mark per provider. Uses `currentColor` so it follows text color in both
 * themes. If a path renders incorrectly, replace only the `<path d="...">` with
 * the official simple-path SVG from the provider's brand kit.
 */
export function ProviderIcon({ provider, size = 14, className }: ProviderIconProps): JSX.Element {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    'aria-hidden': true as const,
    className
  }
  if (provider === 'claude') {
    return (
      <svg {...common}>
        {/* Claude/Anthropic sunburst placeholder — swap for the official path if needed */}
        <path d="M12 2l1.6 6.4L20 12l-6.4 1.6L12 20l-1.6-6.4L4 12l6.4-1.6z" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      {/* OpenAI mark placeholder — swap for the official path if needed */}
      <path d="M12 2l8.5 4.9v10.2L12 22 3.5 17.1V6.9z" />
    </svg>
  )
}
