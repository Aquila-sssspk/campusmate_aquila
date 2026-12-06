export default function Footer() {
  return (
    <footer className="footer">
      <span>
        <strong>CampusMate</strong> · Your Campus. One Place.
      </span>
      <span>© {new Date().getFullYear()} CampusMate. All rights reserved.</span>
    </footer>
  );
}
