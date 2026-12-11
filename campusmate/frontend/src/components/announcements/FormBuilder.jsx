const PRESETS = [
  { label: "Full name", type: "text", required: true },
  { label: "Student ID", type: "text", required: true },
  { label: "Phone number", type: "tel", required: true },
  { label: "Email", type: "email", required: false },
  { label: "Major / Department", type: "text", required: false },
  { label: "Year of study", type: "select", required: false, options: ["1", "2", "3", "4", "5", "6"] },
];

const TYPES = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Long text" },
  { value: "tel", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "number", label: "Number" },
  { value: "select", label: "Dropdown" },
];

/** Staff build the in-app registration form: presets plus custom fields. */
export default function FormBuilder({ fields, onChange, error }) {
  const update = (i, patch) => onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const remove = (i) => onChange(fields.filter((_, j) => j !== i));
  const move = (i, d) => {
    const next = [...fields];
    const [item] = next.splice(i, 1);
    next.splice(i + d, 0, item);
    onChange(next);
  };
  const has = (label) => fields.some((f) => f.label.toLowerCase() === label.toLowerCase());

  return (
    <div className="form-builder">
      <p className="picker-title">Quick add</p>
      <div className="chip-group">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="chip" disabled={has(p.label)}
            onClick={() => onChange([...fields, { ...p, options: p.options || [] }])}>
            + {p.label}
          </button>
        ))}
        <button type="button" className="chip" onClick={() => onChange([...fields, { label: "", type: "text", required: false, options: [] }])}>
          + Custom field
        </button>
      </div>

      {fields.length === 0 && <p className="muted small-note">No fields yet. Add the information you need from students.</p>}
      <ol className="builder-list">
        {fields.map((f, i) => (
          <li key={i} className="builder-row">
            <div className="builder-main">
              <label htmlFor={`fb-label-${i}`} className="sr-only">Field {i + 1} label</label>
              <input id={`fb-label-${i}`} placeholder="Question / field label" maxLength={80} value={f.label}
                onChange={(e) => update(i, { label: e.target.value })} />
              <label htmlFor={`fb-type-${i}`} className="sr-only">Field {i + 1} type</label>
              <select id={`fb-type-${i}`} value={f.type} onChange={(e) => update(i, { type: e.target.value })}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <label className="switch-row inline">
                <input type="checkbox" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} /> Required
              </label>
            </div>
            {f.type === "select" && (
              <>
                <label htmlFor={`fb-opt-${i}`} className="sr-only">Options for field {i + 1}</label>
                <input id={`fb-opt-${i}`} placeholder="Options, separated by commas" value={(f.options || []).join(", ")}
                  onChange={(e) => update(i, { options: e.target.value.split(",").map((o) => o.trimStart()) })} />
              </>
            )}
            <div className="builder-actions">
              <button type="button" className="text-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${f.label || "field"} up`}>↑</button>
              <button type="button" className="text-btn" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move ${f.label || "field"} down`}>↓</button>
              <button type="button" className="text-btn danger" onClick={() => remove(i)} aria-label={`Remove ${f.label || "field"}`}>Remove</button>
            </div>
          </li>
        ))}
      </ol>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}
