export default function Spinner({ label = "Loading…", fullScreen = false }) {
  return (
    <div className={fullScreen ? "spinner-screen" : "spinner-wrap"} role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  );
}
