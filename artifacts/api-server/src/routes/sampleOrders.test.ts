import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  product: { findUnique: vi.fn() },
  sampleOrder: { findMany: vi.fn(), create: vi.fn() },
}));

vi.mock("@workspace/db", () => ({ prisma: db }));
vi.mock("../lib/auth", () => ({
  requireClerkAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../lib/authorize", () => ({
  canAccessSupplier: () => false,
  getAuthenticatedDbUser: async () => ({ id: 7, role: "buyer", email: "buyer@example.com", name: "Buyer" }),
  parseLinkedSupplierId: () => null,
}));
vi.mock("../lib/buyerKyc", () => ({ buyerNeedsKyc: () => false }));

let server: Server;
let url: string;

beforeAll(async () => {
  const { default: router } = await import("./sampleOrders");
  const app = express().use(express.json()).use(router);
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/sample-orders`;
});
afterAll(() => server.close());

beforeEach(() => {
  vi.clearAllMocks();
  db.sampleOrder.findMany.mockResolvedValue([]);
  db.sampleOrder.create.mockImplementation(async ({ data }) => ({
    id: 1,
    ...data,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
});

function listing(name: string, slug: string, samplesAllowed: boolean, tags: string[] = []) {
  db.product.findUnique.mockResolvedValue({
    id: 1,
    name,
    tags,
    samplesAllowed,
    inStock: true,
    supplierId: 3,
    category: { slug, name: slug },
    supplier: { id: 3, companyName: "Supplier" },
  });
}

async function request(extra: Record<string, unknown> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productId: 1,
      shipName: "Buyer",
      shipPhone: "9876543210",
      shipPhoneDial: "+91",
      shipAddress: "1 Main Road",
      shipCity: "Panipat",
      shipState: "Haryana",
      shipPincode: "132103",
      shipCountry: "India",
      ...extra,
    }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe("POST /sample-orders", () => {
  it("rejects comforters", async () => {
    listing("San Marco Blush Peach — Single Bed Comforter", "home-living", true, ["comforter"]);
    expect((await request({ quantity: 250 })).status).toBe(400);
    expect(db.sampleOrder.create).not.toHaveBeenCalled();
  });

  it.each([
    ["Mink Blanket 04", "textiles", []],
    ["Alicant Rug", "home-living", ["rug", "carpet"]],
  ])("accepts a swatch of %s without grams", async (name, slug, tags) => {
    listing(name, slug, false, tags);
    const res = await request();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ quantity: 1, unit: "swatch", paymentStatus: "unpaid" });
  });

  it("rejects a second swatch of the same product", async () => {
    listing("Alicant Rug", "home-living", false, ["carpet"]);
    db.sampleOrder.findMany.mockResolvedValue([{ status: "delivered" }]);
    expect((await request()).status).toBe(409);
    expect(db.sampleOrder.create).not.toHaveBeenCalled();
  });

  it("keeps rice at 250–500 g with no repeat limit", async () => {
    listing("Traditional Steam Basmati Rice", "agriculture", true);
    expect((await request({ quantity: 600 })).status).toBe(400);
    const res = await request({ quantity: 500 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ quantity: 500, unit: "g" });
    expect(db.sampleOrder.findMany).not.toHaveBeenCalled();
  });
});
