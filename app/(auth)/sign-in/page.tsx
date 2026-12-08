import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { EmailLoginForm } from "@/components/auth/email-login-form";
import { GitHubMark } from "@/components/auth/github-mark";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";
import { publicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { enterDemoAction, githubSignInAction } from "@/server/auth/actions";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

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
    <AuthShell
      title="Sign in"
      description="Continue with GitHub, email, or explore the shared demo workspace."
      footer={
        <Link
          href="/api/health"
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          Health check
        </Link>
      }
    >
      <div className="space-y-5">
        {oauthConfigured ? (
          <form
            action={async () => {
              "use server";
              await githubSignInAction(redirectTo);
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

        {!oauthConfigured ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET to enable GitHub sign-in.
          </p>
        ) : null}

        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            or
          </span>
          <Separator className="flex-1" />
        </div>

        <EmailLoginForm callbackUrl={redirectTo} />

        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            or
          </span>
          <Separator className="flex-1" />
        </div>

        <form action={enterDemoAction}>
          <Button type="submit" variant="outline" className="w-full">
            Try Demo Workspace
          </Button>
        </form>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          Demo is read-only and uses a shared seeded workspace. No demo password
          is published.
        </p>
      </div>
    </AuthShell>
  );
}
