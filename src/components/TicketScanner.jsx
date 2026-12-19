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
    let disposed = false;

    const startPromise = scanner.start(
      { facingMode: { exact: "environment" } },
      {},
      (decodedText) => onDecodeRef.current(decodedText),
      () => {}
    ).then(async () => {
      // If the admin leaves while the browser is still opening the camera,
      // stop it as soon as startup completes.
      if (disposed && scanner.isScanning) await scanner.stop();
    }).catch(() => {
      if (active) setCameraError("The back camera could not be opened. Allow camera access and try again.");
    });

    return () => {
      active = false;
      disposed = true;
      scannerRef.current = null;
      void startPromise.finally(async () => {
        try {
          if (scanner.isScanning) await scanner.stop();
        } catch (error) {
          console.warn("Could not stop the ticket scanner", error);
        }
        // Html5Qrcode.clear() is synchronous (returns void), so it must not
        // be treated as a promise or chained with .catch().
        try {
          scanner.clear();
        } catch (error) {
          console.warn("Could not clear the ticket scanner", error);
        }
      });
    };
  }, []);

  return (
    <div className="max-w-sm overflow-hidden rounded-xl bg-white text-black">
      <div id="cinepass-ticket-reader" />
      {cameraError && <p role="status" className="px-4 py-3 text-xs text-rose-700">{cameraError}</p>}
    </div>
  );
}
