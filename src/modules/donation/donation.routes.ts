import { Router } from "express";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { authMiddleware, roleMiddleware } from "../../middleware/auth.js";
import { BLOOD_GROUPS, validateDonation } from "../../middleware/validate.js";
import { DonationRequest } from "../../models/donation.model.js";
import type { RequestStatus } from "../../models/donation.model.js";
import { User } from "../../models/user.model.js";
import { pageMeta, pagination } from "../../utils/pagination.js";

export const donationRouter = Router();

// In-process lock keyed by user + request payload (10s window).
const recentSubmits = new Map<string, number>();

// Public: only pending requests
donationRouter.get("/public", async (_req, res) => {
  if (!env.mongoUri) return res.json({ success: true, requests: [], demo: true });
  try {
    // Public list exposes only the fields shown on the public cards.
    const requests = await DonationRequest.find({ status: "pending" })
      .select("recipientName recipientDistrict recipientUpazila bloodGroup donationDate donationTime status createdAt")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, requests });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.get("/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: "Request not found." });
    }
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
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: "Request not found." });
    }
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const owner = request.requesterId.toString() === req.user!.id;
    if (!owner && req.user!.role !== "admin") return res.status(403).json({ success: false, message: "Not allowed." });
    const actor = (mongoose.isValidObjectId(req.user!.id) ? await User.findById(req.user!.id) : null) ??
      (await User.findOne({ email: req.user!.email.toLowerCase() }));
    if (actor?.status === "blocked") return res.status(403).json({ success: false, message: "Your account is blocked." });
    if (req.body.bloodGroup !== undefined && !BLOOD_GROUPS.includes(req.body.bloodGroup)) {
      return res.status(400).json({ success: false, message: "Invalid blood group." });
    }
    // Only request content can be edited here. Status, requester and donor fields are server-managed.
    const editable = ["recipientName", "patientImage", "recipientDistrict", "recipientUpazila", "hospitalName", "fullAddress", "bloodGroup", "donationDate", "donationTime", "requestMessage"];
    for (const key of editable) {
      if (req.body[key] !== undefined) (request as any)[key] = req.body[key];
    }
    await request.save();
    res.json({ success: true, request });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.delete("/:id", authMiddleware, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: "Request not found." });
    }
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const owner = request.requesterId.toString() === req.user!.id;
    if (!owner && req.user!.role !== "admin") return res.status(403).json({ success: false, message: "Not allowed." });
    const actor = (mongoose.isValidObjectId(req.user!.id) ? await User.findById(req.user!.id) : null) ??
      (await User.findOne({ email: req.user!.email.toLowerCase() }));
    if (actor?.status === "blocked") return res.status(403).json({ success: false, message: "Your account is blocked." });
    await request.deleteOne();
    res.json({ success: true, message: "Request deleted." });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

donationRouter.patch("/:id/status", authMiddleware, async (req, res) => {
  try {
    const status = req.body.status as RequestStatus;
    if (!["pending", "inprogress", "done", "canceled"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status." });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: "Request not found." });
    }
    const request = await DonationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found." });
    const actor = (mongoose.isValidObjectId(req.user!.id) ? await User.findById(req.user!.id) : null) ??
      (await User.findOne({ email: req.user!.email.toLowerCase() }));
    if (actor?.status === "blocked") return res.status(403).json({ success: false, message: "Your account is blocked." });
    const owner =
      request.requesterId.toString() === req.user!.id ||
      request.requesterEmail.toLowerCase() === req.user!.email.toLowerCase();
    // Admins and volunteers may update the status of any request.
    // Volunteers can update the status only — they never become the assigned donor.
    const isManager = req.user!.role === "admin" || req.user!.role === "volunteer";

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
      // Manager status update: change the status only, do not assign a donor.
      if (isManager) {
        request.status = status;
        await request.save();
        return res.json({ success: true, request });
      }
      if (owner) {
        return res.status(400).json({ success: false, message: "You cannot donate to your own request." });
      }
      if (request.status !== "pending") {
        return res.status(400).json({ success: false, message: "Only pending requests can be accepted." });
      }
      if (request.donorId || request.donorEmail) {
        return res.status(409).json({ success: false, message: "A donor has already responded to this request." });
      }

      const donor =
        (mongoose.isValidObjectId(req.user!.id) ? await User.findById(req.user!.id) : null) ??
        (await User.findOne({ email: req.user!.email.toLowerCase() }));

      if (!donor) {
        return res.status(404).json({ success: false, message: "Donor account not found." });
      }
      if (donor.status === "blocked") {
        return res.status(403).json({ success: false, message: "Your account is blocked." });
      }

      // Atomic transition prevents two donors from claiming the same request.
      const updated = await DonationRequest.findOneAndUpdate(
        {
          _id: req.params.id,
          status: "pending",
          $or: [{ donorEmail: { $exists: false } }, { donorEmail: "" }, { donorEmail: null }],
        },
        {
          $set: {
            status: "inprogress",
            donorId: String(donor._id),
            donorName: donor.name,
            donorEmail: donor.email,
          },
        },
        { new: true }
      );
      if (!updated) {
        return res.status(409).json({ success: false, message: "A donor has already responded to this request." });
      }
      return res.json({ success: true, request: updated });
    }

    // Done / canceled — admin or volunteer may update any request.
    // A donor can update only his own request, and only while it is in progress.
    if (!isManager) {
      if (!owner) {
        return res.status(403).json({ success: false, message: "Not allowed." });
      }
      if (request.status !== "inprogress") {
        return res.status(403).json({ success: false, message: "You can only update a request while it is in progress." });
      }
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
