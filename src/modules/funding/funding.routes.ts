import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import { Funding } from "../../models/funding.model";
import { User } from "../../models/user.model";

export const fundingRouter = Router();

fundingRouter.get("/", authMiddleware, async (req, res) => {
  try {
    const fundings = await Funding.find().sort({ createdAt: -1 }).lean();
    const total = fundings.reduce((sum, f) => sum + f.amount, 0);
    res.json({ success: true, fundings, total });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

fundingRouter.post("/demo", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user!.id);
    const funding = await Funding.create({ userId: user!._id, userName: user!.name, amount: Number(req.body.amount), method: "demo" });
    res.status(201).json({ success: true, funding });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});
