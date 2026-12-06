import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import GroupMembers from "./GroupMembers";
import { BASE_URL } from "../utils/constants";
import { createSocketConnection } from "../utils/socket";

export default function GroupChat() {
  const { groupId } = useParams();
  return <GroupConversation key={groupId} groupId={groupId.toLowerCase()} />;
}

function GroupConversation({ groupId }) {
  const navigate = useNavigate();
  const userId = useSelector(store => store.user?._id);
  const [group, setGroup] = useState(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const leaving = useRef(false);
  const deleted = useRef(false);
  const [messages, setMessages] = useState([]);
  const [olderCursor, setOlderCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [joined, setJoined] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const socketRef = useRef(null);
  const pageRequest = useRef(null);
  const viewport = useRef(null);
  const prependAnchor = useRef(null);
  const endpoint = `${BASE_URL}/group/${groupId}`;

  function reportError(message) {
    toast.error(message, { id: `group-${groupId}-${message}` });
  }

  useEffect(() => {
    const controller = new AbortController();
    const socket = createSocketConnection();
    socketRef.current = socket;
    let liveDuringFetch = null;

    function handleError(err) {
      if (controller.signal.aborted || axios.isCancel(err)) return;
      const message = err.response?.data?.message || "Could not load group chat";
      toast.error(message, { id: `group-${groupId}-${message}` });
      if ([403, 404].includes(err.response?.status)) navigate("/groups", { replace: true });
    }

    async function loadLatest() {
      pageRequest.current?.abort();
      const request = new AbortController();
      pageRequest.current = request;
      const live = [];
      liveDuringFetch = live;
      setLoading(true);
      setLoadingOlder(false);
      try {
        const { data } = await axios.get(endpoint + "/messages", {
          withCredentials: true, params: { limit: 30 }, signal: request.signal,
        });
        if (request.signal.aborted) return;
        // Keep socket echoes that arrived after this snapshot was read.
        const ids = new Set(data.messages.map(message => message._id));
        const merged = [...data.messages, ...live.filter(message => !ids.has(message._id))];
        setMessages(merged.sort((a, b) => a._id.localeCompare(b._id)));
        setOlderCursor(data.hasMore ? data.nextCursor : null);
      } catch (err) {
        handleError(err);
      } finally {
        if (!request.signal.aborted) {
          liveDuringFetch = null;
          setLoading(false);
        }
      }
    }

    axios.get(endpoint, { withCredentials: true, signal: controller.signal })
      .then(({ data }) => setGroup(data)).catch(handleError);
    loadLatest();

    socket.on("connect", () => socket.emit("joinGroup", { groupId }));
    socket.on("groupJoined", event => {
      if (event.groupId !== groupId) return;
      setJoined(true);
      // Close the gap between the initial history read and joining (also on reconnect).
      loadLatest();
    });
    socket.on("disconnect", () => setJoined(false));
    socket.on("connect_error", () => {
      toast.error("Could not connect to group chat", { id: `group-connection-${groupId}` });
    });
    socket.on("receiveGroupMessage", message => {
      if (message.groupId !== groupId) return;
      if (liveDuringFetch && !liveDuringFetch.some(item => item._id === message._id)) liveDuringFetch.push(message);
      setMessages(current => current.some(item => item._id === message._id) ? current : [...current, message]);
    });
    socket.on("groupError", ({ message }) => {
      toast.error(message, { id: `group-${groupId}-${message}` });
      if (message === "Not a member of this group") navigate("/groups", { replace: true });
    });
    socket.on("removedFromGroup", event => {
      if (event.groupId !== groupId) return;
      if (leaving.current) toast.success("Left group", { id: `left-${groupId}` });
      else toast.error("You were removed from this group");
      navigate("/groups", { replace: true });
    });
    socket.on("groupDeleted", event => {
      if (event.groupId !== groupId || deleted.current) return;
      toast.error("This group was deleted by the admin");
      navigate("/groups", { replace: true });
    });
    return () => {
      controller.abort();
      pageRequest.current?.abort();
      socketRef.current = null;
      socket.off();
      socket.disconnect();
    };
  }, [endpoint, groupId, navigate]);

  useLayoutEffect(() => {
    const list = viewport.current;
    const anchor = prependAnchor.current;
    if (anchor?.element.isConnected) {
      list.scrollTop += anchor.element.getBoundingClientRect().top - anchor.top;
    } else {
      list.scrollTop = list.scrollHeight;
    }
    prependAnchor.current = null;
  }, [messages]);

  async function loadOlder() {
    if (loading || loadingOlder || !olderCursor) return;
    const request = new AbortController();
    pageRequest.current = request;
    setLoadingOlder(true);
    try {
      const { data } = await axios.get(endpoint + "/messages", {
        withCredentials: true, params: { limit: 30, before: olderCursor }, signal: request.signal,
      });
      if (request.signal.aborted) return;
      const element = viewport.current.querySelector("[data-message]");
      if (element) prependAnchor.current = { element, top: element.getBoundingClientRect().top };
      setMessages(current => {
        const ids = new Set(current.map(message => message._id));
        return [...data.messages.filter(message => !ids.has(message._id)), ...current];
      });
      setOlderCursor(data.hasMore ? data.nextCursor : null);
    } catch (err) {
      if (request.signal.aborted) return;
      reportError(err.response?.data?.message || "Could not load older messages");
      if ([403, 404].includes(err.response?.status)) navigate("/groups", { replace: true });
    } finally {
      if (!request.signal.aborted) setLoadingOlder(false);
    }
  }

  function send(event) {
    event.preventDefault();
    const socket = socketRef.current;
    const text = draft.trim();
    if (!text || !socket?.connected || !joined || sending) return;
    setSending(true);
    socket.timeout(15000).emit("sendGroupMessage", { groupId, text }, (err, ack) => {
      if (socketRef.current !== socket) return;
      setSending(false);
      if (err || !ack?.ok) {
        reportError(ack?.error || "Message delivery could not be confirmed");
        return;
      }
      setDraft(current => current === draft ? "" : current);
    });
  }

  return (
    <main className="mt-20 flex h-[calc(100dvh-80px)] justify-center bg-gradient-to-br from-black via-neutral-900 to-black text-white">
      <section className="flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-neutral-900 shadow-2xl">
        <header className="border-b border-neutral-700">
          <button type="button" disabled={!group || !userId} aria-haspopup="dialog" aria-expanded={membersOpen}
            onClick={() => setMembersOpen(true)} className="flex w-full items-center justify-between gap-4 p-4 text-left">
            <span className="min-w-0">
              <span className="block break-words text-lg font-semibold">{group?.name || "Group chat"}</span>
              {group && <span className="text-sm text-neutral-400">{group.members.length} {group.members.length === 1 ? "member" : "members"}</span>}
            </span>
            <span className="btn btn-sm">Members</span>
          </button>
        </header>
        {membersOpen && <GroupMembers group={group} userId={userId} onGroup={setGroup}
          leaving={leaving} deleted={deleted} onClose={() => setMembersOpen(false)} />}

        <div ref={viewport} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [overflow-anchor:none]">
          {olderCursor && (
            <div className="text-center">
              <button type="button" className="btn btn-sm" disabled={loading || loadingOlder} onClick={loadOlder}>
                {loadingOlder ? "Loading…" : "Load older messages"}
              </button>
            </div>
          )}
          {loading && <div role="status" aria-label="Loading messages" className="text-center"><span className="loading loading-spinner" /></div>}
          {messages.map(message => {
            const own = message.senderId === userId;
            return (
              <div key={message._id} data-message className={`flex items-end gap-2 ${own ? "justify-end" : "justify-start"}`}>
                {!own && message.sender?.photoUrl && (
                  <img src={message.sender.photoUrl} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" />
                )}
                <div className="max-w-[80%]">
                  {!own && <p className="mb-1 text-xs text-neutral-300">{message.sender?.firstName || "Member"}</p>}
                  <div className={`rounded-2xl px-4 py-2 ${own ? "rounded-br-none bg-blue-600" : "rounded-bl-none bg-neutral-700"}`}>
                    <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    <time dateTime={message.createdAt} className="block text-right text-xs text-neutral-200">
                      {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </time>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={send} className="flex gap-3 border-t border-neutral-700 p-4">
          <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000}
            aria-label="Message" placeholder="Type your message…"
            className="min-w-0 flex-1 rounded-full bg-neutral-800 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button type="submit" disabled={!joined || !draft.trim() || sending}
            className="rounded-full bg-blue-600 px-6 font-medium hover:bg-blue-700 disabled:bg-neutral-600">
            Send
          </button>
        </form>
      </section>
    </main>
  );
}
