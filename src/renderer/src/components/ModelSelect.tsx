import { Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@ui'
import { NavArrowDown } from 'iconoir-react'
import { PROVIDERS, modelLabel, providerOfModel, type ProviderId, type ProviderModel } from '../models'
import { ProviderIcon } from './icons/ProviderIcon'

export interface ModelSelectProps {
  value: string
  onValueChange: (id: string) => void
  ariaLabel: string
  /** Providers to visually flag as not-configured (no ready transport). */
  unusableProviders?: Set<ProviderId>
  /**
   * Dynamically discovered OpenCode model IDs (e.g. "openai/gpt-4o").
   * When provided, replaces the static OpenCode placeholder model with these.
   * Falls back to the static `{ id: 'opencode', label: 'OpenCode' }` if empty.
   */
  openCodeModels?: string[]
}

export function ModelSelect({
  value,
  onValueChange,
  ariaLabel,
  unusableProviders,
  openCodeModels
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

          // For OpenCode, use dynamic models if provided and non-empty
          let models: ProviderModel[]
          if (p.id === 'opencode' && openCodeModels && openCodeModels.length > 0) {
            models = openCodeModels.map((id) => ({
              id,
              label: id
            }))
          } else {
            models = p.models
          }

          return (
            <div key={p.id}>
              <div
                role="presentation"
                className="flex items-center gap-1.5 px-2.5 pb-0.5 pt-2 text-[10px] uppercase tracking-[0.07em] text-ink-soft"
              >
                {p.label}
                {unusable && <span className="text-danger">· not configured</span>}
              </div>
              {models.map((m) => (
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
