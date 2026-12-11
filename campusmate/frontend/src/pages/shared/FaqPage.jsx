import { useEffect, useState } from "react";

import { campusApi } from "../../api/campus";
import { getErrorMessage } from "../../api/client";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import EmptyState from "../../components/ui/EmptyState";
import PageHeading from "../../components/ui/PageHeading";
import Spinner from "../../components/ui/Spinner";
import { CATEGORIES, isPublisher } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const EMPTY = { question: "", answer: "", keywords: "", category: "general", active: true };

function FaqEditor({ initial, onCancel, onSaved }) {
  const [form, setForm] = useState(initial || EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = { question: form.question, answer: form.answer, keywords: form.keywords,
        category: form.category, active: form.active };
      const saved = initial?.id ? await campusApi.updateFaq(initial.id, payload) : await campusApi.createFaq(payload);
      onSaved(saved);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel form-panel faq-editor" onSubmit={submit} noValidate>
      {error && <div className="form-error" role="alert">{error}</div>}
      <label htmlFor={`fq-${initial?.id || "new"}`}>Question</label>
      <input id={`fq-${initial?.id || "new"}`} value={form.question} onChange={set("question")} maxLength={300} />
      <label htmlFor={`fa-${initial?.id || "new"}`}>Answer</label>
      <textarea id={`fa-${initial?.id || "new"}`} rows={4} value={form.answer} onChange={set("answer")} />
      <label htmlFor={`fk-${initial?.id || "new"}`}>Keywords (optional, help search find it)</label>
      <input id={`fk-${initial?.id || "new"}`} value={form.keywords} onChange={set("keywords")} placeholder="e.g. wifi password internet" />
      <label htmlFor={`fc-${initial?.id || "new"}`}>Category</label>
      <select id={`fc-${initial?.id || "new"}`} value={form.category} onChange={set("category")}>
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
      </select>
      <label className="switch-row">
        <input type="checkbox" checked={form.active} onChange={set("active")} /> Visible to students
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

export default function FaqPage() {
  const { user } = useAuth();
  const staff = isPublisher(user);
  const showToast = useToast();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | faq
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => {
    let alive = true;
    setError("");
    campusApi
      .faqs(query)
      .then((d) => alive && setData(d))
      .catch((err) => alive && setError(getErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [query]);

  const reload = () => campusApi.faqs(query).then(setData);

  const ask = (e) => {
    e.preventDefault();
    setQuery(q.trim());
  };

  const remove = async () => {
    try {
      await campusApi.deleteFaq(toDelete.id);
      showToast("FAQ entry deleted.");
      setToDelete(null);
      reload();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    }
  };

  const catLabel = (v) => CATEGORIES.find((c) => c.value === v)?.label || v;

  return (
    <>
      <PageHeading
        eyebrow="HELP"
        title="FAQ assistant"
        description="Ask a question in your own words. Answers come from the FAQ that staff keep up to date (sample content for the demo)."
        action={
          staff && editing !== "new" ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>＋ Add FAQ</button>
          ) : null
        }
      />

      {editing === "new" && (
        <FaqEditor
          onCancel={() => setEditing(null)}
          onSaved={() => {
            showToast("FAQ entry added.");
            setEditing(null);
            reload();
          }}
        />
      )}

      <form className="faq-search" onSubmit={ask} role="search">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (!e.target.value) setQuery("");
          }}
          placeholder="e.g. How do I reset my Wi-Fi password?"
          aria-label="Ask a question"
        />
        <button type="submit" className="btn btn-primary">Ask</button>
      </form>

      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <Spinner />}

      {data && query && (
        <p className="muted">
          {data.count ? `Best matches for “${query}”` : ""}
        </p>
      )}

      {data && data.results.length === 0 && (
        <EmptyState title={query ? "No matching answer yet" : "No FAQ entries yet"}>
          {query
            ? "Try other words, or contact the relevant office directly. Staff can add this question to the FAQ."
            : staff ? "Add the first question students often ask." : "Staff haven't added any answers yet."}
        </EmptyState>
      )}

      <div className="faq-list">
        {data?.results.map((f, i) =>
          editing?.id === f.id ? (
            <FaqEditor
              key={f.id}
              initial={f}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                showToast("FAQ entry updated.");
                setEditing(null);
                reload();
              }}
            />
          ) : (
            <details key={f.id} className="card faq-item" open={Boolean(query) && i === 0}>
              <summary>
                <strong>{f.question}</strong>
                <span className="faq-tags">
                  <span className="status status-published">{catLabel(f.category)}</span>
                  {!f.active && <span className="status status-archived">Hidden</span>}
                </span>
              </summary>
              <p className="faq-answer">{f.answer}</p>
              {f.can_edit && (
                <div className="inline-row">
                  <button type="button" className="text-btn" onClick={() => setEditing(f)}>Edit</button>
                  <button type="button" className="text-btn danger" onClick={() => setToDelete(f)}>Delete</button>
                </div>
              )}
            </details>
          ),
        )}
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this FAQ entry?"
        confirmLabel="Delete"
        danger
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      >
        <p>{toDelete?.question}</p>
      </ConfirmDialog>
    </>
  );
}
