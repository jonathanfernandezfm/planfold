import { Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@ui'
import { NavArrowDown } from 'iconoir-react'
import { PROVIDERS, modelLabel, providerOfModel, type ProviderId } from '../models'
import { ProviderIcon } from './icons/ProviderIcon'

export interface ModelSelectProps {
  value: string
  onValueChange: (id: string) => void
  ariaLabel: string
  /** Providers to visually flag as not-configured (no ready transport). */
  unusableProviders?: Set<ProviderId>
}

export function ModelSelect({
  value,
  onValueChange,
  ariaLabel,
  unusableProviders
}: ModelSelectProps): JSX.Element {
  const valueProvider = providerOfModel(value)?.id
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" title={ariaLabel}>
          {valueProvider && <ProviderIcon provider={valueProvider} size={13} />}
          {modelLabel(value)}
          <NavArrowDown width={11} height={11} aria-hidden className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {PROVIDERS.map((p) => {
          const unusable = unusableProviders?.has(p.id) ?? false
          return (
            <div key={p.id}>
              <div
                role="presentation"
                className="flex items-center gap-1.5 px-2.5 pb-0.5 pt-2 text-[10px] uppercase tracking-[0.07em] text-ink-soft"
              >
                <ProviderIcon provider={p.id} size={11} />
                {p.label}
                {unusable && <span className="text-danger">· not configured</span>}
              </div>
              {p.models.map((m) => (
                <DropdownMenuItem
                  key={m.id}
                  active={m.id === value}
                  onSelect={() => onValueChange(m.id)}
                >
                  <span className="inline-flex items-center gap-2">
                    <ProviderIcon provider={p.id} size={13} />
                    {m.label}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
