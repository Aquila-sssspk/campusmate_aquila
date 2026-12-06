export default function MobileHeader({ onToggleMenu }) {
  return (
    <header className="mobile-header">
      <button type="button" className="icon-btn" onClick={onToggleMenu} aria-label="Toggle menu">
        ☰
      </button>
      <div className="mobile-brand">
        <span className="brand-logo small">C</span>
        <strong>CampusMate</strong>
      </div>
      <span style={{ width: 31 }} />
    </header>
  );
}
