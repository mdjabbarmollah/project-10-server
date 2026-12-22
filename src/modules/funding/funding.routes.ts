import { Router } from "express";
import Stripe from "stripe";
import { env } from "../../config/env.js";
import { authMiddleware } from "../../middleware/auth.js";
import { Funding } from "../../models/funding.model.js";
import { publicFunding, retrieveVerifiedSession } from "./funding.service.js";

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

/** Create a hosted Checkout session (SSLCommerz preferred when configured, otherwise Stripe). */
fundingRouter.post("/create-checkout-session", authMiddleware, async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: "Invalid amount." });
    const currency = "bdt";

    // BDT-native gateway: SSLCommerz.
    if (env.paymentProvider === "sslcommerz" && env.sslStoreId && env.sslStorePass) {
      const tranId = `${req.user!.id}_${Date.now()}`;
      const form = new URLSearchParams({
        store_id: env.sslStoreId,
        store_passwd: env.sslStorePass,
        total_amount: String(amount),
        currency: "BDT",
        tran_id: tranId,
        success_url: `${env.clientUrl}/dashboard/funding?ssl_success=${tranId}`,
        fail_url: `${env.clientUrl}/dashboard/funding?payment=cancelled`,
        cancel_url: `${env.clientUrl}/dashboard/funding?payment=cancelled`,
        ipn_url: `${env.serverUrl}/api/payments/sslcommerz/ipn`,
        cus_name: req.body.name || req.user!.email,
        cus_email: req.body.email || req.user!.email,
        cus_phone: "01700000000",
        cus_add1: "Dhaka",
        cus_city: "Dhaka",
        cus_country: "Bangladesh",
        shipping_method: "NO",
        product_name: "Blood Donation Community Fund",
        product_category: "Donation",
        product_profile: "general",
      });
      const response = await fetch("https://sandbox.sslcommerz.com/gwprocess/v4/api.php", { method: "POST", body: form });
      const data: any = await response.json();
      if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
        return res.status(502).json({ success: false, message: data.failedreason || "SSLCommerz session failed." });
      }
      return res.json({ success: true, url: data.GatewayPageURL, sessionId: tranId, provider: "sslcommerz" });
    }

    if (!env.stripeSecretKey) return res.status(503).json({ success: false, message: "No payment provider is configured." });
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
