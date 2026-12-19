import { Router } from "express";
import { env } from "../../config/env";
import { authMiddleware, roleMiddleware } from "../../middleware/auth";
import { validateDonation } from "../../middleware/validate";
import { DonationRequest } from "../../models/donation.model";
import type { RequestStatus } from "../../models/donation.model";
import { User } from "../../models/user.model";
import { pageMeta, pagination } from "../../utils/pagination";

export const donationRouter = Router();

// In-process lock keyed by user + request payload (10s window).
const recentSubmits = new Map<string, number>();

// Public: only pending requests
donationRouter.get("/public", async (_req, res) => {
  if (!env.mongoUri) return res.json({ success: true, requests: [], demo: true });
  try {
    const requests = await DonationRequest.find({ status: "pending" }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, requests });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.get("/:id", authMiddleware, async (req, res) => {
  try {
    const request = await DonationRequest.findById(req.params.id).lean();
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    res.json({ success: true, request });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Mine / all — role aware
donationRouter.get("/", authMiddleware, async (req, res) => {
  try {
    const { status, all } = req.query;
    const { page, limit, skip } = pagination(req.query);
    const isManager = req.user!.role === "admin" || req.user!.role === "volunteer";
    const filter: Record<string, unknown> = all === "true" && isManager ? {} : { requesterId: req.user!.id };
    if (status && status !== "all") filter.status = status;
    const [requests, total] = await Promise.all([
      DonationRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      DonationRequest.countDocuments(filter),
    ]);
    res.json({ success: true, requests, meta: pageMeta(page, limit, total) });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.post("/", authMiddleware, validateDonation, async (req, res) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user || user.status === "blocked") return res.status(403).json({ success: false, message: "Blocked users cannot create requests." });

    // Short duplicate-window guard (10s) for identical rapid submits by the same user.
    const lockKey = [user.id, req.body.recipientName, req.body.bloodGroup, req.body.donationDate, req.body.donationTime, req.body.hospitalName].join("|");
    const lastSubmit = recentSubmits.get(lockKey);
    if (lastSubmit && Date.now() - lastSubmit < 10_000) {
      return res.status(409).json({ success: false, message: "This request was already submitted. Please wait a moment." });
    }
    recentSubmits.set(lockKey, Date.now());

    const duplicate = await DonationRequest.findOne({
      requesterId: user._id,
      recipientName: req.body.recipientName,
      bloodGroup: req.body.bloodGroup,
      donationDate: req.body.donationDate,
      donationTime: req.body.donationTime,
      hospitalName: req.body.hospitalName,
      createdAt: { $gte: new Date(Date.now() - 10_000) },
    });
    if (duplicate) return res.status(409).json({ success: false, message: "This request was already submitted. Please wait a moment." });

    const request = await DonationRequest.create({
      ...req.body,
      requesterId: user._id,
      requesterName: user.name,
      requesterEmail: user.email,
      status: "pending",
    });
    res.status(201).json({ success: true, request });
  } catch (error: any) {
    recentSubmits.delete([req.user!.id, req.body.recipientName, req.body.bloodGroup, req.body.donationDate, req.body.donationTime, req.body.hospitalName].join("|"));
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.patch("/:id", authMiddleware, async (req, res) => {
  try {
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const owner = request.requesterId.toString() === req.user!.id;
    if (!owner && req.user!.role !== "admin") return res.status(403).json({ success: false, message: "Not allowed." });
    Object.assign(request, req.body);
    await request.save();
    res.json({ success: true, request });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const owner = request.requesterId.toString() === req.user!.id;
    if (!owner && req.user!.role !== "admin") return res.status(403).json({ success: false, message: "Not allowed." });
    await request.deleteOne();
    res.json({ success: true, message: "Request deleted." });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.patch("/:id/status", authMiddleware, async (req, res) => {
  try {
    const status = req.body.status as RequestStatus;
    if (!["pending", "inprogress", "done", "canceled"].includes(status)) return res.status(400).json({ success: false, message: "Invalid status." });
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const owner = request.requesterId.toString() === req.user!.id;

    // Enforce the donation workflow: pending -> inprogress/canceled -> done/canceled.
    const allowed: Record<RequestStatus, RequestStatus[]> = {
      pending: ["inprogress", "canceled"],
      inprogress: ["done", "canceled"],
      done: [],
      canceled: [],
    };
    if (!allowed[request.status].includes(status)) {
      return res.status(400).json({ success: false, message: `Cannot change status from ${request.status} to ${status}.` });
    }

    if (status === "inprogress") {
      // A donor responds to a pending request — never overwrite an existing donor.
      if (request.status !== "pending") return res.status(400).json({ success: false, message: "Only pending requests can be accepted." });
      if (request.donorId || request.donorEmail) {
        return res.status(409).json({ success: false, message: "A donor has already responded to this request." });
      }
      const donor = await User.findById(req.user!.id);
      if (donor && request.donorEmail && donor.email.toLowerCase() === request.donorEmail.toLowerCase()) {
        return res.status(409).json({ success: false, message: "You have already responded to this request." });
      }
      request.donorId = String(donor!._id);
      request.donorName = donor!.name;
      request.donorEmail = donor!.email;
    } else {
      // Done / canceled — owner, admin or volunteer may update
      const volunteer = req.user!.role === "volunteer";
      const admin = req.user!.role === "admin";
      if (!owner && !admin && !volunteer) return res.status(403).json({ success: false, message: "Not allowed." });
    }
    request.status = status;
    await request.save();
    res.json({ success: true, request });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.get("/admin/all", authMiddleware, roleMiddleware("admin", "volunteer"), async (req, res) => {
  try {
    const requests = await DonationRequest.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, requests });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
