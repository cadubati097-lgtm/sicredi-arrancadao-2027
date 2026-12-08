// Preview addresses need a Lovable sign-in, so they are not shareable with players.
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const LIVE_LABEL = /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/;
const HOST_SUFFIXES = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];

export function isShareableHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return false;
  if (host.endsWith(".lovableproject.com") || host.endsWith(".lovableproject-dev.com"))
    return false;
  const first = host.split(".")[0] ?? "";
  if (!HOST_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (PREVIEW_LABEL.test(first) || LIVE_LABEL.test(first)) return false;
  if (/^project--.+-dev$/.test(first)) return false;
  return true;
}
