import { Document, model, Schema, Types } from "mongoose";

export type Role = "donor" | "volunteer" | "admin";
export type UserStatus = "active" | "blocked";

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  password: string;
  avatar?: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  role: Role;
  status: UserStatus;
  createdAt: Date;
}

const userSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  avatar: { type: String },
  bloodGroup: { type: String, required: true, default: "O+" },
  district: { type: String, required: true },
  upazila: { type: String, required: true },
  role: { type: String, enum: ["donor", "volunteer", "admin"], default: "donor" },
  status: { type: String, enum: ["active", "blocked"], default: "active" },
}, { timestamps: true });

export const User = model<IUser>("User", userSchema);
