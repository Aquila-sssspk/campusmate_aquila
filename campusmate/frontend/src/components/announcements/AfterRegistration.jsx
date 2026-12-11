import PosterImage from "./PosterImage";

/** Shown only after registering (the API returns it only to registered students and managers). */
export default function AfterRegistration({ info, preview = false }) {
  if (!info) return null;
  return (
    <div className="after-reg" aria-label="Information for registered students">
      <p className="after-reg-title">{preview ? "Shown to students after they register:" : "Next step"}</p>
      {info.message && <p className="after-reg-message">{info.message}</p>}
      {info.link && (
        <a href={info.link} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
          Open link ↗
        </a>
      )}
      {info.image_url && <PosterImage path={info.image_url} alt="QR code or image from the organiser" className="qr-image" />}
    </div>
  );
}
