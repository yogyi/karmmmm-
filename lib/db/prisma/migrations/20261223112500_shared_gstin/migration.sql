-- Allow listings of the same legal company to share one GSTIN.
DROP INDEX IF EXISTS "suppliers_gstin_key";
CREATE INDEX IF NOT EXISTS "suppliers_gstin_idx" ON "suppliers"("gstin");
