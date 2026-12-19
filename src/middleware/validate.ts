import { NextFunction, Request, Response } from "express";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/** Validates the donation request payload before it reaches the controller. */
export function validateDonation(req: Request, res: Response, next: NextFunction) {
  const required = ["recipientName", "patientImage", "recipientDistrict", "recipientUpazila", "hospitalName", "fullAddress", "bloodGroup", "donationDate", "donationTime", "requestMessage"];
  const missing = required.filter((field) => !req.body?.[field]);
  if (missing.length) return res.status(400).json({ success: false, message: `Missing fields: ${missing.join(", ")}` });
  if (!BLOOD_GROUPS.includes(req.body.bloodGroup)) return res.status(400).json({ success: false, message: "Invalid blood group." });
  if (Number.isNaN(Date.parse(req.body.donationDate))) return res.status(400).json({ success: false, message: "Invalid donation date." });
  next();
}
