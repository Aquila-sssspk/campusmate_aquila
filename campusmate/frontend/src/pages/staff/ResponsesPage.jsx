import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime } from "../../utils/format";

export default function ResponsesPage() {
  const { id } = useParams();
  const showToast = useToast();
  const announcement = useAsync(() => announcementsApi.get(id), [id]);
  const { data, loading, error, reload } = useAsync(() => announcementsApi.responses(id), [id]);
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      const blob = await announcementsApi.responsesCsv(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `registrations-${id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section>
      <Link to="/staff" className="back-btn">← Back to dashboard</Link>
      <PageHeading
        eyebrow="REGISTRATIONS"
        title={announcement.data?.title || "Registrations"}
        description={data ? `${data.count} student${data.count === 1 ? "" : "s"} registered in the app.` : ""}
        action={
          data?.count > 0 && (
            <button type="button" className="btn btn-primary" onClick={download} disabled={downloading}>
              {downloading ? "Preparing…" : "Download CSV"}
            </button>
          )
        }
      />
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.count === 0 && (
        <EmptyState title="No registrations yet">Responses appear here as soon as students submit the form.</EmptyState>
      )}
      {data && data.count > 0 && (
        <div className="panel table-wrap">
          <table>
            <caption className="sr-only">Registration responses</caption>
            <thead>
              <tr>
                <th scope="col">Submitted</th>
                {data.fields.map((f) => <th key={f.key} scope="col">{f.label}</th>)}
                <th scope="col">Account</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((r) => (
                <tr key={r.id}>
                  <td>{formatDateTime(r.submitted_at)}</td>
                  {data.fields.map((f) => <td key={f.key}>{r.answers[f.key] || "—"}</td>)}
                  <td>{r.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
