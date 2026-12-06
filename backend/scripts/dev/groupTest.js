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
const Post = require("../../src/Models/Post");
const PostApplication = require("../../src/Models/postApplication");

const backend = path.resolve(__dirname, "../..");
const base = "http://127.0.0.1:7799";
const childEnv = { ...process.env, PORT: "7799" };
const fixtureEmail = /^gt_.*@example\.test$/;
const emails = [];
const tracked = new Map([User, Connection, Group, GroupMessage, Chat, Post, PostApplication].map(model => [model, new Set()]));
const sections = { g1, g2, g3, g4, p1, p2, p3 };
let child;
let closed;
let interrupted = false;
let stage = "configuration";

function record(model, id) {
  tracked.get(model).add(String(id));
}

const quiet = process.argv.includes("--quiet");
let totals;

function skip(name) {
  totals.skipped++;
  totals.failed++;
  process.exitCode = 1;
  console.log("SKIP", name);
  console.log("FAIL", name);
}

function check(name, fn) {
  try {
    fn();
    totals.passed++;
    if (!quiet) console.log("PASS", name);
  } catch {
    totals.failed++;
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
  skip(label + " rate-limited auth request; using model session");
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
    skip("g3 socket tests: missing socket.io-client");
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
    skip("g4 socket delete tests: missing socket.io-client");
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

async function p1() {
  const owner = await account("Board");
  const other = await account("Viewer");
  const gold = await account("Gold");
  const marker = randomUUID();
  const form = { type: "team", title: marker + " Pair", description: "x".repeat(230), spots: 3 };
  const missing = String(new mongoose.Types.ObjectId());
  const day = 86400000;

  async function status(label, promise, expected) {
    const result = await promise;
    check("p1 " + label, () => assert.equal(result.status, expected));
    return result;
  }
  async function make(actor, fields = {}) {
    const result = await request("/post/create", actor, { ...form, ...fields });
    if (result.status === 201) record(Post, result.data._id);
    return result;
  }
  async function seed(actor, fields) {
    const post = new Post({ ...form, author: actor.id, expiresAt: new Date(Date.now() + day), ...fields });
    record(Post, post._id);
    await post.save();
    return String(post._id);
  }
  const list = (params, actor = owner) => request("/post/list?" + new URLSearchParams(params), actor);
  const detail = (id, actor = owner) => request("/post/" + id, actor);
  const close = (id, actor = owner) => request("/post/" + id + "/close", actor, {}, "POST");
  const del = (id, actor = owner) => request("/post/" + id, actor, undefined, "DELETE");

  for (const [method, path] of [
    ["POST", "/post/create"], ["GET", "/post/list"], ["GET", "/post/mine"], ["GET", "/post/applied"],
    ["GET", "/post/" + missing], ["POST", "/post/" + missing + "/close"], ["DELETE", "/post/" + missing],
  ]) {
    await status("anonymous " + method + " " + path.replace(missing, ":id"),
      request(path, null, method === "POST" ? {} : undefined, method), 401);
  }

  for (const [field, values] of Object.entries({
    type: ["unknown", null, { $ne: "" }], title: [" ", "x".repeat(81), 1],
    description: [" ", "x".repeat(1001), []],
    skills: [Array(11).fill("js"), ["x".repeat(31)], [1], [" "], "js", null],
    spots: [0, 20, 1.5, "3", null], expiresInDays: [0, 31, 1.5, "7", null],
  })) {
    for (const [i, value] of values.entries()) {
      await status("reject " + field + " case " + (i + 1), make(owner, { [field]: value }), 400);
    }
  }
  for (const field of ["type", "title", "description", "spots"]) {
    await status("require " + field, make(owner, { [field]: undefined }), 400);
  }
  const expiredId = await seed(owner, { expiresAt: new Date(Date.now() - day) });
  const before = Date.now();
  const made = await status("create", make(owner, {
    title: "  " + form.title + "  ", description: " " + form.description + " ",
    skills: [" Node ", "NODE", " JS "], status: "closed", acceptedCount: 99, author: other.id,
    groupId: missing, closedReason: "owner", expiresAt: new Date(0),
  }), 201);
  const id = made.data._id;
  const saved = await Post.findById(id).lean();
  const authorKeys = ["_id", "firstName", "lastName", "photoUrl"].sort();
  check("p1 create shape, normalized skills, default expiry and ignored private fields", () => {
    assert.deepEqual(Object.keys(made.data).sort(), [
      "_id", "type", "title", "description", "skills", "spots", "acceptedCount", "spotsLeft", "status",
      "expiresAt", "isExpired", "createdAt", "author", "isMine", "myApplicationStatus",
    ].sort());
    assert.deepEqual(Object.keys(made.data.author).sort(), authorKeys);
    assert.equal(made.data.author._id, owner.id);
    assert.deepEqual(made.data.skills, ["node", "js"]);
    assert.equal(made.data.title, form.title);
    assert.equal(made.data.description, form.description);
    assert.equal(made.data.status, "open");
    assert.equal(made.data.acceptedCount, 0);
    assert.equal(made.data.spotsLeft, 3);
    assert.equal(made.data.myApplicationStatus, null);
    assert.equal(made.data.isMine, true);
    assert.equal(made.data.isExpired, false);
    assert.equal(saved.groupId, undefined);
    assert.equal(saved.closedReason, undefined);
    assert.ok(saved.expiresAt.getTime() >= before + 14 * day && saved.expiresAt.getTime() <= Date.now() + 14 * day);
  });
  const second = await status("free second active", make(owner, { type: "study" }), 201);
  await status("free third active with expired fixture", make(owner), 201);
  await status("free fourth active denied", make(owner), 400);
  await status("non-owner close", close(id, other), 403);
  await status("non-owner delete", del(id, other), 403);
  const closed = await status("owner close", close(second.data._id), 200);
  check("p1 owner close reason", () => assert.equal(closed.data.status + "/" + closed.data.closedReason, "closed/owner"));
  await status("closing frees active slot", make(owner, { type: "mentor" }), 201);

  const mine = await status("mine static route", request("/post/mine", owner), 200);
  check("p1 mine ownership, full text, closed and expired posts and zero pending", () => {
    assert.equal(mine.data.posts.length, 5);
    assert.ok(mine.data.posts.every(p => p.author._id === owner.id && p.isMine && p.pendingCount === 0));
    assert.ok(mine.data.posts.some(p => p._id === second.data._id && p.status === "closed"));
    assert.ok(mine.data.posts.some(p => p._id === expiredId && p.isExpired));
    assert.equal(mine.data.posts.find(p => p._id === id).description, form.description);
  });
  const applied = await status("applied static route", request("/post/applied", owner), 200);
  check("p1 reserved applied shape", () => assert.deepEqual(applied.data, { applications: [] }));
  const own = await status("owner open detail", detail(id), 200);
  const peer = await status("other open detail", detail(id, other), 200);
  const expired = await status("expired detail", detail(expiredId), 200);
  check("p1 detail privacy and expiry", () => {
    assert.equal(own.data.pendingCount, 0);
    assert.equal(own.data.isExpired, false);
    assert.equal(peer.data.isMine, false);
    assert.equal(peer.data.description, form.description);
    assert.deepEqual(Object.keys(peer.data.author).sort(), authorKeys);
    assert.ok(!("pendingCount" in peer.data) && !("groupId" in peer.data));
    assert.equal(expired.data.isExpired, true);
  });
  for (const [label, action] of [["detail", detail], ["close", close], ["delete", del]]) {
    await status(label + " malformed ID", action("bad-id"), 400);
    await status(label + " unknown ID", action(missing), 404);
  }
  for (const [field, value] of [
    ["type", "invalid"], ["q", "x".repeat(51)], ["q", " "], ["skill", "x".repeat(31)],
    ["page", "0"], ["page", "1.5"], ["limit", "-1"], ["limit", "1abc"], ["q[$ne]", "value"],
  ]) {
    await status("invalid list " + field + " " + value.trim().slice(0, 8), list({ [field]: value }), 400);
  }
  for (const key of ["type", "q", "skill", "limit", "page"]) {
    await status("reject repeated " + key, request("/post/list?" + key + "=1&" + key + "=2", owner), 400);
  }
  await status("reject null byte in title search", list({ q: "\0" }), 400);
  for (const [label, filters, expected] of [
    ["type", { type: "mentor" }, 1], ["normalized skill", { skill: " NODE " }, 1],
    ["exact skill", { skill: "nod" }, 0], ["combined", { type: "mentor", skill: "js" }, 0],
    ["case-insensitive title", {}, 3],
  ]) {
    const result = await status("list " + label, list({ q: " " + marker.toUpperCase() + " ", ...filters }), 200);
    check("p1 matching " + label, () => {
      assert.equal(result.data.posts.length, expected);
      for (const post of result.data.posts) {
        assert.ok(post.isMine && !post.isExpired && post.status === "open");
        assert.ok(![expiredId, second.data._id].includes(post._id));
        assert.equal(post.description.length, 200);
        assert.deepEqual(Object.keys(post.author).sort(), authorKeys);
        assert.ok(!("groupId" in post) && !("pendingCount" in post));
      }
    });
  }
  for (const q of ["(", ".*"]) {
    const literalId = await seed(other, { title: marker + q, skills: [marker.slice(0, 20)] });
    const result = await status("literal search " + q, list({ q, skill: marker.slice(0, 20) }), 200);
    check("p1 regex treated literally " + q, () => {
      assert.deepEqual(result.data.posts.map(p => p._id), [literalId]);
      assert.equal(result.data.posts[0].isMine, false);
    });
    // The first search also needs a nonmatching candidate to detect a match-all result.
    const unmatched = await list({ q, skill: "node" });
    check("p1 literal search excludes plain title " + q, () => assert.ok(!unmatched.data.posts.some(p => p._id === id)));
  }

  await User.updateOne({ _id: gold.id }, { membershipType: "Gold", membershipExpiry: new Date(Date.now() + day) });
  const pagedTitle = randomUUID();
  const ids = [];
  for (let i = 0; i < 21; i++) {
    const fields = { title: pagedTitle, expiresInDays: 30, spots: 19 };
    if (i < 4) {
      const result = await status("active Gold create " + (i + 1), make(gold, fields), 201);
      ids.push(result.data._id);
    } else {
      ids.push(await seed(gold, { title: pagedTitle }));
    }
  }
  const expected = await Post.find({ _id: { $in: ids } }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
  const first = await list({ q: pagedTitle, limit: 100 });
  const last = await list({ q: pagedTitle, page: 2 });
  check("p1 clamped and default pagination, hasMore and newest first", () => {
    assert.deepEqual([first.data.page, first.data.limit, first.data.hasMore], [1, 20, true]);
    assert.deepEqual([last.data.page, last.data.limit, last.data.hasMore], [2, 20, false]);
    assert.equal(first.data.posts.length, 20);
    assert.equal(last.data.posts.length, 1);
    assert.deepEqual([...first.data.posts, ...last.data.posts].map(p => p._id), expected.map(p => String(p._id)));
  });
  const bulk = Array.from({ length: 80 }, () => new Post({
    ...form, author: gold.id, status: "closed", closedReason: "owner", expiresAt: new Date(Date.now() + day),
  }));
  for (const post of bulk) record(Post, post._id);
  await Post.insertMany(bulk);
  const latest = await Post.find({ author: gold.id }).sort({ createdAt: -1, _id: -1 }).limit(100).select("_id").lean();
  const goldMine = await request("/post/mine", gold);
  check("p1 mine returns latest 100 of 101", () => {
    assert.equal(goldMine.data.posts.length, 100);
    assert.deepEqual(goldMine.data.posts.map(p => p._id), latest.map(p => String(p._id)));
  });

  await User.updateOne({ _id: owner.id }, { membershipType: "Gold", membershipExpiry: new Date(Date.now() - day) });
  await status("expired Gold has free cap", make(owner), 400);
  await User.updateOne({ _id: owner.id }, { $unset: { membershipExpiry: 1 } });
  await status("missing Gold expiry has free cap", make(owner), 400);
  await User.updateOne({ _id: owner.id }, { membershipType: "Silver", membershipExpiry: new Date(Date.now() + day) });
  for (let n = 4; n <= 10; n++) await status("Silver active post " + n, make(owner), 201);
  await status("Silver eleventh active denied", make(owner), 400);

  const group = new Group({ name: "Board fixture", createdBy: owner.id, members: [{ user: owner.id, role: "admin" }] });
  record(Group, group._id);
  await group.save();
  await Post.updateOne({ _id: id }, { groupId: group._id });
  const visible = await detail(id);
  const visibleMine = await request("/post/mine", owner);
  const hidden = await detail(id, other);
  const hiddenList = await list({ q: marker, skill: "node" });
  check("p1 group ID visible only in owner detail and mine with membership", () => {
    assert.equal(visible.data.groupId, String(group._id));
    assert.equal(visibleMine.data.posts.find(p => p._id === id).groupId, String(group._id));
    assert.ok(!("groupId" in hidden.data));
    assert.ok(!("groupId" in hiddenList.data.posts.find(p => p._id === id)));
  });
  const departed = await seed(other, { groupId: group._id });
  const stale = await seed(other, { groupId: missing });
  const departedDetail = await detail(departed, other);
  const staleDetail = await detail(stale, other);
  const otherMine = await request("/post/mine", other);
  check("p1 absent membership and stale group omitted, mine excludes other authors", () => {
    assert.ok(!("groupId" in departedDetail.data) && !("groupId" in staleDetail.data));
    assert.ok(otherMine.data.posts.every(p => p.author._id === other.id && !("groupId" in p)));
    assert.ok(otherMine.data.posts.some(p => p._id === departed) && otherMine.data.posts.some(p => p._id === stale));
  });

  const raceId = await seed(other, {});
  const closes = await Promise.all([close(raceId, other), close(raceId, other)]);
  const deletes = await Promise.all([del(raceId, other), del(raceId, other)]);
  check("p1 concurrent close is idempotent and delete succeeds once", () => {
    assert.ok(closes.every(r => r.status === 200 && r.data.closedReason === "owner"));
    assert.deepEqual(deletes.map(r => r.status).sort(), [200, 404]);
  });
  const full = await seed(other, { status: "closed", closedReason: "full", spots: 1, acceptedCount: 1 });
  const again = await status("repeat close full", close(full, other), 200);
  check("p1 full reason preserved", () => assert.equal(again.data.closedReason, "full"));
  await status("owner delete", del(id), 200);
  check("p1 deleted post absent", await equalsCount(Post, { _id: id }, 0));
  check("p1 post deletion preserves group", await equalsCount(Group, { _id: group._id }, 1));
}

async function p2() {
  const owner = await account("PostOwner");
  const member = await account("Applicant");
  const visitor = await account("Visitor");
  await User.updateOne({ _id: member.id }, { age: 24, gender: "others", skills: ["js"] });
  const title = randomUUID();
  function fixturePost(fields = {}) {
    const post = new Post({ author: owner.id, title, type: "study", description: "Study group", spots: 4,
      expiresAt: new Date(Date.now() + 86400000), ...fields });
    record(Post, post._id);
    return post;
  }
  function fixtureApplication(post, applicant, status) {
    const app = new PostApplication({ post, applicant, status });
    record(PostApplication, app._id);
    return app;
  }
  const [post, closed, expired] = await Post.insertMany([
    fixturePost(), fixturePost({ status: "closed", closedReason: "owner" }), fixturePost({ expiresAt: new Date(0) }),
  ]);
  const path = "/post/" + post._id;
  async function apply(id, user, body = {}) {
    const result = await request("/post/" + id + "/apply", user, body);
    if (result.status === 201) record(PostApplication, result.data._id);
    return result;
  }
  const withdraw = user => request(path + "/apply", user, undefined, "DELETE");
  const apps = (user, suffix = "") => request(path + "/applications" + suffix, user);
  async function expectStatus(name, promise, expected) {
    const result = await promise;
    check("p2 " + name, () => assert.equal(result.status, expected));
    return result.data;
  }
  for (const [method, suffix] of [["POST", "/apply"], ["DELETE", "/apply"], ["GET", "/applications"]]) {
    for (const [label, id, actor, expected] of [
      ["anonymous", post._id, null, 401], ["invalid ID", "bad-id", member, 400],
      ["missing post", new mongoose.Types.ObjectId(), member, 404],
    ]) {
      await expectStatus(method + suffix + " " + label,
        request("/post/" + id + suffix, actor, method === "POST" ? {} : undefined, method), expected);
    }
  }
  await expectStatus("anonymous applied", request("/post/applied"), 401);
  await expectStatus("cannot apply to own post", apply(post._id, owner), 400);
  await expectStatus("cannot apply to closed post", apply(closed._id, member), 400);
  await expectStatus("cannot apply to expired post", apply(expired._id, member), 400);
  for (const message of ["x".repeat(301), null, 12, {}, ["js"]]) {
    await expectStatus("invalid message " + (message === null ? "null" : typeof message), apply(post._id, member, { message }), 400);
  }
  await expectStatus("invalid array body", apply(post._id, member, []), 400);
  const first = await expectStatus("apply with forged fields", apply(post._id, member, {
    message: "  Hello  ", post: expired._id, applicant: visitor.id, status: "accepted",
  }), 201);
  const stored = await PostApplication.findById(first._id).lean();
  check("p2 stored actor, post, trimmed message and pending default", () => {
    assert.equal(stored.applicant.toString(), member.id);
    assert.equal(String(stored.post), String(post._id));
    assert.equal(first.status, "pending");
    assert.equal(first.message, "Hello");
    assert.equal(stored.status, "pending");
  });
  await expectStatus("duplicate pending", apply(post._id, member), 409);
  await expectStatus("cannot withdraw another application", withdraw(visitor), 404);
  await expectStatus("pending withdraw", withdraw(member), 200);
  check("p2 withdrawn row removed", await equalsCount(PostApplication, { _id: first._id }, 0));
  const reapplied = await expectStatus("reapply without message", apply(post._id, member), 201);
  check("p2 reapply creates fresh application and defaults message", () => {
    assert.notEqual(first._id, reapplied._id);
    assert.equal(reapplied.message, "");
  });
  const race = await Promise.all([apply(post._id, visitor, { message: "x".repeat(300) }), apply(post._id, visitor, { message: "x".repeat(300) })]);
  const index = await PostApplication.collection.indexes();
  const visitorRows = await PostApplication.countDocuments({ post: post._id, applicant: visitor.id });
  check("p2 parallel apply returns 201 and 409 with one row and compound unique index", () => {
    assert.deepEqual(race.map(r => r.status).sort(), [201, 409]);
    assert.equal(visitorRows, 1);
    assert.ok(index.some(i => i.unique && JSON.stringify(i.key) === JSON.stringify({ post: 1, applicant: 1 })));
  });
  await expectStatus("applicant cannot list", apps(member), 403);
  await expectStatus("non-owner cannot list another post", request("/post/" + expired._id + "/applications", visitor), 403);
  for (const query of ["?status=unknown", "?status=pending&status=accepted", "?status[$ne]=pending"]) {
    await expectStatus("invalid status filter " + query, apps(owner, query), 400);
  }
  const panel = await expectStatus("owner reads applicants", apps(owner), 200);
  check("p2 applicants oldest first with exact allowed fields", () => {
    assert.deepEqual(panel.applications.map(a => a.applicant._id), [member.id, visitor.id]);
    assert.deepEqual(Object.keys(panel.applications[0]).sort(), ["_id", "status", "message", "createdAt", "applicant"].sort());
    assert.deepEqual(Object.keys(panel.applications[0].applicant).sort(),
      ["_id", "firstName", "lastName", "photoUrl", "age", "gender", "about", "skills"].sort());
  });
  const ownerDetail = await request(path, owner);
  const ownerMine = await request("/post/mine", owner);
  const userDetail = await request(path, member);
  const list = await request("/post/list?q=" + title, member);
  check("p2 viewer status and owner-only pending counts", () => {
    assert.equal(ownerDetail.data.pendingCount, 2);
    assert.equal(ownerMine.data.posts.find(p => p._id === String(post._id)).pendingCount, 2);
    assert.equal(ownerDetail.data.myApplicationStatus, null);
    assert.equal(userDetail.data.myApplicationStatus, "pending");
    assert.ok(!("pendingCount" in userDetail.data));
    assert.equal(list.data.posts.find(p => p._id === String(post._id)).myApplicationStatus, "pending");
  });

  await PostApplication.updateOne({ _id: reapplied._id }, { status: "accepted" });
  await PostApplication.updateOne({ post: post._id, applicant: visitor.id }, { status: "rejected" });
  await expectStatus("accepted withdraw denied", withdraw(member), 400);
  await expectStatus("rejected withdraw denied", withdraw(visitor), 400);
  await expectStatus("rejected cannot reapply", apply(post._id, visitor), 409);
  for (const [status, actors] of [["pending", []], ["accepted", [member.id]], ["rejected", [visitor.id]]]) {
    const data = await apps(owner, "?status=" + status);
    check("p2 " + status + " list filter", () => assert.deepEqual(data.data.applications.map(a => a.applicant._id), actors));
  }
  const group = new Group({ name: "Application fixture", createdBy: member.id, members: [
    { user: member.id, role: "admin" }, { user: visitor.id, role: "member" },
  ] });
  record(Group, group._id);
  await group.save();
  await Post.updateOne({ _id: post._id }, { groupId: group._id });
  const applied = await expectStatus("applied with post summary", request("/post/applied", member), 200);
  const rejected = await request("/post/applied", visitor);
  const acceptedDetail = await request(path, member);
  const rejectedDetail = await request(path, visitor);
  const processed = await request(path, owner);
  check("p2 applied privacy, reduced fields, status and group membership", () => {
    assert.equal(applied.applications.length, 1);
    const [item] = applied.applications;
    assert.equal(item._id, reapplied._id);
    assert.equal(item.status, "accepted");
    assert.equal(item.groupId, String(group._id));
    assert.deepEqual(Object.keys(item).sort(), ["_id", "status", "message", "createdAt", "post", "groupId"].sort());
    assert.deepEqual(Object.keys(item.post).sort(), ["_id", "title", "type", "status", "expiresAt", "isExpired", "author"].sort());
    assert.deepEqual(Object.keys(item.post.author).sort(), ["_id", "firstName", "lastName", "photoUrl"].sort());
    assert.equal(item.post.author._id, owner.id);
    assert.equal(item.post.isExpired, false);
    assert.equal(acceptedDetail.data.groupId, String(group._id));
    assert.equal(rejectedDetail.data.myApplicationStatus, "rejected");
    assert.ok(!("groupId" in rejectedDetail.data));
    assert.ok(!("groupId" in rejected.data.applications[0]));
    assert.equal(processed.data.pendingCount, 0);
    assert.ok(!("groupId" in processed.data));
  });
  await Group.updateOne({ _id: group._id }, { $set: { createdBy: visitor.id, members: [{ user: visitor.id, role: "admin" }] } });
  const former = await request("/post/applied", member);
  const formerDetail = await request(path, member);
  check("p2 accepted former member cannot see group ID", () => {
    assert.ok(!("groupId" in former.data.applications[0]) && !("groupId" in formerDetail.data));
  });

  const fillers = await Post.insertMany(Array.from({ length: 101 }, () => fixturePost()));
  const seeds = fillers.map((p, i) => fixtureApplication(p._id, member.id, i < 20 ? "pending" : "rejected"));
  await PostApplication.insertMany(seeds);
  await expectStatus("duplicate at pending cap still conflicts", apply(fillers[0]._id, member), 409);
  const target = await fixturePost().save();
  await expectStatus("21st pending application denied", apply(target._id, member), 400);
  await expectStatus("free pending slot", request("/post/" + fillers[0]._id + "/apply", member, undefined, "DELETE"), 200);
  await expectStatus("pending cap allows freed slot", apply(target._id, member), 201);
  const newest = await PostApplication.find({ applicant: member.id }).sort({ createdAt: -1, _id: -1 }).limit(100).select("_id").lean();
  const mine = await request("/post/applied", member);
  check("p2 applied latest 100 and only my applications", () => {
    assert.equal(mine.data.applications.length, 100);
    assert.deepEqual(mine.data.applications.map(a => a._id), newest.map(a => String(a._id)));
  });
  await expectStatus("non-owner delete denied", request(path, member, undefined, "DELETE"), 403);
  check("p2 unauthorized delete preserves applications", await equalsCount(PostApplication, { post: post._id }, 2));
  await expectStatus("owner deletes applied post", request(path, owner, undefined, "DELETE"), 200);
  check("p2 deletion removes every application for post", await equalsCount(PostApplication, { post: post._id }, 0));
  check("p2 deletion preserves other applications", await equalsCount(PostApplication, { post: target._id }, 1));
  check("p2 deletion preserves group", await equalsCount(Group, { _id: group._id }, 1));

  const concurrent = await fixturePost().save();
  const [attempt, deletion] = await Promise.all([apply(concurrent._id, visitor),
    request("/post/" + concurrent._id, owner, undefined, "DELETE")]);
  const remaining = await PostApplication.countDocuments({ post: concurrent._id });
  check("p2 concurrent apply and delete leave no orphan", () => {
    assert.ok([201, 404].includes(attempt.status));
    assert.equal(deletion.status, 200);
    assert.equal(remaining, 0);
  });
}

async function p3() {
  const owner = await account("Author");
  const a = await account("First");
  const b = await account("Second");
  const c = await account("Third");
  const outsider = await account("Outside");
  async function makePost(spots = 5) {
    const post = new Post({ author: owner.id, title: "Board " + "x".repeat(60), type: "team",
      spots, description: "Team", expiresAt: new Date(Date.now() + 86400000) });
    record(Post, post._id);
    await post.save();
    return String(post._id);
  }
  async function apply(id, user) {
    const result = await request("/post/" + id + "/apply", user, {});
    assert.equal(result.status, 201);
    record(PostApplication, result.data._id);
    return result.data._id;
  }
  async function process(id, application, action = "accept", user = owner) {
    const result = await request("/post/" + id + "/applications/" + application + "/" + action, user, {});
    if (result.data?.groupId) record(Group, result.data.groupId);
    return result;
  }
  async function expectStatus(label, promise, status) {
    const result = await promise;
    check("p3 " + label, () => assert.equal(result.status, status));
    return result.data;
  }
  async function visibility(id, user, collection, expected) {
    const detail = await request("/post/" + id, user);
    const history = await request("/post/" + collection, user);
    const item = collection === "mine" ? history.data.posts.find(p => p._id === id)
      : history.data.applications.find(row => row.post._id === id);
    check("p3 " + collection + " and detail enforce current membership", () => {
      assert.ok(item);
      assert.equal(detail.data.groupId, expected);
      assert.equal(item.groupId, expected);
    });
  }

  const id = await makePost();
  const first = await apply(id, a);
  const second = await apply(id, b);
  const third = await apply(id, c);
  const rejected = await apply(id, outsider);
  const other = await makePost();
  for (const action of ["accept", "reject"]) {
    await expectStatus(action + " anonymous", process(id, first, action, null), 401);
    await expectStatus(action + " non-owner", process(id, first, action, a), 403);
    await expectStatus(action + " wrong post", process(other, first, action), 404);
    await expectStatus(action + " bad application ID", process(id, "bad", action), 400);
    await expectStatus(action + " missing application", process(id, new mongoose.Types.ObjectId(), action), 404);
  }
  await expectStatus("reject", process(id, rejected, "reject"), 200);
  await expectStatus("reject twice", process(id, rejected, "reject"), 409);
  await expectStatus("accept rejected", process(id, rejected), 409);
  await expectStatus("reapply rejected", request("/post/" + id + "/apply", outsider, {}), 409);
  const accepted = await expectStatus("first accept", process(id, first), 200);
  const groupId = accepted.groupId;
  const groupRoute = "/group/" + groupId;
  const group = await Group.findById(groupId);
  const post = await Post.findById(id);
  check("p3 first accept creates linked group with title and roles", () => {
    assert.equal(String(group.postId), id);
    assert.equal(String(post.groupId), groupId);
    assert.equal(group.name, post.title.slice(0, 50));
    assert.equal(String(group.createdBy), owner.id);
    assert.equal(accepted.application.status, "accepted");
    assert.equal(accepted.acceptedCount, 1);
    assert.equal(post.acceptedCount, 1);
    assert.equal(accepted.status, "open");
    assert.deepEqual(group.members.map(m => [String(m.user), m.role]), [[owner.id, "admin"], [a.id, "member"]]);
  });
  await expectStatus("double accept", process(id, first), 409);
  await expectStatus("reject accepted", process(id, first, "reject"), 409);
  const details = await expectStatus("non-connection can read group", request(groupRoute, a), 200);
  check("p3 applicant has no connections", await equalsCount(Connection, { $or: [{ fromUserId: a.id }, { toUserId: a.id }] }, 0));
  check("p3 group member field projection", () => {
    for (const m of details.members) assert.deepEqual(Object.keys(m).sort(), ["_id", "firstName", "lastName", "photoUrl", "role"]);
  });
  const frontendRequire = createRequire(path.resolve(backend, "../frontend/package.json"));
  async function checkApplicantSocket() {
    let io;
    try {
      io = frontendRequire("socket.io-client").io;
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err;
      skip("p3 socket test: missing socket.io-client");
      return;
    }
    const socket = io(base, {
      extraHeaders: { Cookie: a.cookie }, autoConnect: false, reconnection: false, forceNew: true,
    });
    try {
      await nextEvent(socket, "connect", () => socket.connect());
      const joined = await nextEvent(socket, "groupJoined", () => socket.emit("joinGroup", { groupId }));
      const ack = await socket.timeout(15000).emitWithAck("sendGroupMessage", { groupId, text: "Board fixture" });
      if (ack.ok) record(GroupMessage, ack.message._id);
      const stored = await GroupMessage.countDocuments({ groupId, senderId: a.id, text: "Board fixture" });
      check("p3 non-connection joins and sends authenticated persisted message", () => {
        assert.equal(joined.groupId, groupId);
        assert.equal(ack.ok, true);
        assert.equal(ack.message.senderId, a.id);
        assert.equal(stored, 1);
      });
    } finally {
      socket.disconnect();
    }
  }
  await checkApplicantSocket();
  await visibility(id, owner, "mine", groupId);
  await visibility(id, a, "applied", groupId);
  await visibility(id, b, "applied", undefined);
  const stranger = await request("/post/" + id, await account("Stranger"));
  check("p3 stranger cannot see group ID", () => assert.ok(!("groupId" in stranger.data)));
  await visibility(id, outsider, "applied", undefined);
  const later = await expectStatus("second accept", process(id, second), 200);
  check("p3 second applicant joins same group", () => assert.equal(later.groupId, groupId));
  await expectStatus("remove accepted member", request(groupRoute + "/members/" + b.id, owner, undefined, "DELETE"), 200);
  await visibility(id, b, "applied", undefined);
  await expectStatus("owner leaves", request(groupRoute + "/members/" + owner.id, owner, undefined, "DELETE"), 200);
  await visibility(id, owner, "mine", undefined);
  const afterLeave = await expectStatus("owner accepts after leaving", process(id, third), 200);
  check("p3 surviving group retained", () => assert.equal(afterLeave.groupId, groupId));
  await expectStatus("successor deletes group", request(groupRoute, a, undefined, "DELETE"), 200);
  await visibility(id, a, "applied", undefined);
  const replacementUser = await account("Next");
  const replacement = await expectStatus("replace deleted group", process(id, await apply(id, replacementUser)), 200);
  const updated = await Post.findById(id);
  check("p3 replacement is new and linked", () => {
    assert.notEqual(replacement.groupId, groupId);
    assert.equal(String(updated.groupId), replacement.groupId);
  });
  await expectStatus("delete post", request("/post/" + id, owner, undefined, "DELETE"), 200);
  await expectStatus("replacement group remains accessible", request("/group/" + replacement.groupId, replacementUser), 200);

  for (const spots of [1, 3]) {
    const racePost = await makePost(spots);
    const applications = [await apply(racePost, a), await apply(racePost, b)];
    const responses = await Promise.all(applications.map(app => process(racePost, app)));
    const saved = await Post.findById(racePost);
    const groups = await Group.find({ postId: racePost });
    const winners = [a, b].filter((_, i) => responses[i].status === 200);
    const pending = await PostApplication.countDocuments({ post: racePost, status: "pending" });
    check("p3 parallel first accepts with " + spots + " spots", () => {
      assert.deepEqual(responses.map(r => r.status).sort(), spots === 1 ? [200, 400] : [200, 200]);
      assert.equal(groups.length, 1);
      assert.equal(String(groups[0]._id), String(saved.groupId));
      assert.equal(saved.acceptedCount, winners.length);
      assert.equal(pending, 2 - winners.length);
      assert.deepEqual(groups[0].members.map(m => String(m.user)).sort(), [owner.id, ...winners.map(u => u.id)].sort());
    });
    if (spots === 1) {
      const loser = responses.findIndex(r => r.status === 400);
      await expectStatus("full post blocks pending accept", process(racePost, applications[loser]), 400);
      await expectStatus("full post double accept", process(racePost, applications[1 - loser]), 409);
      await expectStatus("full post blocks apply", request("/post/" + racePost + "/apply", c, {}), 400);
      const close = await request("/post/" + racePost + "/close", owner, {});
      check("p3 repeated close preserves full reason", () => {
        assert.equal(saved.status, "closed");
        assert.equal(saved.closedReason, "full");
        assert.equal(close.data.closedReason, "full");
      });
    }
  }

  const cap = await makePost();
  const initial = await process(cap, await apply(cap, a));
  const capGroup = "/group/" + initial.data.groupId;
  const fillers = await fillerConnections(owner, 18);
  await expectStatus("manual additions fill group", request(capGroup + "/members", owner, { memberIds: fillers }), 200);
  const waiting = await apply(cap, b);
  await expectStatus("full group rolls back accept", process(cap, waiting), 400);
  const unchanged = await Post.findById(cap);
  check("p3 capacity restores count and pending status", await equalsCount(PostApplication, { _id: waiting, status: "pending" }, 1));
  check("p3 capacity leaves post open with original count", () => {
    assert.equal(unchanged.acceptedCount, 1);
    assert.equal(unchanged.status, "open");
  });
  const existing = new PostApplication({ post: cap, applicant: fillers[0] });
  record(PostApplication, existing._id);
  await existing.save();
  await expectStatus("existing member accepted in full group", process(cap, existing._id), 200);
  const fullGroup = await Group.findById(initial.data.groupId);
  check("p3 existing member is not duplicated", () => assert.equal(fullGroup.members.length, 20));

  const exp = await makePost();
  const late = await apply(exp, a);
  await Post.updateOne({ _id: exp }, { expiresAt: new Date(0) });
  await expectStatus("expired post blocks accept", process(exp, late), 400);

  const broken = await makePost();
  const retryable = await apply(broken, a);
  // Simulate a damaged fixture that fails group validation after both claims.
  await Post.updateOne({ _id: broken }, { $set: { title: "" } });
  await expectStatus("unexpected group creation failure", process(broken, retryable), 500);
  const rolledBack = await Post.findById(broken);
  const retryApplication = await PostApplication.findById(retryable);
  check("p3 unexpected failure rolls back both claims and group link", () => {
    assert.equal(rolledBack.acceptedCount, 0);
    assert.ok(!rolledBack.groupId);
    assert.equal(retryApplication.status, "pending");
  });

  for (const action of ["close", "delete"]) {
    const target = await makePost();
    const candidate = await apply(target, a);
    const url = "/post/" + target;
    const [accept, change] = await Promise.all([process(target, candidate), action === "close"
      ? request(url + "/close", owner, {}) : request(url, owner, undefined, "DELETE")]);
    const finalPost = await Post.findById(target);
    const finalApp = await PostApplication.findById(candidate);
    const finalGroups = await Group.find({ postId: target });
    const won = accept.status === 200;
    check("p3 accept racing with " + action + " has consistent outcome", () => {
      assert.equal(change.status, 200);
      assert.ok(won || accept.status === (action === "close" ? 400 : 404));
      assert.equal(finalGroups.length, won ? 1 : 0);
      if (won) assert.ok(finalGroups[0].members.some(m => String(m.user) === a.id));
      if (action === "close") {
        assert.equal(finalPost.status, "closed");
        assert.equal(finalPost.acceptedCount, won ? 1 : 0);
        assert.equal(finalApp.status, won ? "accepted" : "pending");
      } else {
        assert.equal(finalPost, null);
        assert.equal(finalApp, null);
      }
    });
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
    [PostApplication, { applicant: userFilter }],
    [Post, { author: userFilter }],
    [GroupMessage, { groupId: { $in: [...tracked.get(Group)] } }],
    [Connection, { $or: [{ fromUserId: userFilter }, { toUserId: userFilter }] }],
    [Chat, { participants: userFilter }],
  ]) {
    for (const id of await model.distinct("_id", filter)) record(model, id);
  }
  for (const model of [PostApplication, Post, GroupMessage, Chat, Connection, Group, User]) {
    const filter = { _id: { $in: [...tracked.get(model)] } };
    if (model === User) filter.emailID = emailFilter;
    if (model === PostApplication) filter.applicant = userFilter;
    const result = await model.deleteMany(filter);
    if (allFixtures && !quiet) console.log(model.modelName, result.deletedCount);
  }
}

async function main() {
  const args = process.argv.slice(2).filter(arg => arg !== "--quiet");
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
      totals = { passed: 0, failed: 0, skipped: 0 };
      try {
        await sections[section]();
      } catch (err) {
        totals.failed++;
        throw err;
      } finally {
        console.log(section, "passed=" + totals.passed, "failed=" + totals.failed, "skipped=" + totals.skipped);
      }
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
