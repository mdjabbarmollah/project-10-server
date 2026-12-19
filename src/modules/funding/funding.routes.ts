import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env";
import { authMiddleware } from "../../middleware/auth";
import { Funding } from "../../models/funding.model";
import { publicFunding, retrieveVerifiedSession } from "./funding.service";

export const fundingRouter = Router();

/** List all contributions and the total (converted to BDT). */
fundingRouter.get("/", authMiddleware, async (_req, res) => {
  try {
    const rows = await Funding.find().sort({ createdAt: -1 }).lean();
    const fundings = rows.map(publicFunding);
    const total = fundings.reduce((sum, f) => sum + (f.amountBdt || f.amount), 0);
    res.json({ success: true, fundings, total });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Create a Stripe Hosted Checkout session (mode: payment). */
fundingRouter.post("/create-checkout-session", authMiddleware, async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const amount = Number(req.body.amount);
    const currency = String(req.body.currency || "bdt").toLowerCase() === "usd" ? "usd" : "bdt";
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: "Invalid amount." });

    const stripe = new Stripe(env.stripeSecretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      client_reference_id: req.user!.id,
      customer_email: req.body.email || req.user!.email,
      line_items: [{
        price_data: {
          currency,
          product_data: { name: "BloodBondhu Community Fund", description: "A contribution to the blood donation community" },
          unit_amount: Math.round(amount * 100),
        },
        quantity: 1,
      }],
      success_url: `${env.clientUrl}/dashboard/funding?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.clientUrl}/dashboard/funding?payment=cancelled`,
      metadata: { userId: req.user!.id, name: req.body.name || "", currency },
    });

    res.json({ success: true, url: session.url, sessionId: session.id });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Verify the returning session and record the payment idempotently. */
fundingRouter.post("/verify-session", authMiddleware, async (req, res) => {
  try {
    const sessionId = String(req.body.sessionId || "");
    if (!sessionId) return res.status(400).json({ success: false, message: "sessionId is required." });
    const session = await retrieveVerifiedSession(sessionId, req.user!.id);
    res.json({ success: true, sessionId: session.id, paymentStatus: session.payment_status });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});
