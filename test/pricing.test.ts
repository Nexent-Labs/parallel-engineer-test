import assert from "node:assert/strict";
import { test } from "node:test";
import { quote, SHIPPING } from "../src/pricing.ts";
import { orderError } from "./helpers.ts";

test("prices a small order with shipping and tax", () => {
  const q = quote([{ sku: "TEA-02", quantity: 2 }]);
  assert.equal(q.subtotal, 2500);
  assert.equal(q.discount, 0);
  assert.equal(q.shipping, SHIPPING);
  assert.equal(q.tax, 200);
  assert.equal(q.total, 2500 + 200 + SHIPPING);
});

test("ships free well over the minimum", () => {
  const q = quote([{ sku: "KET-03", quantity: 2 }]);
  assert.equal(q.shipping, 0);
  assert.equal(q.total, 6400 + 512);
});

test("ships free at exactly the minimum", () => {
  const q = quote([{ sku: "TEA-02", quantity: 4 }]);
  assert.equal(q.subtotal, 5000);
  assert.equal(q.shipping, 0);
  assert.equal(q.total, 5000 + 400);
});

test("charges shipping just under the minimum", () => {
  const q = quote([{ sku: "CUP-04", quantity: 1 }, { sku: "KET-03", quantity: 1 }]);
  assert.equal(q.subtotal, 4999);
  assert.equal(q.shipping, SHIPPING);
});

test("applies WELCOME10 before tax, in any letter case", () => {
  const q = quote([{ sku: "KET-03", quantity: 2 }], " welcome10 ");
  assert.equal(q.code, "WELCOME10");
  assert.equal(q.discount, 640);
  assert.equal(q.tax, 461);
  assert.equal(q.shipping, 0);
  assert.equal(q.total, 5760 + 461);
});

test("SAVE5 needs a $25 subtotal", () => {
  assert.equal(quote([{ sku: "TEA-02", quantity: 2 }], "SAVE5").discount, 500);
  assert.throws(() => quote([{ sku: "TEA-02", quantity: 1 }], "SAVE5"), orderError("code_minimum"));
});

test("rejects unknown codes and products", () => {
  assert.throws(() => quote([{ sku: "TEA-02", quantity: 1 }], "FREESTUFF"), orderError("unknown_code"));
  assert.throws(() => quote([{ sku: "NOPE", quantity: 1 }]), orderError("unknown_product"));
});

test("rejects empty orders and bad quantities", () => {
  assert.throws(() => quote([]), orderError("empty_order"));
  assert.throws(() => quote([{ sku: "TEA-02", quantity: 0 }]), orderError("bad_quantity"));
  assert.throws(() => quote([{ sku: "TEA-02", quantity: 1.5 }]), orderError("bad_quantity"));
  assert.throws(() => quote([{ sku: "TEA-02", quantity: 60 }, { sku: "TEA-02", quantity: 40 }]), orderError("bad_quantity"));
});

test("merges repeated products and splits the discount and tax across lines", () => {
  const q = quote([{ sku: "MUG-01", quantity: 1 }, { sku: "TEA-02", quantity: 1 }, { sku: "MUG-01", quantity: 1 }], "WELCOME10");
  assert.equal(q.lines.length, 2);
  assert.equal(q.lines[0].quantity, 2);
  assert.equal(q.lines.reduce((sum, l) => sum + l.discount, 0), q.discount);
  assert.equal(q.lines.reduce((sum, l) => sum + l.tax, 0), q.tax);
});

test("takes 5% off a line of a dozen", () => {
  const q = quote([{ sku: "MUG-01", quantity: 12 }]);
  assert.equal(q.subtotal, 21600);
  assert.equal(q.bulk, 1080);
  assert.equal(q.shipping, 0);
  assert.equal(q.tax, 1642);
  assert.equal(q.total, 21600 - 1080 + 1642);
});

test("takes the bulk discount at exactly ten, not at nine", () => {
  const ten = quote([{ sku: "MUG-01", quantity: 10 }]);
  assert.equal(ten.bulk, 900);
  assert.equal(ten.total, 18468);
  assert.equal(quote([{ sku: "MUG-01", quantity: 9 }]).bulk, 0);
});

test("rounds the bulk discount to whole cents", () => {
  const q = quote([{ sku: "CUP-04", quantity: 11 }]);
  assert.equal(q.bulk, 989);
  assert.ok(Number.isInteger(q.total));
});

test("splits tax across lines in proportion to what each costs after the bulk discount", () => {
  const q = quote([{ sku: "MUG-01", quantity: 20 }, { sku: "KET-03", quantity: 1 }]);
  assert.deepEqual(q.lines.map((l) => l.tax), [2736, 256]);
});

test("takes the bulk discount after the discount code and judges free shipping after both", () => {
  const q = quote([{ sku: "MUG-01", quantity: 10 }], "WELCOME10");
  assert.equal(q.discount, 1800);
  assert.equal(q.bulk, 810);
  assert.equal(q.lines[0].bulk, 810);

  const cheap = quote([{ sku: "TEA-02", quantity: 10 }], "SAVE5");
  assert.equal(cheap.bulk, Math.round(((cheap.subtotal - 500) * 5) / 100));
  assert.equal(cheap.shipping, cheap.subtotal - 500 - cheap.bulk >= 5000 ? 0 : 499);
});
