-- AlterTable
ALTER TABLE "sample_orders" ADD COLUMN "ship_country" TEXT NOT NULL DEFAULT 'India';
ALTER TABLE "sample_orders" ADD COLUMN "freight_zone" TEXT;
ALTER TABLE "sample_orders" ADD COLUMN "freight_paise" INTEGER;
ALTER TABLE "sample_orders" ADD COLUMN "freight_label" TEXT;
ALTER TABLE "sample_orders" ADD COLUMN "payment_status" TEXT NOT NULL DEFAULT 'paid';
ALTER TABLE "sample_orders" ADD COLUMN "razorpay_order_id" TEXT;
ALTER TABLE "sample_orders" ADD COLUMN "razorpay_payment_id" TEXT;
ALTER TABLE "sample_orders" ADD COLUMN "paid_at" TIMESTAMP(3);
