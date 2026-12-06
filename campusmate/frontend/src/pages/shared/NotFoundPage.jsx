import { Link } from "react-router-dom";

import EmptyState from "../../components/ui/EmptyState";

export default function NotFoundPage() {
  return (
    <div className="panel">
      <EmptyState title="Page not found">
        <p>The page you are looking for does not exist.</p>
        <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>
          Go to dashboard
        </Link>
      </EmptyState>
    </div>
  );
}
