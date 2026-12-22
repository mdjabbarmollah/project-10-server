import { Router } from "express";
import { authMiddleware, roleMiddleware } from "../../middleware/auth.js";
import { DonationRequest } from "../../models/donation.model.js";
import { Funding } from "../../models/funding.model.js";
import { User } from "../../models/user.model.js";

export const analyticsRouter = Router();

/** Dashboard analytics: counts by status, blood-group demand and funding total. */
analyticsRouter.get("/overview", authMiddleware, roleMiddleware("admin", "volunteer"), async (_req, res) => {
  try {
    const [byStatus, byBlood, funding, donors] = await Promise.all([
      DonationRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      DonationRequest.aggregate([{ $group: { _id: "$bloodGroup", count: { $sum: 1 } } }]),
      Funding.aggregate([{ $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }]),
      User.countDocuments({ role: "donor" }),
    ]);
    const statuses: Record<string, number> = {};
    byStatus.forEach((s) => { statuses[s._id] = s.count; });
    const bloodGroups: Record<string, number> = {};
    byBlood.forEach((b) => { bloodGroups[b._id] = b.count; });
    res.json({
      success: true,
      analytics: {
        requests: statuses,
        bloodGroupDemand: bloodGroups,
        totalFunding: funding[0]?.total || 0,
        fundingCount: funding[0]?.count || 0,
        donors,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
