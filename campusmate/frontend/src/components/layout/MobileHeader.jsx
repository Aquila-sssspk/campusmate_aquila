export default function MobileHeader({ onToggleMenu, menuOpen }) {
  return (
    <header className="mobile-header">
      <button
        type="button"
        className="icon-btn"
        onClick={onToggleMenu}
        aria-label="Toggle menu"
        aria-expanded={menuOpen}
      >
        ☰
      </button>
      <div className="mobile-brand">
        <span className="brand-logo small" aria-hidden="true">K</span>
        <strong>KBU Connect</strong>
      </div>
      <span style={{ width: 31 }} />
    </header>
  );
}
