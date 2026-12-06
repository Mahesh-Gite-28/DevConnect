const { createRequire } = require("node:module");
const path = require("node:path");
const mongoose = require("mongoose");
const { TOKEN, GROUP_ID, MSG } = process.env;

if (!TOKEN || !mongoose.isValidObjectId(GROUP_ID)) {
  console.error("Set TOKEN and a valid GROUP_ID.");
  process.exit(1);
}
const frontendRequire = createRequire(path.resolve(__dirname, "../../../frontend/package.json"));
let io;
try {
  io = frontendRequire("socket.io-client").io;
} catch {
  console.error("Missing socket.io-client. Run npm install --prefix frontend");
  process.exit(1);
}
const socket = io("http://localhost:7777", { extraHeaders: { Cookie: "token=" + TOKEN } });
socket.onAny((event, ...args) => console.log(event, ...args));
socket.on("connect_error", () => console.error("Connection failed"));
socket.on("disconnect", reason => console.log("disconnect", reason));
socket.on("connect", () => {
  console.log("connect");
  socket.emit("joinGroup", { groupId: GROUP_ID });
});
socket.on("groupJoined", ({ groupId }) => {
  if (MSG !== undefined) socket.emit("sendGroupMessage", { groupId, text: MSG }, ack => console.log("ack", ack));
});
