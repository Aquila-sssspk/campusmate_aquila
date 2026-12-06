// Values must match the TextChoices defined in the Django models.

export const ROLES = { STUDENT: "student", STAFF: "staff" };

export const CATEGORIES = [
  { value: "academic", label: "Academic" },
  { value: "registration", label: "Registration" },
  { value: "examination", label: "Examination" },
  { value: "events", label: "Events" },
  { value: "general", label: "General" },
];

export const AUDIENCES = [
  { value: "all", label: "All Students" },
  { value: "undergraduate", label: "Undergraduate Students" },
  { value: "postgraduate", label: "Postgraduate Students" },
  { value: "staff", label: "Staff Only" },
];

export const ANNOUNCEMENT_STATUSES = [
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
];

export const INQUIRY_STATUSES = [
  { value: "open", label: "Open" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" },
];
