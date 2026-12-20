import { useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, MapPin, Recycle, ShieldCheck } from "lucide-react";

interface LoginScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onContinueAsGuest: () => void;
  authError: string | null;
}

export function LoginScreen({
  onGoogleSignIn,
  onContinueAsGuest,
  authError,
}: LoginScreenProps) {
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogle = async () => {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F6F4] dark:bg-[#0D130E] text-[#141A15] dark:text-[#EDF2EE]">
      {/* Left Brand / Real-World Context Panel */}
      <div className="lg:w-[54%] bg-[#1B3B18] text-white px-8 py-12 lg:px-16 lg:py-16 flex flex-col justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
            <Recycle className="w-5 h-5 text-[#86EFAC]" />
          </div>
          <span className="font-display font-extrabold text-xl tracking-tight">RECLAIM AI</span>
        </div>

        <div className="my-12 lg:my-0 space-y-6 max-w-lg">
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-[1.08] tracking-tight">
            Don&apos;t just identify waste. Improve what survives the sorting line.
          </h1>
          <p className="text-sm sm:text-base text-white/80 leading-relaxed">
            Scan single items or audit whole bags for contamination, apply real municipal rules in
            Bengaluru, San Francisco, Tokyo, London, Seoul, or any city worldwide, and track your batches
            across devices.
          </p>

          <div className="space-y-3 pt-2 text-xs sm:text-sm text-white/85">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" />
              <span>Single-item &amp; Whole-Bag Domino Contamination Audits</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#86EFAC] shrink-0" />
              <span>Verified local centers: Hasiru Dala, Saahas, E-Parisaraa, Goonj &amp; more</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#86EFAC] shrink-0" />
              <span>Private cloud sync for your inspections, batches &amp; saved drop-offs</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-white/60">
          Built for households, campus sustainability clubs, and collection centers.
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white dark:bg-[#161F17] border border-[#DCE3DD] dark:border-[#263529] rounded-2xl p-8 space-y-6 shadow-sm">
          <div className="space-y-1.5">
            <h2 className="font-display font-bold text-2xl text-[#141A15] dark:text-[#EDF2EE]">
              Sign in to RECLAIM AI
            </h2>
            <p className="text-sm text-[#5C665E] dark:text-[#96A698]">
              Use your Google account to save inspections, batches, city rules, and custom drop-offs
              in the cloud.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {signingIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing in with Google...
              </>
            ) : (
              <>
                <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="relative py-1 flex items-center">
            <div className="flex-1 border-t border-[#E5EAE6] dark:border-[#263529]" />
            <span className="px-3 text-xs text-[#5C665E] dark:text-[#96A698]">or</span>
            <div className="flex-1 border-t border-[#E5EAE6] dark:border-[#263529]" />
          </div>

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-sm font-medium text-[#141A15] dark:text-[#EDF2EE] transition-colors"
          >
            Continue as guest (local browser only)
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-[11px] text-[#5C665E] dark:text-[#96A698] leading-relaxed text-center">
            Signed-in data is protected by owner-only Firestore security rules. Only inspection
            metadata is stored — photos are never saved to the database.
          </p>
        </div>
      </div>
    </div>
  );
}
