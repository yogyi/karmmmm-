-- AlterTable
ALTER TABLE "products" ADD COLUMN "samples_allowed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "sample_orders" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "product_name" TEXT NOT NULL,
    "supplier_id" INTEGER NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "buyer_id" INTEGER NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL,
    "note" TEXT,
    "ship_name" TEXT NOT NULL,
    "ship_phone" TEXT NOT NULL,
    "ship_address" TEXT NOT NULL,
    "ship_city" TEXT NOT NULL,
    "ship_state" TEXT NOT NULL,
    "ship_pincode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "seller_message" TEXT,
    "courier_name" TEXT,
    "tracking_number" TEXT,
    "shipped_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sample_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sample_orders_buyer_id_status_idx" ON "sample_orders"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "sample_orders_supplier_id_status_idx" ON "sample_orders"("supplier_id", "status");

-- CreateIndex
CREATE INDEX "sample_orders_product_id_idx" ON "sample_orders"("product_id");

-- AddForeignKey
ALTER TABLE "sample_orders" ADD CONSTRAINT "sample_orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sample_orders" ADD CONSTRAINT "sample_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sample_orders" ADD CONSTRAINT "sample_orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
