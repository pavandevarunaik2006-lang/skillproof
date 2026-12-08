"""Claim normalisation (FR-CC-1): free text such as "springboot" -> a skill from the skill list.

Exact matches on a skill's code, name or an alias win outright. Otherwise skills are ranked
by cosine similarity of character n-gram TF-IDF vectors, which copes with spelling and
spacing differences ("React.js", "reactjs", "spring boot"). The student always sees the
mapping and picks the skill, so a wrong guess is never silent (D25).
"""

import re
from dataclasses import dataclass

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

CONFIDENT_SCORE = 0.5
CONFIDENT_MARGIN = 0.1


@dataclass(frozen=True)
class SkillEntry:
    code: str
    name: str
    aliases: tuple[str, ...] = ()

    def names(self) -> list[str]:
        return [self.code, self.name, *self.aliases]


@dataclass(frozen=True)
class Candidate:
    code: str
    name: str
    score: float


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w+#]", " ", text.lower())).strip()


def normalize(text: str, skills: list[SkillEntry], limit: int = 3) -> tuple[list[Candidate], bool]:
    """Top candidates, best first, and whether the best one is clear enough to preselect."""
    query = _clean(text)
    if not query or not skills:
        return [], False

    exact = [s for s in skills if query in {_clean(n) for n in s.names()}]
    if exact:
        return [Candidate(s.code, s.name, 1.0) for s in exact[:limit]], len(exact) == 1

    documents = [" | ".join(_clean(n) for n in s.names()) for s in skills]
    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))
    matrix = vectorizer.fit_transform([*documents, query])
    scores = cosine_similarity(matrix[-1], matrix[:-1])[0]

    ranked = sorted(zip(skills, scores, strict=True), key=lambda pair: (-pair[1], pair[0].code))
    candidates = [Candidate(s.code, s.name, round(float(score), 3)) for s, score in ranked[:limit] if score > 0]
    confident = bool(candidates) and candidates[0].score >= CONFIDENT_SCORE and (
        len(candidates) == 1 or candidates[0].score - candidates[1].score >= CONFIDENT_MARGIN)
    return candidates, confident
