// Type declarations for pure-JS modules in packages/shared.
declare module "../../../../packages/shared/src/showSchedule.js" {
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
}

declare module "../../../../packages/shared/src/seatBlocks.js" {
  export interface SeatRowConfig {
    row: string;
    full?: number[];
    left?: number[];
    right?: number[];
  }
  export const SRV_SEAT_LAYOUT: SeatRowConfig[];
  export function getRowSeats(rowConfig: SeatRowConfig): string[];
  export function isValidAuditoriumSeat(seat: string): boolean;
  export function parseSeatList(rawInput: string): { seats: string[]; invalidSeats: string[] };
  export function compareSeats(a: string, b: string): number;
  export function sortSeats(seats: string[]): string[];
  export function makeBlockKey(block: Record<string, string>): string;
  export function makeShowSlotKey(item: {
    movie_title: string;
    theater_name: string;
    show_date: string;
    show_time: string;
  }): string;
  export function formatShowSlot(item: {
    movie_title: string;
    theater_name: string;
    show_date: string;
    show_time: string;
  }): string;
}

declare module "../../../../packages/shared/src/revenue.js" {
  export function toPaise(rupees?: number | string | null): number;
  export function formatInrFromPaise(paise?: number | null): string;
}
