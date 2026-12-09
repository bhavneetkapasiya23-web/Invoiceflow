export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
