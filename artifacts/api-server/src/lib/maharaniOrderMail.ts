import { prisma } from "@workspace/db";
import { logger } from "./logger";
import { sendMail } from "./mail";

export const MAHARANI_ORDER_EMAIL = "maharanirice.exporting@gmail.com";
export const MAHARANI_SUPPLIER_ID = 621;

type OrderKind = "sample" | "rfq" | "inquiry";

export type MaharaniOrderMailInput = {
  kind: OrderKind;
  productName?: string | null;
  quantity?: number | null;
  unit?: string | null;
  buyerName?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  company?: string | null;
  message?: string | null;
  shipTo?: string | null;
  referenceId?: string | number | null;
};

function isMaharaniSupplier(input: {
  id?: number | null;
  companyName?: string | null;
  slug?: string | null;
}): boolean {
  if (input.id === MAHARANI_SUPPLIER_ID) return true;
  const name = (input.companyName ?? "").toLowerCase();
  const slug = (input.slug ?? "").toLowerCase();
  return name.includes("maharani") || slug.includes("maharani");
}

export async function isMaharaniRiceListing(opts: {
  supplierId?: number | null;
  productId?: number | null;
}): Promise<boolean> {
  if (opts.supplierId != null) {
    const supplier = await prisma.supplier.findUnique({
      where: { id: opts.supplierId },
      select: { id: true, companyName: true, slug: true },
    });
    if (supplier && isMaharaniSupplier(supplier)) return true;
  }
  if (opts.productId != null) {
    const product = await prisma.product.findUnique({
      where: { id: opts.productId },
      select: {
        supplierId: true,
        supplier: { select: { id: true, companyName: true, slug: true } },
      },
    });
    if (product?.supplier && isMaharaniSupplier(product.supplier)) return true;
  }
  return false;
}

function kindLabel(kind: OrderKind): string {
  if (kind === "sample") return "Sample order";
  if (kind === "rfq") return "Product quote / RFQ";
  return "Supplier inquiry";
}

/** Best-effort notify — never throws into the order/RFQ response path. */
export async function notifyMaharaniRiceOrder(
  input: MaharaniOrderMailInput,
): Promise<void> {
  const lines = [
    `${kindLabel(input.kind)} received on Karm Baba Mart.`,
    "",
    input.referenceId != null ? `Reference: ${input.referenceId}` : null,
    input.productName ? `Product: ${input.productName}` : null,
    input.quantity != null
      ? `Quantity: ${input.quantity}${input.unit ? ` ${input.unit}` : ""}`
      : null,
    input.buyerName ? `Buyer: ${input.buyerName}` : null,
    input.company ? `Company: ${input.company}` : null,
    input.buyerEmail ? `Buyer email: ${input.buyerEmail}` : null,
    input.buyerPhone ? `Buyer phone: ${input.buyerPhone}` : null,
    input.shipTo ? `Ship to: ${input.shipTo}` : null,
    input.message ? `Message: ${input.message}` : null,
    "",
    "Please follow up with the buyer from Karm Baba Seller Central.",
  ].filter((line): line is string => line != null);

  const text = lines.join("\n");
  const subject = `Maharani Rice — ${kindLabel(input.kind)}${
    input.productName ? `: ${input.productName}` : ""
  }`;

  try {
    const result = await sendMail({
      to: MAHARANI_ORDER_EMAIL,
      subject,
      text,
    });
    if (!result.ok) {
      logger.warn({ error: result.error, kind: input.kind }, "Maharani order email failed");
    } else {
      logger.info({ kind: input.kind, mode: result.mode }, "Maharani order email sent");
    }
  } catch (err) {
    logger.warn({ err, kind: input.kind }, "Maharani order email error");
  }
}

export async function notifyIfMaharaniRiceOrder(
  listing: { supplierId?: number | null; productId?: number | null },
  mail: MaharaniOrderMailInput,
): Promise<void> {
  try {
    if (!(await isMaharaniRiceListing(listing))) return;
    await notifyMaharaniRiceOrder(mail);
  } catch (err) {
    logger.warn({ err }, "Maharani listing check failed");
  }
}
