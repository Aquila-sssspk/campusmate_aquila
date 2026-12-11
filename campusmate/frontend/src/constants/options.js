// Values must match the choices defined in the Django backend (apps/core/catalog.py).

export const ROLES = { STUDENT: "student", STAFF: "staff", ADMIN: "admin" };

export const isPublisher = (user) => user?.role === ROLES.STAFF || user?.role === ROLES.ADMIN;
export const homePathFor = (user) => (isPublisher(user) ? "/staff" : "/feed");

export const CATEGORIES = [
  { value: "academic", label: "Academic" },
  { value: "trips", label: "Trips" },
  { value: "scholarships", label: "Scholarships" },
  { value: "clubs", label: "Clubs" },
  { value: "sports", label: "Sports" },
  { value: "general", label: "General" },
];

export const ANNOUNCEMENT_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
  { value: "cancelled", label: "Cancelled" },
];

export const YEARS = [1, 2, 3, 4, 5, 6];
export const TIMEZONE = "Asia/Bangkok";

export const RELEVANCE_LEVELS = [
  { value: "urgent", label: "Urgent", hint: "Action needed now, e.g. a deadline within days" },
  { value: "important", label: "Important", hint: "Students should read this soon" },
  { value: "necessary", label: "Necessary", hint: "Standard information students need (default)" },
  { value: "optional", label: "Optional (FYI)", hint: "Nice to know: events, clubs, general news" },
];
