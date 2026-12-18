import { useEffect, useState, type ReactNode } from "react";
import { Loader2, ShieldCheck, IndianRupee } from "lucide-react";
import {
  fetchAccessPaid,
  payAccessFee,
  type AccessPayIntent,
  type AccessPayMode,
} from "@/lib/accessPayment";

type AccessPaymentGateProps = {
  mode: AccessPayMode;
  intent: AccessPayIntent;
  children: ReactNode;
  /** When true (already signed in), skip the ₹1 gate. */
  skip?: boolean;
};

/**
 * Blocks new Sign-up until the visitor pays ₹1 via Razorpay.
 * Login is not gated — existing customers sign in free.
 * After success, children render immediately (smooth handoff to auth).
 */
export function AccessPaymentGate({
  mode,
  intent,
  children,
  skip = false,
}: AccessPaymentGateProps) {
  const [checking, setChecking] = useState(!skip);
  const [paid, setPaid] = useState(skip);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (skip) {
      setPaid(true);
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    void fetchAccessPaid().then((ok) => {
      if (cancelled) return;
      setPaid(ok);
      setChecking(false);
    });
    return () => {
      cancelled = true;
    };
  }, [skip]);

  async function startPay() {
    setError(null);
    setPaying(true);
    try {
      const ok = await payAccessFee({ mode, intent });
      if (ok) setPaid(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed. Try again.");
    } finally {
      setPaying(false);
    }
  }

  if (skip || paid) return <>{children}</>;

  if (checking) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin text-primary" size={28} />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-white shadow-xl p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <ShieldCheck size={22} />
        </div>
        <div>
          <h2 className="font-heading text-lg font-bold text-foreground">
            Pay ₹1 to continue
          </h2>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
            A one-time ₹1 verification fee unlocks sign up as a{" "}
            {mode === "seller" ? "seller" : "buyer"} on Karm Baba. Existing customers can
            sign in free — no charge. After payment you&apos;ll go straight to the form.
          </p>
        </div>
      </div>

      <ul className="text-sm text-muted-foreground space-y-1.5 pl-1">
        <li>• Secure checkout powered by Razorpay</li>
        <li>• UPI, cards, and netbanking supported</li>
        <li>• Auto-continues to Create account after success</li>
        <li>• Already registered? Sign in with no payment</li>
      </ul>

      {error ? (
        <div className="space-y-2">
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
            {error}
          </p>
          <p className="text-xs text-muted-foreground">
            If UPI deducted ₹1, tap the button again — we will re-check your payment before
            charging.
          </p>
        </div>
      ) : null}

      <button
        type="button"
        disabled={paying}
        onClick={() => void startPay()}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary min-h-12 px-4 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
      >
        {paying ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <IndianRupee size={16} />
        )}
        {paying ? "Opening checkout…" : error ? "Retry payment / check status" : "Pay ₹1 & continue"}
      </button>
    </div>
  );
}
