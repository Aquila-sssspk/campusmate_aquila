import { Menu, X } from "lucide-react";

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
        {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      <div className="mobile-brand">
        <span className="brand-logo small" aria-hidden="true">K</span>
        <strong>KBU Connect</strong>
      </div>
      <span style={{ width: 40 }} />
    </header>
  );
}
