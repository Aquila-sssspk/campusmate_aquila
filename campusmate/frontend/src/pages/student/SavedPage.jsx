import { useState } from "react";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import AnnouncementCard from "../../components/announcements/AnnouncementCard";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";

export default function SavedPage() {
  const showToast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => announcementsApi.saved({ page_size: 100 }), []);
  const [removing, setRemoving] = useState(null);

  const remove = async (id) => {
    setRemoving(id);
    try {
      await announcementsApi.unsave(id);
      setData((d) => ({ ...d, count: d.count - 1, results: d.results.filter((a) => a.id !== id) }));
      showToast("Removed from saved.");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setRemoving(null);
    }
  };

  return (
    <section>
      <PageHeading
        eyebrow="YOUR LIST"
        title="Saved announcements"
        description="Upcoming deadlines first. Closed and cancelled posts stay here with a label."
      />
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState title="No saved announcements">
          Tap “Save &amp; remind me” on an announcement to keep it here and get a deadline reminder.
        </EmptyState>
      )}
      <div className="announcement-grid">
        {data?.results.map((item) => (
          <div key={item.id} className="saved-item">
            <AnnouncementCard item={item} />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => remove(item.id)}
              disabled={removing === item.id}
              aria-label={`Remove ${item.title} from saved`}
            >
              {removing === item.id ? "Removing…" : "Remove"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
