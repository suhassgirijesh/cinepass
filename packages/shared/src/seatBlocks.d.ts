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
