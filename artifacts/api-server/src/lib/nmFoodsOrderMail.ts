import { prisma } from "@workspace/db";
import { logger } from "./logger";
import { sendMail } from "./mail";

export const NM_FOODS_ORDER_EMAIL = "nmfoods.exports@gmail.com";
export const NM_FOODS_SUPPLIER_ID = 627;
/** Formerly NM Foodimpex. Matched by id so its order emails survive name and slug changes. */
export const RAAG_OVERSEAS_SUPPLIER_ID = 630;

type OrderKind = "sample" | "rfq" | "inquiry";

export type NmFoodsOrderMailInput = {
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

export function isNmFoodsSupplier(input: {
  id?: number | null;
  companyName?: string | null;
  slug?: string | null;
}): boolean {
  if (input.id === NM_FOODS_SUPPLIER_ID || input.id === RAAG_OVERSEAS_SUPPLIER_ID) return true;
  const name = (input.companyName ?? "").toLowerCase();
  const slug = (input.slug ?? "").toLowerCase();
  return (
    name.includes("nm food") ||
    name.includes("nmfood") ||
    name.includes("chaman lal setia") ||
    slug.includes("nm-food") ||
    slug.includes("foodimpex") ||
    slug.includes("chaman-lal-setia")
  );
}

export async function isNmFoodsListing(opts: {
  supplierId?: number | null;
  productId?: number | null;
}): Promise<boolean> {
  if (opts.supplierId != null) {
    const supplier = await prisma.supplier.findUnique({
      where: { id: opts.supplierId },
      select: { id: true, companyName: true, slug: true },
    });
    if (supplier && isNmFoodsSupplier(supplier)) return true;
  }
  if (opts.productId != null) {
    const product = await prisma.product.findUnique({
      where: { id: opts.productId },
      select: {
        supplierId: true,
        supplier: { select: { id: true, companyName: true, slug: true } },
      },
    });
    if (product?.supplier && isNmFoodsSupplier(product.supplier)) return true;
  }
  return false;
}

function kindLabel(kind: OrderKind): string {
  if (kind === "sample") return "Sample order";
  if (kind === "rfq") return "Product quote / RFQ";
  return "Supplier inquiry";
}

/** Best-effort notify — never throws into the order/RFQ response path. */
export async function notifyNmFoodsOrder(input: NmFoodsOrderMailInput): Promise<void> {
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
  const subject = `NM Foods — ${kindLabel(input.kind)}${
    input.productName ? `: ${input.productName}` : ""
  }`;

  try {
    const result = await sendMail({
      to: NM_FOODS_ORDER_EMAIL,
      subject,
      text,
    });
    if (!result.ok) {
      logger.warn({ error: result.error, kind: input.kind }, "NM Foods order email failed");
    } else {
      logger.info({ kind: input.kind, mode: result.mode }, "NM Foods order email sent");
    }
  } catch (err) {
    logger.warn({ err, kind: input.kind }, "NM Foods order email error");
  }
}

export async function notifyIfNmFoodsOrder(
  listing: { supplierId?: number | null; productId?: number | null },
  mail: NmFoodsOrderMailInput,
): Promise<void> {
  try {
    if (!(await isNmFoodsListing(listing))) return;
    await notifyNmFoodsOrder(mail);
  } catch (err) {
    logger.warn({ err }, "NM Foods listing check failed");
  }
}
