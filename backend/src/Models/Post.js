const mongoose = require("mongoose");
const { POST_LIMITS, POST_TYPES } = require("../utils/constants");

const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  type: { type: String, enum: POST_TYPES, required: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: POST_LIMITS.TITLE_MAX },
  description: { type: String, required: true, trim: true, minlength: 1, maxlength: POST_LIMITS.DESCRIPTION_MAX },
  skills: {
    type: [{ type: String, required: true, trim: true, lowercase: true, maxlength: POST_LIMITS.SKILL_MAX_LENGTH }],
    set(values) {
      if (!Array.isArray(values)) return values;
      return [...new Set(values.map(skill => typeof skill === "string" ? skill.trim().toLowerCase() : skill))];
    },
    validate: skills => Array.isArray(skills) && skills.length <= POST_LIMITS.MAX_SKILLS,
  },
  spots: { type: Number, required: true, min: 1, max: POST_LIMITS.MAX_SPOTS, validate: Number.isInteger },
  acceptedCount: { type: Number, default: 0 },
  status: { type: String, enum: ["open", "closed"], default: "open" },
  closedReason: { type: String, enum: ["owner", "full"] },
  expiresAt: { type: Date, required: true },
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group" },
}, { timestamps: true });

postSchema.index({ status: 1, expiresAt: 1, createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ type: 1 });

module.exports = mongoose.model("Post", postSchema);
