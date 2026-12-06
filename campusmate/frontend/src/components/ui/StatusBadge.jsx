/** Renders a coloured pill for inquiry/announcement statuses (open, pending, resolved, published, draft). */
export default function StatusBadge({ status, label }) {
  if (!status) return null;
  const text = label || status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`status status-${status}`}>{text}</span>;
}
