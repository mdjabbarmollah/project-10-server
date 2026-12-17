import { Document, model, Schema, Types } from "mongoose";

export interface IFunding extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  amount: number;
  method: string;
  transactionId?: string;
  createdAt: Date;
}

const fundingSchema = new Schema<IFunding>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  userName: { type: String, required: true },
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, default: "stripe" },
  transactionId: { type: String },
}, { timestamps: true });

export const Funding = model<IFunding>("Funding", fundingSchema);
