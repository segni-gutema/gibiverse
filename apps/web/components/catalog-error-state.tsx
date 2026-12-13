import { AlertCircle, RefreshCw } from "lucide-react"
import { Button } from "@gibiverse/ui/components/button"

export type CatalogErrorStateProps = {
  title: string
  description: string
  retryHref: string
  testId?: string
}

export function CatalogErrorState({
  title,
  description,
  retryHref,
  testId = "catalog-error-state",
}: CatalogErrorStateProps) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-6 py-10"
    >
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
      </div>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      <Button
        variant="outline"
        size="sm"
        render={<a href={retryHref} />}
        nativeButton={false}
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  )
}
