import { getErrorMessage } from "../../api/client";

export default function ErrorState({ error, onRetry }) {
  return (
    <div className="empty-state error-state">
      <strong>We couldn't load this</strong>
      <p>{getErrorMessage(error)}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
