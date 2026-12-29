import { useEffect, useState } from "react";
import { CheckCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { OrderDeliveryNote } from "@/components/DeliveryTimes";
import { carVariantLabel, getCarOnRoadPrice } from "@/lib/carOnRoadPrices";
import {
  CAR_BOOKING_ADVANCE_LABEL,
  payCarBooking,
  type CarBooking,
} from "@/lib/carBookingPayment";

export type CarBookingTarget = {
  id: number;
  name: string;
  supplierName?: string | null;
};

export function CarBookingDialog({
  product,
  initialVariant = "",
  onClose,
}: {
  product: CarBookingTarget;
  initialVariant?: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [variants, setVariants] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState<CarBooking | null>(null);
  const [form, setForm] = useState({
    buyerName: user?.name ?? "",
    buyerPhone: user?.buyerWhatsapp ?? "",
    buyerEmail: user?.email ?? "",
    city: "",
    variant: initialVariant,
    note: "",
  });

  useEffect(() => {
    let active = true;
    getCarOnRoadPrice(product.name)
      .then((record) => {
        if (!active || !record?.variants?.length) return;
        const names = record.variants.map(carVariantLabel);
        setVariants(names);
        setForm((current) => ({ ...current, variant: current.variant || names[0] || "" }));
      })
      .catch(() => {
        /* variant list is optional */
      });
    return () => {
      active = false;
    };
  }, [product.name]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      const booking = await payCarBooking({
        productId: product.id,
        buyerName: form.buyerName.trim(),
        buyerEmail: form.buyerEmail.trim(),
        buyerPhone: form.buyerPhone.trim(),
        city: form.city.trim(),
        variant: form.variant.trim() || undefined,
        note: form.note.trim() || undefined,
      });
      if (!booking) {
        setError("Payment was not completed. You can submit the form again to reopen Razorpay.");
        return;
      }
      setPaid(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete the booking payment");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onClose();
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="car-booking-title"
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
      >
        {paid ? (
          <div className="text-center py-6">
            <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={36} className="text-green-500" />
            </div>
            <h3 id="car-booking-title" className="font-heading text-xl font-bold mb-2">
              Car booked
            </h3>
            <p className="text-sm text-muted-foreground mb-2">
              Advance of {paid.amountLabel || CAR_BOOKING_ADVANCE_LABEL} received for {paid.productName}.
            </p>
            <p className="text-sm font-semibold mb-6">Booking no. {paid.id}</p>
            <button
              type="button"
              onClick={onClose}
              className="w-full bg-primary text-white py-2.5 rounded-xl text-sm font-semibold"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h3 id="car-booking-title" className="font-heading text-lg font-bold">
                  Book this car
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {product.name}
                  {product.supplierName ? ` · ${product.supplierName}` : ""}
                </p>
                <p className="text-sm font-semibold text-primary mt-2">
                  Booking advance {CAR_BOOKING_ADVANCE_LABEL}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close booking dialog"
                onClick={onClose}
                disabled={pending}
                className="min-w-11 min-h-11 rounded-xl hover:bg-muted flex items-center justify-center text-muted-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submit} className="space-y-3">
              <OrderDeliveryNote product={{ name: product.name, categoryName: "Automotive" }} />
              <label className="block text-sm font-medium">
                Full name
                <input
                  required
                  value={form.buyerName}
                  onChange={(e) => setForm({ ...form, buyerName: e.target.value })}
                  className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm"
                  autoComplete="name"
                />
              </label>
              <label className="block text-sm font-medium">
                Mobile number
                <input
                  required
                  value={form.buyerPhone}
                  onChange={(e) => setForm({ ...form, buyerPhone: e.target.value })}
                  className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="10-digit mobile"
                />
              </label>
              <label className="block text-sm font-medium">
                Email
                <input
                  required
                  type="email"
                  value={form.buyerEmail}
                  onChange={(e) => setForm({ ...form, buyerEmail: e.target.value })}
                  className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm"
                  autoComplete="email"
                />
              </label>
              <label className="block text-sm font-medium">
                City
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm"
                  autoComplete="address-level2"
                />
              </label>
              {variants.length > 0 ? (
                <label className="block text-sm font-medium">
                  Variant
                  <select
                    value={form.variant}
                    onChange={(e) => setForm({ ...form, variant: e.target.value })}
                    className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm bg-white"
                  >
                    {variants.map((variant) => (
                      <option key={variant} value={variant}>
                        {variant}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="block text-sm font-medium">
                Note <span className="font-normal text-muted-foreground">(optional)</span>
                <textarea
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="mt-1 w-full border border-border rounded-xl px-3 py-2.5 text-sm min-h-20"
                  maxLength={300}
                />
              </label>

              {error ? <p className="text-sm text-red-600">{error}</p> : null}

              <button
                type="submit"
                disabled={pending}
                className="w-full bg-primary hover:bg-primary/90 disabled:opacity-60 text-white py-3 rounded-xl font-bold text-sm"
              >
                {pending ? "Opening Razorpay…" : `Pay ${CAR_BOOKING_ADVANCE_LABEL} and book`}
              </button>
              <p className="text-[11px] text-muted-foreground text-center">
                Razorpay opens next for the {CAR_BOOKING_ADVANCE_LABEL} booking advance.
              </p>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}
