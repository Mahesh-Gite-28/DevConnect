import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { BASE_URL } from "../utils/constants";

const MAX_SELECTED = 19;

export default function CreateGroup() {
  const navigate = useNavigate();
  const location = useLocation();
  const [connections, setConnections] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${BASE_URL}/user/connections`, { withCredentials: true, signal: controller.signal })
      .then(({ data }) => setConnections(data.data))
      .catch(err => {
        if (!controller.signal.aborted) setLoadError(err.response?.data?.message || "Could not load connections");
      });
    return () => controller.abort();
  }, []);

  function toggle(id) {
    setMemberIds(ids => {
      if (ids.includes(id)) return ids.filter(memberId => memberId !== id);
      if (ids.length >= MAX_SELECTED) return ids;
      return [...ids, id];
    });
  }

  const canCreate = name.trim().length > 0 && memberIds.length > 0 && memberIds.length <= MAX_SELECTED && !submitting;

  function cancel() {
    if (submitting) return;
    if (location.key !== "default") navigate(-1);
    else navigate("/groups");
  }

  async function submit(event) {
    event.preventDefault();
    if (!canCreate) return;
    setSubmitting(true);
    try {
      const { data } = await axios.post(`${BASE_URL}/group/create`, { name: name.trim(), memberIds }, { withCredentials: true });
      toast.success("Group created");
      navigate(`/groups/${data._id}`);
    } catch (err) {
      const response = err.response?.data;
      toast.error((typeof response === "string" ? response : response?.message) || "Could not create group");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="min-h-screen bg-base-200 px-4 pb-8 pt-6 md:pt-8">
      <form onSubmit={submit} className="card panel mx-auto max-w-2xl gap-5 p-6">
        <h1 className="text-2xl font-bold">Create group</h1>
        <label className="flex flex-col gap-2">
          Group name
          <input className="input w-full" value={name} onChange={e => setName(e.target.value)}
            maxLength={50} required disabled={submitting} />
        </label>
        <fieldset disabled={submitting}>
          <legend className="font-semibold">Connections</legend>
          <p aria-live="polite" className="mb-2 text-sm text-muted">{memberIds.length} selected (max {MAX_SELECTED})</p>
          {loadError ? <p role="alert" className="text-error">{loadError}</p> : connections === null ? (
            <div role="status" aria-label="Loading connections"><span className="skeleton block h-16" /></div>
          ) : connections.length === 0 ? <p>No connections yet</p> : (
            connections.map(user => (
              <label key={user._id} className="flex cursor-pointer items-center gap-3 border-b border-line py-3">
                <input type="checkbox" className="checkbox checkbox-primary" checked={memberIds.includes(user._id)}
                  disabled={memberIds.length >= MAX_SELECTED && !memberIds.includes(user._id)} onChange={() => toggle(user._id)} />
                <img src={user.photoUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                <span>{user.firstName} {user.lastName}</span>
              </label>
            ))
          )}
        </fieldset>
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] flex justify-end gap-3 border-t border-line bg-base-100 py-3 md:bottom-0">
          <button type="button" className="btn btn-ghost" disabled={submitting} onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!canCreate}>
            {submitting ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </section>
  );
}
