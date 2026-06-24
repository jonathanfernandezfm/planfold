import type { VaultEntry } from '@shared/ipc'

export function VaultTree({
  entries,
  selectedPath,
  onSelect
}: {
  entries: VaultEntry[]
  selectedPath: string | null
  onSelect: (path: string) => void
}): JSX.Element {
  const folders = new Map<string, VaultEntry[]>()
  for (const entry of entries) {
    const key = entry.folder || '(root)'
    const list = folders.get(key) ?? []
    list.push(entry)
    folders.set(key, list)
  }

  return (
    <nav className="tree">
      {[...folders.entries()].map(([folder, items]) => (
        <div key={folder}>
          <div className="trow folder">
            <span className="name">{folder}</span>
          </div>
          <div className="children">
            {items.map((entry) => (
              <button
                key={entry.path}
                type="button"
                className={'trow' + (entry.path === selectedPath ? ' on' : '')}
                onClick={() => onSelect(entry.path)}
              >
                <span className="name">{entry.title}</span>
                <span className={'rstat ' + entry.status}>{entry.status}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}
