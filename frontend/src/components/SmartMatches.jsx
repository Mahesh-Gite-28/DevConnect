import { UserSearch } from "lucide-react";
import { useEffect, useState } from "react";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import UserCard from "./UserCard";

const SmartMatches = () => {
  const [matches, setMatches] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    fetchMatches();
  }, [page]);

  const fetchMatches = async () => {
    try {
      setLoading(true);

      const res = await axios.get(
        BASE_URL + `/user/smart-matches?page=${page}`,
        { withCredentials: true }
      );

      const newData = res.data;

      if (newData.length < 10) {
        setHasMore(false);
      }

      setMatches((prev) =>
        page === 1 ? newData : [...prev, ...newData]
      );

    } catch (err) {
      console.error("Smart match error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-enter mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">

      {/* 🔥 Enhanced Heading */}
      <div className="mb-6">
        <h1 className="tracking-tight">
          Smart <span className="text-accent">Matches</span>
        </h1>
        <p className="text-muted mt-3 text-lg">
          Discover developers who share similar skills with you.
        </p>
      </div>

      {/* 🔄 Loading First Page */}
      {loading && page === 1 && (
        <div role="status" aria-label="Loading profiles" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="skeleton h-[480px] rounded-[14px]" />)}</div>
      )}

      {/* ❌ No Matches State */}
      {!loading && matches.length === 0 && (
        <div className="empty-state dot-grid">
          <UserSearch />
          <h2 className="text-2xl font-semibold text-muted">
            No Smart Matches Found
          </h2>
          <p className="text-muted mt-3 max-w-md">
            Try adding more skills to your profile to improve your matching results.
          </p>
        </div>
      )}

      {/* ✅ Matches Grid */}
      <div className="results-list grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((user) => (
          <UserCard
            key={user._id}
            data={user}
            onAction={() =>
              setMatches((prev) =>
                prev.filter((u) => u._id !== user._id)
              )
            }
          />
        ))}
      </div>

      {/* 🔽 Load More Button */}
      {hasMore && matches.length > 0 && (
        <div className="flex justify-center mt-12">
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

export default SmartMatches;
