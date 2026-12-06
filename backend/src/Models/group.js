const mongoose = require("mongoose");
const { GROUP_LIMITS } = require("../utils/constants");

const memberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["admin", "member"], default: "member" },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

const groupSchema = new mongoose.Schema({
  postId: { type: mongoose.Schema.Types.ObjectId, ref: "Post" },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: GROUP_LIMITS.NAME_MAX_LENGTH },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  members: {
    type: [memberSchema],
    validate: {
      validator(members) {
        const ids = members.map(member => String(member.user));
        return ids.length <= GROUP_LIMITS.MAX_MEMBERS && new Set(ids).size === ids.length;
      },
      message: "Group members must be unique and within the member limit",
    },
  },
  lastMessageText: { type: String, default: "" },
  lastMessageAt: Date,
}, { timestamps: true });

groupSchema.index({ "members.user": 1 });
groupSchema.index({ createdBy: 1 });

module.exports = mongoose.model("Group", groupSchema);
