import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import AnnouncementCard from "../../components/announcements/AnnouncementCard";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import { CATEGORIES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { useDebounce } from "../../hooks/useDebounce";

const PAGE_SIZE = 12;
const TABS = [
  { value: "for_you", label: "For you" },
  { value: "all", label: "All announcements" },
];

export default function FeedPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "all" ? "all" : "for_you";
  const category = params.get("category") || "all";
  const [search, setSearch] = useState(params.get("q") || "");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    const isDefault = key === "tab" ? value === "for_you" : !value || value === "all";
    if (isDefault) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  useEffect(() => setPage(1), [debouncedSearch, category, tab]);
  useEffect(() => setParam("q", debouncedSearch), [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, loading, error, reload } = useAsync(
    () => announcementsApi.list({ tab, search: debouncedSearch, category, page, page_size: PAGE_SIZE }),
    [tab, debouncedSearch, category, page]
  );

  const profileIncomplete = !user.faculty || !user.year_of_study;
  const filtering = Boolean(debouncedSearch) || category !== "all";

  return (
    <section>
      <PageHeading
        eyebrow="STAY INFORMED"
        title="Announcements"
        description="University news, deadlines and opportunities in one place."
      />

      {profileIncomplete && (
        <div className="callout" role="note">
          <strong>Make “For you” smarter.</strong> Add your faculty, department and year of study so we can show
          announcements meant for you. <Link to="/profile">Complete your profile →</Link>
        </div>
      )}

      <div className="seg-tabs" role="tablist" aria-label="Feed">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            className={`seg-tab${tab === t.value ? " active" : ""}`}
            onClick={() => setParam("tab", t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="filter-panel">
        <label htmlFor="feed-search" className="sr-only">Search announcements</label>
        <input
          id="feed-search"
          type="search"
          placeholder="Search by title or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="filter-tabs" role="group" aria-label="Filter by category">
        {[{ value: "all", label: "All" }, ...CATEGORIES].map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={category === c.value}
            className={`filter-tab${category === c.value ? " active" : ""}`}
            onClick={() => setParam("category", c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {tab === "for_you" && (
        <p className="muted small-note">
          Showing announcements targeted at your profile. Urgent and Important posts come first, then categories you follow.
        </p>
      )}

      {loading && !data && <Spinner label="Loading announcements…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && !error && (
        <EmptyState title={filtering ? "No announcements match" : "Nothing here yet"}>
          {filtering
            ? "Try another keyword or category."
            : tab === "for_you"
              ? "No announcements target your profile right now. Check “All announcements”."
              : "New announcements will appear here."}
        </EmptyState>
      )}
      <div className="announcement-grid" aria-busy={loading}>
        {data?.results.map((item) => (
          <AnnouncementCard key={item.id} item={item} showEligibility={tab === "all"} />
        ))}
      </div>

      {data && <Pagination page={page} count={data.count} pageSize={PAGE_SIZE} onChange={setPage} />}
    </section>
  );
}
