import { notificationsApi } from "../../api/notifications";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime } from "../../utils/format";

export default function OutboxPage() {
  const { data, loading, error, reload } = useAsync(() => notificationsApi.outbox({ page_size: 50 }), []);

  return (
    <section>
      <PageHeading
        eyebrow="DEVELOPMENT TOOL"
        title="Email outbox"
        description="Emails the app generated for your account (admins see all)."
        action={
          <button type="button" className="btn btn-outline" onClick={reload}>
            Refresh
          </button>
        }
      />
      {data && !data.smtp_configured && (
        <div className="callout warn" role="note">
          <strong>Local development outbox.</strong> SMTP is not configured, so these emails were
          <strong> not delivered</strong> to anyone. They are stored only so you can see what would be sent.
        </div>
      )}
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState title="No emails yet">
          Reminder emails appear here after the reminder worker runs (python manage.py process_reminders).
        </EmptyState>
      )}
      <div className="outbox-list">
        {data?.results.map((m) => (
          <article key={m.id} className="panel outbox-item">
            <header>
              <strong>{m.subject}</strong>
              <span className={`status ${m.delivered ? "status-published" : "status-draft"}`}>
                {m.delivered ? "Sent via SMTP" : "Not delivered (dev outbox)"}
              </span>
            </header>
            <p className="muted">
              To {m.to} · {formatDateTime(m.created_at)}
            </p>
            <pre className="outbox-body">{m.body}</pre>
          </article>
        ))}
      </div>
    </section>
  );
}
