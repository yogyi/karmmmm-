-- CreateTable
CREATE TABLE "car_bookings" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "product_name" TEXT NOT NULL,
    "supplier_id" INTEGER NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "buyer_phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "variant" TEXT,
    "note" TEXT,
    "amount_paise" INTEGER NOT NULL,
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "status" TEXT NOT NULL DEFAULT 'awaiting_payment',
    "razorpay_order_id" TEXT,
    "razorpay_payment_id" TEXT,
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "car_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "car_bookings_product_id_idx" ON "car_bookings"("product_id");

-- CreateIndex
CREATE INDEX "car_bookings_supplier_id_status_idx" ON "car_bookings"("supplier_id", "status");

-- CreateIndex
CREATE INDEX "car_bookings_razorpay_order_id_idx" ON "car_bookings"("razorpay_order_id");

-- AddForeignKey
ALTER TABLE "car_bookings" ADD CONSTRAINT "car_bookings_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "car_bookings" ADD CONSTRAINT "car_bookings_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
