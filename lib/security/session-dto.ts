/**
 * Public session payload returned by Auth.js. Never include database
 * sessionToken or other credentials in the browser-visible JSON.
 */
export type PublicSessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  isDemo: boolean;
};

export type PublicSession = {
  user: PublicSessionUser;
  expires: string;
};

export function toPublicSession(input: {
  expires?: string | Date | null;
  user?: {
    id?: string | null;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    isDemo?: boolean | null;
  } | null;
}): PublicSession | null {
  if (!input.user?.id || !input.expires) {
    return null;
  }

  const expires =
    input.expires instanceof Date
      ? input.expires.toISOString()
      : String(input.expires);

  return {
    expires,
    user: {
      id: input.user.id,
      name: input.user.name ?? null,
      email: input.user.email ?? null,
      image: input.user.image ?? null,
      isDemo: Boolean(input.user.isDemo),
    },
  };
}
