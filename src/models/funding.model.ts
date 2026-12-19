import { Document, model, Schema, Types } from "mongoose";

export interface IFunding extends Document {
  _id: Types.ObjectId;
  userId: string;
  userName: string;
  amount: number;
  currency: string;
  amountBdt: number;
  method: string;
  transactionId?: string;
  createdAt: Date;
}

const fundingSchema = new Schema<IFunding>({
  userId: { type: String, ref: "User", required: true },
  userName: { type: String, required: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: "bdt", enum: ["bdt", "usd"] },
  amountBdt: { type: Number, required: true },
  method: { type: String, default: "stripe" },
  transactionId: { type: String },
}, { timestamps: true });

export const Funding = model<IFunding>("Funding", fundingSchema);
