import * as React from "react"
import { AlertTriangle, CircleAlert, Info } from "lucide-react"
import { cn } from "@/lib/utils"

const TONES = {
  warning: { box: "border-amber-500/30 bg-amber-500/10", icon: "text-amber-600 dark:text-amber-400", Icon: AlertTriangle },
  error: { box: "border-destructive/30 bg-destructive/10", icon: "text-destructive", Icon: CircleAlert },
  info: { box: "border-border bg-muted/50", icon: "text-muted-foreground", Icon: Info },
} as const

interface CalloutProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  tone?: keyof typeof TONES
  title?: React.ReactNode
  /** Buttons or links on the right. */
  action?: React.ReactNode
}

/** The one banner for warnings, errors and notes, on every page. */
export function Callout({ tone = "warning", title, action, children, className, ...props }: CalloutProps) {
  const t = TONES[tone]
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", t.box, className)} {...props}>
      <t.Icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.icon)} />
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium">{title}</div>}
        {children && <div className={cn("text-xs text-muted-foreground", title && "mt-0.5")}>{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}
