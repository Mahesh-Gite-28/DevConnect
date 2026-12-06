import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { typeLabel, expiryText, postStatusBadge, applicationStatusBadge } from "../utils/boardHelpers";

const credentials = { withCredentials: true };

function errorText(err, fallback) {
  const data = err.response?.data;
  return (typeof data === "string" ? data : data?.message) || fallback;
}

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="py-8 text-center">
      <span className="skeleton block h-32 w-full" />
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="card panel p-6 text-center">
      <p className="text-error">{message}</p>
      <button type="button" className="btn btn-primary btn-sm mx-auto mt-4" onClick={onRetry}>Retry</button>
    </div>
  );
}

export default function MyBoard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "applications" ? "applications" : "posts";

  const [posts, setPosts] = useState(null);
  const [postsError, setPostsError] = useState("");
  const [postsReloadKey, setPostsReloadKey] = useState(0);

  const [applications, setApplications] = useState(null);
  const [appsError, setAppsError] = useState("");
  const [appsReloadKey, setAppsReloadKey] = useState(0);

  useEffect(() => {
    if (tab !== "posts") return;
    const controller = new AbortController();
    setPosts(null);
    setPostsError("");
    axios.get(`${BASE_URL}/post/mine`, { ...credentials, signal: controller.signal })
      .then(({ data }) => setPosts(data.posts))
      .catch(err => {
        if (!controller.signal.aborted) setPostsError(errorText(err, "Could not load your posts"));
      });
    return () => controller.abort();
  }, [tab, postsReloadKey]);

  useEffect(() => {
    if (tab !== "applications") return;
    const controller = new AbortController();
    setApplications(null);
    setAppsError("");
    axios.get(`${BASE_URL}/post/applied`, { ...credentials, signal: controller.signal })
      .then(({ data }) => setApplications(data.applications))
      .catch(err => {
        if (!controller.signal.aborted) setAppsError(errorText(err, "Could not load your applications"));
      });
    return () => controller.abort();
  }, [tab, appsReloadKey]);

  function selectTab(value) {
    setSearchParams({ tab: value });
  }

  return (
    <section className="page-enter px-4 py-6 md:px-6 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div><h1>My board</h1><p className="mt-1 text-muted">Track your posts and applications.</p></div>
          <Link to="/board" className="btn btn-ghost btn-sm">Browse board</Link>
        </header>

        <div role="tablist" className="tabs w-fit max-w-full gap-1 rounded-lg bg-base-300 p-1">
          <button type="button" role="tab" aria-selected={tab === "posts"}
            className={`tab ${tab === "posts" ? "rounded-lg border border-primary text-accent" : ""}`}
            onClick={() => selectTab("posts")}>
            My posts
          </button>
          <button type="button" role="tab" aria-selected={tab === "applications"}
            className={`tab ${tab === "applications" ? "rounded-lg border border-primary text-accent" : ""}`}
            onClick={() => selectTab("applications")}>
            My applications
          </button>
        </div>

        {tab === "posts" ? (
          postsError ? (
            <ErrorState message={postsError} onRetry={() => setPostsReloadKey(key => key + 1)} />
          ) : posts === null ? (
            <Loading />
          ) : posts.length === 0 ? (
            <div className="card panel dot-grid empty-state">
              <p className="text-muted">You have not created any posts yet</p>
              <Link to="/board/new" className="btn btn-primary btn-sm mx-auto mt-4">Create your first post</Link>
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map(post => {
                const badge = postStatusBadge(post);
                return (
                  <article key={post._id} className="card panel gap-3 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="skill-chip">{typeLabel(post.type)}</span>
                      <span className={badge.className}>{badge.label}</span>
                      {post.pendingCount > 0 && (
                        <span className="badge badge-warning badge-outline">{post.pendingCount} pending</span>
                      )}
                    </div>
                    <Link to={`/board/${post._id}`} className="min-w-0 break-words text-lg font-semibold link-hover">
                      {post.title}
                    </Link>
                    <div className="flex flex-wrap gap-4 text-sm text-muted">
                      <span>{post.acceptedCount} / {post.spots} filled</span>
                      <span>{expiryText(post.expiresAt)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2">
                      <Link to={`/board/${post._id}`} className="btn btn-outline btn-sm">View post</Link>
                      {post.groupId && (
                        <Link to={`/groups/${post.groupId}`} className="btn btn-primary btn-sm">Open group chat</Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : appsError ? (
          <ErrorState message={appsError} onRetry={() => setAppsReloadKey(key => key + 1)} />
        ) : applications === null ? (
          <Loading />
        ) : applications.length === 0 ? (
          <div className="card panel dot-grid empty-state">
            <p className="text-muted">You have not applied to any posts yet</p>
            <Link to="/board" className="btn btn-primary btn-sm mx-auto mt-4">Browse the board</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map(application => {
              const badge = applicationStatusBadge(application.status);
              const post = application.post;
              return (
                <article key={application._id} className="card panel gap-3 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="skill-chip">{typeLabel(post.type)}</span>
                    <span className={badge.className}>{badge.label}</span>
                    {post.status === "closed" && <span className="badge badge-neutral badge-outline">Post closed</span>}
                    {post.isExpired && <span className="badge badge-error badge-outline">Post expired</span>}
                  </div>
                  <Link to={`/board/${post._id}`} className="min-w-0 break-words text-lg font-semibold link-hover">
                    {post.title}
                  </Link>
                  {application.message && <p className="text-sm">{application.message}</p>}
                  <p className="text-xs text-muted">
                    Applied {new Date(application.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Link to={`/board/${post._id}`} className="btn btn-outline btn-sm">View post</Link>
                    {application.status === "accepted" && application.groupId && (
                      <Link to={`/groups/${application.groupId}`} className="btn btn-primary btn-sm">Open group chat</Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
