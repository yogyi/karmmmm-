-- CreateTable
CREATE TABLE "bulk_orders" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "product_name" TEXT NOT NULL,
    "category_name" TEXT,
    "supplier_id" INTEGER NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "buyer_id" INTEGER NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "min_order" INTEGER NOT NULL,
    "target_price" DECIMAL(12,2),
    "quoted_unit_price" DECIMAL(12,2),
    "quoted_total" DECIMAL(14,2),
    "quoted_lead_days" INTEGER,
    "delivery_city" TEXT NOT NULL,
    "delivery_state" TEXT NOT NULL,
    "delivery_pincode" TEXT NOT NULL,
    "needed_by" TIMESTAMP(3),
    "contact_phone" TEXT NOT NULL,
    "packaging_note" TEXT,
    "note" TEXT,
    "seller_message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bulk_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "factory_visits" (
    "id" SERIAL NOT NULL,
    "supplier_id" INTEGER NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "product_id" INTEGER,
    "product_name" TEXT,
    "buyer_id" INTEGER NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "buyer_email" TEXT NOT NULL,
    "contact_name" TEXT NOT NULL,
    "contact_phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "preferred_date" TIMESTAMP(3) NOT NULL,
    "alternate_date" TIMESTAMP(3),
    "scheduled_at" TIMESTAMP(3),
    "visitor_count" INTEGER NOT NULL,
    "visitor_names" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "note" TEXT,
    "seller_message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'requested',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "factory_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bulk_orders_buyer_id_status_idx" ON "bulk_orders"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "bulk_orders_supplier_id_status_idx" ON "bulk_orders"("supplier_id", "status");

-- CreateIndex
CREATE INDEX "bulk_orders_product_id_idx" ON "bulk_orders"("product_id");

-- CreateIndex
CREATE INDEX "factory_visits_buyer_id_status_idx" ON "factory_visits"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "factory_visits_supplier_id_status_idx" ON "factory_visits"("supplier_id", "status");

-- AddForeignKey
ALTER TABLE "bulk_orders" ADD CONSTRAINT "bulk_orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_orders" ADD CONSTRAINT "bulk_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_orders" ADD CONSTRAINT "bulk_orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "factory_visits" ADD CONSTRAINT "factory_visits_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "factory_visits" ADD CONSTRAINT "factory_visits_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "factory_visits" ADD CONSTRAINT "factory_visits_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
