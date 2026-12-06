import { UserSearch } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import UserCard from "./UserCard";

const Search = () => {
  const location = useLocation();
  const query = new URLSearchParams(location.search).get("query");

  return <SearchResults key={query} query={query} />;
};

const SearchResults = ({ query }) => {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchUsers = async () => {
      if (!query) return;

      try {
        setLoading(true);
        setError("");

        const res = await axios.get(BASE_URL + "/user/search", {
          params: { query, page },
          withCredentials: true,
        });

        if (cancelled) return;

        const newUsers = res.data;

        setHasMore(newUsers.length === 9);

        setResults((prev) =>
          page === 1 ? newUsers : [...prev, ...newUsers]
        );

      } catch (err) {
        if (cancelled) return;
        console.error("Search error:", err);
        setError("Something went wrong. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchUsers();

    return () => {
      cancelled = true;
    };
  }, [query, page]);

  return (
    <div className="page-enter mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
      <h2 className="mb-1 break-words">
        Search Results for "{query}"
      </h2>
      <p className="mb-6 text-muted">Discover developers by name.</p>

      {loading && page === 1 && <div role="status" aria-label="Loading profiles" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="skeleton h-[480px] rounded-[14px]" />)}</div>}

      {error && <p className="text-error">{error}</p>}

      {!loading && !error && results.length === 0 && (
        <div className="empty-state dot-grid"><UserSearch /><h2>No users found</h2><p className="text-muted">Try another name.</p></div>
      )}

      <div className="results-list grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((user) => (
          <UserCard
            key={user._id}
            data={user}
            onAction={() =>
              setResults((prev) =>
                prev.filter((u) => u._id !== user._id)
              )
            }
          />
        ))}
      </div>

      {/* 🔥 Load More Button */}
      {hasMore && results.length > 0 && (
        <div className="flex justify-center mt-8">
          <button
            onClick={() => setPage((prev) => prev + 1)}
            className="btn bg-base-300 border-line"
            disabled={loading}
          >
            {loading ? "Loading..." : "Load More"}
          </button>
        </div>
      )}
    </div>
  );
};

export default Search;
