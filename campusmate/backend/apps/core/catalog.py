"""
Reference data for KBU Connect.

IMPORTANT: The faculties and departments below are SAMPLE values for the demo.
They are NOT official Kasem Bundit University (KBU) information.
"""

CATEGORIES = [
    ("academic", "Academic"),
    ("trips", "Trips"),
    ("scholarships", "Scholarships"),
    ("clubs", "Clubs"),
    ("sports", "Sports"),
    ("general", "General"),
]
CATEGORY_CODES = {code for code, _ in CATEGORIES}

# (faculty code, faculty label, [(department code, department label), ...])
SAMPLE_FACULTIES = [
    (
        "sample-business",
        "Sample Faculty of Business",
        [
            ("sample-marketing", "Sample Dept. of Marketing"),
            ("sample-accounting", "Sample Dept. of Accounting"),
        ],
    ),
    (
        "sample-engineering",
        "Sample Faculty of Engineering",
        [
            ("sample-computer-eng", "Sample Dept. of Computer Engineering"),
            ("sample-civil-eng", "Sample Dept. of Civil Engineering"),
        ],
    ),
    (
        "sample-it",
        "Sample Faculty of Information Technology",
        [
            ("sample-software", "Sample Dept. of Software Development"),
            ("sample-data-science", "Sample Dept. of Data Science"),
        ],
    ),
    (
        "sample-communication",
        "Sample Faculty of Communication Arts",
        [
            ("sample-digital-media", "Sample Dept. of Digital Media"),
            ("sample-journalism", "Sample Dept. of Journalism"),
        ],
    ),
]

FACULTY_CODES = {code for code, _, _ in SAMPLE_FACULTIES}
DEPARTMENT_TO_FACULTY = {
    dept: faculty for faculty, _, depts in SAMPLE_FACULTIES for dept, _ in depts
}
FACULTY_LABELS = {code: label for code, label, _ in SAMPLE_FACULTIES}
DEPARTMENT_LABELS = {
    dept: label for _, _, depts in SAMPLE_FACULTIES for dept, label in depts
}
YEARS = [1, 2, 3, 4, 5, 6]


def catalog_payload() -> dict:
    return {
        "categories": [{"value": c, "label": label} for c, label in CATEGORIES],
        "faculties": [
            {
                "value": code,
                "label": label,
                "departments": [{"value": d, "label": dl} for d, dl in depts],
            }
            for code, label, depts in SAMPLE_FACULTIES
        ],
        "years": YEARS,
        "timezone": "Asia/Bangkok",
        "sample_data_notice": "Faculties and departments are sample values, not official KBU data.",
    }
