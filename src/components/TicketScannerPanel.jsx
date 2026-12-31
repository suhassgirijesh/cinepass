import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, QrCode, XCircle } from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatScheduleTime } from "../utils/showSchedule";
import { SkeletonBlock } from "./Skeletons";

const TicketScanner = lazy(() => import("./TicketScanner"));

async function getScanErrorInfo(error) {
  const response = error?.context;
  const status = typeof response?.status === "number" ? response.status : null;
  let message = error?.message || "Scan failed";
  if (response && typeof response.clone === "function") {
    try {
      const body = await response.clone().json();
      if (typeof body?.error === "string" && body.error.trim()) {
        message = body.error;
      }
    } catch {
      // Keep the client error message when the response isn't JSON.
    }
  }
  return { status, message };
}

export default function TicketScannerPanel({
  onValidScan,
  onAccessDenied,
  helperContent = null,
}) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const scanInFlight = useRef(false);

  useEffect(() => () => {
    setScannerOpen(false);
  }, []);

  const scanTicket = useCallback(async (rawCode = scanInput) => {
    if (scanInFlight.current) return;
    const raw = String(rawCode || "").trim();
    let ticketToken = raw;
    try {
      if (raw.startsWith("http")) {
        ticketToken = new URL(raw).pathname.split("/").filter(Boolean).at(-1);
      }
    } catch {
      ticketToken = raw;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketToken)) {
      setScanResult({ status: "invalid" });
      return;
    }

    scanInFlight.current = true;
    setScanning(true);
    setScanResult(null);
    const { data, error } = await supabase.functions.invoke("scan-ticket", {
      body: { ticketToken },
    });

    if (error) {
      const { status, message } = await getScanErrorInfo(error);
      if (status === 403 && typeof onAccessDenied === "function") {
        setScannerOpen(false);
        setScanInput("");
        setScanning(false);
        scanInFlight.current = false;
        onAccessDenied(message);
        return;
      }
      setScanResult({ status: "error", message });
    } else {
      setScanResult(data);
      if (data?.status === "valid" && typeof onValidScan === "function") {
        onValidScan(data);
      }
    }

    setScanInput("");
    setScanning(false);
    scanInFlight.current = false;
  }, [scanInput, onValidScan, onAccessDenied]);

  const handleScanDecode = useCallback((decodedText) => {
    setScanInput(decodedText);
    void scanTicket(decodedText);
  }, [scanTicket]);

  return (
    <section className="grid min-w-0 gap-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)]">
      <div>
        <div className="mb-4 flex items-start gap-2">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#ff233d]" />
          <div>
            <h2 className="text-sm font-bold">Scan M-Ticket</h2>
            <p className="mt-1 text-xs text-zinc-500">
              A valid ticket is marked scanned immediately. A second scan is rejected.
              {helperContent ? <> {helperContent}</> : null}
            </p>
          </div>
        </div>

        {!scannerOpen ? (
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="flex min-h-36 w-full flex-col items-center justify-center gap-3 border border-dashed border-zinc-700 bg-black px-4 text-sm font-semibold text-zinc-300 transition hover:border-[#ff5368] hover:text-white cursor-pointer"
          >
            <QrCode className="h-8 w-8 text-[#ff5368]" />
            Open camera scanner
            <span className="text-xs font-normal text-zinc-500">Camera stays off until you open it.</span>
          </button>
        ) : (
          <>
            <Suspense fallback={<SkeletonBlock className="h-64 w-full max-w-sm rounded-xl" />}>
              <TicketScanner onDecode={handleScanDecode} />
            </Suspense>
            <button
              type="button"
              onClick={() => setScannerOpen(false)}
              className="mt-2 text-xs font-semibold text-zinc-400 hover:text-white cursor-pointer"
            >
              Close camera
            </button>
          </>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void scanTicket();
          }}
          className="mt-4 flex max-w-sm gap-2"
        >
          <input
            value={scanInput}
            onChange={(event) => setScanInput(event.target.value)}
            placeholder="Or enter ticket QR code"
            className="min-w-0 flex-1 border border-zinc-700 bg-black px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]"
          />
          <button
            type="submit"
            disabled={scanning || !scanInput.trim()}
            className="bg-[#ff1736] px-4 py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
          >
            {scanning ? "Checking…" : "Check in"}
          </button>
        </form>
      </div>

      <div
        aria-live="polite"
        className="flex min-h-40 items-center justify-center border border-zinc-800 bg-black p-5 text-center"
      >
        {!scanResult ? (
          <p className="text-xs text-zinc-500">Scan a ticket QR to check entry status.</p>
        ) : scanResult.status === "valid" ? (
          <div className="space-y-2 text-emerald-300">
            <CheckCircle2 className="mx-auto h-8 w-8" />
            <p className="text-sm font-extrabold">Valid · checked in</p>
            <div className="inline-flex items-center rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-sm font-black text-emerald-200">
              {scanResult.member_count || 1} {(scanResult.member_count || 1) === 1 ? "Member" : "Members"}
            </div>
            {scanResult.customer_name && (
              <p className="text-xs font-bold text-white">Attendee: {scanResult.customer_name}</p>
            )}
            <p className="text-xs font-semibold text-emerald-200">
              Seats: {Array.isArray(scanResult.seats) ? scanResult.seats.join(", ") : scanResult.seat}
            </p>
            <p className="text-xs text-zinc-300">{scanResult.movie_title}</p>
            <p className="text-xs text-zinc-400">
              {scanResult.theater_name} · {scanResult.show_date} · {scanResult.show_time}
            </p>
            {scanResult.booking_id && (
              <p className="break-all font-mono text-[10px] text-zinc-400">Booking ID: {scanResult.booking_id}</p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5 text-rose-300">
            <XCircle className="mx-auto mb-1 h-8 w-8" />
            <p className="text-sm font-extrabold">
              {scanResult.status === "already_scanned"
                ? "Already scanned"
                : scanResult.status === "not_confirmed"
                  ? "Payment not confirmed"
                  : scanResult.status === "invalid"
                    ? "Invalid ticket"
                    : "Scan failed"}
            </p>
            {scanResult.status === "already_scanned" && scanResult.member_count && (
              <div className="space-y-1 text-xs text-zinc-300">
                <p className="font-bold text-rose-200">
                  {scanResult.member_count} {scanResult.member_count === 1 ? "Member" : "Members"} · {scanResult.customer_name || "Guest"}
                </p>
                <p>Seats: {Array.isArray(scanResult.seats) ? scanResult.seats.join(", ") : scanResult.seat}</p>
                {scanResult.booking_id && (
                  <p className="break-all font-mono text-[10px] text-zinc-400">Booking ID: {scanResult.booking_id}</p>
                )}
                {scanResult.scanned_at && (
                  <p className="text-[11px] text-zinc-400">
                    Checked in at {formatScheduleTime(scanResult.scanned_at, true)}
                  </p>
                )}
              </div>
            )}
            {scanResult.message && <p className="mt-1 text-xs text-zinc-400">{scanResult.message}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
