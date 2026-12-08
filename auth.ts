import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";

import { shouldUseSecureAuthCookies } from "@/lib/auth/session-cookie";
import { prisma } from "@/lib/prisma";
import { toPublicSession } from "@/lib/security/session-dto";

const useSecureCookies = shouldUseSecureAuthCookies();

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: "database",
  },
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
    }),
  ],
  pages: {
    signIn: "/sign-in",
  },
  useSecureCookies,
  cookies: {
    sessionToken: {
      name: `${useSecureCookies ? "__Secure-" : ""}authjs.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
  },
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) {
        return true;
      }

      const existing = await prisma.user.findUnique({
        where: { email: user.email },
        select: {
          id: true,
          isDemo: true,
          passwordHash: true,
          accounts: {
            where: { provider: "github" },
            select: { id: true },
            take: 1,
          },
        },
      });

      if (!existing) {
        return true;
      }

      // Shared demo identity must never receive OAuth links.
      if (existing.isDemo) {
        return false;
      }

      // Do not auto-link GitHub to a credentials-only account by email match.
      if (
        account?.provider === "github" &&
        existing.passwordHash &&
        existing.accounts.length === 0
      ) {
        return false;
      }

      return true;
    },
    session({ session, user }) {
      const publicSession = toPublicSession({
        expires: session.expires,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          isDemo: Boolean((user as { isDemo?: boolean | null }).isDemo),
        },
      });

      if (!publicSession) {
        throw new Error(
          "Unable to construct a public Auth.js session DTO; refusing to return adapter session fields.",
        );
      }

      return publicSession;
    },
  },
  trustHost: true,
});
