import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env.js";
import { Funding } from "../../models/funding.model.js";
import { User } from "../../models/user.model.js";
import { recordFundingFromSession } from "../funding/funding.service.js";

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

/** SSLCommerz IPN — validates the transaction and records the contribution idempotently. */
paymentRouter.post("/sslcommerz/ipn", async (req, res) => {
  try {
    const { tran_id, val_id, status, amount, cus_email } = req.body;
    if (status !== "VALID") return res.json({ received: true });
    if (await Funding.exists({ transactionId: tran_id })) return res.json({ received: true });

    const validation = new URLSearchParams({
      val_id, store_id: env.sslStoreId, store_passwd: env.sslStorePass, format: "json",
    });
    const vr = await fetch(`https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php?${validation}`);
    const verified: any = await vr.json();
    if (verified.status !== "VALID" && verified.status !== "VALIDATED") {
      return res.status(400).json({ success: false, message: "IPN validation failed." });
    }

    const user = await User.findOne({ email: String(cus_email || "").toLowerCase() });
    if (user) {
      const bdt = Number(verified.amount || amount || 0);
      await Funding.create({
        userId: user._id, userName: user.name, amount: bdt, currency: "bdt",
        amountBdt: bdt, method: "sslcommerz", transactionId: tran_id,
      });
    }
    res.json({ received: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});
