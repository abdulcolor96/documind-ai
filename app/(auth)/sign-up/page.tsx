import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = {
  title: "Sign up",
};

export const instant = false;

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your account"
      description="Register with email and password. GitHub accounts are separate unless you link them while signed in."
      footer={
        <Link
          href="/sign-in"
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          Back to sign in
        </Link>
      }
    >
      <SignUpForm />
    </AuthShell>
  );
}
