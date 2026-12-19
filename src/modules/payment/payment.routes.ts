import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env";
import { authMiddleware } from "../../middleware/auth";
import { Funding } from "../../models/funding.model";
import { User } from "../../models/user.model";

export const paymentRouter = Router();

/** Hosted Stripe Checkout (redirect flow). */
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

/** PaymentIntent for the embedded card modal (Stripe Elements). */
paymentRouter.post("/create-payment-intent", authMiddleware, async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: "Invalid amount." });
    const stripe = new Stripe(env.stripeSecretKey);
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100),
      currency: "bdt",
      automatic_payment_methods: { enabled: true, allow_redirects: "never" },
      receipt_email: req.body.email || req.user!.email,
      metadata: { userId: req.user!.id, name: req.body.name || "", amount: String(amount) },
    });
    res.json({ success: true, clientSecret: intent.client_secret, paymentIntentId: intent.id });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Immediate record after the browser confirms a payment (works without a webhook secret). */
paymentRouter.post("/record", authMiddleware, async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: "Invalid amount." });
    const user = await User.findById(req.user!.id);
    const transactionId = String(req.body.transactionId || "local");
    const exists = await Funding.exists({ transactionId });
    if (!exists && user) {
      await Funding.create({
        userId: user._id, userName: req.body.name || user.name,
        amount, method: "stripe", transactionId,
      });
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

/** Stripe webhook — idempotent, handles Checkout and PaymentIntent success. */
paymentRouter.post("/webhook", async (req, res) => {
  if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "Stripe is not configured." });
  try {
    const stripe = new Stripe(env.stripeSecretKey);
    const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
    const event = secret
      ? stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"] as string, secret)
      : (req.body as Stripe.Event);

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const user = await User.findById(session.metadata?.userId);
      if (user && !(await Funding.exists({ transactionId: session.id }))) {
        await Funding.create({
          userId: user._id, userName: session.metadata?.name || user.name,
          amount: (session.amount_total || 0) / 100, method: "stripe", transactionId: session.id,
        });
      }
    }

    if (event.type === "payment_intent.succeeded") {
      const intent = event.data.object as Stripe.PaymentIntent;
      const user = await User.findById(intent.metadata?.userId);
      if (user && !(await Funding.exists({ transactionId: intent.id }))) {
        await Funding.create({
          userId: user._id, userName: intent.metadata?.name || user.name,
          amount: (intent.amount_received || intent.amount || 0) / 100, method: "stripe", transactionId: intent.id,
        });
      }
    }

    res.json({ received: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});
