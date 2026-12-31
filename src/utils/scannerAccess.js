export const SCANNER_ADMIN_COLUMNS =
  "id,email,label,expires_at,revoked_at,granted_by,created_at,updated_at";

const MAX_TIMEOUT_MS = 2_147_483_647;

export function getScannerGrantStatus(scanner, now = Date.now()) {
  if (!scanner) return "expired";
  if (scanner.revoked_at) return "revoked";
  const expiresMs = new Date(scanner.expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= now) return "expired";
  return "active";
}

export function formatRemainingTime(expiresAt, now = Date.now()) {
  const expiresMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return "";
  const remainingMs = expiresMs - now;
  if (remainingMs <= 0) return "Expired";

  const totalMinutes = Math.floor(remainingMs / 60_000);
  if (totalMinutes < 1) return "< 1m left";

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m left` : `${hours}h left`;
  return `${minutes}m left`;
}

export function getClampedTimeoutMs(expiresAt, now = Date.now()) {
  const expiresMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.min(Math.max(0, expiresMs - now), MAX_TIMEOUT_MS);
}

export function applyScannerRealtimeChange(prev, payload) {
  if (payload.eventType === "DELETE") {
    return prev.filter((item) => item.id !== payload.old?.id);
  }
  const row = payload.new;
  if (!row?.id) return prev;
  return [row, ...prev.filter((item) => item.id !== row.id)];
}
