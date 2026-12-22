import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { DonationRequest } from "./models/donation.model.js";
import { Funding } from "./models/funding.model.js";
import { User } from "./models/user.model.js";
import { auth, authClient } from "./modules/auth/auth.instance.js";

/** Seeds test users through BetterAuth, then sample requests and funding. Run with: npm run seed */
async function seed() {
  if (!env.mongoUri) throw new Error("MONGODB_URI is required to seed.");
  await connectDB();
  await authClient.connect();

  const demoUsers = [
    { name: "Ayesha Rahman", email: "donor@bloodbondhu.demo", role: "donor", bloodGroup: "O+", district: "Dhaka", upazila: "Dhanmondi" },
    { name: "Arif Hossain", email: "volunteer@bloodbondhu.demo", role: "volunteer", bloodGroup: "A+", district: "Dhaka", upazila: "Uttara" },
    { name: "Nusrat Jahan", email: "admin@bloodbondhu.demo", role: "admin", bloodGroup: "AB-", district: "Dhaka", upazila: "Motijheel" },
    { name: "Sabbir Ahmed", email: "sabbir@example.com", role: "donor", bloodGroup: "O+", district: "Chattogram", upazila: "Panchlaish" },
  ];

  const patientImage = "https://placehold.co/600x340/FBE7E5/C1443E?text=Patient";
  const ids: Record<string, any> = {};
  for (const u of demoUsers) {
    try {
      await auth.api.signUpEmail({ body: { ...u, password: process.env.SEED_PASSWORD || "fahad123" } });
    } catch { /* already exists — sync the fields below */ }
    // Always sync role and profile, also for accounts that already existed.
    const existing = await User.findOne({ email: u.email });
    if (existing) {
      await User.findByIdAndUpdate(existing._id, {
        role: u.role, name: u.name, bloodGroup: u.bloodGroup, district: u.district, upazila: u.upazila, status: "active",
      });
      ids[u.email] = String(existing._id);
    }
  }

  const ayesha = await User.findOne({ email: "donor@bloodbondhu.demo" });
  const arif = await User.findOne({ email: "volunteer@bloodbondhu.demo" });
  const nusrat = await User.findOne({ email: "admin@bloodbondhu.demo" });
  const sabbir = await User.findOne({ email: "sabbir@example.com" });
  if (!ayesha || !arif || !nusrat || !sabbir) throw new Error("Seed users could not be created.");

  await DonationRequest.deleteMany({});
  await Funding.deleteMany({});
  await DonationRequest.create([
    { requesterId: ayesha._id, requesterName: ayesha.name, requesterEmail: ayesha.email, recipientName: "Maliha Chowdhury", patientImage, recipientDistrict: "Dhaka", recipientUpazila: "Uttara", hospitalName: "Kuwait Bangladesh Friendship Hospital", fullAddress: "Sector 6, Uttara, Dhaka", bloodGroup: "A+", donationDate: "2026-12-19", donationTime: "11:00", requestMessage: "A patient in the ICU needs one bag of blood.", status: "inprogress", donorId: arif._id, donorName: arif.name, donorEmail: arif.email },
    { requesterId: sabbir._id, requesterName: sabbir.name, requesterEmail: sabbir.email, recipientName: "Rafi Ahmed", patientImage, recipientDistrict: "Dhaka", recipientUpazila: "Dhanmondi", hospitalName: "Dhaka Medical College Hospital", fullAddress: "Zahir Raihan Rd, Dhaka", bloodGroup: "O+", donationDate: "2026-12-18", donationTime: "09:30", requestMessage: "Urgently needed for a scheduled surgery.", status: "pending" },
    { requesterId: nusrat._id, requesterName: nusrat.name, requesterEmail: nusrat.email, recipientName: "Jannat Ara", patientImage, recipientDistrict: "Dhaka", recipientUpazila: "Mirpur", hospitalName: "National Heart Foundation Hospital", fullAddress: "Mirpur, Dhaka", bloodGroup: "AB+", donationDate: "2026-12-22", donationTime: "10:30", requestMessage: "Cardiac ward patient needs one unit.", status: "pending" },
  ]);

  await Funding.create([
    { userId: ayesha._id, userName: ayesha.name, amount: 1000 },
    { userId: arif._id, userName: arif.name, amount: 500 },
    { userId: nusrat._id, userName: nusrat.name, amount: 2500 },
  ]);

  console.log("[seed] Test data created.");
  await mongoose.disconnect();
  await authClient.close();
}

seed().catch((error) => { console.error(error); process.exit(1); });
