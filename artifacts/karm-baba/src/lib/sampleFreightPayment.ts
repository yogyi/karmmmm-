import type { SampleOrder } from "@/lib/sampleOrders";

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

function authHeaders(token: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export async function confirmSampleFreightOrder(
  token: string,
  sampleId: number,
  orderId: string,
): Promise<SampleOrder | null> {
  const res = await fetch(`/api/sample-orders/${sampleId}/pay/confirm-order`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ orderId }),
  });
  const body = await readJson(res);
  if (!res.ok || body.paid !== true) return null;
  return (body.sample as SampleOrder) ?? null;
}

async function verifySampleFreightPayment(
  token: string,
  sampleId: number,
  response: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
): Promise<SampleOrder> {
  const res = await fetch(`/api/sample-orders/${sampleId}/pay/verify`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(response),
  });
  const body = await readJson(res);
  if (!res.ok) {
    throw new Error(
      typeof body.error === "string" && body.error
        ? body.error
        : "Payment verification failed",
    );
  }
  return body as unknown as SampleOrder;
}

/** Create freight order → Razorpay Checkout → verify. Returns paid sample or null if dismissed unpaid. */
export async function paySampleFreight(opts: {
  token: string;
  sampleId: number;
  name?: string;
  email?: string;
  phone?: string;
}): Promise<SampleOrder | null> {
  const createRes = await fetch(`/api/sample-orders/${opts.sampleId}/pay/create-order`, {
    method: "POST",
    headers: authHeaders(opts.token),
    body: "{}",
  });
  const createBody = await readJson(createRes);
  if (!createRes.ok) {
    throw new Error(
      typeof createBody.error === "string" && createBody.error
        ? createBody.error
        : "Could not start freight payment",
    );
  }
  if (createBody.alreadyPaid && createBody.sample) {
    return createBody.sample as SampleOrder;
  }
  const orderId = String(createBody.orderId || "");
  if (!orderId) throw new Error("Could not start freight payment (missing order)");

  await loadRazorpayScript();
  if (!window.Razorpay) throw new Error("Razorpay failed to load");

  const key =
    String(createBody.keyId || "") ||
    (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ||
    "";

  return new Promise<SampleOrder | null>((resolve, reject) => {
    let settled = false;
    const finish = (value: SampleOrder | null) => {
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
      description: `Sample freight ${createBody.amountLabel || ""}`.trim(),
      order_id: orderId,
      prefill: {
        name: opts.name || "",
        email: opts.email || "",
        contact: opts.phone || "",
      },
      theme: { color: "#FF7A00" },
      retry: { enabled: true, max_count: 2 },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const paid = await verifySampleFreightPayment(opts.token, opts.sampleId, response);
          finish(paid);
        } catch (e) {
          try {
            const recovered = await confirmSampleFreightOrder(
              opts.token,
              opts.sampleId,
              response?.razorpay_order_id || orderId,
            );
            if (recovered) {
              finish(recovered);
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
          void (async () => {
            try {
              await new Promise((r) => setTimeout(r, 800));
              const recovered = await confirmSampleFreightOrder(opts.token, opts.sampleId, orderId);
              finish(recovered);
            } catch {
              finish(null);
            }
          })();
        },
      },
    });

    rzp.on("payment.failed", () => {
      /* keep modal open for retry */
    });

    rzp.open();
  });
}
