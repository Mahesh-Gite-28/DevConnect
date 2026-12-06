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
    <main className="min-h-screen bg-base-200 px-4 pb-8 pt-24">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Board</h1>
          <div className="flex gap-2">
            <Link to="/board/my" className="btn btn-outline btn-sm">My board</Link>
            <Link to="/board/new" className="btn btn-primary btn-sm">Create post</Link>
          </div>
        </header>

        <section className="card space-y-4 bg-base-100 p-4 shadow-md">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn btn-sm ${type === "" ? "btn-primary" : "btn-outline"}`}
              onClick={() => selectType("")}
            >
              All
            </button>
            {POST_TYPES.map(option => (
              <button
                key={option.value}
                type="button"
                className={`btn btn-sm ${type === option.value ? "btn-primary" : "btn-outline"}`}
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
            <span className="loading loading-spinner loading-lg" />
          </div>
        ) : error && !hasResults ? (
          <div role="alert" className="card bg-base-100 p-6 text-center shadow-md">
            <p className="text-error">{error}</p>
            <button type="button" className="btn btn-primary btn-sm mx-auto mt-4" onClick={retry}>Retry</button>
          </div>
        ) : !hasResults ? (
          <p className="py-8 text-center text-base-content/70">No posts found</p>
        ) : (
          <div className="space-y-4">
            {posts.map(post => (
                <Link key={post._id} to={`/board/${post._id}`} className="card block bg-base-100 p-4 shadow-md hover:shadow-lg">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-outline">{typeLabel(post.type)}</span>
                    {post.myApplicationStatus && (
                      <span className="badge badge-info">Applied</span>
                    )}
                  </div>
                  <h2 className="mt-2 min-w-0 break-words text-lg font-semibold">{post.title}</h2>
                  <p className="mt-1 text-sm text-base-content/70">{post.description}</p>
                  {post.skills?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {post.skills.map(skill => (
                        <span key={skill} className="badge badge-outline badge-sm">{skill}</span>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-base-content/70">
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
    </main>
  );
}
