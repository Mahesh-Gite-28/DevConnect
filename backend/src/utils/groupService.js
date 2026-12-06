const mongoose = require("mongoose");
const Group = require("../Models/group");
const { GROUP_LIMITS } = require("./constants");

async function createGroup({ creatorId, name, memberIds, postId, session }) {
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

  return new Group({ name, createdBy: creatorId, members, postId }).save({ session });
}

class GroupCapacityError extends Error {}

async function addMembersToGroup({ groupId, memberIds, session }) {
  if (!mongoose.isValidObjectId(groupId) || !Array.isArray(memberIds) ||
      !memberIds.every(id => mongoose.isValidObjectId(id))) throw new Error("Invalid group member IDs");
  if (!session) {
    return mongoose.connection.transaction(tx => addMembersToGroup({ groupId, memberIds, session: tx }));
  }
  const group = await Group.findById(groupId).session(session);
  if (!group) return null;
  const existing = new Set(group.members.map(member => String(member.user)));
  const ids = [...new Set(memberIds.map(id => String(id).toLowerCase()))].filter(id => !existing.has(id));
  if (group.members.length + ids.length > GROUP_LIMITS.MAX_MEMBERS) throw new GroupCapacityError("Group is full");
  const update = { $inc: { __v: 1 } };
  if (ids.length) update.$push = { members: { $each: ids.map(user => ({ user, role: "member" })) } };
  const updated = await Group.findOneAndUpdate({
    _id: groupId, $expr: { $lte: [{ $size: "$members" }, GROUP_LIMITS.MAX_MEMBERS - ids.length] },
  }, update, { new: true, session });
  if (!updated) throw new GroupCapacityError("Group is full");
  return updated;
}

module.exports = { createGroup, addMembersToGroup, GroupCapacityError };
