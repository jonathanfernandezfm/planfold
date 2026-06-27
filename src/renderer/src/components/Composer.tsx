import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Effort } from '@shared/agent'
import type { CommandInfo } from '@shared/ipc'
import {
  Button,
  SingleSelect,
  Popover,
  PopoverTrigger,
  PopoverContent,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Textarea,
  cn
} from '@ui'
import { useSettings } from '../settings/useSettings'
import type { RepoRef } from '../settings/useSettings'
import { EFFORTS, DEFAULT_MODEL, modelExists } from '../models'
import { ModelSelect } from './ModelSelect'
import {
  CommandAutocomplete,
  filterCommands,
  insertCommand,
  parseCommandQuery
} from './CommandAutocomplete'
import { GitBranch, Check } from 'iconoir-react'

export interface ComposerConfig {
  task: string
  model: string
  effort: Effort
  repos: RepoRef[]
}

export interface ComposerHandle {
  focus: () => void
}

export const Composer = forwardRef<
  ComposerHandle,
  {
    mode: 'create' | 'revise'
    busy?: boolean
    onSubmit: (config: ComposerConfig) => void
    initialRepos?: RepoRef[]
    planKey?: string | null
    onOpenRepoSettings: () => void
  }
>(function Composer(
  { mode, busy, onSubmit, initialRepos, planKey, onOpenRepoSettings },
  ref
): JSX.Element {
  const [task, setTask] = useState('')
  const [model, setModel] = useState(DEFAULT_MODEL)
  const [effort, setEffort] = useState<Effort>('medium')
  const [selectedRepos, setSelectedRepos] = useState<RepoRef[]>([])
  const initialReposRef = useRef<RepoRef[] | undefined>(initialRepos)
  initialReposRef.current = initialRepos
  const taRef = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => ({ focus: () => taRef.current?.focus() }), [])

  // Autocomplete state
  const [commands, setCommands] = useState<CommandInfo[]>([])
  const [caretPos, setCaretPos] = useState(0)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const [dismissed, setDismissed] = useState(false)

  // Branch picker state per-repo (keyed by repo id)
  const [branchPickerOpenId, setBranchPickerOpenId] = useState<string | null>(null)
  const [repoBranches, setRepoBranches] = useState<Record<string, string[]>>({})
  const [repoBranchesLoading, setRepoBranchesLoading] = useState<Record<string, boolean>>({})

  // Fetch the command list once on mount; never block typing if it fails.
  useEffect(() => {
    let cancelled = false
    window.planfold
      .listCommands()
      .then((list) => {
        if (!cancelled) setCommands(list)
      })
      .catch(() => {
        // keep []
      })
    return () => {
      cancelled = true
    }
  }, [])

  const { settings } = useSettings()

  useEffect(() => {
    setModel(modelExists(settings.defaultModel) ? settings.defaultModel : DEFAULT_MODEL)
    setEffort(settings.defaultEffort)
  }, [settings.defaultModel, settings.defaultEffort])

  // Re-seed selection when switching plans.
  // New plan (planKey null) => empty (not selected by default).
  useEffect(() => {
    setSelectedRepos(initialReposRef.current ?? [])
  }, [planKey])

  // auto-grow (not resizable)
  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`
  }, [task])

  const configured = settings.repositories

  const toggleRepo = (repo: RepoRef): void => {
    setSelectedRepos((prev) => {
      const exists = prev.some((r) => r.id === repo.id)
      if (exists) return prev.filter((r) => r.id !== repo.id)
      return [...prev, { ...repo }]
    })
  }

  const removeRepo = (id: string): void => {
    setSelectedRepos((prev) => prev.filter((r) => r.id !== id))
  }

  const updateRepoBranch = (id: string, branch: string): void => {
    setSelectedRepos((prev) => prev.map((r) => (r.id === id ? { ...r, branch } : r)))
  }

  const openBranchPicker = (repo: RepoRef): void => {
    setBranchPickerOpenId(repo.id)
    if (!repoBranches[repo.id] && repo.path) {
      setRepoBranchesLoading((prev) => ({ ...prev, [repo.id]: true }))
      window.planfold
        .listBranches(repo.path)
        .then((branches) => {
          setRepoBranches((prev) => ({ ...prev, [repo.id]: branches }))
        })
        .catch(() => {
          setRepoBranches((prev) => ({ ...prev, [repo.id]: [] }))
        })
        .finally(() => {
          setRepoBranchesLoading((prev) => ({ ...prev, [repo.id]: false }))
        })
    }
  }

  const trimmed = task.trim()
  const canSubmit = trimmed !== '' && !busy
  const submit = (): void => {
    if (!canSubmit) return
    onSubmit({ task: trimmed, model, effort, repos: selectedRepos })
    setTask('')
  }

  // Derive the active autocomplete token from the text before the caret.
  const activeQuery = parseCommandQuery(task.slice(0, caretPos))
  const filtered = activeQuery ? filterCommands(commands, activeQuery) : []
  const dropdownVisible = activeQuery !== null && filtered.length > 0 && !dismissed

  // Reset highlight + dismissal whenever the active token changes.
  useEffect(() => {
    setHighlightedIndex(0)
    setDismissed(false)
  }, [activeQuery])

  const selectCommand = (cmd: CommandInfo): void => {
    const { text, newCaretPos } = insertCommand(task, caretPos, cmd.name)
    setTask(text)
    setCaretPos(newCaretPos)
    setDismissed(true)
    setHighlightedIndex(0)
    requestAnimationFrame(() => {
      const ta = taRef.current
      if (ta) {
        ta.focus()
        ta.setSelectionRange(newCaretPos, newCaretPos)
      }
    })
  }

  const syncCaret = (): void => {
    const ta = taRef.current
    if (!ta) return
    setCaretPos(ta.selectionStart ?? task.length)
  }

  const placeholder =
    mode === 'create' ? 'Describe the task to plan…' : 'Ask AI to change this plan…'
  const submitLabel = busy ? 'Working…' : mode === 'create' ? 'Generate' : 'Send'

  return (
    <div className="sticky bottom-0 w-full bg-[linear-gradient(180deg,var(--paper-transparent),var(--paper)_34%)] px-7 pb-[18px] pt-[14px]">
      <div
        className={cn(
          'flex flex-col gap-2 rounded-2xl border border-line bg-card px-3 pb-2.5 pt-3 shadow-composer transition-shadow duration-150',
          'focus-within:border-focus focus-within:shadow-composer-focus',
          busy && 'opacity-75'
        )}
      >
        <div className="relative">
          {dropdownVisible && (
            <CommandAutocomplete
              commands={filtered}
              highlightedIndex={highlightedIndex}
              onSelect={selectCommand}
              onHighlight={setHighlightedIndex}
            />
          )}
          <Textarea
            ref={taRef}
            className="w-full min-h-[24px] max-h-[200px] resize-none border-none bg-transparent px-1.5 py-1 font-ui text-[15px] leading-[1.5] text-ink outline-none"
            rows={1}
            placeholder={placeholder}
            value={task}
            disabled={busy}
            onChange={(e) => {
              setTask(e.target.value)
              // Use the value length as the caret fallback: jsdom's selectionStart
              // is unreliable after programmatic fireEvent.change and real typing
              // happens at the end of the string in typical use.
              setCaretPos(e.target.selectionStart || e.target.value.length)
            }}
            onKeyUp={syncCaret}
            onClick={syncCaret}
            onKeyDown={(e) => {
              // Cmd/Ctrl+Enter always submits, even with the dropdown open.
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                submit()
                return
              }
              if (dropdownVisible) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setHighlightedIndex((i) => (i + 1) % filtered.length)
                  return
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setHighlightedIndex((i) => (i - 1 + filtered.length) % filtered.length)
                  return
                }
                if (e.key === 'Enter' || e.key === 'Tab') {
                  e.preventDefault()
                  const cmd = filtered[highlightedIndex] ?? filtered[0]
                  if (cmd) selectCommand(cmd)
                  return
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setDismissed(true)
                  return
                }
              }
            }}
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            <ModelSelect value={model} onValueChange={setModel} ariaLabel="Model" />
            <SingleSelect
              ariaLabel="Thinking effort"
              value={effort}
              onValueChange={(v) => setEffort(v as Effort)}
              options={EFFORTS.map((e) => ({ value: e, label: e }))}
            />

            {/* Inline repo chips — right of effort select */}
            {selectedRepos.map((repo) => (
              <Popover
                key={repo.id}
                open={branchPickerOpenId === repo.id}
                onOpenChange={(open) => {
                  if (!open) {
                    setBranchPickerOpenId((current) => (current === repo.id ? null : current))
                  }
                }}
              >
                <PopoverTrigger asChild>
                  <span
                    data-repo-branch-trigger
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[7px] border border-line px-2 py-[3px] font-mono text-[11px] text-ink-soft hover:border-ink-soft hover:text-ink"
                    onClick={() => openBranchPicker(repo)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') openBranchPicker(repo)
                    }}
                    aria-label={`${repo.alias}${repo.branch ? ` on ${repo.branch}` : ''}, click to change branch`}
                  >
                    <span>{repo.alias}</span>
                    {repo.branch && (
                      <>
                        <span className="text-line mx-0.5">/</span>
                        <GitBranch width={10} height={10} aria-hidden />
                        <span>{repo.branch}</span>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${repo.alias}`}
                      className="ml-0.5 flex h-[14px] w-[14px] cursor-pointer items-center justify-center rounded border-none bg-transparent text-ink-soft hover:text-ink"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeRepo(repo.id)
                      }}
                    >
                      ×
                    </button>
                  </span>
                </PopoverTrigger>
                <PopoverContent
                  className="min-w-[160px]"
                  onInteractOutside={(e) => {
                    if ((e.target as HTMLElement).closest('[data-repo-branch-trigger]')) {
                      e.preventDefault()
                    }
                  }}
                >
                  <div className="px-2 pb-1 pt-0.5 font-ui text-[11px] font-medium text-ink-soft">
                    Branch for {repo.alias}
                  </div>
                  {!repo.path ? (
                    <div className="px-2 py-1 font-mono text-[11px] text-ink-soft">
                      Not a git repository
                    </div>
                  ) : repoBranchesLoading[repo.id] ? (
                    <div className="px-2 py-1 font-mono text-[11px] text-ink-soft">Checking…</div>
                  ) : (repoBranches[repo.id] ?? []).length === 0 ? (
                    <div className="px-2 py-1 font-mono text-[11px] text-ink-soft">
                      Not a git repository
                    </div>
                  ) : (
                    <div className="max-h-[240px] overflow-y-auto">
                      {(repoBranches[repo.id] ?? []).map((b) => (
                        <button
                          key={b}
                          type="button"
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-1.5 rounded-lg border-none bg-transparent px-2 py-1.5 text-left font-mono text-[11px] text-ink hover:bg-hover',
                            repo.branch === b && 'text-accent'
                          )}
                          onClick={() => {
                            updateRepoBranch(repo.id, b)
                            setBranchPickerOpenId(null)
                          }}
                        >
                          {repo.branch === b && <Check width={11} height={11} aria-hidden />}
                          {b}
                        </button>
                      ))}
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            ))}

            {/* Repositories dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 bg-rail px-[11px] py-[5px] font-ui text-xs text-ink-soft hover:bg-hover hover:text-ink"
                >
                  Repositories{selectedRepos.length ? ` (${selectedRepos.length})` : ''}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start">
                {configured.length === 0 ? (
                  <div className="px-2.5 py-1.5 font-ui text-[12.5px] text-ink-soft">
                    No repositories configured
                  </div>
                ) : (
                  configured.map((repo) => {
                    const isSelected = selectedRepos.some((r) => r.id === repo.id)
                    return (
                      <DropdownMenuItem
                        key={repo.id}
                        className="flex items-center gap-2"
                        onSelect={() => toggleRepo(repo)}
                      >
                        <span
                          className={cn(
                            'flex h-[14px] w-[14px] items-center justify-center rounded border border-line text-accent',
                            isSelected && 'bg-accent border-accent text-paper'
                          )}
                        >
                          {isSelected && <Check width={10} height={10} aria-hidden />}
                        </span>
                        <span className="font-mono text-[12px]">{repo.alias}</span>
                      </DropdownMenuItem>
                    )
                  })
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="flex items-center gap-1.5 font-medium text-accent"
                  onSelect={() => onOpenRepoSettings()}
                >
                  Add repositories…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Button
            type="button"
            variant="primary"
            className="bg-accent px-[18px] py-2 font-semibold transition active:translate-y-px disabled:cursor-default disabled:opacity-40 border-none"
            disabled={!canSubmit}
            onClick={submit}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
})
