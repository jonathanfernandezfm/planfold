import { useMemo } from 'react'
import { parsePlan } from '@shared/plan-format'
import type { VaultEntry } from '@shared/ipc'
import { SingleSelect, cn } from '@ui'
import { GitBranch } from 'iconoir-react'

const STATUS_DOT: Record<string, string> = {
  doing: 'bg-doing',
  done: 'bg-done',
  todo: 'bg-todo'
}

const chip =
  'flex-none whitespace-nowrap rounded-[7px] border border-line px-2 py-[3px] font-mono text-[11.5px] text-ink-soft'

const STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' }
] as const

export function WorkspaceHeader({
  entry,
  raw,
  onSetStatus
}: {
  entry: VaultEntry
  raw: string
  onSetStatus: (path: string, status: string) => void
}): JSX.Element {
  const meta = useMemo(() => parsePlan(raw).meta, [raw])

  const repoEntries = useMemo<string[]>(() => {
    const v = meta.repos
    if (Array.isArray(v)) {
      return v.filter((x): x is string => typeof x === 'string' && x.length > 0)
    }
    if (typeof v === 'string' && v.trim().length > 0) {
      return v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
    return []
  }, [meta.repos])

  const dotClass = STATUS_DOT[entry.status] ?? STATUS_DOT.todo
  const statusLabel = STATUS_OPTIONS.find((s) => s.value === entry.status)?.label ?? entry.status

  return (
    <div className="topbar flex w-full flex-none flex-nowrap items-center gap-2 overflow-hidden border-b border-line bg-paper px-5 py-2 text-[12.5px]">
      <span className="overflow-hidden text-ellipsis whitespace-nowrap text-ink-soft [&_b]:font-medium [&_b]:text-ink">
        {entry.folder ? (
          <>
            {entry.folder} / <b>{entry.title}</b>
          </>
        ) : (
          <b>{entry.title}</b>
        )}
      </span>

      <SingleSelect
        ariaLabel={`Status: ${statusLabel}. Change status`}
        value={entry.status}
        onValueChange={(v) => onSetStatus(entry.path, v)}
        align="start"
        showCheck
        options={STATUS_OPTIONS.map((s) => ({
          value: s.value,
          label: s.label,
          icon: (
            <span
              className={cn(
                'h-[7px] w-[7px] flex-none rounded-full',
                STATUS_DOT[s.value] ?? STATUS_DOT.todo
              )}
              aria-hidden
            />
          )
        }))}
        trigger={
          <button
            type="button"
            className="inline-flex flex-none cursor-pointer items-center gap-[5px] rounded-[20px] border border-line bg-card px-[9px] py-[3px] font-[inherit] text-[11.5px] font-medium text-ink-soft hover:border-ink-soft hover:text-ink"
            aria-label={`Status: ${statusLabel}. Change status`}
          >
            <span className={cn('h-[7px] w-[7px] flex-none rounded-full', dotClass)} />
            {statusLabel}
          </button>
        }
      />

      {meta.version != null && <span className={chip}>v{meta.version}</span>}

      <span className="flex-1" />

      {meta.repo && <span className={chip}>{meta.repo}</span>}
      {meta.branch && (
        <span className={cn(chip, 'inline-flex items-center gap-[3px]')}>
          <GitBranch width={13} height={13} aria-hidden /> {meta.branch}
        </span>
      )}
      {repoEntries.map((entry, i) => {
        const at = entry.lastIndexOf('@')
        const alias = at > 0 ? entry.slice(0, at) : entry
        const branch = at > 0 ? entry.slice(at + 1) : null
        return (
          <span
            key={`repo-${i}-${entry}`}
            className={cn(chip, branch ? 'inline-flex items-center gap-[3px]' : '')}
          >
            <span>{alias}</span>
            {branch && (
              <>
                <span className="mx-[2px] text-line">/</span>
                <GitBranch width={13} height={13} aria-hidden />
                <span>{branch}</span>
              </>
            )}
          </span>
        )
      })}
      {meta.sources && meta.sources.length > 0 && (
        <span className={chip}>{meta.sources.length} sources</span>
      )}
    </div>
  )
}
