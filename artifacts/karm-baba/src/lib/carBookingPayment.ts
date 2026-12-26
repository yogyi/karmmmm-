export const CAR_BOOKING_ADVANCE_LABEL = "₹11,000";

export type CarBooking = {
  id: number;
  productId: number;
  productName: string;
  supplierName: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  city: string;
  variant: string | null;
  amountPaise: number;
  amountLabel: string;
  paymentStatus: string;
  status: string;
  razorpayPaymentId: string | null;
  paidAt: string | null;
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

function bookingHeaders(token: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    "X-KB-Booking-Token": token,
  };
}

async function verifyBookingPayment(
  bookingId: number,
  bookingToken: string,
  response: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
): Promise<CarBooking> {
  const res = await fetch(`/api/car-bookings/${bookingId}/verify`, {
    method: "POST",
    headers: bookingHeaders(bookingToken),
    body: JSON.stringify({ ...response, bookingToken }),
  });
  const body = await readJson(res);
  if (!res.ok || !body.booking) {
    throw new Error(
      typeof body.error === "string" && body.error ? body.error : "Payment verification failed",
    );
  }
  return body.booking as CarBooking;
}

async function confirmBookingOrder(
  bookingId: number,
  bookingToken: string,
  orderId: string,
): Promise<CarBooking | null> {
  const res = await fetch(`/api/car-bookings/${bookingId}/confirm-order`, {
    method: "POST",
    headers: bookingHeaders(bookingToken),
    body: JSON.stringify({ orderId, bookingToken }),
  });
  const body = await readJson(res);
  if (!res.ok || body.paid !== true || !body.booking) return null;
  return body.booking as CarBooking;
}

export type CarBookingForm = {
  productId: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  city: string;
  variant?: string;
  note?: string;
};

/** Create booking → Razorpay Checkout for ₹11,000 → verify. Null if dismissed unpaid. */
export async function payCarBooking(form: CarBookingForm): Promise<CarBooking | null> {
  const createRes = await fetch("/api/car-bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form),
  });
  const createBody = await readJson(createRes);
  if (!createRes.ok) {
    throw new Error(
      typeof createBody.error === "string" && createBody.error
        ? createBody.error
        : "Could not start the booking payment",
    );
  }

  const booking = createBody.booking as CarBooking | undefined;
  const bookingToken = String(createBody.bookingToken || "");
  const orderId = String(createBody.orderId || "");
  if (!booking?.id || !bookingToken || !orderId) {
    throw new Error("Could not start the booking payment");
  }

  await loadRazorpayScript();
  if (!window.Razorpay) throw new Error("Razorpay failed to load");

  const key =
    String(createBody.keyId || "") ||
    (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ||
    "";

  return new Promise<CarBooking | null>((resolve, reject) => {
    let settled = false;
    const finish = (value: CarBooking | null) => {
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
      description: `Car booking advance ${CAR_BOOKING_ADVANCE_LABEL}`,
      order_id: orderId,
      prefill: {
        name: form.buyerName,
        email: form.buyerEmail,
        contact: form.buyerPhone.startsWith("+")
          ? form.buyerPhone
          : `+91${form.buyerPhone.replace(/\D/g, "").slice(-10)}`,
      },
      notes: {
        bookingId: String(booking.id),
        product: booking.productName,
      },
      theme: { color: "#FF7A00" },
      retry: { enabled: true, max_count: 2 },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          finish(await verifyBookingPayment(booking.id, bookingToken, response));
        } catch (e) {
          try {
            const recovered = await confirmBookingOrder(
              booking.id,
              bookingToken,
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
              finish(await confirmBookingOrder(booking.id, bookingToken, orderId));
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
