export function formatShowDate(date?: string | null): string;
export function formatShowDateLong(date?: string | null): string;
export function dateTimeInputValue(value?: string | null): string;
export function dateTimeInputToIso(value?: string | null): string | null;
export function showBookingStatus(
  show: { is_active?: boolean; booking_opens_at?: string | null; booking_closes_at?: string | null } | null | undefined,
  now?: number,
): "inactive" | "upcoming" | "closed" | "open";
export function formatScheduleTime(value?: string | null, includeDate?: boolean): string;
export function toTimeInputValue(value?: string | null): string;
export function formatShowTime(value?: string | null): string;
