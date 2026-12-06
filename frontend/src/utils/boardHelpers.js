export const POST_TYPES = [
  { value: "team", label: "Team / Project" },
  { value: "study", label: "Study partner" },
  { value: "interview-prep", label: "Interview prep" },
  { value: "mentor", label: "Mentor" },
  { value: "open-source", label: "Open source" },
];

export function typeLabel(value) {
  return POST_TYPES.find((type) => type.value === value)?.label || value;
}

const DAY_MS = 86400000;

export function isExpired(expiresAt) {
  return Boolean(expiresAt) && new Date(expiresAt).getTime() <= Date.now();
}

export function expiryText(expiresAt) {
  if (!expiresAt) return "";
  const remaining = new Date(expiresAt).getTime() - Date.now();
  if (remaining <= 0) return "Expired";
  const days = Math.floor(remaining / DAY_MS);
  if (days < 1) return "expires today";
  return `expires in ${days} day${days === 1 ? "" : "s"}`;
}

export function postStatusBadge(post) {
  if (isExpired(post.expiresAt)) return { label: "Expired", className: "badge badge-error" };
  if (post.status === "closed") {
    return { label: post.closedReason === "full" ? "Full" : "Closed", className: "badge badge-neutral" };
  }
  return { label: "Open", className: "badge badge-success" };
}

export function applicationStatusBadge(status) {
  if (status === "accepted") return { label: "Accepted", className: "badge badge-success" };
  if (status === "rejected") return { label: "Rejected", className: "badge badge-error" };
  return { label: "Pending", className: "badge badge-warning" };
}
