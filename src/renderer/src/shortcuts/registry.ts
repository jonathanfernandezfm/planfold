export type ShortcutId =
  | 'new-plan'
  | 'focus-composer'
  | 'submit-composer'
  | 'open-settings'
  | 'quick-open'
  | 'show-shortcuts'
  | 'toggle-theme'
  | 'cancel'

export interface KeyBinding {
  /** primary key; compared case-insensitively against KeyboardEvent.key */
  key: string
  /** requires the platform "mod" key: Cmd on macOS, Ctrl elsewhere */
  mod?: boolean
  shift?: boolean
}

export type ShortcutCategory = 'Plans' | 'Navigation' | 'General'

export interface Shortcut {
  id: ShortcutId
  description: string
  category: ShortcutCategory
  binding: KeyBinding
  /** true = dispatched by the global keyboard hook; false = handled locally / informational */
  global: boolean
}

export const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform)

export const SHORTCUTS: Shortcut[] = [
  { id: 'new-plan',        description: 'New plan',                          category: 'Plans',      binding: { key: 'n', mod: true },              global: true },
  { id: 'focus-composer',  description: 'Focus the composer',                category: 'Plans',      binding: { key: 'l', mod: true },              global: true },
  { id: 'submit-composer', description: 'Generate / send plan',              category: 'Plans',      binding: { key: 'Enter', mod: true },          global: false },
  { id: 'open-settings',   description: 'Open settings',                     category: 'Navigation', binding: { key: ',', mod: true },              global: true },
  { id: 'quick-open',      description: 'Quick-open a plan',                 category: 'Navigation', binding: { key: 'k', mod: true },              global: true },
  { id: 'show-shortcuts',  description: 'Show keyboard shortcuts',           category: 'General',    binding: { key: '/', mod: true },              global: true },
  { id: 'toggle-theme',    description: 'Toggle light / dark theme',         category: 'General',    binding: { key: 'd', mod: true, shift: true }, global: true },
  { id: 'cancel',          description: 'Close dialog / cancel inline edit', category: 'General',    binding: { key: 'Escape' },                    global: false }
]

/** Does this keyboard event match the binding? `isMac` is injectable for tests. */
export function eventMatchesBinding(e: KeyboardEvent, b: KeyBinding, isMac: boolean = IS_MAC): boolean {
  const modActive = isMac ? e.metaKey : e.ctrlKey
  const otherMod = isMac ? e.ctrlKey : e.metaKey
  if (Boolean(b.mod) !== modActive) return false
  // when a mod is required, the opposite platform mod must NOT also be held
  if (b.mod && otherMod) return false
  if (Boolean(b.shift) !== e.shiftKey) return false
  return e.key.toLowerCase() === b.key.toLowerCase()
}

/** Render a binding as display tokens, e.g. ['⌘','N'] on mac, ['Ctrl','N'] elsewhere. */
export function formatBinding(b: KeyBinding, isMac: boolean = IS_MAC): string[] {
  const tokens: string[] = []
  if (b.mod) tokens.push(isMac ? '⌘' : 'Ctrl')
  if (b.shift) tokens.push(isMac ? '⇧' : 'Shift')
  tokens.push(displayKey(b.key))
  return tokens
}

function displayKey(key: string): string {
  if (key === 'Enter') return 'Enter'
  if (key === 'Escape') return 'Esc'
  return key.length === 1 ? key.toUpperCase() : key
}
