import { useState } from "react";
import { X, Mail, Lock, ArrowLeft, KeyRound, ChevronDown } from "lucide-react";
import { supabase } from "../supabaseClient";

export default function AuthModal({ isOpen, onClose }) {
  const [view, setView] = useState("main"); // "main" | "email" | "phone-otp"
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!isOpen) return null;

  const formatPhone = (raw) => {
    const digits = raw.replace(/\D/g, "");
    return digits.length === 10 ? `+91${digits}` : `+${digits}`;
  };

  const resetAndClose = () => {
    setView("main");
    setIsSignUp(false);
    setEmail("");
    setPassword("");
    setPhone("");
    setOtp("");
    setErrorMsg("");
    onClose();
  };

  // 1. Google OAuth
  const handleGoogleSignIn = async () => {
    setErrorMsg("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) setErrorMsg(error.message);
  };

  // 2. Apple OAuth (requires Apple provider enabled in Supabase)
  const handleAppleSignIn = async () => {
    setErrorMsg("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: window.location.origin },
    });
    if (error) setErrorMsg(error.message);
  };

  // 3. Send Phone SMS OTP
  const handleSendPhoneOtp = async (e) => {
    e.preventDefault();
    if (phone.replace(/\D/g, "").length < 10) return;
    setLoading(true);
    setErrorMsg("");

    const { error } = await supabase.auth.signInWithOtp({
      phone: formatPhone(phone),
    });

    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
    } else {
      setView("phone-otp");
    }
  };

  // 4. Verify Phone 6-Digit OTP
  const handleVerifyPhoneOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    const { error } = await supabase.auth.verifyOtp({
      phone: formatPhone(phone),
      token: otp.trim(),
      type: "sms",
    });

    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
    } else {
      resetAndClose();
    }
  };

  // 5. Email Sign In / Sign Up
  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    const { error } = isSignUp
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);
    if (error) {
      setErrorMsg(error.message);
    } else {
      resetAndClose();
    }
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

        {/* MAIN BOOKMYSHOW VIEW */}
        {view === "main" && (
          <>
            <div className="space-y-3.5">
              {/* Continue with Google */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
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
                <span>Continue with Google</span>
              </button>

              {/* Continue with Email */}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setView("email");
                }}
                className="w-full relative flex items-center justify-center border border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800/60 text-zinc-100 text-sm font-medium py-3 px-4 rounded-lg transition cursor-pointer"
              >
                <Mail className="w-5 h-5 text-zinc-400 absolute left-5" />
                <span>Continue with Email</span>
              </button>

              {/* Continue with Apple */}
              <button
                type="button"
                onClick={handleAppleSignIn}
                className="w-full relative flex items-center justify-center border border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800/60 text-zinc-100 text-sm font-medium py-3 px-4 rounded-lg transition cursor-pointer"
              >
                <svg
                  className="w-5 h-5 fill-white absolute left-5"
                  viewBox="0 0 24 24"
                >
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                </svg>
                <span>Continue with Apple</span>
              </button>
            </div>

            {/* OR Divider */}
            <div className="my-6 text-center">
              <span className="text-xs font-medium text-zinc-500 tracking-wider">
                OR
              </span>
            </div>

            {/* 🇮🇳 +91 Continue with mobile number (BookMyShow underline style) */}
            <form onSubmit={handleSendPhoneOtp}>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-sm text-zinc-300 shrink-0 pb-2">
                  {/* Indian Flag SVG */}
                  <svg className="w-5 h-3.5 rounded-[2px]" viewBox="0 0 36 24">
                    <rect width="36" height="8" fill="#FF9933" />
                    <rect y="8" width="36" height="8" fill="#FFFFFF" />
                    <rect y="16" width="36" height="8" fill="#138808" />
                    <circle
                      cx="18"
                      cy="12"
                      r="2.8"
                      fill="none"
                      stroke="#000080"
                      strokeWidth="0.8"
                    />
                  </svg>
                  <span className="font-medium">+91</span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                </div>

                <div className="flex-1 border-b border-zinc-700 focus-within:border-rose-500 pb-2 transition">
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="Continue with mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                  />
                </div>
              </div>

              {phone.length === 10 && (
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-5 w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-bold py-2.5 rounded-lg shadow-lg shadow-rose-600/25 transition cursor-pointer"
                >
                  {loading ? "Sending OTP..." : "Continue"}
                </button>
              )}
            </form>
          </>
        )}

        {/* PHONE OTP VERIFICATION VIEW */}
        {view === "phone-otp" && (
          <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setView("main");
                setOtp("");
                setErrorMsg("");
              }}
              className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to sign-in options
            </button>

            <p className="text-xs text-zinc-400">
              Enter the 6-digit OTP sent to{" "}
              <span className="text-white font-semibold">+91 {phone}</span>
            </p>

            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                maxLength={6}
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="w-full bg-zinc-950 border border-zinc-700 focus:border-rose-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white tracking-widest font-bold outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-bold py-2.5 rounded-lg transition cursor-pointer"
            >
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>
          </form>
        )}

        {/* EMAIL SIGN-IN VIEW */}
        {view === "email" && (
          <form onSubmit={handleEmailAuth} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setView("main");
                setErrorMsg("");
              }}
              className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to sign-in options
            </button>

            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 focus:border-rose-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password (min 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 focus:border-rose-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-bold py-2.5 rounded-lg transition cursor-pointer"
            >
              {loading
                ? "Please wait..."
                : isSignUp
                ? "Create Account"
                : "Continue"}
            </button>

            <p className="text-center text-xs text-zinc-400 pt-1">
              {isSignUp ? "Already have an account?" : "New to CinePass?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setErrorMsg("");
                }}
                className="text-rose-400 font-semibold hover:underline cursor-pointer"
              >
                {isSignUp ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </form>
        )}

        {/* Footer Terms */}
        <p className="text-center text-[11px] text-zinc-500 mt-10 leading-relaxed">
          By continuing, you agree to our{" "}
          <span className="underline cursor-pointer hover:text-zinc-300">
            Terms &amp; Conditions
          </span>{" "}
          and{" "}
          <span className="underline cursor-pointer hover:text-zinc-300">
            Privacy Policy
          </span>
        </p>
      </div>
    </div>
  );
}