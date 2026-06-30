// Consistent page title block used at the top of every page.
export function PageHeader({ title, subtitle, icon: Icon, actions }) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {Icon ? (
          <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-elevated text-accent">
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-0.5 text-sm text-text-secondary">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}
