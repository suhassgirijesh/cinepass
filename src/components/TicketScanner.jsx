import { useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";

export default function TicketScanner({ onDecode }) {
  const scannerRef = useRef(null);
  const onDecodeRef = useRef(onDecode);

  useEffect(() => {
    onDecodeRef.current = onDecode;
  }, [onDecode]);

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      "cinepass-ticket-reader",
      { fps: 10, qrbox: { width: 230, height: 230 }, rememberLastUsedCamera: true },
      false
    );
    scannerRef.current = scanner;
    scanner.render((decodedText) => onDecodeRef.current(decodedText), () => {});
    return () => {
      scanner.clear().catch(() => {});
      scannerRef.current = null;
    };
  }, []);

  return <div id="cinepass-ticket-reader" className="max-w-sm overflow-hidden rounded-xl bg-white text-black" />;
}
