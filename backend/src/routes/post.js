const express = require("express");
const mongoose = require("mongoose");
const userauth = require("../middlewares/auth");
const Post = require("../Models/Post");
const PostApplication = require("../Models/postApplication");
const Group = require("../Models/group");
const { createGroup, addMembersToGroup, GroupCapacityError } = require("../utils/groupService");
const { POST_LIMITS, POST_TYPES, GROUP_LIMITS } = require("../utils/constants");
const { getEffectivePlan } = require("../utils/membership");
const { escapeRegex } = require("../utils/escapeRegex");

const postRouter = express.Router();
const authorFields = "_id firstName lastName photoUrl";
const newest = { createdAt: -1, _id: -1 };

class PostError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function textField(value, max, name) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new PostError(400, "Invalid " + name);
  }
  return value.trim();
}

function integer(value, max, name) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new PostError(400, "Invalid " + name);
  return value;
}

function queryInteger(value, name) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) throw new PostError(400, "Invalid " + name);
  return integer(Number(value), Number.MAX_SAFE_INTEGER, name);
}

function postType(value) {
  if (!POST_TYPES.includes(value)) throw new PostError(400, "Invalid post type");
  return value;
}

function summary(post, viewer, now, list = false) {
  const author = post.author;
  return {
    _id: post._id, type: post.type, title: post.title,
    description: list ? post.description.slice(0, 200) : post.description,
    skills: post.skills, spots: post.spots, acceptedCount: post.acceptedCount,
    spotsLeft: post.spots - post.acceptedCount, status: post.status, closedReason: post.closedReason,
    expiresAt: post.expiresAt, isExpired: post.expiresAt <= now, createdAt: post.createdAt,
    author: author && { _id: author._id, firstName: author.firstName, lastName: author.lastName, photoUrl: author.photoUrl },
    isMine: viewer.equals(author?._id), myApplicationStatus: null,
  };
}

async function memberGroupIds(ids, viewer) {
  if (!ids.length) return new Set();
  const visible = await Group.distinct("_id", { _id: { $in: ids }, "members.user": viewer });
  return new Set(visible.map(String));
}

async function summaries(posts, viewer, list = false, now = new Date()) {
  const owned = posts.filter(post => viewer.equals(post.author?._id));
  const others = posts.filter(post => !viewer.equals(post.author?._id));
  const applications = others.length ? await PostApplication.find({
    post: { $in: others.map(post => post._id) }, applicant: viewer,
  }).select("post status").lean() : [];
  const statuses = new Map(applications.map(app => [String(app.post), app.status]));
  const counts = !list && owned.length ? await PostApplication.aggregate([
    { $match: { post: { $in: owned.map(post => post._id) }, status: "pending" } },
    { $group: { _id: "$post", count: { $sum: 1 } } },
  ]) : [];
  const pending = new Map(counts.map(row => [String(row._id), row.count]));
  const eligible = list ? [] : posts.filter(post => post.groupId &&
    (viewer.equals(post.author?._id) || statuses.get(String(post._id)) === "accepted"));
  const visibleIds = await memberGroupIds(eligible.map(post => post.groupId), viewer);
  return posts.map(post => {
    const result = summary(post, viewer, now, list);
    result.myApplicationStatus = statuses.get(String(post._id)) || null;
    if (!list && result.isMine) result.pendingCount = pending.get(String(post._id)) || 0;
    if ((result.isMine || result.myApplicationStatus === "accepted") && visibleIds.has(String(post.groupId))) {
      result.groupId = post.groupId;
    }
    return result;
  });
}

postRouter.use("/post", userauth);

postRouter.post("/post/create", async (req, res) => {
  const body = req.body || {};
  const type = postType(body.type);
  const title = textField(body.title, POST_LIMITS.TITLE_MAX, "title");
  const description = textField(body.description, POST_LIMITS.DESCRIPTION_MAX, "description");
  const { skills = [], expiresInDays = POST_LIMITS.DEFAULT_EXPIRY_DAYS } = body;
  if (!Array.isArray(skills) || skills.length > POST_LIMITS.MAX_SKILLS) throw new PostError(400, "Invalid skills");
  const normalizedSkills = skills.map(skill => textField(skill, POST_LIMITS.SKILL_MAX_LENGTH, "skill").toLowerCase());
  const spots = integer(body.spots, POST_LIMITS.MAX_SPOTS, "spots");
  const days = integer(expiresInDays, POST_LIMITS.MAX_EXPIRY_DAYS, "expiresInDays");

  const author = req.user._id;
  const cap = POST_LIMITS.MAX_ACTIVE_POSTS[getEffectivePlan(req.user)];
  const now = new Date();
  if (Number.isFinite(cap) && await Post.countDocuments({ author, status: "open", expiresAt: { $gt: now } }) >= cap) {
    throw new PostError(400, "Active post limit reached");
  }
  const post = await Post.create({ author, type, title, description, skills: normalizedSkills, spots,
    expiresAt: new Date(now.getTime() + days * 86400000) });
  await post.populate("author", authorFields);
  res.status(201).json(summary(post, author, now));
});

postRouter.get("/post/list", async (req, res) => {
  if (Object.keys(req.query).some(key => !["type", "skill", "q", "page", "limit"].includes(key))) {
    throw new PostError(400, "Invalid list filter");
  }
  const { type, skill, q, page = "1", limit = String(POST_LIMITS.LIST_PAGE_SIZE_MAX) } = req.query;
  const pageNumber = queryInteger(page, "page");
  const size = Math.min(queryInteger(limit, "limit"), POST_LIMITS.LIST_PAGE_SIZE_MAX);
  const skip = (pageNumber - 1) * size;
  if (!Number.isSafeInteger(skip)) throw new PostError(400, "Invalid page");
  const now = new Date();
  const filter = { status: "open", expiresAt: { $gt: now } };
  if (type !== undefined) filter.type = postType(type);
  if (skill !== undefined) filter.skills = textField(skill, POST_LIMITS.SKILL_MAX_LENGTH, "skill").toLowerCase();
  if (q !== undefined) {
    const query = textField(q, 50, "title search");
    if (query.includes("\0")) throw new PostError(400, "Invalid title search");
    filter.title = { $regex: escapeRegex(query), $options: "i" };
  }
  const rows = await Post.find(filter).sort(newest).skip(skip).limit(size + 1).populate("author", authorFields).lean();
  res.json({ posts: await summaries(rows.slice(0, size), req.user._id, true, now),
    page: pageNumber, limit: size, hasMore: rows.length > size });
});

postRouter.get("/post/mine", async (req, res) => {
  const posts = await Post.find({ author: req.user._id }).sort(newest).limit(100).populate("author", authorFields).lean();
  res.json({ posts: await summaries(posts, req.user._id) });
});

postRouter.get("/post/applied", async (req, res) => {
  const rows = await PostApplication.find({ applicant: req.user._id }).sort(newest).limit(100)
    .select("post status message createdAt").populate({
      path: "post", select: "title type status expiresAt author groupId", populate: { path: "author", select: authorFields },
    }).lean();
  const eligible = rows.filter(row => row.status === "accepted" && row.post?.groupId);
  const visible = await memberGroupIds(eligible.map(row => row.post.groupId), req.user._id);
  const now = new Date();
  const applications = rows.filter(row => row.post).map(({ _id, status, message, createdAt, post }) => {
    const item = { _id, status, message, createdAt, post: { _id: post._id, title: post.title, type: post.type,
      status: post.status, expiresAt: post.expiresAt, isExpired: post.expiresAt <= now, author: post.author } };
    if (status === "accepted" && visible.has(String(post.groupId))) item.groupId = post.groupId;
    return item;
  });
  res.json({ applications });
});

postRouter.param("postId", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return next(new PostError(400, "Invalid post ID"));
  next();
});

postRouter.get("/post/:postId", async (req, res) => {
  const post = await Post.findById(req.params.postId).populate("author", authorFields).lean();
  if (!post) throw new PostError(404, "Post not found");
  const [result] = await summaries([post], req.user._id);
  res.json(result);
});

async function requireOwner(id, author, session = null) {
  const post = await Post.findById(id).session(session).select("author status closedReason").lean();
  if (!post) throw new PostError(404, "Post not found");
  if (!author.equals(post.author)) throw new PostError(403, "Post owner access required");
  return post;
}

postRouter.post("/post/:postId/close", async (req, res) => {
  const filter = { _id: req.params.postId, author: req.user._id, status: "open" };
  const post = await Post.findOneAndUpdate(filter, { $set: { status: "closed", closedReason: "owner" } }, { new: true })
    .select("status closedReason").lean() || await requireOwner(filter._id, filter.author);
  res.json({ _id: post._id, status: post.status, closedReason: post.closedReason });
});

postRouter.delete("/post/:postId", async (req, res) => {
  const id = req.params.postId;
  await mongoose.connection.transaction(async session => {
    const result = await Post.deleteOne({ _id: id, author: req.user._id }, { session });
    if (!result.deletedCount) await requireOwner(id, req.user._id, session);
    await PostApplication.deleteMany({ post: id }, { session });
  });
  res.json({ message: "Post deleted" });
});

postRouter.post("/post/:postId/apply", async (req, res) => {
  const { postId } = req.params;
  const applicant = req.user._id;
  if (req.body !== undefined && (req.body === null || typeof req.body !== "object" || Array.isArray(req.body))) {
    throw new PostError(400, "Invalid application body");
  }
  const { message = "" } = req.body || {};
  if (typeof message !== "string" || message.length > POST_LIMITS.APPLY_MESSAGE_MAX) {
    throw new PostError(400, "Invalid application message");
  }
  await PostApplication.init();
  const application = await mongoose.connection.transaction(async session => {
    // Write the post so concurrent close/delete and apply agree on their order.
    const post = await Post.findOneAndUpdate({
      _id: postId, author: { $ne: applicant }, status: "open", expiresAt: { $gt: new Date() },
    }, { $inc: { __v: 1 } }, { session, timestamps: false }).select("_id").lean();
    if (!post) {
      if (!await Post.exists({ _id: postId }).session(session)) throw new PostError(404, "Post not found");
      throw new PostError(400, "You can only apply to another user's open, unexpired post");
    }
    if (await PostApplication.exists({ post: postId, applicant }).session(session)) {
      throw new PostError(409, "Already applied");
    }
    const pending = await PostApplication.countDocuments({ applicant, status: "pending" }).session(session);
    if (pending >= POST_LIMITS.MAX_PENDING_APPLICATIONS) throw new PostError(400, "Pending application limit reached");
    return new PostApplication({ post: postId, applicant, message }).save({ session });
  });
  const { _id, status, createdAt } = application;
  res.status(201).json({ _id, status, message: application.message, createdAt });
});

postRouter.delete("/post/:postId/apply", async (req, res) => {
  const filter = { post: req.params.postId, applicant: req.user._id };
  const result = await PostApplication.deleteOne({ ...filter, status: "pending" });
  if (!result.deletedCount) {
    if (await PostApplication.exists(filter)) throw new PostError(400, "Only pending applications can be withdrawn");
    throw new PostError(404, "Application not found");
  }
  res.json({ message: "Application withdrawn" });
});

postRouter.get("/post/:postId/applications", async (req, res) => {
  await requireOwner(req.params.postId, req.user._id);
  const filter = { post: req.params.postId };
  const { status } = req.query;
  if (Object.keys(req.query).some(key => key !== "status") ||
      (status !== undefined && !PostApplication.schema.path("status").enumValues.includes(status))) {
    throw new PostError(400, "Invalid application status");
  }
  if (status !== undefined) filter.status = status;
  const applications = await PostApplication.find(filter).sort({ createdAt: 1, _id: 1 })
    .select("status message createdAt applicant").populate("applicant", authorFields + " age gender about skills").lean();
  res.json({ applications });
});

postRouter.param("applicationId", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return next(new PostError(400, "Invalid application ID"));
  next();
});

async function pendingApplicationError(filter, session) {
  const application = await PostApplication.findOne(filter).session(session).select("status").lean();
  if (!application) throw new PostError(404, "Application not found");
  if (application.status !== "pending") throw new PostError(409, "Application already processed");
}

async function processApplication(filter, status, session = null) {
  const application = await PostApplication.findOneAndUpdate({ ...filter, status: "pending" },
    { $set: { status } }, { new: true, session }).select("post applicant status message createdAt").lean();
  if (!application) {
    await pendingApplicationError(filter, session);
    throw new PostError(409, "Application changed");
  }
  return application;
}

postRouter.post("/post/:postId/applications/:applicationId/reject", async (req, res) => {
  const { postId, applicationId } = req.params;
  await requireOwner(postId, req.user._id);
  const application = await processApplication({ post: postId, _id: applicationId }, "rejected");
  res.json({ application });
});

postRouter.post("/post/:postId/applications/:applicationId/accept", async (req, res) => {
  const { postId, applicationId } = req.params;
  const filter = { _id: applicationId, post: postId };
  try {
    const result = await mongoose.connection.transaction(async session => {
      const post = await Post.findOneAndUpdate({
        _id: postId, author: req.user._id, status: "open", expiresAt: { $gt: new Date() },
        $expr: { $lt: ["$acceptedCount", "$spots"] },
      }, { $inc: { acceptedCount: 1 } }, { new: true, session });
      if (!post) {
        await requireOwner(postId, req.user._id, session);
        await pendingApplicationError(filter, session);
        throw new PostError(400, "No spots left or post closed");
      }
      const application = await processApplication(filter, "accepted", session);
      const memberIds = [application.applicant];
      let group = post.groupId && await addMembersToGroup({ groupId: post.groupId, memberIds, session });
      if (!group) {
        group = await createGroup({ creatorId: post.author, name: post.title.slice(0, GROUP_LIMITS.NAME_MAX_LENGTH),
          memberIds, postId: post._id, session });
        post.groupId = group._id;
      }
      if (post.acceptedCount === post.spots) {
        post.status = "closed";
        post.closedReason = "full";
      }
      if (post.isModified()) await post.save({ session });
      return { application, groupId: group._id, acceptedCount: post.acceptedCount, status: post.status };
    });
    res.json(result);
  } catch (err) {
    if (err instanceof GroupCapacityError) throw new PostError(400, err.message);
    if (err instanceof PostError) throw err;
    throw new PostError(500, "Could not accept application");
  }
});

postRouter.use("/post", (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof PostError) return res.status(err.status).json({ message: err.message });
  if (err.code === 11000) return res.status(409).json({ message: "Already applied" });
  if (err instanceof mongoose.Error.ValidationError) return res.status(400).json({ message: "Invalid post fields" });
  res.status(500).json({ message: "Post request failed" });
});

module.exports = postRouter;
