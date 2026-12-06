const mongoose = require("mongoose");
const Group = require("../Models/group");
const { GROUP_LIMITS } = require("./constants");

async function createGroup({ creatorId, name, memberIds }) {
  if (!mongoose.isValidObjectId(creatorId) || !Array.isArray(memberIds) ||
      !memberIds.every(id => mongoose.isValidObjectId(id))) {
    throw new Error("Invalid group member IDs");
  }
  if (typeof name !== "string" || !name.trim() || name.trim().length > GROUP_LIMITS.NAME_MAX_LENGTH) {
    throw new Error("Invalid group name");
  }

  const uniqueIds = new Set(memberIds.map(id => String(id).toLowerCase()));
  uniqueIds.delete(String(creatorId).toLowerCase());
  if (uniqueIds.size + 1 > GROUP_LIMITS.MAX_MEMBERS) {
    throw new Error("Too many group members");
  }
  const members = [
    { user: creatorId, role: "admin" },
    ...Array.from(uniqueIds, user => ({ user, role: "member" })),
  ];

  return Group.create({ name, createdBy: creatorId, members });
}

module.exports = { createGroup };
