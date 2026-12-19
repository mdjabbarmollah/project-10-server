import { Document, model, Schema, Types } from "mongoose";

export type RequestStatus = "pending" | "inprogress" | "done" | "canceled";

export interface IDonationRequest extends Document {
  _id: Types.ObjectId;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  patientImage: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: RequestStatus;
  donorId?: string;
  donorName?: string;
  donorEmail?: string;
  createdAt: Date;
}

const donationSchema = new Schema<IDonationRequest>({
  requesterId: { type: String, ref: "User", required: true },
  requesterName: { type: String, required: true },
  requesterEmail: { type: String, required: true },
  recipientName: { type: String, required: true },
  patientImage: { type: String, required: true },
  recipientDistrict: { type: String, required: true },
  recipientUpazila: { type: String, required: true },
  hospitalName: { type: String, required: true },
  fullAddress: { type: String, required: true },
  bloodGroup: { type: String, required: true },
  donationDate: { type: String, required: true },
  donationTime: { type: String, required: true },
  requestMessage: { type: String, required: true },
  status: { type: String, enum: ["pending", "inprogress", "done", "canceled"], default: "pending" },
  donorId: { type: String, ref: "User" },
  donorName: { type: String },
  donorEmail: { type: String },
}, { timestamps: true });

export const DonationRequest = model<IDonationRequest>("DonationRequest", donationSchema);
