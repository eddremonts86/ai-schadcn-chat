/** True for any URL with its own host, `//host/path` included. */
export function isRemote(src: string): boolean {
  const base = globalThis.location?.href ?? "http://localhost";
  try {
    return new URL(src, base).origin !== new URL(base).origin;
  } catch {
    return true;
  }
}
