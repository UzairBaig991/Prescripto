import Stripe from 'stripe';

let client = null;

/** Card payments switch on as soon as STRIPE_SECRET_KEY is set. */
export const isStripeConfigured = () => Boolean(String(process.env.STRIPE_SECRET_KEY || '').trim());

export const stripeCurrency = () => String(process.env.STRIPE_CURRENCY || 'pkr').trim().toLowerCase();

export const getStripe = () => {
  if (!isStripeConfigured()) return null;
  if (!client) {
    const options = { maxNetworkRetries: 2, timeout: 20000 };
    // Only for automated tests against a local stand-in for Stripe.
    if (process.env.STRIPE_API_BASE) {
      const base = new URL(process.env.STRIPE_API_BASE);
      Object.assign(options, { host: base.hostname, port: base.port, protocol: base.protocol.replace(':', '') });
    }
    client = new Stripe(String(process.env.STRIPE_SECRET_KEY).trim(), options);
  }
  return client;
};

export const toMinorUnits = (amount) => Math.round(Number(amount) * 100);
export const fromMinorUnits = (amount) => Math.round(Number(amount)) / 100;
