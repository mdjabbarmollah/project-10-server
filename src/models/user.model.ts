import { Document, model, Schema } from "mongoose";

export type Role = "donor" | "volunteer" | "admin";
export type UserStatus = "active" | "blocked";

export interface IUser extends Document<string> {
  _id: string;
  name: string;
  email: string;
  password?: string;
  avatar?: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  role: Role;
  status: UserStatus;
  createdAt: Date;
}

// BetterAuth writes to the singular `user` collection with string ids.
const userSchema = new Schema<IUser>({
  _id: { type: String },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, select: false },
  avatar: { type: String },
  bloodGroup: { type: String, required: true, default: "O+" },
  district: { type: String, required: true, default: "Dhaka" },
  upazila: { type: String, required: true, default: "Dhanmondi" },
  role: { type: String, enum: ["donor", "volunteer", "admin"], default: "donor" },
  status: { type: String, enum: ["active", "blocked"], default: "active" },
}, { timestamps: true, collection: "user", versionKey: false });

export const User = model<IUser>("User", userSchema);
