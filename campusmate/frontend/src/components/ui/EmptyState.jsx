export default function EmptyState({ title, children }) {
  return (
    <div className="empty-state">
      {title && <strong>{title}</strong>}
      {children}
    </div>
  );
}
