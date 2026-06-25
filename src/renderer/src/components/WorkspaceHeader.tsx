import { useMemo } from 'react'
import { parsePlan } from '@shared/plan-format'
import type { VaultEntry } from '@shared/ipc'

const STATUS_COLORS: Record<string, string> = {
  doing: 'var(--doing)',
  done: 'var(--done)',
  todo: 'var(--todo)',
}

export function WorkspaceHeader({
  entry,
  raw,
}: {
  entry: VaultEntry
  raw: string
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

      <span className="pill">
        <span className="s" style={{ background: dotColor }} />
        {entry.status}
      </span>

      {meta.version != null && (
        <span className="chip">v{meta.version}</span>
      )}

      <span className="topbar-spacer" />

      {meta.repo && <span className="chip">{meta.repo}</span>}
      {meta.branch && <span className="chip">⎇ {meta.branch}</span>}
      {meta.sources && meta.sources.length > 0 && (
        <span className="chip">{meta.sources.length} sources</span>
      )}
    </div>
  )
}
