import { BookOpenIcon } from "lucide-react";
import type { ReactNode } from "react";

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,oklch(0.92_0.01_250),transparent_55%),radial-gradient(ellipse_at_bottom_right,oklch(0.94_0.01_90),transparent_45%)] dark:bg-[radial-gradient(ellipse_at_top,oklch(0.28_0.02_250),transparent_55%),radial-gradient(ellipse_at_bottom_right,oklch(0.22_0.01_90),transparent_45%)]"
      />

      <div className="relative w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-foreground text-background shadow-sm">
            <BookOpenIcon className="size-5" aria-hidden />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">DocuMind AI</h1>
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>

        <div className="rounded-xl border bg-card/80 p-6 shadow-sm backdrop-blur">
          {children}
        </div>

        {footer ? (
          <div className="text-center text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
