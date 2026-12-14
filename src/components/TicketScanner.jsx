import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

export default function TicketScanner({ onDecode }) {
  const scannerRef = useRef(null);
  const onDecodeRef = useRef(onDecode);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    onDecodeRef.current = onDecode;
  }, [onDecode]);

  useEffect(() => {
    const scanner = new Html5Qrcode("cinepass-ticket-reader");
    scannerRef.current = scanner;
    let active = true;

    scanner.start(
      { facingMode: { exact: "environment" } },
      {},
      (decodedText) => onDecodeRef.current(decodedText),
      () => {}
    ).catch(() => {
      if (active) setCameraError("The back camera could not be opened. Allow camera access and try again.");
    });

    return () => {
      active = false;
      if (scanner.isScanning) scanner.stop().catch(() => {});
      scanner.clear().catch(() => {});
      scannerRef.current = null;
    };
  }, []);

  return (
    <div className="max-w-sm overflow-hidden rounded-xl bg-white text-black">
      <div id="cinepass-ticket-reader" />
      {cameraError && <p role="status" className="px-4 py-3 text-xs text-rose-700">{cameraError}</p>}
    </div>
  );
}
