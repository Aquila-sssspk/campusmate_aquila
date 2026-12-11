const ICONS = { urgent: "‼", important: "!", necessary: "•", optional: "i" };

/** Relevance level pill set by staff (Urgent, Important, Necessary, Optional/FYI). */
export default function RelevanceBadge({ item }) {
  if (!item.relevance) return null;
  return (
    <span className={`relevance-badge rel-${item.relevance}`}>
      <span aria-hidden="true">{ICONS[item.relevance]}</span> {item.relevance_display}
    </span>
  );
}
