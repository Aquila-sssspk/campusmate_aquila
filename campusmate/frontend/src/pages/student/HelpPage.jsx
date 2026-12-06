import { Link } from "react-router-dom";

import PageHeading from "../../components/ui/PageHeading";

const TOPICS = [
  {
    icon: "▤",
    color: "blue",
    title: "Finding announcements",
    text: "Use the search bar and category filters to find official university information.",
  },
  {
    icon: "✉",
    color: "gold",
    title: "Submitting inquiries",
    text: "Open an announcement and select Ask a Question to contact university staff.",
  },
  {
    icon: "✓",
    color: "green",
    title: "Tracking responses",
    text: "Visit My Inquiries to check whether your question is open, pending, or resolved.",
  },
];

export default function HelpPage() {
  return (
    <section>
      <PageHeading
        eyebrow="WE ARE HERE TO HELP"
        title="Help Center"
        description="Find answers to common questions about CampusMate."
      />

      <div className="help-grid">
        {TOPICS.map((topic) => (
          <div key={topic.title} className="panel">
            <span className={`quick-icon ${topic.color}`}>{topic.icon}</span>
            <h3>{topic.title}</h3>
            <p>{topic.text}</p>
          </div>
        ))}
      </div>

      <div className="panel help-contact">
        <h2>Still need help?</h2>
        <p>Submit a question to the university administration.</p>
        <Link to="/inquiries/new" className="btn btn-primary">
          Ask a question →
        </Link>
      </div>
    </section>
  );
}
