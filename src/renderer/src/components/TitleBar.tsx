export function TitleBar(): JSX.Element {
  return (
    <div
      className="titlebar h-10 w-full flex-none border-b border-line bg-paper [-webkit-app-region:drag] [app-region:drag]"
      role="separator"
      aria-label="Window drag region"
    />
  )
}
