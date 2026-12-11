import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import './Role'; // Register Role schema for population

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  // Shown as the author on the blog posts this user publishes (the username is the fallback).
  displayName: { type: String, trim: true, maxlength: 80, default: '' },
  jobTitle: { type: String, trim: true, maxlength: 80, default: '' },
  lastLogin: { type: Date },
  customPermissions: { type: mongoose.Schema.Types.Mixed, default: null }, // Optional override per user
  resetPasswordToken: { type: String },
  resetPasswordExpires: { type: Date },
  tokenVersion: { type: Number, default: 0 },
  // Brute-force protection: consecutive wrong passwords, and the time the account is locked until.
  failedLoginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date },
}, { timestamps: true });

// Hash password before saving
UserSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method to compare passwords
UserSchema.methods.comparePassword = async function(candidatePassword: string) {
  return bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.models.User || mongoose.model('User', UserSchema);
