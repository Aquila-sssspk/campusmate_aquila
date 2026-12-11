import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { announcementsApi } from "../../api/announcements";
import { getErrorMessage } from "../../api/client";
import AfterRegistration from "../../components/announcements/AfterRegistration";
import PosterImage from "../../components/announcements/PosterImage";
import RelevanceBadge from "../../components/announcements/RelevanceBadge";
import SeatsBadge from "../../components/announcements/SeatsBadge";
import RegistrationBadge, { DeadlineLine, DemoBadge } from "../../components/announcements/RegistrationBadge";
import RegistrationForm from "../../components/announcements/RegistrationForm";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import ErrorState from "../../components/ui/ErrorState";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { isPublisher, ROLES } from "../../constants/options";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { formatDateTime } from "../../utils/format";

export default function AnnouncementDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const showToast = useToast();
  const { data: item, loading, error, reload, setData } = useAsync(() => announcementsApi.get(id), [id]);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null); // "report" | "remove"
  const [reason, setReason] = useState("");
  const [modalError, setModalError] = useState("");

  if (loading && !item) return <Spinner />;
  if (error) {
    return (
      <section>
        <button type="button" className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <ErrorState error={error} onRetry={reload} />
      </section>
    );
  }
  if (!item) return null;

  const publisher = isPublisher(user);
  const state = item.registration_state;
  const regBlocked = state === "closed" || state === "cancelled";
  const deadlineFuture = item.registration_deadline && (state === "open" || state === "closing_soon");
  const label = item.registration_enabled
    ? "Open link"
    : item.action_label || (item.registration_deadline ? "Register" : "View details");

  const isAdmin = user.role === ROLES.ADMIN;
  const openModal = (kind) => {
    setReason("");
    setModalError("");
    setModal(kind);
  };
  const submitModal = async () => {
    if (reason.trim().length < 5) {
      setModalError("Please write at least 5 characters.");
      return;
    }
    setBusy(true);
    try {
      if (modal === "report") {
        await announcementsApi.report(item.id, reason.trim());
        showToast("Thanks. An admin will review this post.", "success");
      } else {
        setData(await announcementsApi.takeDown(item.id, reason.trim()));
        showToast("Post removed. Students can no longer see it.", "success");
      }
      setModal(null);
    } catch (err) {
      setModalError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    setBusy(true);
    try {
      setData(await announcementsApi.restore(item.id));
      showToast("Post restored.", "success");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleSave = async () => {
    setBusy(true);
    try {
      const updated = item.is_saved ? await announcementsApi.unsave(item.id) : await announcementsApi.save(item.id);
      setData(updated);
      if (!updated.is_saved) showToast("Removed from saved. Any pending reminder was cancelled.");
      else if (updated.reminder_scheduled_for)
        showToast(`Saved. Email reminder scheduled for ${formatDateTime(updated.reminder_scheduled_for)}.`, "success");
      else if (updated.registration_state === "closing_soon")
        showToast("Saved. Registration closes within 24 hours, so register now.", "success");
      else showToast("Saved.", "success");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const openAction = async () => {
    // Open the window synchronously so pop-up blockers allow it, then record the click.
    const win = window.open("about:blank", "_blank", "noopener");
    try {
      const { url } = await announcementsApi.click(item.id);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (err) {
      if (win) win.close();
      showToast(getErrorMessage(err), "error");
      reload();
    }
  };

  return (
    <section>
      <button type="button" className="back-btn" onClick={() => navigate(-1)}>← Back</button>

      {item.status === "draft" && (
        <div className="callout warn" role="note">
          <strong>Preview.</strong> This is a draft. Students cannot see it until it is published.
        </div>
      )}
      {item.status === "cancelled" && (
        <div className="callout danger" role="alert">
          <strong>This announcement was cancelled</strong>
          {item.cancelled_at ? ` on ${formatDateTime(item.cancelled_at)}` : ""}. Registration is disabled.
        </div>
      )}

      {item.removed_at && (
        <div className="callout danger" role="alert">
          <strong>Removed by an admin</strong> on {formatDateTime(item.removed_at)}. Students cannot see it.
          {item.removal_reason && <> Reason: {item.removal_reason}</>}
        </div>
      )}
      {publisher && item.is_expired && !item.removed_at && (
        <div className="callout warn" role="note">
          <strong>Expired.</strong> This post was hidden from students on {formatDateTime(item.expires_at)}.
        </div>
      )}
      {isAdmin && item.open_reports > 0 && (
        <div className="callout warn" role="note">
          <strong>{item.open_reports} open report{item.open_reports === 1 ? "" : "s"}.</strong>{" "}
          <Link to="/staff/moderation">Review in Moderation →</Link>
        </div>
      )}

      <article className="panel detail-article">
        <div className="card-badges">
          {item.pinned && <span className="pin-badge">📌 Pinned</span>}
          <RelevanceBadge item={item} />
          <span className={`category-badge cat-${item.category}`}>{item.category_display}</span>
          <RegistrationBadge state={state} />
          <SeatsBadge item={item} />
          {publisher && <StatusBadge status={item.status} label={item.status_display} />}
          <DemoBadge show={item.is_demo} />
        </div>
        {item.poster_url && <PosterImage path={item.poster_url} alt={`Poster for ${item.title}`} className="detail-poster" />}
        <h1>{item.title}</h1>
        <p className="detail-meta">
          {item.publisher} · Last updated <time dateTime={item.updated_at}>{formatDateTime(item.updated_at)}</time>
        </p>

        <DeadlineLine announcement={item} />

        <dl className="detail-facts">
          <div>
            <dt>Audience</dt>
            <dd>
              {item.audience_summary}
              {item.eligible === false && <span className="eligibility-note"> · not targeted at your profile</span>}
            </dd>
          </div>
          {item.event_at && (
            <div>
              <dt>Event date</dt>
              <dd><time dateTime={item.event_at}>{formatDateTime(item.event_at)}</time></dd>
            </div>
          )}
          {item.location && (
            <div>
              <dt>Location</dt>
              <dd>{item.location}</dd>
            </div>
          )}
          {item.registration_deadline && (
            <div>
              <dt>Registration deadline</dt>
              <dd><time dateTime={item.registration_deadline}>{formatDateTime(item.registration_deadline)}</time></dd>
            </div>
          )}
          {item.published_at && (
            <div>
              <dt>Published</dt>
              <dd>{formatDateTime(item.published_at)}</dd>
            </div>
          )}
        </dl>
        <p className="muted small-note">All times are Bangkok time (UTC+7).</p>

        {/* Rendered as plain text: React escapes it, newlines are preserved with CSS. */}
        <div className="article-body">{item.description}</div>

        <div className="detail-actions">
          {item.has_action && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openAction}
              disabled={regBlocked}
            >
              {regBlocked ? (state === "cancelled" ? "Cancelled" : "Registration closed") : `${label} ↗`}
            </button>
          )}
          {item.registration_enabled && user.role === "student" && !item.is_registered && !regBlocked && item.seats_left !== 0 && (
            <a href="#reg-title" className="btn btn-primary">
              {item.action_label || "Register"} ↓
            </a>
          )}
          {user.role === "student" && (
            <button
              type="button"
              className={`btn ${item.is_saved ? "btn-saved" : "btn-outline"}`}
              aria-pressed={item.is_saved}
              onClick={toggleSave}
              disabled={busy}
            >
              {item.is_saved ? "★ Saved" : deadlineFuture ? "☆ Save & remind me" : "☆ Save"}
            </button>
          )}
          {item.can_manage && item.status !== "cancelled" && (
            <Link to={`/staff/announcements/${item.id}/edit`} className="btn btn-outline">
              Edit
            </Link>
          )}
          {isAdmin && !item.removed_at && item.status === "published" && (
            <button type="button" className="btn btn-danger-outline" onClick={() => openModal("remove")} disabled={busy}>
              Remove post
            </button>
          )}
          {isAdmin && item.removed_at && (
            <button type="button" className="btn btn-outline" onClick={restore} disabled={busy}>
              Restore post
            </button>
          )}
        </div>
        {item.has_action && (
          <p className="muted small-note">Opens an external site. Clicking does not register you automatically.</p>
        )}
        {item.registration_enabled && user.role === "student" && <RegistrationForm announcement={item} onChange={reload} />}
        {item.registration_enabled && item.can_manage && (
          <p className="callout" role="note">
            This post collects registrations in the app ({item.registration_fields.length} fields
            {item.seat_limit ? `, ${item.seats_taken} of ${item.seat_limit} seats taken` : ""}).{" "}
            <Link to={`/staff/announcements/${item.id}/responses`}>View responses →</Link>
          </p>
        )}
        {item.can_manage && <AfterRegistration info={item.after_registration} preview />}
        {user.role === "student" && item.is_saved && deadlineFuture && (
          <p className="muted small-note">
            {state === "closing_soon"
              ? "Registration closes within 24 hours, so no email reminder will be sent."
              : user.email_reminders
                ? "You'll get one email reminder 24 hours before registration closes."
                : "Email reminders are off in your profile."}
          </p>
        )}
        {user.role === "student" && (
          <p className="report-line">
            <button type="button" className="text-btn" onClick={() => openModal("report")}>
              ⚑ Report a problem with this post
            </button>
          </p>
        )}
      </article>

      <ConfirmDialog
        open={Boolean(modal)}
        title={modal === "remove" ? "Remove this post?" : "Report this post"}
        confirmLabel={modal === "remove" ? "Remove post" : "Send report"}
        danger={modal === "remove"}
        busy={busy}
        onConfirm={submitModal}
        onClose={() => setModal(null)}
      >
        <p className="muted small-note">
          {modal === "remove"
            ? "Students will no longer see it. The author is notified with your reason."
            : "Only admins see reports. Tell us what is wrong, e.g. wrong date or misleading content."}
        </p>
        <label htmlFor="modal-reason">Reason</label>
        <textarea id="modal-reason" rows={3} value={reason} maxLength={500}
          onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(modalError)} />
        {modalError && <p className="field-error" role="alert">{modalError}</p>}
      </ConfirmDialog>
    </section>
  );
}
