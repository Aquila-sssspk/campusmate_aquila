import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import PageHeading from "../../components/ui/PageHeading";
import Pagination from "../../components/ui/Pagination";
import Spinner from "../../components/ui/Spinner";
import { CATEGORIES } from "../../constants/options";
import { useAsync } from "../../hooks/useAsync";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/format";

const PAGE_SIZE = 10;

export default function AnnouncementsPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  // Reset to the first page when filters change.
  useEffect(() => setPage(1), [debouncedSearch, category]);

  const { data, loading, error, reload } = useAsync(
    () => announcementsApi.list({ search: debouncedSearch, category, page, page_size: PAGE_SIZE }),
    [debouncedSearch, category, page]
  );

  return (
    <section>
      <PageHeading
        eyebrow="STAY INFORMED"
        title="Announcements"
        description="Find the latest official updates from your university."
      />

      <div className="filter-panel">
        <input
          type="search"
          placeholder="⌕  Search announcements..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search announcements"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-tabs">
        {[{ value: "all", label: "All" }, ...CATEGORIES].map((c) => (
          <button
            key={c.value}
            type="button"
            className={`filter-tab${category === c.value ? " active" : ""}`}
            onClick={() => setCategory(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="announcement-grid">
        {loading && !data && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && data.results.length === 0 && (
          <EmptyState title="No announcements found">Try another keyword or category.</EmptyState>
        )}
        {data?.results.map((item) => (
          <article key={item.id} className="announcement-card">
            <span className="category-badge">{item.category_display}</span>
            <h3>{item.title}</h3>
            <p>{item.excerpt}</p>
            <div className="card-meta">
              <span>{formatDate(item.publish_date)}</span>
              <Link to={`/announcements/${item.id}`} className="text-btn">
                Read more →
              </Link>
            </div>
          </article>
        ))}
      </div>

      {data && <Pagination page={page} count={data.count} pageSize={PAGE_SIZE} onChange={setPage} />}
    </section>
  );
}
