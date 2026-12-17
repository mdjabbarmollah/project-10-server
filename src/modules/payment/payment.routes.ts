import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env";
import { authMiddleware } from "../../middleware/auth";
import { Funding } from "../../models/funding.model";
import { User } from "../../models/user.model";

export const paymentRouter = Router();

paymentRouter.post("/create-checkout", authMiddleware, async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: "Invalid amount." });
    const stripe = new Stripe(env.stripeSecretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [{ price_data: { currency: "bdt", product_data: { name: "BloodBondhu Community Fund" }, unit_amount: Math.round(amount * 100) }, quantity: 1 }],
      customer_email: req.body.email || req.user!.email,
      success_url: `${env.clientUrl}/dashboard/funding?payment=success`,
      cancel_url: `${env.clientUrl}/dashboard/funding?payment=canceled`,
      metadata: { userId: req.user!.id, name: req.body.name || "" },
    });
    res.json({ success: true, url: session.url });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

paymentRouter.post("/webhook", async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const stripe = new Stripe(env.stripeSecretKey);
    const event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"] as string, process.env.STRIPE_WEBHOOK_SECRET || "");
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const user = await User.findById(session.metadata?.userId);
      const alreadyRecorded = await Funding.exists({ transactionId: session.id });
      if (user && !alreadyRecorded) {
        await Funding.create({ userId: user._id, userName: session.metadata?.name || user.name, amount: (session.amount_total || 0) / 100, method: "stripe", transactionId: session.id });
      }
    }
    res.json({ received: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});
