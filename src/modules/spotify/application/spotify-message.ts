/**
 * Spotify uses two error shapes. Token failures look like
 * { error, error_description }. Web API failures look like { error: { message } }.
 */
export function spotifyErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const record = body as { error?: unknown; error_description?: unknown };
  if (typeof record.error === 'string') {
    return typeof record.error_description === 'string' ? record.error_description : record.error;
  }
  if (
    record.error &&
    typeof record.error === 'object' &&
    typeof (record.error as { message?: unknown }).message === 'string'
  ) {
    return (record.error as { message: string }).message;
  }
  return null;
}
