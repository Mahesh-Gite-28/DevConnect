import { ClipboardList } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { POST_TYPES, typeLabel, expiryText } from "../utils/boardHelpers";

const LIMIT = 20;

export default function Board() {
  const [type, setType] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [qInput, setQInput] = useState("");
  const [params, setParams] = useState({ type: "", skill: "", q: "", page: 1 });

  const [posts, setPosts] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Debounce the skill and title inputs into the request params.
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams(prev => {
        const skill = skillInput.trim().toLowerCase();
        const q = qInput.trim();
        if (prev.skill === skill && prev.q === q) return prev;
        return { ...prev, skill, q, page: 1 };
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [skillInput, qInput]);

  useEffect(() => {
    const controller = new AbortController();
    const firstPage = params.page === 1;
    if (firstPage) {
      setInitialLoading(true);
      setError("");
    } else {
      setLoadingMore(true);
    }

    axios.get(`${BASE_URL}/post/list`, {
      withCredentials: true,
      signal: controller.signal,
      params: {
        ...(params.type ? { type: params.type } : {}),
        ...(params.skill ? { skill: params.skill } : {}),
        ...(params.q ? { q: params.q } : {}),
        page: params.page,
        limit: LIMIT,
      },
    })
      .then(({ data }) => {
        setPosts(prev => {
          if (firstPage) return data.posts;
          const seen = new Set(prev.map(post => post._id));
          return [...prev, ...data.posts.filter(post => !seen.has(post._id))];
        });
        setHasMore(data.hasMore);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err.response?.data?.message || "Could not load posts");
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setInitialLoading(false);
        setLoadingMore(false);
      });

    return () => controller.abort();
  }, [params, reloadKey]);

  function selectType(value) {
    setType(value);
    setParams(prev => ({ ...prev, type: value, page: 1 }));
  }

  function retry() {
    setReloadKey(key => key + 1);
  }

  function loadMore() {
    if (loadingMore) return;
    setParams(prev => ({ ...prev, page: prev.page + 1 }));
  }

  const hasResults = posts.length > 0;

  return (
    <section className="page-enter px-4 py-6 md:px-6 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div><h1>Board</h1><p className="mt-1 text-muted">Find a project or invite collaborators.</p></div>
          <div className="flex gap-2">
            <Link to="/board/my" className="btn btn-outline btn-sm">My board</Link>
            <Link to="/board/new" className="btn btn-primary btn-sm">Create post</Link>
          </div>
        </header>

        <section className="card panel gap-4 p-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-base-300 p-1">
            <button
              type="button"
              className={`btn btn-sm ${type === "" ? "border-primary text-accent" : "btn-ghost"}`}
              onClick={() => selectType("")}
            >
              All
            </button>
            {POST_TYPES.map(option => (
              <button
                key={option.value}
                type="button"
                className={`btn btn-sm ${type === option.value ? "border-primary text-accent" : "btn-ghost"}`}
                onClick={() => selectType(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-2">
              Skill
              <input
                className="input w-full"
                placeholder="e.g. react"
                maxLength={30}
                value={skillInput}
                onChange={event => setSkillInput(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-2">
              Search title
              <input
                className="input w-full"
                placeholder="Search posts..."
                maxLength={50}
                value={qInput}
                onChange={event => setQInput(event.target.value)}
              />
            </label>
          </div>
        </section>

        {initialLoading ? (
          <div role="status" aria-label="Loading posts" className="py-8 text-center">
            <span className="skeleton mb-4 block h-32 w-full" /><span className="skeleton block h-32 w-full" />
          </div>
        ) : error && !hasResults ? (
          <div role="alert" className="card panel p-6 text-center">
            <p className="text-error">{error}</p>
            <button type="button" className="btn btn-primary btn-sm mx-auto mt-4" onClick={retry}>Retry</button>
          </div>
        ) : !hasResults ? (
          <div className="empty-state dot-grid"><ClipboardList /><h2>No posts found</h2><p className="text-muted">Try a different skill or post type.</p></div>
        ) : (
          <div className="space-y-4">
            {posts.map(post => (
                <Link key={post._id} to={`/board/${post._id}`} className="panel block p-5 transition-transform hover:-translate-y-px hover:border-[#3A3A45]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="skill-chip">{typeLabel(post.type)}</span>
                    {post.myApplicationStatus && (
                      <span className="badge badge-info">Applied</span>
                    )}
                  </div>
                  <h2 className="mt-2 min-w-0 break-words text-lg font-semibold">{post.title}</h2>
                  <p className="mt-1 text-sm text-muted">{post.description}</p>
                  {post.skills?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {post.skills.map(skill => (
                        <span key={skill} className="skill-chip">{skill}</span>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
                    <span className="flex items-center gap-2">
                      <img src={post.author?.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                      {post.author?.firstName} {post.author?.lastName}
                    </span>
                    <span>{post.spotsLeft} {post.spotsLeft === 1 ? "spot" : "spots"} left</span>
                    <span>{expiryText(post.expiresAt)}</span>
                  </div>
                </Link>
            ))}

            {error && (
              <p role="alert" className="text-center text-error">
                {error}{" "}
                <button type="button" className="link" onClick={retry}>Retry</button>
              </p>
            )}

            {hasMore && (
              <div className="text-center">
                <button type="button" className="btn btn-outline" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
