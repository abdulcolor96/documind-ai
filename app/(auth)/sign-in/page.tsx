import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";
import { publicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

type SignInPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const env = getServerEnv();
  const oauthConfigured = Boolean(env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET);
  const params = await searchParams;
  const redirectTo = sanitizeCallbackUrl(
    typeof params.callbackUrl === "string" ? params.callbackUrl : null,
    publicEnv.NEXT_PUBLIC_APP_URL,
  );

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
            <h1 className="text-2xl font-semibold tracking-tight">
              DocuMind AI
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in with GitHub to access your private documents and chats.
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-card/80 p-6 shadow-sm backdrop-blur">
          <div className="space-y-4">
            {oauthConfigured ? (
              <form
                action={async () => {
                  "use server";
                  await signIn("github", { redirectTo });
                }}
              >
                <Button type="submit" className="w-full">
                  <GitHubMark className="size-4" />
                  Continue with GitHub
                </Button>
              </form>
            ) : (
              <Button type="button" className="w-full" disabled>
                <GitHubMark className="size-4" />
                Continue with GitHub
              </Button>
            )}
            <p className="text-center text-xs leading-relaxed text-muted-foreground">
              {oauthConfigured
                ? "Uses Auth.js database sessions via the Prisma adapter. No passwords are stored."
                : "Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET in .env, then restart the app to enable GitHub sign-in."}
            </p>
          </div>
        </div>

        <p className="text-center text-sm text-muted-foreground">
          <Link
            href="/api/health"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Health check
          </Link>
        </p>
      </div>
    </div>
  );
}
