const mongoose = require("mongoose");
const { POST_LIMITS } = require("../utils/constants");

const applicationSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  applicant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  message: { type: String, trim: true, maxlength: POST_LIMITS.APPLY_MESSAGE_MAX, default: "" },
  status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" },
}, { timestamps: true });

applicationSchema.index({ post: 1, applicant: 1 }, { unique: true });
applicationSchema.index({ applicant: 1, createdAt: -1 });
applicationSchema.index({ post: 1, status: 1 });

module.exports = mongoose.model("PostApplication", applicationSchema);
