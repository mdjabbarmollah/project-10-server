import Stripe from "stripe";
import { env } from "../../config/env.js";
import { Funding } from "../../models/funding.model.js";
import { User } from "../../models/user.model.js";

export const USD_TO_BDT = 129.428;

export function toBdt(amount: number, currency: string) {
  return currency === "usd" ? Math.round(amount * USD_TO_BDT * 100) / 100 : amount;
}

export function publicFunding(f: any) {
  return {
    id: String(f._id ?? f.id),
    userId: String(f.userId),
    userName: f.userName,
    amount: f.amount,
    currency: (f.currency || "bdt").toLowerCase(),
    amountBdt: f.amountBdt ?? f.amount,
    date: new Date(f.createdAt).toISOString().slice(0, 10),
    method: f.method || "stripe",
  };
}

/** Idempotently records a verified Stripe Checkout Session. */
export async function recordFundingFromSession(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid" && session.status !== "complete") return false;
  const already = await Funding.exists({ transactionId: session.id });
  if (already) return false;

  const userId = session.client_reference_id || session.metadata?.userId;
  if (!userId) return false;
  const user = await User.findById(userId);
  if (!user) return false;

  const currency = (session.currency || session.metadata?.currency || "bdt").toLowerCase();
  const amount = (session.amount_total || 0) / 100;
  await Funding.create({
    userId: user._id,
    userName: session.metadata?.name || user.name,
    amount,
    currency,
    amountBdt: toBdt(amount, currency),
    method: "stripe",
    transactionId: session.id,
  });
  return true;
}

export async function retrieveVerifiedSession(sessionId: string, expectedUserId: string) {
  if (!env.stripeSecretKey) throw new Error("Stripe is not configured.");
  const stripe = new Stripe(env.stripeSecretKey);
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.status !== "complete" || session.payment_status !== "paid") {
    throw new Error("Payment is not complete.");
  }
  const owner = session.client_reference_id || session.metadata?.userId;
  if (owner !== expectedUserId) throw new Error("This payment belongs to another account.");
  await recordFundingFromSession(session);
  return session;
}
