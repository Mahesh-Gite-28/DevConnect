import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { BASE_URL } from "../utils/constants";

const credentials = { withCredentials: true };

function errorText(err, fallback) {
  const data = err.response?.data;
  return (typeof data === "string" ? data : data?.message) || fallback;
}

export default function GroupMembers({ group, userId, onGroup, leaving, deleted, onClose }) {
  const dialog = useRef(null);
  const active = useRef(true);
  const navigate = useNavigate();
  const [name, setName] = useState(group.name);
  const [connections, setConnections] = useState([]);
  const [selected, setSelected] = useState([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(true);
  const admin = group.myRole === "admin";
  const roomLeft = 20 - group.members.length;
  const endpoint = `${BASE_URL}/group/${group._id}`;
  const memberIds = new Set(group.members.map(member => member._id));

  useEffect(() => {
    const controller = new AbortController();
    const modal = dialog.current;
    active.current = true;
    modal.showModal();
    axios.get(endpoint, { ...credentials, signal: controller.signal }).then(({ data }) => {
      onGroup(data);
      setName(data.name);
      setBusy(false);
    }).catch(err => {
      if (controller.signal.aborted) return;
      toast.error(errorText(err, "Could not refresh members"));
      if ([403, 404].includes(err.response?.status)) navigate("/groups", { replace: true });
      else modal.close();
    });
    return () => {
      active.current = false;
      controller.abort();
    };
  }, [endpoint, navigate, onGroup]);

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    axios.get(`${BASE_URL}/user/connections`, { ...credentials, signal: controller.signal })
      .then(({ data }) => setConnections(data.data))
      .catch(err => {
        if (!controller.signal.aborted) toast.error(errorText(err, "Could not load connections"));
      });
    return () => controller.abort();
  }, [admin]);

  async function change(request, success) {
    if (busy) return;
    setBusy(true);
    try {
      await request();
      if (!active.current) return;
      toast.success(success);
      setSelected([]);
      try {
        const { data } = await axios.get(endpoint, credentials);
        if (active.current) {
          onGroup(data);
          setName(data.name);
        }
      } catch (err) {
        if (!active.current) return;
        toast.error(errorText(err, "Could not refresh members"));
        if ([403, 404].includes(err.response?.status)) navigate("/groups", { replace: true });
        else onClose();
      }
    } catch (err) {
      if (active.current) toast.error(errorText(err, "Could not update group"));
    } finally {
      if (active.current) setBusy(false);
    }
  }

  async function leave() {
    if (busy || leaving.current) return;
    setBusy(true);
    leaving.current = true;
    try {
      await axios.delete(`${endpoint}/members/${userId}`, credentials);
      if (active.current) {
        toast.success("Left group", { id: `left-${group._id}` });
        navigate("/groups", { replace: true });
      }
    } catch (err) {
      if (active.current) toast.error(errorText(err, "Could not leave group"));
    } finally {
      leaving.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function removeGroup() {
    if (busy || deleted.current) return;
    setBusy(true);
    deleted.current = true;
    try {
      await axios.delete(endpoint, credentials);
      if (active.current) {
        toast.success("Group deleted");
        navigate("/groups", { replace: true });
      }
    } catch (err) {
      deleted.current = false;
      if (active.current) toast.error(errorText(err, "Could not delete group"));
    } finally {
      if (active.current) setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="members-title" onClose={onClose}
      onCancel={event => {
        if (busy || confirmLeave || confirmDelete) event.preventDefault();
        if (!busy) {
          setConfirmLeave(false);
          setConfirmDelete(false);
        }
      }}>
      <div className="modal-box bg-base-100 text-base-content">
        {confirmLeave ? (
          <>
            <h2 id="members-title" className="text-lg font-semibold">Leave {group.name}?</h2>
            <p className="mt-2 text-muted">You’ll lose access to this group and its messages.</p>
            <div className="modal-action">
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirmLeave(false)}>Cancel</button>
              <button type="button" className="btn btn-outline btn-error" disabled={busy} onClick={leave}>Leave group</button>
            </div>
          </>
        ) : confirmDelete ? (
          <>
            <h2 id="members-title" className="text-lg font-semibold">Delete {group.name}?</h2>
            <p className="mt-2 text-muted">This permanently deletes the group and all its messages for every member. This cannot be undone.</p>
            <div className="modal-action">
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button type="button" className="btn btn-outline btn-error" disabled={busy} onClick={removeGroup}>
                {busy ? "Deleting…" : "Delete group"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 id="members-title" className="text-xl font-semibold">Members · {group.members.length}</h2>
              <button type="button" className="btn btn-sm" disabled={busy} onClick={onClose}>Close</button>
            </div>
            <p className="mb-3 text-sm text-muted">Max 20 members</p>
            <ul className="space-y-2">
              {group.members.map(member => (
                <li key={member._id} className="flex items-center gap-2">
                  <img src={member.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                  <span className="min-w-0 flex-1 break-words">{member.firstName} {member.lastName}</span>
                  {member.role === "admin" && <span className="skill-chip">Admin</span>}
                  {admin && member._id !== userId && (member.role !== "admin" || group.createdBy === userId) && (
                    <button type="button" className="btn btn-sm" disabled={busy}
                      onClick={() => change(() => axios.delete(`${endpoint}/members/${member._id}`, credentials), "Member removed")}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {admin && (
              <fieldset disabled={busy} className="mt-5 space-y-4 border-t border-line pt-4">
                <form onSubmit={event => {
                  event.preventDefault();
                  change(() => axios.patch(endpoint, { name: name.trim() }, credentials), "Group renamed");
                }}>
                  <label htmlFor="group-name" className="font-semibold">Group name</label>
                  <div className="mt-1 flex gap-2">
                    <input id="group-name" className="input min-w-0 flex-1 bg-base-300" maxLength={50}
                      value={name} onChange={event => setName(event.target.value)} />
                    <button className="btn" disabled={!name.trim() || name.trim() === group.name}>Rename</button>
                  </div>
                </form>
                <fieldset disabled={roomLeft <= 0}>
                  <legend className="font-semibold">Add members</legend>
                  {connections.filter(user => !memberIds.has(user._id)).map(user => (
                    <label key={user._id} className="flex items-center gap-2 py-1">
                      <input type="checkbox" className="checkbox checkbox-sm" checked={selected.includes(user._id)}
                        disabled={!selected.includes(user._id) && selected.length >= roomLeft}
                        onChange={event => {
                          const checked = event.target.checked;
                          setSelected(ids => checked ? [...ids, user._id] : ids.filter(id => id !== user._id));
                        }} />
                      {user.firstName} {user.lastName}
                    </label>
                  ))}
                  <button type="button" className="btn btn-sm mt-2" disabled={!selected.length || selected.length > roomLeft}
                    onClick={() => change(() => axios.post(endpoint + "/members", { memberIds: selected }, credentials), "Members added")}>
                    Add selected
                  </button>
                </fieldset>
              </fieldset>
            )}
            {admin && (
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="font-semibold text-error">Delete group</h3>
                <p className="mt-1 text-sm text-muted">Permanently delete this group and all its messages for every member.</p>
                <button type="button" className="btn btn-outline btn-error btn-sm mt-2" disabled={busy} onClick={() => setConfirmDelete(true)}>
                  Delete group
                </button>
              </div>
            )}
            <div className="modal-action">
              <button type="button" className="btn btn-outline btn-error" disabled={busy} onClick={() => setConfirmLeave(true)}>Leave group</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
