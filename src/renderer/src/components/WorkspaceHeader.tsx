import { useMemo } from 'react'
import { parsePlan } from '@shared/plan-format'
import type { VaultEntry } from '@shared/ipc'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@ui'
import { GitBranch } from 'iconoir-react'

const STATUS_COLORS: Record<string, string> = {
  doing: 'var(--doing)',
  done: 'var(--done)',
  todo: 'var(--todo)',
}

const STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' }
] as const

export function WorkspaceHeader({
  entry,
  raw,
  onSetStatus,
}: {
  entry: VaultEntry
  raw: string
  onSetStatus: (path: string, status: string) => void
}): JSX.Element {
  const meta = useMemo(() => parsePlan(raw).meta, [raw])

  const dotColor = STATUS_COLORS[entry.status] ?? STATUS_COLORS.todo

  return (
    <div className="topbar">
      <span className="crumb">
        {entry.folder ? (
          <>
            {entry.folder} / <b>{entry.title}</b>
          </>
        ) : (
          <b>{entry.title}</b>
        )}
      </span>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="pill status-pill"
            aria-label={`Status: ${entry.status}. Change status`}
          >
            <span className="s" style={{ background: dotColor }} />
            {entry.status}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {STATUS_OPTIONS.map((s) => (
            <DropdownMenuItem
              key={s.value}
              active={entry.status === s.value}
              onSelect={() => onSetStatus(entry.path, s.value)}
            >
              <span className={'rstat ' + s.value} aria-hidden />
              {s.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {meta.version != null && (
        <span className="chip">v{meta.version}</span>
      )}

      <span className="topbar-spacer" />

      {meta.repo && <span className="chip">{meta.repo}</span>}
      {meta.branch && <span className="chip" style={{ display:'inline-flex', alignItems:'center', gap:3 }}><GitBranch width={13} height={13} aria-hidden /> {meta.branch}</span>}
      {meta.sources && meta.sources.length > 0 && (
        <span className="chip">{meta.sources.length} sources</span>
      )}
    </div>
  )
}
