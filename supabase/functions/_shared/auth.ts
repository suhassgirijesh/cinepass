export const ALLOWED_AUTH_PROVIDERS = new Set(["google", "apple"]);

type AuthUserLike = {
  app_metadata?: {
    provider?: unknown;
    providers?: unknown;
  } | null;
} | null | undefined;

export function hasAllowedAuthProvider(user: AuthUserLike): boolean {
  const primaryProvider = user?.app_metadata?.provider;
  if (typeof primaryProvider === "string" && ALLOWED_AUTH_PROVIDERS.has(primaryProvider)) {
    return true;
  }
  const providers = user?.app_metadata?.providers;
  if (Array.isArray(providers)) {
    return providers.some((provider) => typeof provider === "string" && ALLOWED_AUTH_PROVIDERS.has(provider));
  }
  return false;
}
