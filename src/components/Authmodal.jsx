import { useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { supabase } from "../supabaseClient";

export default function AuthModal({ isOpen, onClose }) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!isOpen) return null;

  const resetAndClose = () => {
    setErrorMsg("");
    onClose();
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    setLoading(false);
    if (error) setErrorMsg(error.message);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-[420px] px-8 py-7 relative shadow-2xl text-white">
        {/* Top Close Button */}
        <button
          onClick={resetAndClose}
          className="absolute top-5 right-5 text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-800 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <h2 className="text-center text-lg font-bold tracking-tight text-white mb-7">
          Get Started
        </h2>

        {errorMsg && (
          <div className="bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs px-3.5 py-2.5 rounded-lg mb-5">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3.5">
              {/* Continue with Google */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full relative flex items-center justify-center border border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800/60 text-zinc-100 text-sm font-medium py-3 px-4 rounded-lg transition cursor-pointer"
              >
                <svg className="w-5 h-5 absolute left-5" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.2 7.24 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.37s.37 2.92 1.01 4.2l4.01-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.79 0 3.41.62 4.68 1.82l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.8 1.01 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.98-5.22Z"
                  />
                </svg>
                <span>{loading ? "Connecting to Google..." : "Continue with Google"}</span>
              </button>
        </div>

        {/* Footer Terms */}
        <p className="text-center text-[11px] text-zinc-500 mt-10 leading-relaxed">
          By continuing, you agree to our{" "}
          <Link
            to="/terms"
            onClick={resetAndClose}
            className="underline hover:text-zinc-300"
          >
            Terms &amp; Conditions
          </Link>{" "}
          and{" "}
          <Link
            to="/privacy"
            onClick={resetAndClose}
            className="underline hover:text-zinc-300"
          >
            Privacy Policy
          </Link>
        </p>
      </div>
    </div>
  );
}
