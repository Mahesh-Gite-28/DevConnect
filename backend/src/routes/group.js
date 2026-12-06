const express = require("express");
const mongoose = require("mongoose");
const userauth = require("../middlewares/auth");
const Group = require("../Models/group");
const GroupMessage = require("../Models/groupMessage");
const ConnectionRequest = require("../Models/connectionRequest");
const { GROUP_LIMITS } = require("../utils/constants");
const { createGroup } = require("../utils/groupService");

const groupRouter = express.Router();

function validId(id) {
  return typeof id === "string" && id.length === 24 && mongoose.isValidObjectId(id);
}

function validName(name) {
  return typeof name === "string" && name.trim().length > 0 && name.trim().length <= GROUP_LIMITS.NAME_MAX_LENGTH;
}

function validMemberIds(ids) {
  return Array.isArray(ids) && ids.length > 0 && ids.length < GROUP_LIMITS.MAX_MEMBERS && ids.every(validId);
}

async function areConnections(userId, memberIds, session = null) {
  const connections = await ConnectionRequest.find({
    status: "accept",
    $or: [
      { fromUserId: userId, toUserId: { $in: memberIds } },
      { toUserId: userId, fromUserId: { $in: memberIds } },
    ],
  }).session(session).select("fromUserId toUserId").lean();
  const connectedIds = new Set(connections.map(({ fromUserId, toUserId }) =>
    String(fromUserId.equals(userId) ? toUserId : fromUserId)
  ));
  return memberIds.every(id => connectedIds.has(id));
}

groupRouter.post("/group/create", userauth, async (req, res) => {
  try {
    const { name, memberIds } = req.body || {};
    const creatorId = req.user._id;
    if (!validName(name)) {
      return res.status(400).json({ message: "Invalid group name" });
    }
    if (!validMemberIds(memberIds)) {
      return res.status(400).json({ message: "Invalid member IDs or member count" });
    }
    const ids = memberIds.map(id => id.toLowerCase());
    if (new Set(ids).size !== ids.length || ids.includes(String(creatorId))) {
      return res.status(400).json({ message: "Members must be unique and exclude the creator" });
    }
    if (!await areConnections(creatorId, ids)) {
      return res.status(403).json({ message: "Every member must be an accepted connection" });
    }

    if (await Group.countDocuments({ createdBy: creatorId }) >= GROUP_LIMITS.MAX_OWNED_GROUPS) {
      return res.status(400).json({ message: "Group ownership limit reached" });
    }

    const group = await createGroup({ creatorId, name, memberIds: ids });
    res.status(201).json({
      _id: group._id,
      name: group.name,
      createdBy: group.createdBy,
      members: group.members.map(({ user, role }) => ({ user, role })),
    });
  } catch (err) {
    res.status(500).json({ message: "Could not create group" });
  }
});

groupRouter.get("/group/mine", userauth, async (req, res) => {
  try {
    const userId = req.user._id;
    const groups = await Group.aggregate([
      { $match: { "members.user": userId } },
      { $set: { activityAt: { $ifNull: ["$lastMessageAt", "$createdAt"] } } },
      { $sort: { activityAt: -1, _id: -1 } },
      { $project: {
        name: 1,
        memberCount: { $size: "$members" },
        lastMessageText: 1,
        lastMessageAt: { $ifNull: ["$lastMessageAt", null] },
        myRole: { $arrayElemAt: ["$members.role", { $indexOfArray: ["$members.user", userId] }] },
      } },
    ]);
    res.json(groups);
  } catch (err) {
    res.status(500).json({ message: "Could not list groups" });
  }
});

class GroupRequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function loadMembership(groupId, userId, session = null) {
  if (!validId(groupId)) throw new GroupRequestError(400, "Invalid group ID");
  const group = await Group.findById(groupId).session(session);
  if (!group) throw new GroupRequestError(404, "Group not found");
  const membership = group.members.find(member => member.user.equals(userId));
  if (!membership) throw new GroupRequestError(403, "Not a member of this group");
  return { group, membership };
}

function requireAdmin(membership) {
  if (membership.role !== "admin") throw new GroupRequestError(403, "Admin access required");
}

async function groupDetails(group, myRole) {
  await group.populate({
    path: "members.user",
    select: "firstName lastName photoUrl",
    transform: (user, id) => user || { _id: id },
  });
  return {
    _id: group._id,
    name: group.name,
    createdBy: group.createdBy,
    myRole,
    members: group.members.map(({ user, role }) => ({
      _id: user._id, firstName: user.firstName, lastName: user.lastName, photoUrl: user.photoUrl, role,
    })),
  };
}

groupRouter.get("/group/:groupId", userauth, async (req, res) => {
  const { group, membership } = await loadMembership(req.params.groupId, req.user._id);
  res.json(await groupDetails(group, membership.role));
});

// On a concurrent write, MongoDB retries the transaction with fresh membership and roles.
function changeGroup(action, afterCommit) {
  return async (req, res) => {
    const result = await mongoose.connection.transaction(async session => {
      const { group, membership } = await loadMembership(req.params.groupId, req.user._id, session);
      return action(req, group, membership, session);
    });
    if (afterCommit) afterCommit(req);
    res.json(result);
  };
}

groupRouter.post("/group/:groupId/members", userauth, changeGroup(async (req, group, membership, session) => {
  requireAdmin(membership);
  const { memberIds } = req.body || {};
  if (!validMemberIds(memberIds)) throw new GroupRequestError(400, "Invalid member IDs or member count");
  const ids = memberIds.map(id => id.toLowerCase());
  const existing = new Set(group.members.map(member => String(member.user)));
  if (new Set(ids).size !== ids.length || ids.some(id => existing.has(id))) {
    throw new GroupRequestError(400, "Each ID must identify a distinct new member");
  }
  if (existing.size + ids.length > GROUP_LIMITS.MAX_MEMBERS) {
    throw new GroupRequestError(400, "Group member limit reached");
  }
  if (!await areConnections(req.user._id, ids, session)) {
    throw new GroupRequestError(403, "Every member must be an accepted connection");
  }
  group.members.push(...ids.map(user => ({ user })));
  await group.save();
  return groupDetails(group, membership.role);
}));

groupRouter.delete("/group/:groupId/members/:userId", userauth, changeGroup(async (req, group, membership, session) => {
  const { userId } = req.params;
  if (!validId(userId)) throw new GroupRequestError(400, "Invalid user ID");
  const leaving = req.user._id.equals(userId);
  if (!leaving) requireAdmin(membership);
  const index = group.members.findIndex(member => member.user.equals(userId));
  if (index < 0) throw new GroupRequestError(400, "User is not a group member");
  if (!leaving && group.members[index].role === "admin" && !group.createdBy.equals(req.user._id)) {
    throw new GroupRequestError(403, "Only the creator can remove another admin");
  }

  group.members.splice(index, 1);
  if (!group.members.length) {
    await GroupMessage.deleteMany({ groupId: group._id }, { session });
    await group.deleteOne({ session });
    return { message: "Group deleted" };
  }
  if (group.createdBy.equals(userId)) {
    const byJoinDate = [...group.members].sort((a, b) => a.joinedAt - b.joinedAt);
    const successor = byJoinDate.find(member => member.role === "admin") || byJoinDate[0];
    successor.role = "admin";
    group.createdBy = successor.user;
  }
  await group.save();
  return { message: leaving ? "Left group" : "Member removed" };
}, req => {
  // Deletion happens on the final departure, so this also covers the last former member.
  const io = req.app.get("io");
  const groupId = req.params.groupId.toLowerCase();
  const personalRoom = "user:" + req.params.userId.toLowerCase();
  for (const socketId of io.sockets.adapter.rooms.get(personalRoom) || []) {
    io.sockets.sockets.get(socketId).data.groupMembershipVersion++;
  }
  io.in(personalRoom).socketsLeave(`group:${groupId}`);
  io.to(personalRoom).emit("removedFromGroup", { groupId });
}));

groupRouter.delete("/group/:groupId", userauth, async (req, res) => {
  const formerMembers = [];
  const result = await mongoose.connection.transaction(async session => {
    const { group, membership } = await loadMembership(req.params.groupId, req.user._id, session);
    requireAdmin(membership);
    formerMembers.push(...group.members.map(member => String(member.user)));
    await GroupMessage.deleteMany({ groupId: group._id }, { session });
    await group.deleteOne({ session });
    return { message: "Group deleted" };
  });
  const io = req.app.get("io");
  const groupId = req.params.groupId.toLowerCase();
  for (const memberId of formerMembers) {
    const personalRoom = "user:" + memberId.toLowerCase();
    io.to(personalRoom).emit("groupDeleted", { groupId });
    io.in(personalRoom).socketsLeave(`group:${groupId}`);
  }
  res.json(result);
});

groupRouter.patch("/group/:groupId", userauth, changeGroup(async (req, group, membership) => {
  requireAdmin(membership);
  const { name } = req.body || {};
  if (!validName(name)) throw new GroupRequestError(400, "Invalid group name");
  group.name = name;
  await group.save();
  return { message: "Group renamed" };
}));

groupRouter.get("/group/:groupId/messages", userauth, async (req, res) => {
  const { groupId } = req.params;
  await loadMembership(groupId, req.user._id);
  const { before, limit = "30" } = req.query;
  if (before !== undefined && !validId(before)) throw new GroupRequestError(400, "Invalid cursor");
  if (typeof limit !== "string" || limit.length > 16 || !/^[1-9]\d*$/.test(limit)) {
    throw new GroupRequestError(400, "Invalid limit");
  }
  const pageSize = Math.min(Number(limit), 50);
  const filter = { groupId };
  if (before) filter._id = { $lt: before };
  const rows = await GroupMessage.find(filter).sort({ _id: -1 }).limit(pageSize + 1)
    .select("senderId text createdAt").populate({
      path: "senderId", select: "firstName lastName photoUrl",
      transform: (user, id) => user || { _id: id },
    }).lean();
  const messages = rows.slice(0, pageSize).reverse().map(({ _id, senderId, text, createdAt }) => ({
    _id, senderId: senderId._id, sender: senderId, text, createdAt,
  }));
  res.json({ messages, hasMore: rows.length > pageSize, nextCursor: messages[0]?._id || null });
});

groupRouter.use("/group", (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof GroupRequestError) return res.status(err.status).json({ message: err.message });
  res.status(500).json({ message: "Group request failed" });
});

module.exports = groupRouter;
