const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { createRequire } = require("node:module");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const User = require("../../src/Models/User");
const Connection = require("../../src/Models/connectionRequest");
const Group = require("../../src/Models/group");
const GroupMessage = require("../../src/Models/groupMessage");
const Chat = require("../../src/Models/chat");

const backend = path.resolve(__dirname, "../..");
const base = "http://127.0.0.1:7799";
const childEnv = { ...process.env, PORT: "7799" };
const fixtureEmail = /^gt_.*@example\.test$/;
const emails = [];
const tracked = new Map([User, Connection, Group, GroupMessage, Chat].map(model => [model, new Set()]));
const sections = { g1, g2, g3, g4 };
let child;
let closed;
let interrupted = false;
let stage = "configuration";

function record(model, id) {
  tracked.get(model).add(String(id));
}

function check(name, fn) {
  try {
    fn();
    console.log("PASS", name);
  } catch {
    console.log("FAIL", name);
    process.exitCode = 1;
  }
}

function running() {
  if (interrupted) throw new Error();
}

async function request(route, user, body, method = body === undefined ? "GET" : "POST") {
  running();
  const headers = {};
  if (user) headers.Cookie = user.cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(base + route, {
    method,
    headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  const data = res.headers.get("content-type")?.includes("application/json")
    ? await res.json() : await res.text();
  return { status: res.status, data, cookies: res.headers.getSetCookie() };
}

async function startServer() {
  child = spawn(process.execPath, ["src/app.js"], {
    cwd: backend, env: childEnv, stdio: ["ignore", "pipe", "ignore"],
  });
  closed = new Promise(resolve => child.once("close", resolve));
  let ready = false;
  let tail = "";
  child.stdout.on("data", chunk => {
    tail = (tail + chunk.toString()).slice(-1024);
    if (tail.includes("server is listening on port 7799")) ready = true;
  });
  let spawnFailed = false;
  child.on("error", () => { spawnFailed = true; });
  for (let i = 0; i < 150; i++) {
    running();
    if (child.exitCode !== null || child.signalCode || spawnFailed) break;
    if (ready && (await request("/group/mine")).status === 401) return;
    await delay(200);
  }
  throw new Error();
}

async function account(label) {
  const emailID = "gt_" + randomUUID() + "@example.test";
  const password = randomUUID() + "aA1!";
  const payload = { firstName: "Tester" + label, lastName: "Group", emailID, password };
  emails.push(emailID);
  const signup = await request("/signup", null, payload);
  if (signup.status === 201) record(User, signup.data._id);
  if (signup.status !== 429) {
    check(label + " signup", () => assert.equal(signup.status, 201));
    assert.equal(signup.status, 201);
    const login = await request("/login", null, { emailID, password });
    if (login.status !== 429) {
      const cookie = login.cookies.find(value => value.startsWith("token="))?.split(";")[0];
      check(label + " login and session", () => {
        assert.equal(login.status, 200);
        assert.equal(login.data._id, signup.data._id);
        assert.ok(cookie?.length > 6);
      });
      assert.ok(cookie && login.status === 200 && login.data._id === signup.data._id);
      return { id: signup.data._id, cookie };
    }
  }
  console.log("SKIP", label + " rate-limited auth request; using model session");
  let user = await User.findOne({ emailID });
  if (!user) {
    user = new User(payload);
    user.password = await user.gethash();
    await user.save();
  }
  record(User, user._id);
  return { id: String(user._id), cookie: "token=" + await user.getjwt() };
}

async function connect(from, to) {
  running();
  const connection = new Connection({ fromUserId: from.id, toUserId: to.id, status: "accept" });
  record(Connection, connection._id);
  await connection.save();
}

async function create(user, name, memberIds) {
  const result = await request("/group/create", user, { name, memberIds });
  if (result.status === 201 && mongoose.isValidObjectId(result.data._id)) {
    record(Group, result.data._id);
  }
  return result;
}

async function g1() {
  const users = [];
  for (const label of "ABCDE") users.push(await account(label));
  const [a, b, c, d, e] = users;
  await connect(a, b);
  await connect(d, a);
  await connect(e, b);
  check("C has no connections", await equalsCount(Connection, {
    $or: [{ fromUserId: c.id }, { toUserId: c.id }],
  }, 0));

  const made = await create(a, "  Dev team  ", [b.id, d.id]);
  check("A creates with both connection directions", () => assert.equal(made.status, 201));
  assert.equal(made.status, 201);
  const id = made.data._id;
  check("trimmed name, roles and public create fields only", () => {
    assert.ok(mongoose.isValidObjectId(id));
    assert.deepEqual(made.data, {
      _id: id, name: "Dev team", createdBy: a.id,
      members: [a, b, d].map(user => ({ user: user.id, role: user === a ? "admin" : "member" })),
    });
  });
  for (const [user, label, role] of [[a, "A", "admin"], [b, "B", "member"]]) {
    const list = await request("/group/mine", user);
    check(label + " list membership and empty preview", () => {
      assert.equal(list.status, 200);
      const [item] = list.data;
      assert.equal(list.data.length, 1);
      assert.ok(item.lastMessageAt == null);
      assert.deepEqual({ ...item, lastMessageAt: null }, {
        _id: id, name: "Dev team", memberCount: 3, lastMessageText: "", lastMessageAt: null, myRole: role,
      });
    });
    const details = await request("/group/" + id, user);
    check(label + " details and public member fields only", () => {
      assert.equal(details.status, 200);
      assert.deepEqual(Object.keys(details.data).sort(), ["_id", "createdBy", "members", "myRole", "name"]);
      assert.equal(details.data.myRole, role);
      assert.deepEqual(details.data.members.map(m => m._id), [a.id, b.id, d.id]);
      for (const member of details.data.members) {
        assert.deepEqual(Object.keys(member).sort(), ["_id", "firstName", "lastName", "photoUrl", "role"]);
      }
    });
  }
  const hidden = await request("/group/mine", c);
  check("C list excludes group", () => {
    assert.equal(hidden.status, 200);
    assert.deepEqual(hidden.data, []);
  });
  for (const [name, route, user, status, body] of [
    ["C details", "/group/" + id, c, 403],
    ["malformed group ID", "/group/bad-id", a, 400],
    ["missing group", "/group/" + new mongoose.Types.ObjectId(), a, 404],
    ["anonymous details", "/group/" + id, null, 401],
    ["anonymous list", "/group/mine", null, 401],
    ["anonymous create", "/group/create", null, 401, { name: "Team", memberIds: [b.id] }],
  ]) {
    const res = await request(route, user, body);
    check(name, () => assert.equal(res.status, status));
  }
  for (const [label, ids, status, name = "Team"] of [
    ["mixed connections", [b.id, c.id], 403],
    ["self", [a.id], 400], ["duplicate", [b.id, b.id], 400],
    ["invalid ID", ["bad-id"], 400], ["non-string ID", [12], 400],
    ["empty array", [], 400], ["non-array", b.id, 400],
    ["20 IDs", Array.from({ length: 20 }, () => String(new mongoose.Types.ObjectId())), 400],
    ["blank name", [b.id], 400, " "], ["non-string name", [b.id], 400, 12],
    ["51-character name", [b.id], 400, "x".repeat(51)],
  ]) {
    const res = await create(a, name, ids);
    check("reject " + label, () => assert.equal(res.status, status));
  }

  check("E initially owns zero groups", await equalsCount(Group, { createdBy: e.id }, 0));
  const parallel = await Promise.allSettled([create(e, "First", [b.id]), create(e, "Second", [b.id])]);
  check("both parallel creates return 201", () => {
    assert.deepEqual(parallel.map(r => r.value?.status), [201, 201]);
  });
  for (let n = 3; n <= 10; n++) {
    const result = await create(e, "Group " + n, [b.id]);
    check("E create " + n, () => assert.equal(result.status, 201));
  }
  const excess = await create(e, "Eleventh", [b.id]);
  check("eleventh group rejected", () => assert.equal(excess.status, 400));
  const expected = await Group.find({ createdBy: e.id }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
  const mine = await request("/group/mine", e);
  check("E owns ten groups listed newest first", () => {
    assert.equal(mine.status, 200);
    assert.equal(expected.length, 10);
    assert.deepEqual(mine.data.map(g => g._id), expected.map(g => String(g._id)));
  });
}

async function fillerConnections(admin, count) {
  const password = await new User({ password: randomUUID() + "aA1!" }).gethash();
  const users = Array.from({ length: count }, () => {
    const emailID = "gt_" + randomUUID() + "@example.test";
    emails.push(emailID);
    const user = new User({ firstName: "Filler", lastName: "Group", emailID, password });
    record(User, user._id);
    return user;
  });
  await User.insertMany(users);
  const edges = users.map(user => {
    const edge = new Connection({ fromUserId: admin.id, toUserId: user._id, status: "accept" });
    record(Connection, edge._id);
    return edge;
  });
  await Connection.insertMany(edges);
  return users.map(user => String(user._id));
}

async function g2() {
  const accounts = [];
  for (const label of ["Owner", "Early", "Later", "Added", "Out"]) accounts.push(await account(label));
  const [owner, early, later, added, out] = accounts;
  for (const user of [early, later, added]) await connect(user, owner);
  const created = await create(owner, "Members", [later.id, early.id]);
  assert.equal(created.status, 201);
  const id = created.data._id;
  const route = "/group/" + id;
  const add = (actor, ids) => request(route + "/members", actor, { memberIds: ids });
  const remove = (actor, target) => request(route + "/members/" + target, actor, undefined, "DELETE");
  const rename = (actor, name) => request(route, actor, { name }, "PATCH");
  async function status(label, promise, expected) {
    const result = await promise;
    check(label, () => assert.equal(result.status, expected));
    return result;
  }

  const missing = String(new mongoose.Types.ObjectId());
  for (const [method, suffix, body] of [
    ["POST", "/members", { memberIds: [added.id] }],
    ["DELETE", "/members/" + early.id, undefined], ["PATCH", "", { name: "Change" }],
  ]) {
    for (const [label, groupId, actor, expected] of [
      ["unauthenticated", id, null, 401], ["outsider", id, out, 403],
      ["missing group", missing, owner, 404], ["invalid group ID", "bad-id", owner, 400],
    ]) {
      await status(method + " " + label, request("/group/" + groupId + suffix, actor, body, method), expected);
    }
  }
  await status("non-admin add", add(early, [added.id]), 403);
  await status("non-connection add", add(owner, [added.id, out.id]), 403);
  await status("existing member add", add(owner, [early.id]), 400);
  await status("duplicate add", add(owner, [added.id, added.id]), 400);
  await status("invalid member ID in add", add(owner, [123]), 400);
  await status("invalid removal ID", remove(owner, "bad-id"), 400);
  const updated = await status("admin adds connection", add(owner, [added.id]), 200);
  const details = await request(route, owner);
  check("add returns updated public details", () => {
    assert.equal(details.status, 200);
    assert.deepEqual(updated.data, details.data);
    assert.deepEqual(updated.data.members.map(m => m._id), [owner.id, later.id, early.id, added.id]);
  });
  await status("plain member removing another member", remove(later, early.id), 403);
  await status("admin removes member", remove(owner, added.id), 200);
  await status("removed member details", request(route, added), 403);
  await status("admin rename", rename(owner, "  New name  "), 200);
  const renamed = await request(route, early);
  check("trimmed rename persisted", () => assert.equal(renamed.data.name, "New name"));
  await status("non-admin rename", rename(early, "Another"), 403);
  for (const [label, name] of [["blank", " "], ["non-string", 12], ["long", "x".repeat(51)]]) {
    await status(label + " rename", rename(owner, name), 400);
  }

  // Distinct dates exercise succession independently of the stored array order.
  await Group.updateOne({ _id: id, "members.user": early.id }, {
    $set: { "members.$.joinedAt": new Date(0) },
  });
  await status("last admin leaves", remove(owner, owner.id), 200);
  const inherited = await request(route, early);
  check("earliest member promoted and becomes creator", () => {
    assert.equal(inherited.status, 200);
    assert.equal(inherited.data.createdBy, early.id);
    assert.equal(inherited.data.myRole, "admin");
    assert.deepEqual(inherited.data.members.map(m => m.role), ["member", "admin"]);
  });
  await status("ordinary member leaves", remove(later, later.id), 200);
  const message = new GroupMessage({ groupId: id, senderId: early.id, text: "Cleanup fixture" });
  record(GroupMessage, message._id);
  await message.save();
  await status("last member leaves", remove(early, early.id), 200);
  check("empty group deleted", await equalsCount(Group, { _id: id }, 0));
  check("empty group messages deleted", await equalsCount(GroupMessage, { groupId: id }, 0));

  const multi = await create(owner, "Admins", [later.id, early.id, added.id]);
  assert.equal(multi.status, 201);
  const multiRoute = "/group/" + multi.data._id;
  for (const user of [later, early, added]) {
    await Group.updateOne({ _id: multi.data._id, "members.user": user.id }, {
      $set: { "members.$.role": "admin", "members.$.joinedAt": new Date(user === early ? 0 : 1000) },
    });
  }
  const kick = (actor, target) => request(multiRoute + "/members/" + target.id, actor, undefined, "DELETE");
  await status("non-creator admin removing another admin", kick(later, added), 403);
  await status("creator removes another admin", kick(owner, added), 200);
  await status("creator leaves other admins", kick(owner, owner), 200);
  const transferred = await request(multiRoute, early);
  check("ownership transferred to earliest remaining admin", () => {
    assert.equal(transferred.data.createdBy, early.id);
    assert.ok(transferred.data.members.some(m => m._id === early.id && m.role === "admin"));
  });

  const full = await create(owner, "Capacity", [early.id]);
  assert.equal(full.status, 201);
  const fillers = await fillerConnections(owner, 19);
  const fill = ids => request("/group/" + full.data._id + "/members", owner, { memberIds: ids });
  await status("fill to 19 members", fill(fillers.slice(0, 17)), 200);
  const contenders = await Promise.allSettled(fillers.slice(17).map(userId => fill([userId])));
  check("parallel adds admit member 20 and reject member 21", () => {
    assert.deepEqual(contenders.map(result => result.value?.status).sort(), [200, 400]);
  });
  const capacity = await request("/group/" + full.data._id, owner);
  check("capacity remains 20 distinct members", () => {
    assert.equal(capacity.data.members.length, 20);
    assert.equal(new Set(capacity.data.members.map(m => m._id)).size, 20);
  });
}

function nextEvent(socket, event, trigger) {
  running();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, receive);
      reject(new Error("Timed out waiting for " + event));
    }, 15000);
    function receive(data) {
      clearTimeout(timer);
      resolve(data);
    }
    socket.once(event, receive);
    trigger();
  });
}

async function g3() {
  const owner = await account("Sender");
  const member = await account("Reader");
  const outsider = await account("Visitor");
  await connect(owner, member);
  const history = await create(owner, "History", [member.id]);
  assert.equal(history.status, 201);
  const historyId = history.data._id;
  const rows = Array.from({ length: 75 }, (_, i) => {
    const row = new GroupMessage({ groupId: historyId, senderId: owner.id, text: "History " + i });
    record(GroupMessage, row._id);
    return row;
  });
  await GroupMessage.insertMany(rows);
  const route = "/group/" + historyId + "/messages";
  let query = "";
  let all = [];
  for (const [index, length] of [30, 30, 15].entries()) {
    const page = await request(route + query, member);
    check("history page " + (index + 1) + " size, cursor, hasMore and sender fields", () => {
      assert.equal(page.status, 200);
      assert.equal(page.data.messages.length, length);
      assert.equal(page.data.hasMore, index < 2);
      assert.equal(page.data.nextCursor, page.data.messages[0]._id);
      for (const msg of page.data.messages) {
        assert.deepEqual(Object.keys(msg).sort(), ["_id", "createdAt", "sender", "senderId", "text"]);
        assert.deepEqual(Object.keys(msg.sender).sort(), ["_id", "firstName", "lastName", "photoUrl"]);
        assert.equal(msg.sender._id, owner.id);
        assert.equal(msg.senderId, owner.id);
      }
    });
    all = page.data.messages.concat(all);
    query = "?limit=30&before=" + page.data.nextCursor;
  }
  check("all 75 history messages in order without gaps or duplicates", () => {
    assert.deepEqual(all.map(msg => msg._id), rows.map(row => String(row._id)));
  });
  const empty = await request(route + query, owner);
  check("empty history page", () => assert.deepEqual(empty.data, { messages: [], hasMore: false, nextCursor: null }));
  const clamped = await request(route + "?limit=100", owner);
  check("history limit clamped to 50", () => assert.equal(clamped.data.messages.length, 50));
  for (const [label, actor, suffix, status] of [
    ["outsider", outsider, "", 403], ["anonymous", null, "", 401],
    ["invalid cursor", owner, "?before=bad-id", 400], ["invalid limit", owner, "?limit=0", 400],
  ]) {
    const res = await request(route + suffix, actor);
    check("history " + label, () => assert.equal(res.status, status));
  }

  const frontendRequire = createRequire(path.resolve(backend, "../frontend/package.json"));
  let io;
  try {
    io = frontendRequire("socket.io-client").io;
  } catch (err) {
    if (err.code !== "MODULE_NOT_FOUND") throw err;
    console.log("SKIP socket tests: run npm install --prefix frontend");
    return;
  }
  const live = await create(owner, "Live", [member.id]);
  assert.equal(live.status, 201);
  const groupId = live.data._id;
  const sockets = [];
  async function open(user) {
    const socket = io(base, {
      extraHeaders: { Cookie: user.cookie }, autoConnect: false, reconnection: false, forceNew: true,
    });
    sockets.push(socket);
    await nextEvent(socket, "connect", () => socket.connect());
    return socket;
  }
  function send(socket, text, overrides = {}) {
    return socket.timeout(60000).emitWithAck("sendGroupMessage", { groupId, text, ...overrides });
  }
  try {
    const sender = await open(owner);
    const reader = await open(member);
    const secondTab = await open(member);
    const stranger = await open(outsider);
    const received = sockets.map(socket => {
      const messages = [];
      socket.on("receiveGroupMessage", msg => {
        messages.push(msg);
        record(GroupMessage, msg._id);
      });
      return messages;
    });
    for (const [index, socket] of [sender, reader, secondTab].entries()) {
      const joined = await nextEvent(socket, "groupJoined", () => socket.emit("joinGroup", { groupId }));
      check("member socket " + (index + 1) + " joins", () => assert.deepEqual(joined, { groupId }));
    }
    const denied = await nextEvent(stranger, "groupError", () => stranger.emit("joinGroup", { groupId }));
    check("non-member join rejected", () => assert.equal(denied.message, "Not a member of this group"));
    const rejected = await send(stranger, "Denied");
    const deniedRows = await GroupMessage.countDocuments({ groupId });
    check("non-member send rejected and not stored", () => {
      assert.deepEqual(rejected, { ok: false, error: "Not a member of this group" });
      assert.equal(deniedRows, 0);
    });

    const text = "Hello " + "x".repeat(105);
    const first = await send(sender, "  " + text + "  ", { senderId: outsider.id });
    await delay(200);
    check("exact group payload, authenticated sender, echo and recipient delivery", () => {
      assert.equal(first.ok, true);
      const msg = first.message;
      assert.deepEqual(Object.keys(msg).sort(), ["_id", "createdAt", "groupId", "sender", "senderId", "text"]);
      assert.ok(mongoose.isValidObjectId(msg._id) && Number.isFinite(Date.parse(msg.createdAt)));
      assert.equal(msg.text, text);
      assert.equal(msg.groupId, groupId);
      assert.equal(msg.senderId, owner.id);
      assert.deepEqual(Object.keys(msg.sender).sort(), ["firstName", "lastName", "photoUrl"]);
      assert.equal(msg.sender.firstName, "TesterSender");
      for (const messages of received.slice(0, 3)) assert.deepEqual(messages, [msg]);
      assert.deepEqual(received[3], []);
    });
    const stored = await request("/group/" + groupId + "/messages", owner);
    const mine = await request("/group/mine", owner);
    check("persisted message and 100-character list preview with matching timestamp", () => {
      assert.equal(stored.data.messages[0]._id, first.message._id);
      assert.equal(stored.data.messages[0].text, text);
      const item = mine.data.find(g => g._id === groupId);
      assert.equal(item.lastMessageText, text.slice(0, 100));
      assert.equal(item.lastMessageAt, first.message.createdAt);
    });
    for (const [label, value] of [["empty", ""], ["whitespace", "  "], ["non-string", 12], ["long", "x".repeat(2001)]]) {
      const reply = await send(reader, value);
      check("reject " + label + " message", () => assert.deepEqual(reply, { ok: false, error: "Invalid message text" }));
    }

    const errors = [];
    reader.on("groupError", err => errors.push(err.message));
    const burst = await Promise.allSettled(Array.from({ length: 25 }, (_, i) => send(reader, "Burst " + i)));
    check("25 rapid sends allow 20 and rate-limit five with groupError", () => {
      assert.equal(burst.filter(r => r.value?.ok).length, 20);
      assert.equal(burst.filter(r => r.value?.error === "Message rate limit reached").length, 5);
      assert.equal(errors.filter(m => m === "Message rate limit reached").length, 5);
    });

    const removal = await Promise.all([
      nextEvent(reader, "removedFromGroup", () => {}),
      nextEvent(secondTab, "removedFromGroup", () => {}),
      request("/group/" + groupId + "/members/" + member.id, owner, undefined, "DELETE"),
    ]);
    check("REST removal notifies both member tabs", () => {
      assert.deepEqual(removal.slice(0, 2), [{ groupId }, { groupId }]);
      assert.equal(removal[2].status, 200);
    });
    const later = await send(sender, "After removal");
    const blocked = await send(secondTab, "Removed sender");
    await delay(200);
    check("removed tabs receive no later message and removed sender is rejected", () => {
      assert.equal(later.ok, true);
      assert.ok(received[0].some(m => m._id === later.message._id));
      assert.ok(received.slice(1).every(messages => messages.every(m => m._id !== later.message._id)));
      assert.deepEqual(blocked, { ok: false, error: "Not a member of this group" });
    });

    for (const [socket, targetUserid] of [[sender, member.id], [reader, owner.id]]) {
      socket.emit("joinChat", { targetUserid });
      await nextEvent(socket, "onlineStatus", () => socket.emit("checkOnlineStatus", { targetUserid }));
    }
    const dm = await nextEvent(reader, "receiveMessage", () => {
      sender.emit("sendMessage", { targetUserid: member.id, newMsg: "Direct regression" });
    });
    const chat = await Chat.findOne({ participants: { $all: [owner.id, member.id] } });
    if (chat) record(Chat, chat._id);
    const direct = await request("/chat/" + owner.id, member);
    check("one-to-one socket delivery and existing REST history", () => {
      assert.deepEqual(dm, { senderId: owner.id, message: "Direct regression" });
      assert.equal(direct.status, 200);
      assert.equal(direct.data[0].text, dm.message);
      assert.equal(direct.data[0].senderId, owner.id);
    });
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
}

async function g4() {
  const admin = await account("DelAdmin");
  const member = await account("DelMem");
  const outsider = await account("DelOut");
  await connect(admin, member);
  const made = await create(admin, "Doomed", [member.id]);
  assert.equal(made.status, 201);
  const id = made.data._id;
  const route = "/group/" + id;
  const del = (actor, target = id) => request("/group/" + target, actor, undefined, "DELETE");
  async function status(label, promise, expected) {
    const result = await promise;
    check(label, () => assert.equal(result.status, expected));
    return result;
  }

  const seeds = Array.from({ length: 3 }, (_, i) => {
    const row = new GroupMessage({ groupId: id, senderId: admin.id, text: "Seed " + i });
    record(GroupMessage, row._id);
    return row;
  });
  await GroupMessage.insertMany(seeds);

  await status("non-member delete", del(outsider), 403);
  await status("plain member delete", del(member), 403);
  await status("invalid delete ID", del(admin, "bad-id"), 400);
  await status("missing group delete", del(admin, String(new mongoose.Types.ObjectId())), 404);
  await status("anonymous delete", del(null), 401);
  check("group survives rejected deletes", await equalsCount(Group, { _id: id }, 1));

  const owner = await account("QuoOne");
  const buddy = await account("QuoTwo");
  await connect(owner, buddy);
  const owned = [];
  for (let n = 1; n <= 10; n++) {
    const result = await create(owner, "Quota " + n, [buddy.id]);
    check("quota owner create " + n, () => assert.equal(result.status, 201));
    owned.push(result.data._id);
  }
  await status("quota owner eleventh create rejected", create(owner, "Quota 11", [buddy.id]), 400);
  await status("quota owner deletes one group", del(owner, owned[0]), 200);
  await status("quota owner creates again after delete", create(owner, "Quota again", [buddy.id]), 201);

  const frontendRequire = createRequire(path.resolve(backend, "../frontend/package.json"));
  let io;
  try {
    io = frontendRequire("socket.io-client").io;
  } catch (err) {
    if (err.code !== "MODULE_NOT_FOUND") throw err;
    console.log("SKIP socket delete tests: run npm install --prefix frontend");
    return;
  }
  const sockets = [];
  async function open(user) {
    const socket = io(base, {
      extraHeaders: { Cookie: user.cookie }, autoConnect: false, reconnection: false, forceNew: true,
    });
    sockets.push(socket);
    await nextEvent(socket, "connect", () => socket.connect());
    return socket;
  }
  try {
    const adminSocket = await open(admin);
    const memberSocket = await open(member);
    for (const [index, socket] of [adminSocket, memberSocket].entries()) {
      const joined = await nextEvent(socket, "groupJoined", () => socket.emit("joinGroup", { groupId: id }));
      check("delete member socket " + (index + 1) + " joins", () => assert.deepEqual(joined, { groupId: id }));
    }
    const deletion = await Promise.all([
      nextEvent(adminSocket, "groupDeleted", () => {}),
      nextEvent(memberSocket, "groupDeleted", () => {}),
      del(admin),
    ]);
    check("admin deletes group and both member sockets notified", () => {
      assert.deepEqual(deletion.slice(0, 2), [{ groupId: id }, { groupId: id }]);
      assert.equal(deletion[2].status, 200);
    });
    const afterAdmin = await request(route, admin);
    const afterMember = await request(route, member);
    const mineAfter = await request("/group/mine", member);
    check("former members get 404 and group is unlisted", () => {
      assert.equal(afterAdmin.status, 404);
      assert.equal(afterMember.status, 404);
      assert.ok(!mineAfter.data.some(group => group._id === id));
    });
    check("group document removed", await equalsCount(Group, { _id: id }, 0));
    check("group messages removed", await equalsCount(GroupMessage, { groupId: id }, 0));
    const blocked = await adminSocket.timeout(60000).emitWithAck("sendGroupMessage", { groupId: id, text: "After delete" });
    await delay(200);
    const leftovers = await GroupMessage.countDocuments({ groupId: id });
    check("message to deleted group rejected and stored nowhere", () => {
      assert.deepEqual(blocked, { ok: false, error: "Not a member of this group" });
      assert.equal(leftovers, 0);
    });
    await status("second delete returns 404", del(admin), 404);
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
}

async function equalsCount(model, filter, expected) {
  const count = await model.countDocuments(filter);
  return () => assert.equal(count, expected);
}

async function cleanup(allFixtures) {
  // Recover IDs even when the server committed a write but the HTTP response was lost.
  const emailFilter = allFixtures ? fixtureEmail : { $in: emails };
  const users = await User.distinct("_id", { emailID: emailFilter });
  const userFilter = { $in: users };
  const groups = await Group.distinct("_id", allFixtures
    ? { $or: [{ createdBy: userFilter }, { "members.user": userFilter }] }
    : { createdBy: userFilter });
  for (const id of groups) record(Group, id);
  for (const id of users) record(User, id);
  for (const [model, filter] of [
    [GroupMessage, { groupId: { $in: [...tracked.get(Group)] } }],
    [Connection, { $or: [{ fromUserId: userFilter }, { toUserId: userFilter }] }],
    [Chat, { participants: userFilter }],
  ]) {
    for (const id of await model.distinct("_id", filter)) record(model, id);
  }
  for (const model of [GroupMessage, Chat, Connection, Group, User]) {
    const filter = { _id: { $in: [...tracked.get(model)] } };
    if (model === User) filter.emailID = emailFilter;
    const result = await model.deleteMany(filter);
    if (allFixtures) console.log(model.modelName, result.deletedCount);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cleanupOnly = args.length === 1 && args[0] === "--cleanup";
  if (!cleanupOnly && args.some(key => !Object.hasOwn(sections, key))) throw new Error();
  const config = dotenv.config({ path: path.join(backend, ".env"), quiet: true });
  if (config.error || !process.env.MONGO_STRING) throw new Error();
  let connected = false;
  try {
    stage = "database connection";
    await mongoose.connect(process.env.MONGO_STRING, { serverSelectionTimeoutMS: 8000, autoIndex: false, autoCreate: false });
    connected = true;
    if (cleanupOnly) {
      stage = "fixture cleanup";
      await cleanup(true);
      return;
    }
    stage = "backend readiness on port 7799";
    await startServer();
    for (const section of args.length ? args : Object.keys(sections)) {
      stage = section + " execution";
      await sections[section]();
    }
  } finally {
    try {
      if (child) {
        child.kill();
        const timer = setTimeout(() => child.kill("SIGKILL"), 3000);
        try { await closed; } finally { clearTimeout(timer); }
      }
      if (connected && !cleanupOnly) await cleanup(false);
    } finally {
      await mongoose.disconnect();
    }
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    interrupted = true;
    process.exitCode = 1;
  });
}
main().catch(() => {
  console.log("FAIL", stage);
  process.exitCode = 1;
});
