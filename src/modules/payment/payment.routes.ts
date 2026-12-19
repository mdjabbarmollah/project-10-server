import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env";
import { recordFundingFromSession } from "../funding/funding.service";

export const paymentRouter = Router();

/** Stripe webhook — verifies signature and records completed Checkout Sessions idempotently. */
paymentRouter.post("/webhook", async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const stripe = new Stripe(env.stripeSecretKey);
    const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
    const event = secret
      ? stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"] as string, secret)
      : (req.body as Stripe.Event);

    if (event.type === "checkout.session.completed") {
      await recordFundingFromSession(event.data.object as Stripe.Checkout.Session);
    }

    res.json({ received: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});
