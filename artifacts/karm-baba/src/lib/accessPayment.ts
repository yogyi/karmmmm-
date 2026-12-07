const STORAGE_KEY = "kb_access_paid_token";

export type AccessPayMode = "buyer" | "seller";
export type AccessPayIntent = "login" | "register";

export function getStoredAccessToken(): string | null {
  try {
    return (
      sessionStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(STORAGE_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function storeAccessToken(token: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, token);
    localStorage.setItem(STORAGE_KEY, token);
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearAccessToken() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export async function fetchAccessPaid(token = getStoredAccessToken()): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `/api/payments/access/status?token=${encodeURIComponent(token)}`,
      { credentials: "same-origin" },
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { paid?: boolean };
    return Boolean(data.paid);
  } catch {
    return false;
  }
}

type OrderResponse = {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  amountLabel: string;
};

type VerifyResponse = {
  ok: boolean;
  accessToken: string;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Razorpay script failed")));
      if (window.Razorpay) resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay script failed"));
    document.body.appendChild(script);
  });
}

/**
 * Create ₹1 order → open Razorpay Checkout → verify → store unlock token.
 * Resolves true when paid; false if user dismissed; throws on hard errors.
 */
export async function payAccessFee(opts: {
  mode: AccessPayMode;
  intent: AccessPayIntent;
  name?: string;
  email?: string;
}): Promise<boolean> {
  const createRes = await fetch("/api/payments/access/create-order", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: opts.mode, intent: opts.intent }),
  });
  const createBody = (await createRes.json().catch(() => ({}))) as OrderResponse & {
    error?: string;
  };
  if (!createRes.ok) {
    throw new Error(createBody.error || "Could not start payment");
  }

  await loadRazorpayScript();
  if (!window.Razorpay) throw new Error("Razorpay failed to load");

  const key =
    createBody.keyId ||
    (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ||
    "";

  return new Promise<boolean>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key,
      amount: createBody.amount,
      currency: createBody.currency || "INR",
      name: "Karm Baba",
      description: `${createBody.amountLabel || "₹1"} access fee — continue to ${opts.intent}`,
      order_id: createBody.orderId,
      prefill: {
        name: opts.name || "",
        email: opts.email || "",
      },
      theme: { color: "#FF7A00" },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyRes = await fetch("/api/payments/access/verify", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          const verifyBody = (await verifyRes.json().catch(() => ({}))) as VerifyResponse & {
            error?: string;
          };
          if (!verifyRes.ok || !verifyBody.accessToken) {
            reject(new Error(verifyBody.error || "Payment verification failed"));
            return;
          }
          storeAccessToken(verifyBody.accessToken);
          resolve(true);
        } catch (e) {
          reject(e instanceof Error ? e : new Error("Payment verification failed"));
        }
      },
      modal: {
        ondismiss: () => resolve(false),
      },
    });
    rzp.open();
  });
}
