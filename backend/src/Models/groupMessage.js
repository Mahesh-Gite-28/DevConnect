const mongoose = require("mongoose");
const { GROUP_LIMITS } = require("../utils/constants");

const groupMessageSchema = new mongoose.Schema({
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", required: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, required: true, trim: true, maxlength: GROUP_LIMITS.MESSAGE_MAX_LENGTH },
}, { timestamps: true });

groupMessageSchema.index({ groupId: 1, _id: -1 });

module.exports = mongoose.model("GroupMessage", groupMessageSchema);
