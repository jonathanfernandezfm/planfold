import { cn } from '@ui'
import type { CommandInfo } from '@shared/ipc'

/** Max items shown in the dropdown to keep it snappy. */
const MAX_RESULTS = 20

/**
 * Extract the active slash-command token from `text` (the substring up to the
 * caret). Returns the token including its leading `/` (e.g. `/wri`), or null if
 * the caret is not immediately after a `/<word-chars>` token at a word boundary.
 */
export function parseCommandQuery(text: string): string | null {
  const m = text.match(/(^|\s)(\/[\w-]*)$/)
  return m ? m[2] : null
}

/** Filter commands whose name starts with `query` (case-insensitive). */
export function filterCommands(commands: CommandInfo[], query: string): CommandInfo[] {
  const q = query.toLowerCase()
  return commands.filter((c) => c.name.toLowerCase().startsWith(q)).slice(0, MAX_RESULTS)
}

/**
 * Build the next textarea value after inserting `name` in place of the active
 * `/<chars>` token at the caret, preserving the text after the caret. Returns
 * the new text and the caret offset to place right after the command + space.
 */
export function insertCommand(
  task: string,
  caretPos: number,
  name: string
): { text: string; newCaretPos: number } {
  const before = task.slice(0, caretPos)
  const after = task.slice(caretPos)
  const match = before.match(/(^|\s)(\/[\w-]*)$/)
  if (!match || match.index === undefined) return { text: task, newCaretPos: caretPos }
  // Keep everything up to and including the leading "^" or whitespace, then
  // replace the trailing `/token` with the chosen command + a trailing space.
  const prefixEnd = match.index + match[1].length
  const inserted = `${name} `
  const text = `${before.slice(0, prefixEnd)}${inserted}${after}`
  return { text, newCaretPos: prefixEnd + inserted.length }
}

export interface CommandAutocompleteProps {
  commands: CommandInfo[]
  highlightedIndex: number
  onSelect: (cmd: CommandInfo) => void
  onHighlight: (index: number) => void
}

/**
 * Renders the (already-filtered) command list as an absolutely-positioned
 * listbox meant to sit above the composer textarea. Purely presentational —
 * keyboard navigation and filtering live in the parent.
 */
export function CommandAutocomplete({
  commands,
  highlightedIndex,
  onSelect,
  onHighlight
}: CommandAutocompleteProps): JSX.Element | null {
  if (commands.length === 0) return null
  return (
    <div
      role="listbox"
      aria-label="Slash commands"
      className="absolute bottom-full left-0 z-40 mb-1 max-h-[220px] w-full overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-popover"
    >
      {commands.map((cmd, i) => (
        <button
          key={`${cmd.source}:${cmd.name}`}
          type="button"
          role="option"
          aria-selected={i === highlightedIndex}
          // preventDefault so the textarea does not blur before the click lands
          onMouseDown={(e) => {
            e.preventDefault()
            onSelect(cmd)
          }}
          onMouseEnter={() => onHighlight(i)}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left',
            i === highlightedIndex ? 'bg-hover' : 'bg-transparent'
          )}
        >
          <span className="shrink-0 font-mono text-[13px] text-ink">{cmd.name}</span>
          {cmd.description && (
            <span className="flex-1 truncate font-ui text-xs text-ink-soft">
              {cmd.description}
            </span>
          )}
          <span className="shrink-0 rounded-md bg-rail px-1.5 py-0.5 font-ui text-[10px] uppercase tracking-wide text-ink-soft">
            {cmd.source}
          </span>
          {cmd.agent && cmd.agent !== 'claude' && (
            <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 font-ui text-[10px] uppercase tracking-wide text-accent">
              {cmd.agent}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
