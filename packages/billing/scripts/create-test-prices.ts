/**
 * Creates the PyLab product and its two prices in Stripe TEST mode, found later by lookup key. Idempotent: a price
 * that already exists with its lookup key is left alone. Run once after creating the Stripe account:
 *
 *   STRIPE_SECRET_KEY=sk_test_… pnpm --filter @pylab/billing stripe:setup
 *
 * A live key is refused (assertTestKey).
 */
import { createStripeClient, PLANS } from "../src/index.ts";

const secretKey = process.env.STRIPE_SECRET_KEY;
if (!secretKey) {
  console.error("Set STRIPE_SECRET_KEY (a test key, sk_test_…) first.");
  process.exit(1);
}
const stripe = createStripeClient(secretKey);

const plans = Object.values(PLANS);
const existing = await stripe.prices.list({ lookup_keys: plans.map((p) => p.lookupKey), active: true, limit: 10 });
const missing = plans.filter((p) => !existing.data.some((price) => price.lookup_key === p.lookupKey));

if (missing.length === 0) {
  console.info("Both prices already exist:", existing.data.map((p) => `${p.lookup_key}=${p.id}`).join(", "));
  process.exit(0);
}

const products = await stripe.products.search({ query: "metadata['app']:'pylab'" });
const product =
  products.data[0] ??
  (await stripe.products.create({ name: "PyLab", metadata: { app: "pylab" }, tax_code: "txcd_10103000" }));

for (const plan of missing) {
  const price = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: plan.amountCents,
    recurring: { interval: plan.interval },
    lookup_key: plan.lookupKey,
    tax_behavior: "inclusive",
    nickname: plan.id === "monthly" ? "Mensile" : "Annuale",
  });
  console.info(`Created ${plan.lookupKey} = ${price.id}`);
}
