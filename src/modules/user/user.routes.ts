import { Router } from "express";
import { authMiddleware, roleMiddleware } from "../../middleware/auth.js";
import { DonationRequest } from "../../models/donation.model.js";
import { Funding } from "../../models/funding.model.js";
import { User } from "../../models/user.model.js";
import type { Role, UserStatus } from "../../models/user.model.js";

export const userRouter = Router();

userRouter.get("/search", async (req, res) => {
  try {
    const { bloodGroup, district, upazila } = req.query;
    const filter: Record<string, unknown> = { role: "donor", status: "active" };
    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (district) filter.district = district;
    if (upazila) filter.upazila = upazila;
    const donors = await User.find(filter).select("-password -email").lean();
    res.json({ success: true, donors });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

userRouter.get("/", authMiddleware, roleMiddleware("admin"), async (_req, res) => {
  try {
    const users = await User.find().select("-password").lean();
    res.json({ success: true, users });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

userRouter.get("/stats", authMiddleware, async (_req, res) => {
  try {
    const [donors, funding, requests] = await Promise.all([
      User.countDocuments({ role: "donor" }),
      Funding.aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }]),
      DonationRequest.countDocuments(),
    ]);
    res.json({ success: true, stats: { donors, funding: funding[0]?.total || 0, requests } });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

userRouter.patch("/:id/role", authMiddleware, roleMiddleware("admin"), async (req, res) => {
  try {
    const role = req.body.role as Role;
    if (!["donor", "volunteer", "admin"].includes(role)) return res.status(400).json({ success: false, message: "Invalid role." });
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select("-password");
    res.json({ success: true, user });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

userRouter.patch("/:id/status", authMiddleware, roleMiddleware("admin"), async (req, res) => {
  try {
    const status = req.body.status as UserStatus;
    if (!["active", "blocked"].includes(status)) return res.status(400).json({ success: false, message: "Invalid status." });
    const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true }).select("-password");
    res.json({ success: true, user });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

userRouter.patch("/:id/profile", authMiddleware, async (req, res) => {
  try {
    if (req.user!.id !== req.params.id && req.user!.role !== "admin") {
      return res.status(403).json({ success: false, message: "Not allowed." });
    }
    const { name, bloodGroup, district, upazila, avatar } = req.body;
    const user = await User.findByIdAndUpdate(req.params.id, { name, bloodGroup, district, upazila, avatar }, { new: true }).select("-password");
    res.json({ success: true, user });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
