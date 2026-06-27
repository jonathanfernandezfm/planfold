import { type Editor } from '@tiptap/core'
import { Bold, Italic, Code, List, Quote } from 'iconoir-react'

interface ProseToolbarProps {
  editor: Editor | null
}

interface ButtonDef {
  label: string
  ariaLabel: string
  icon?: React.ReactNode
  onMouseDown: (e: React.MouseEvent) => void
  isActive: boolean
}

export function ProseToolbar({ editor }: ProseToolbarProps): JSX.Element | null {
  if (!editor) return null

  const buttons: ButtonDef[] = [
    {
      label: 'B',
      ariaLabel: 'Bold',
      icon: <Bold width={14} height={14} strokeWidth={2.5} />,
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleBold().run()
      },
      isActive: editor.isActive('bold')
    },
    {
      label: 'I',
      ariaLabel: 'Italic',
      icon: <Italic width={14} height={14} strokeWidth={2.5} />,
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleItalic().run()
      },
      isActive: editor.isActive('italic')
    },
    {
      label: '</>',
      ariaLabel: 'Inline code',
      icon: <Code width={14} height={14} strokeWidth={2} />,
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleCode().run()
      },
      isActive: editor.isActive('code')
    },
    {
      label: 'H1',
      ariaLabel: 'Heading 1',
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleHeading({ level: 1 }).run()
      },
      isActive: editor.isActive('heading', { level: 1 })
    },
    {
      label: 'H2',
      ariaLabel: 'Heading 2',
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleHeading({ level: 2 }).run()
      },
      isActive: editor.isActive('heading', { level: 2 })
    },
    {
      label: 'List',
      ariaLabel: 'Bullet list',
      icon: <List width={14} height={14} strokeWidth={2} />,
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleBulletList().run()
      },
      isActive: editor.isActive('bulletList')
    },
    {
      label: '"',
      ariaLabel: 'Blockquote',
      icon: <Quote width={14} height={14} strokeWidth={2} />,
      onMouseDown: (e) => {
        e.preventDefault()
        editor.chain().focus().toggleBlockquote().run()
      },
      isActive: editor.isActive('blockquote')
    }
  ]

  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-line bg-card p-1 shadow-composer">
      {buttons.map((btn) => (
        <button
          key={btn.ariaLabel}
          type="button"
          aria-label={btn.ariaLabel}
          aria-pressed={btn.isActive}
          onMouseDown={btn.onMouseDown}
          className={[
            'flex items-center justify-center rounded px-1.5 py-0.5 text-xs font-medium transition border-none',
            btn.isActive
              ? 'bg-accent-soft text-accent active:scale-95'
              : 'text-ink-soft hover:bg-hover hover:text-ink active:bg-accent-soft active:text-accent active:scale-95'
          ].join(' ')}
        >
          {btn.icon ?? btn.label}
        </button>
      ))}
    </div>
  )
}
