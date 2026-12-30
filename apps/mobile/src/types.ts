export interface ShowRow {
  id: string;
  movie_title: string;
  theater_name: string;
  show_date: string;
  show_time: string;
  format?: string | null;
  is_active: boolean;
  booking_opens_at?: string | null;
  booking_closes_at?: string | null;
}

export interface BookedSeatRow {
  seat: string;
  reservation_expires_at: string | null;
}

export interface BookingRow {
  booking_id: string;
  movie_title: string;
  theater_name: string;
  show_date: string;
  show_time: string;
  seat: string;
  price: number | string;
  customer_name: string | null;
  payment_id: string | null;
  payment_method: string | null;
  ticket_token: string | null;
  scanned_at: string | null;
}

export interface GroupedTicket {
  id: string;
  movieTitle: string;
  theaterName: string;
  date: string;
  time: string;
  ticketToken: string | null;
  seats: { label: string; token: string | null; scannedAt: string | null }[];
  totalAmount: number;
  customerName: string;
  paymentId: string | null;
  paymentMethod: string;
  allScanned: boolean;
}

export interface ScanResult {
  status: "valid" | "already_scanned" | "invalid" | "not_confirmed" | "error";
  movie_title?: string;
  theater_name?: string;
  show_date?: string;
  show_time?: string;
  seat?: string;
  seats?: string[];
  member_count?: number;
  customer_name?: string;
  booking_id?: string;
  scanned_at?: string;
  message?: string;
}
