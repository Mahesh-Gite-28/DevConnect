import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { BASE_URL } from "../utils/constants";

export default function Groups() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${BASE_URL}/group/mine`, { withCredentials: true, signal: controller.signal })
      .then(({ data }) => setGroups(data))
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || "Could not load groups");
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen bg-base-200 px-4 pb-8 pt-24">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Groups</h1>
          <Link to="/groups/new" className="btn btn-primary btn-sm">Create group</Link>
        </header>
        {error ? <p role="alert" className="text-error">{error}</p> : groups === null ? (
          <div role="status" aria-label="Loading groups" className="py-8 text-center">
            <span className="loading loading-spinner loading-lg" />
          </div>
        ) : groups.length === 0 ? <p className="py-8 text-center">No groups yet</p> : (
          groups.map(group => (
            <Link key={group._id} to={`/groups/${group._id}`} className="card bg-base-100 p-4 shadow-md hover:shadow-lg">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="min-w-0 break-words text-lg font-semibold">{group.name}</h2>
                {group.lastMessageAt && (
                  <time dateTime={group.lastMessageAt} className="text-sm text-base-content/70">
                    {new Date(group.lastMessageAt).toLocaleString()}
                  </time>
                )}
              </div>
              <p className="text-sm text-base-content/70">{group.memberCount} {group.memberCount === 1 ? "member" : "members"}</p>
              <p className="mt-2 truncate">{group.lastMessageText || "No messages yet"}</p>
            </Link>
          ))
        )}
      </div>
    </main>
  );
}
