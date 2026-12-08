"""Certificates and project reports (FR-EV-3). A mention in a document is only ever level 1."""

import re

from app.analyzers.base import EvidenceType, Match


def find_mention(kind: EvidenceType, filename: str, document_text: str, skill: str,
                 names: list[str]) -> Match | None:
    """First line of the document that names the skill (its name or an alias), as whole words."""
    terms = sorted({n.strip() for n in names if n and n.strip()}, key=len, reverse=True)
    if not terms:
        return None
    pattern = re.compile(r"(?<![\w+#])(" + "|".join(re.escape(t) for t in terms) + r")(?![\w+#])", re.I)
    for number, line in enumerate(document_text.splitlines(), start=1):
        if pattern.search(line):
            rule_id = "DOC-CERTIFICATE-MENTION" if kind is EvidenceType.CERTIFICATE else "DOC-REPORT-MENTION"
            return Match(skill, rule_id, 1, filename, number, number, kind)
    return None
