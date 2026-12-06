import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { BASE_URL } from "../utils/constants";
import { typeLabel, expiryText, applicationStatusBadge } from "../utils/boardHelpers";

const APPLY_MAX = 300;
const credentials = { withCredentials: true };

function errorText(err, fallback) {
  const data = err.response?.data;
  return (typeof data === "string" ? data : data?.message) || fallback;
}

const TABS = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default function PostDetail() {
  const { postId } = useParams();
  const navigate = useNavigate();

  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [message, setMessage] = useState("");
  const [applying, setApplying] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const [tab, setTab] = useState("pending");
  const [applications, setApplications] = useState(null);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState("");
  const [appsReloadKey, setAppsReloadKey] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);

  const [postAction, setPostAction] = useState(false);
  const closeDialog = useRef(null);
  const deleteDialog = useRef(null);

  const refresh = () => setReloadKey(key => key + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    axios.get(`${BASE_URL}/post/${postId}`, { ...credentials, signal: controller.signal })
      .then(({ data }) => setPost(data))
      .catch(err => {
        if (controller.signal.aborted) return;
        const text = errorText(err, "Could not load post");
        setError(text);
        if ([400, 404].includes(err.response?.status)) {
          toast.error(text);
          navigate("/board", { replace: true });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [postId, reloadKey, navigate]);

  useEffect(() => {
    if (!post?.isMine) return;
    const controller = new AbortController();
    setAppsLoading(true);
    setAppsError("");
    axios.get(`${BASE_URL}/post/${postId}/applications`, {
      ...credentials,
      signal: controller.signal,
      ...(tab === "all" ? {} : { params: { status: tab } }),
    })
      .then(({ data }) => setApplications(data.applications))
      .catch(err => {
        if (controller.signal.aborted) return;
        setAppsError(errorText(err, "Could not load applications"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setAppsLoading(false);
      });
    return () => controller.abort();
  }, [post?.isMine, postId, tab, appsReloadKey]);

  async function apply(event) {
    event.preventDefault();
    if (applying) return;
    setApplying(true);
    try {
      await axios.post(`${BASE_URL}/post/${postId}/apply`, { message: message.trim() }, credentials);
      toast.success("Application submitted");
      setMessage("");
    } catch (err) {
      toast.error(errorText(err, "Could not apply"));
    } finally {
      setApplying(false);
      refresh();
    }
  }

  async function withdraw() {
    if (withdrawing) return;
    setWithdrawing(true);
    try {
      await axios.delete(`${BASE_URL}/post/${postId}/apply`, credentials);
      toast.success("Application withdrawn");
    } catch (err) {
      toast.error(errorText(err, "Could not withdraw application"));
    } finally {
      setWithdrawing(false);
      refresh();
    }
  }

  async function processApplication(applicationId, action) {
    if (pendingAction) return;
    setPendingAction({ id: applicationId, action });
    try {
      await axios.post(`${BASE_URL}/post/${postId}/applications/${applicationId}/${action}`, {}, credentials);
      toast.success(action === "accept" ? "Application accepted" : "Application rejected");
    } catch (err) {
      toast.error(errorText(err, "Could not update application"));
    } finally {
      setPendingAction(null);
      refresh();
      setAppsReloadKey(key => key + 1);
    }
  }

  async function closePost() {
    if (postAction) return;
    setPostAction(true);
    try {
      await axios.post(`${BASE_URL}/post/${postId}/close`, {}, credentials);
      toast.success("Post closed");
      closeDialog.current?.close();
      refresh();
    } catch (err) {
      toast.error(errorText(err, "Could not close post"));
    } finally {
      setPostAction(false);
    }
  }

  async function deletePost() {
    if (postAction) return;
    setPostAction(true);
    try {
      await axios.delete(`${BASE_URL}/post/${postId}`, credentials);
      toast.success("Post deleted");
      navigate("/board", { replace: true });
    } catch (err) {
      toast.error(errorText(err, "Could not delete post"));
      setPostAction(false);
    }
  }

  if (loading) {
    return (
      <section className="page-enter px-4 py-6 md:px-6 md:py-8">
        <div role="status" aria-label="Loading post" className="py-8 text-center">
          <span className="skeleton block h-32 w-full" />
        </div>
      </section>
    );
  }

  if (error || !post) {
    return (
      <section className="page-enter px-4 py-6 md:px-6 md:py-8">
        <div className="card mx-auto max-w-3xl bg-base-100 p-6 text-center shadow-md">
          <p role="alert" className="text-error">{error || "Post not found"}</p>
          <button type="button" className="btn btn-primary btn-sm mx-auto mt-4" onClick={refresh}>Retry</button>
        </div>
      </section>
    );
  }

  const applied = post.myApplicationStatus;
  const canApply = post.status === "open" && !post.isExpired && applied === null;

  return (
    <section className="page-enter px-4 py-6 md:px-6 md:py-8">
      <div className="mx-auto grid max-w-6xl items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Link to="/board" className="link text-sm lg:col-span-2">← Back to board</Link>

        <article className="card panel min-w-0 gap-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="skill-chip">{typeLabel(post.type)}</span>
            <span className="text-sm text-muted">{expiryText(post.expiresAt)}</span>
          </div>
          <h1 className="min-w-0 break-words tracking-tight">{post.title}</h1>
          <p className="whitespace-pre-wrap break-words">{post.description}</p>
          {post.skills?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {post.skills.map(skill => (
                <span key={skill} className="skill-chip">{skill}</span>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
            <img src={post.author?.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
            {post.author?.firstName} {post.author?.lastName}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>{post.acceptedCount} / {post.spots} filled</span>
            <span>{post.spotsLeft} {post.spotsLeft === 1 ? "spot" : "spots"} left</span>
          </div>

          {post.isExpired && <div className="alert alert-error">This post has expired.</div>}
          {post.status === "closed" && (
            <div className="alert">
              {post.closedReason === "full" ? "Full — all spots have been taken." : "Closed by owner."}
            </div>
          )}
        </article>

        {!post.isMine && (
          <section className="card panel min-w-0 gap-3 p-5">
            <h2 className="text-lg font-semibold">Your application</h2>
            {canApply ? (
              <form onSubmit={apply} className="flex flex-col gap-3">
                <label className="flex flex-col gap-2">
                  Message (optional)
                  <textarea className="textarea w-full" rows={3} maxLength={APPLY_MAX} value={message}
                    onChange={event => setMessage(event.target.value)} disabled={applying} />
                  <span className="text-right text-xs text-muted">{message.length}/{APPLY_MAX}</span>
                </label>
                <button type="submit" className="btn btn-primary self-end" disabled={applying}>
                  {applying ? "Applying…" : "Apply"}
                </button>
              </form>
            ) : applied === "pending" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="badge badge-warning">Pending</span>
                <button type="button" className="btn btn-outline btn-error" disabled={withdrawing} onClick={withdraw}>
                  {withdrawing ? "Withdrawing…" : "Withdraw application"}
                </button>
              </div>
            ) : applied === "accepted" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="badge badge-success">Accepted</span>
                {post.groupId ? (
                  <Link to={`/groups/${post.groupId}`} className="btn btn-primary btn-sm">Open group chat</Link>
                ) : (
                  <p className="text-sm text-muted">You were accepted, but the group chat is not available (you may have left it)</p>
                )}
              </div>
            ) : applied === "rejected" ? (
              <span className="badge badge-error">Not selected</span>
            ) : (
              <p className="text-sm text-muted">This post is no longer accepting applications.</p>
            )}
          </section>
        )}

        {post.isMine && (
          <>
            <section className="card panel min-w-0 gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Applicants</h2>
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="badge badge-warning badge-outline">{post.pendingCount} pending</span>
                  <span className="skill-chip">{post.acceptedCount} / {post.spots} filled</span>
                </div>
              </div>

              {post.groupId && (
                <Link to={`/groups/${post.groupId}`} className="btn btn-primary btn-sm self-start">Open group chat</Link>
              )}

              <div role="tablist" className="tabs w-fit max-w-full gap-1 rounded-lg bg-base-300 p-1">
                {TABS.map(option => (
                  <button key={option.value} type="button" role="tab"
                    aria-selected={tab === option.value}
                    className={`tab ${tab === option.value ? "rounded-lg border border-primary text-accent" : ""}`}
                    onClick={() => setTab(option.value)}>
                    {option.label}
                  </button>
                ))}
              </div>

              {appsError ? (
                <div role="alert" className="text-center">
                  <p className="text-error">{appsError}</p>
                  <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => setAppsReloadKey(key => key + 1)}>Retry</button>
                </div>
              ) : appsLoading || applications === null ? (
                <div role="status" aria-label="Loading applications" className="py-4 text-center">
                  <span className="loading loading-spinner" />
                </div>
              ) : applications.length === 0 ? (
                <p className="py-4 text-center text-muted">No applications</p>
              ) : (
                <ul className="space-y-3">
                  {applications.map(application => {
                    const badge = applicationStatusBadge(application.status);
                    const applicant = application.applicant;
                    return (
                      <li key={application._id} className="rounded-box border border-line p-4">
                        <div className="flex items-start gap-3">
                          <img src={applicant?.photoUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{applicant?.firstName} {applicant?.lastName}</span>
                              <span className={badge.className}>{badge.label}</span>
                            </div>
                            {(applicant?.age || applicant?.gender) && (
                              <p className="text-sm text-muted">
                                {[applicant?.age, applicant?.gender].filter(Boolean).join(" · ")}
                              </p>
                            )}
                            {applicant?.about && <p className="mt-1 text-sm">{applicant.about}</p>}
                            {applicant?.skills?.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {applicant.skills.map(skill => (
                                  <span key={skill} className="skill-chip">{skill}</span>
                                ))}
                              </div>
                            )}
                            {application.message && <p className="mt-2 text-sm">{application.message}</p>}
                            <p className="mt-2 text-xs text-muted">
                              Applied {new Date(application.createdAt).toLocaleDateString()}
                            </p>
                            {application.status === "pending" && (
                              <div className="mt-3 flex gap-2">
                                <button type="button" className="btn btn-primary btn-sm"
                                  disabled={Boolean(pendingAction)}
                                  onClick={() => processApplication(application._id, "accept")}>
                                  {pendingAction?.id === application._id && pendingAction?.action === "accept"
                                    ? <span className="loading loading-spinner loading-xs" />
                                    : "Accept"}
                                </button>
                                <button type="button" className="btn btn-outline btn-error btn-sm"
                                  disabled={Boolean(pendingAction)}
                                  onClick={() => processApplication(application._id, "reject")}>
                                  {pendingAction?.id === application._id && pendingAction?.action === "reject"
                                    ? <span className="loading loading-spinner loading-xs" />
                                    : "Reject"}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card panel min-w-0 gap-3 p-5 lg:col-start-2">
              <h2 className="text-lg font-semibold">Manage post</h2>
              <div className="flex flex-wrap gap-3">
                {post.status === "open" && (
                  <button type="button" className="btn btn-outline" disabled={postAction}
                    onClick={() => closeDialog.current?.showModal()}>
                    Close post
                  </button>
                )}
                <button type="button" className="btn btn-outline btn-error" disabled={postAction}
                  onClick={() => deleteDialog.current?.showModal()}>
                  Delete post
                </button>
              </div>
            </section>

            <dialog ref={closeDialog} className="modal" aria-labelledby="close-post-title">
              <div className="modal-box">
                <h2 id="close-post-title" className="text-lg font-semibold">Close this post?</h2>
                <p className="mt-2">This cannot be reopened. The group chat (if any) stays available.</p>
                <div className="modal-action">
                  <button type="button" className="btn" disabled={postAction} onClick={() => closeDialog.current?.close()}>Cancel</button>
                  <button type="button" className="btn btn-outline btn-error" disabled={postAction} onClick={closePost}>
                    {postAction ? "Closing…" : "Close post"}
                  </button>
                </div>
              </div>
              <form method="dialog" className="modal-backdrop">
                <button aria-label="Close dialog">close</button>
              </form>
            </dialog>

            <dialog ref={deleteDialog} className="modal" aria-labelledby="delete-post-title">
              <div className="modal-box">
                <h2 id="delete-post-title" className="text-lg font-semibold">Delete this post?</h2>
                <p className="mt-2">All applications will be deleted. The group chat is NOT deleted and stays available to its members.</p>
                <div className="modal-action">
                  <button type="button" className="btn" disabled={postAction} onClick={() => deleteDialog.current?.close()}>Cancel</button>
                  <button type="button" className="btn btn-outline btn-error" disabled={postAction} onClick={deletePost}>
                    {postAction ? "Deleting…" : "Delete post"}
                  </button>
                </div>
              </div>
              <form method="dialog" className="modal-backdrop">
                <button aria-label="Close dialog">close</button>
              </form>
            </dialog>
          </>
        )}
      </div>
    </section>
  );
}
