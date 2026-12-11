import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import BottomNav from "./BottomNav";
import Footer from "./Footer";
import MobileHeader from "./MobileHeader";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close the mobile menu and scroll to top whenever the page changes.
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname]);

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <MobileHeader menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((open) => !open)} />
      <Sidebar open={menuOpen} />
      {menuOpen && <div className="nav-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />}

      <main className="main-content" id="main">
        <Topbar />
        <div className="page-container">
          <Outlet />
        </div>
        <Footer />
      </main>
      <BottomNav />
    </div>
  );
}
