import { Users } from "lucide-react";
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
    <section className="min-h-screen bg-base-200 px-4 pb-8 pt-6 md:pt-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="flex items-center justify-between gap-3">
          <div><h1>Groups</h1><p className="mt-1 text-muted">Conversations with your teams.</p></div>
          <Link to="/groups/new" className="btn btn-primary btn-sm">Create group</Link>
        </header>
        {error ? <p role="alert" className="text-error">{error}</p> : groups === null ? (
          <div role="status" aria-label="Loading groups" className="py-8 text-center">
            <div role="status" aria-label="Loading list" className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">{[0, 1, 2].map(i => <div key={i} className="skeleton h-24 rounded-[14px]" />)}</div>
          </div>
        ) : groups.length === 0 ? <div className="empty-state dot-grid"><Users /><h2>No groups yet</h2><p className="text-muted">Create a group to chat with your connections.</p></div> : (
          groups.map(group => (
            <Link key={group._id} to={`/groups/${group._id}`} className="panel block p-4 hover:border-[#3A3A45]">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="grid size-10 place-items-center rounded-full bg-base-300 font-mono text-accent">{group.name?.[0]}</span>
                <h2 className="mr-auto min-w-0 break-words text-lg font-semibold">{group.name}</h2>
                {group.lastMessageAt && (
                  <time dateTime={group.lastMessageAt} className="font-mono text-xs text-muted">
                    {new Date(group.lastMessageAt).toLocaleString()}
                  </time>
                )}
              </div>
              <p className="text-sm text-muted">{group.memberCount} {group.memberCount === 1 ? "member" : "members"}</p>
              <p className="mt-2 truncate">{group.lastMessageText || "No messages yet"}</p>
            </Link>
          ))
        )}
      </div>
    </section>
  );
}
