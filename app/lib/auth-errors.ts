// Turns Supabase auth errors into messages a person can act on.
// Never show raw server output (status codes, JSON, headers) on screen.

const OFFLINE =
  "Can't reach Go Good right now. Check your connection and try again in a minute.";
const GENERIC = 'Something went wrong. Please try again.';

type AuthErrorLike = { message?: string; status?: number; name?: string } | null | undefined;

export function friendlyAuthError(err: AuthErrorLike, fallback: string = GENERIC): string {
  if (!err) return fallback;
  const msg = (err.message ?? '').trim();
  const lower = msg.toLowerCase();
  const status = typeof err.status === 'number' ? err.status : 0;

  // Server down, waking up, or no connection
  if (
    err.name === 'AuthRetryableFetchError' ||
    status >= 500 ||
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('timed out') ||
    lower.includes('"status":5')
  ) return OFFLINE;

  if (status === 429 || lower.includes('rate limit') || lower.includes('too many'))
    return 'Too many attempts. Wait a minute and try again.';

  if (lower === 'invalid login credentials') return 'Incorrect email or password';
  if (lower.includes('email not confirmed'))
    return 'Confirm your email first. Check your inbox for the link we sent.';
  if (lower.includes('already registered')) return 'An account with this email already exists';
  if (lower.includes('expired') || (lower.includes('invalid') && lower.includes('token')))
    return 'This link has expired. Request a new one and try again.';
  if (lower.includes('should be different'))
    return 'Choose a password different from your current one.';
  if (lower.includes('password should be') || lower.includes('weak password'))
    return 'Choose a stronger password (at least 8 characters).';

  // Anything that looks like raw technical output gets the generic message
  if (!msg || msg.length > 140 || msg.startsWith('{') || msg.startsWith('<')) return fallback;
  return msg;
}
