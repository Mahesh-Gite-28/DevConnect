const socket = require("socket.io");
const socketAuth = require("../middlewares/socketAuth");
const Chat = require("../Models/chat");

const mongoose = require("mongoose");
const Group = require("../Models/group");
const GroupMessage = require("../Models/groupMessage");
const { GROUP_LIMITS } = require("./constants");

function validGroupId(id) {
  return typeof id === "string" && id.length === 24 && mongoose.isValidObjectId(id);
}

const onlineUsers = new Map(); 
// Map<userId, Set<socketId>>

const initializeSocket = (server) => {
  const io = socket(server, {
    cors: {
      origin: process.env.FRONTEND_URL,
      credentials: true,
    },
  });

  io.use(socketAuth);

  io.on("connection", (socket) => {
    const userId = socket.user._id.toString();

    socket.join(`user:${userId}`);
    socket.data.groupMembershipVersion = 0;
    let recentSends = [];

    socket.on("joinGroup", async payload => {
      const id = payload?.groupId;
      if (!validGroupId(id)) return socket.emit("groupError", { message: "Invalid group ID" });
      const groupId = id.toLowerCase();
      try {
        // A removal can commit while the membership query is in flight.
        let version;
        let member;
        do {
          version = socket.data.groupMembershipVersion;
          member = await Group.exists({ _id: groupId, "members.user": userId });
        } while (socket.connected && version !== socket.data.groupMembershipVersion);
        if (!socket.connected) return;
        if (!member) return socket.emit("groupError", { message: "Not a member of this group" });
        socket.join(`group:${groupId}`);
        socket.emit("groupJoined", { groupId });
      } catch {
        socket.emit("groupError", { message: "Could not join group" });
      }
    });

    socket.on("sendGroupMessage", async (payload, ack) => {
      function reject(message) {
        socket.emit("groupError", { message });
        if (typeof ack === "function") ack({ ok: false, error: message });
      }
      if (!validGroupId(payload?.groupId)) return reject("Invalid group ID");
      const groupId = payload.groupId.toLowerCase();
      const text = typeof payload.text === "string" ? payload.text.trim() : "";
      if (!text || text.length > GROUP_LIMITS.MESSAGE_MAX_LENGTH) return reject("Invalid message text");
      const now = Date.now();
      recentSends = recentSends.filter(time => now - time < 10000);
      if (recentSends.length >= 20) return reject("Message rate limit reached");
      recentSends.push(now);

      try {
        const saved = await mongoose.connection.transaction(async session => {
          const createdAt = new Date();
          const result = await Group.updateOne(
            { _id: groupId, "members.user": userId },
            { $set: { lastMessageText: text.slice(0, 100), lastMessageAt: createdAt } },
            { session },
          );
          if (!result.matchedCount) return null;
          const message = new GroupMessage({ groupId, senderId: userId, text, createdAt });
          return message.save({ session });
        });
        if (!saved) return reject("Not a member of this group");
        const { firstName, lastName, photoUrl } = socket.user;
        const message = {
          _id: saved._id, groupId, senderId: userId, sender: { firstName, lastName, photoUrl },
          text, createdAt: saved.createdAt,
        };
        io.to(`group:${groupId}`).emit("receiveGroupMessage", message);
        if (typeof ack === "function") ack({ ok: true, message });
      } catch {
        reject("Could not send group message");
      }
    });

    // ==============================
    // ✅ ONLINE LOGIC (Multi-tab Safe)
    // ==============================
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }

    onlineUsers.get(userId).add(socket.id);

    io.emit("userStatusChanged", {
      userId,
      online: true,
    });

    // ==============================
    // 🔥 JOIN CHAT ROOM
    // ==============================
    socket.on("joinChat", ({ targetUserid }) => {
      const roomId = [userId, targetUserid].sort().join("_");
      socket.join(roomId);
    });

    // ==============================
    // 💬 SEND MESSAGE
    // ==============================
    socket.on("sendMessage", async ({ targetUserid, newMsg }) => {
      try {
        const roomId = [userId, targetUserid].sort().join("_");

        let chat = await Chat.findOne({
          participants: { $all: [userId, targetUserid] },
        });

        if (!chat) {
          chat = new Chat({
            participants: [userId, targetUserid],
            messages: [],
          });
        }

        chat.messages.push({
          senderId: userId,
          text: newMsg,
        });

        await chat.save();

        io.to(roomId).emit("receiveMessage", {
          senderId: userId,
          message: newMsg,
        });

      } catch (err) {
        console.log("Message Save Error:", err.message);
      }
    });

    // ==============================
    // ❓ CHECK ONLINE STATUS
    // ==============================
    socket.on("checkOnlineStatus", ({ targetUserid }) => {
      const isOnline = onlineUsers.has(targetUserid);

      socket.emit("onlineStatus", {
        userId: targetUserid,
        online: isOnline,
      });
    });

    // ==============================
    // ❌ DISCONNECT LOGIC
    // ==============================
    socket.on("disconnect", () => {
      if (onlineUsers.has(userId)) {
        onlineUsers.get(userId).delete(socket.id);

        if (onlineUsers.get(userId).size === 0) {
          onlineUsers.delete(userId);

          io.emit("userStatusChanged", {
            userId,
            online: false,
          });
        }
      }

      console.log("User Disconnected:", userId);
    });
  });
  return io;
};

module.exports = initializeSocket;
