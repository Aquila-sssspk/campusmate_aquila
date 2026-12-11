import { formatDateTime, relativeTime } from "../../utils/format";

const LABELS = {
  open: "Registration open",
  closing_soon: "Closing soon",
  closed: "Registration closed",
  cancelled: "Cancelled",
};

/** Deadline state pill. Registration closure is derived from the deadline on the server. */
export default function RegistrationBadge({ state }) {
  if (!state || state === "none") return null;
  return <span className={`reg-badge reg-${state}`}>{LABELS[state]}</span>;
}

export function DeadlineLine({ announcement }) {
  const { registration_deadline: deadline, registration_state: state } = announcement;
  if (!deadline) return null;
  const closed = state === "closed";
  return (
    <p className={`deadline-line deadline-${state}`}>
      <span aria-hidden="true">⏰</span>{" "}
      <strong>{closed ? "Registration closed" : "Register by"}</strong>{" "}
      <time dateTime={deadline}>{formatDateTime(deadline)}</time>
      {!closed && state !== "cancelled" && <span className="muted"> · {relativeTime(deadline)}</span>}
    </p>
  );
}

export function DemoBadge({ show }) {
  if (!show) return null;
  return (
    <span className="demo-badge" title="Sample content for the prototype, not an official KBU announcement">
      Demo content
    </span>
  );
}
