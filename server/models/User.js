import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const readingGoalSchema = new mongoose.Schema({
  year: { type: Number, required: true },
  targetBooks: { type: Number, required: true, min: 1, max: 500 },
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, minlength: 8, select: false },
  readingGoals: { type: [readingGoalSchema], default: [{ year: 2026, targetBooks: 12 }] },
  createdAt: { type: Date, default: Date.now },
});

userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model("User", userSchema);
