/**
 * Whether NextAuth session cookies use the `__Secure-` prefix.
 *
 * NextAuth's route handler treats a NEXTAUTH_URL without a scheme as https, but
 * `getToken()` only checks for a literal "https://" prefix. Left to their defaults
 * they can pick different cookie names, so the middleware never sees the session
 * and sends signed-in users back to /login. Both must use this value.
 */
export const useSecureCookies = process.env.NEXTAUTH_URL
  ? !process.env.NEXTAUTH_URL.startsWith('http://')
  : Boolean(process.env.VERCEL);
