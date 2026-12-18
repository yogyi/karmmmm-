const STORAGE_KEY = "kb_access_paid_token";
const LAST_ORDER_KEY = "kb_access_last_order";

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
    sessionStorage.removeItem(LAST_ORDER_KEY);
    localStorage.removeItem(LAST_ORDER_KEY);
  } catch {
    /* ignore */
  }
}

function rememberLastOrder(orderId: string) {
  try {
    sessionStorage.setItem(LAST_ORDER_KEY, orderId);
    localStorage.setItem(LAST_ORDER_KEY, orderId);
  } catch {
    /* ignore */
  }
}

function getLastOrderId(): string | null {
  try {
    return (
      sessionStorage.getItem(LAST_ORDER_KEY) ||
      localStorage.getItem(LAST_ORDER_KEY) ||
      null
    );
  } catch {
    return null;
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

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function finalizeAccessToken(accessToken: string | undefined): Promise<boolean> {
  if (!accessToken || typeof accessToken !== "string") return false;
  storeAccessToken(accessToken);
  return true;
}

async function verifyCheckoutPayment(response: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<boolean> {
  const verifyRes = await fetch("/api/payments/access/verify", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(response),
  });
  const verifyBody = (await readJson(verifyRes)) as VerifyResponse & { error?: string };
  if (!verifyRes.ok || !verifyBody.accessToken) {
    throw new Error(
      typeof verifyBody.error === "string" && verifyBody.error
        ? verifyBody.error
        : "Payment verification failed",
    );
  }
  return finalizeAccessToken(verifyBody.accessToken);
}

/** Confirm paid order after Checkout dismiss / UPI return (no client signature). */
export async function confirmAccessOrder(orderId: string): Promise<boolean> {
  const res = await fetch("/api/payments/access/confirm-order", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId }),
  });
  const body = (await readJson(res)) as VerifyResponse & {
    paid?: boolean;
    error?: string;
  };
  if (!res.ok || !body.accessToken) return false;
  return finalizeAccessToken(body.accessToken);
}

/**
 * Create ₹1 order → open Razorpay Checkout → verify → store unlock token.
 * Resolves true when paid; false if user dismissed unpaid; throws on hard errors.
 */
export async function payAccessFee(opts: {
  mode: AccessPayMode;
  intent: AccessPayIntent;
  name?: string;
  email?: string;
}): Promise<boolean> {
  // If a previous Checkout already captured ₹1, unlock without charging again.
  const priorOrder = getLastOrderId();
  if (priorOrder) {
    try {
      if (await confirmAccessOrder(priorOrder)) return true;
    } catch {
      /* create a fresh order below */
    }
  }

  const createRes = await fetch("/api/payments/access/create-order", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: opts.mode, intent: opts.intent }),
  });
  const createBody = (await readJson(createRes)) as OrderResponse & {
    error?: string;
  };
  if (!createRes.ok) {
    throw new Error(
      typeof createBody.error === "string" && createBody.error
        ? createBody.error
        : "Could not start payment",
    );
  }
  if (!createBody.orderId) {
    throw new Error("Could not start payment (missing order)");
  }
  rememberLastOrder(createBody.orderId);

  await loadRazorpayScript();
  if (!window.Razorpay) throw new Error("Razorpay failed to load");

  const key =
    createBody.keyId ||
    (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ||
    "";

  return new Promise<boolean>((resolve, reject) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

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
      retry: { enabled: true, max_count: 2 },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const ok = await verifyCheckoutPayment(response);
          if (ok) {
            finish(true);
            return;
          }
          // Signature path failed body — try order confirm fallback
          const recovered = await confirmAccessOrder(
            response.razorpay_order_id || createBody.orderId,
          );
          if (recovered) {
            finish(true);
            return;
          }
          fail(new Error("Payment verification failed"));
        } catch (e) {
          try {
            const recovered = await confirmAccessOrder(
              response?.razorpay_order_id || createBody.orderId,
            );
            if (recovered) {
              finish(true);
              return;
            }
          } catch {
            /* fall through */
          }
          fail(e instanceof Error ? e : new Error("Payment verification failed"));
        }
      },
      modal: {
        ondismiss: () => {
          // UPI / wallet return often closes the modal without calling handler.
          void (async () => {
            try {
              // Short delay so Razorpay can mark the order paid.
              await new Promise((r) => setTimeout(r, 800));
              const recovered = await confirmAccessOrder(createBody.orderId);
              finish(recovered);
            } catch {
              finish(false);
            }
          })();
        },
      },
    });

    rzp.on("payment.failed", () => {
      // Keep modal open for retry; only surface error if dismiss also finds unpaid.
    });

    rzp.open();
  });
}
