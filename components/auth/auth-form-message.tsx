type AuthFormMessageProps = {
  tone?: "error" | "success" | "info";
  children: string;
};

export function AuthFormMessage({
  tone = "error",
  children,
}: AuthFormMessageProps) {
  const className =
    tone === "error"
      ? "border-destructive/30 bg-destructive/10 text-destructive"
      : tone === "success"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
        : "border-border bg-muted/60 text-muted-foreground";

  return (
    <p className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${className}`}>
      {children}
    </p>
  );
}
