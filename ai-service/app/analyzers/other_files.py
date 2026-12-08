"""File-level rules for Docker, CI, shell, HTML/CSS and languages without a dedicated analyzer."""

import re

from app.analyzers.base import Findings, Match, SourceFile, line_of

# Extension -> (skill, rule ID). A whole source file in that language is level 2.
LANGUAGE_FILES = {
    "c": ("c", "C-SOURCE"),
    "cpp": ("cpp", "CPP-SOURCE"),
    "cc": ("cpp", "CPP-SOURCE"),
    "hpp": ("cpp", "CPP-SOURCE"),
    "kt": ("kotlin", "KOTLIN-SOURCE"),
    "go": ("go", "GO-SOURCE"),
    "html": ("html-css", "HTML-PAGE"),
    "css": ("html-css", "CSS-STYLES"),
    "scss": ("html-css", "CSS-STYLES"),
    "sh": ("linux-shell", "SHELL-SCRIPT"),
}
CI_FILE = re.compile(r"(^|/)\.github/workflows/[^/]+\.ya?ml$|(^|/)\.gitlab-ci\.yml$|(^|/)Jenkinsfile$")
COMPOSE_FILE = re.compile(r"^(docker-)?compose(\.[\w-]+)?\.ya?ml$")


def handles(source: SourceFile) -> bool:
    return (source.name.startswith("Dockerfile") or bool(COMPOSE_FILE.match(source.name))
            or bool(CI_FILE.search(source.path)) or source.extension in LANGUAGE_FILES)


def analyze(source: SourceFile) -> list[Match]:
    found = Findings(source.path)
    last_line = max(1, source.text.count("\n") + (0 if source.text.endswith("\n") else 1))
    text = source.text

    if source.name.startswith("Dockerfile"):
        found.add("docker", "DOCKERFILE", 2, 1, last_line)
        stages = [m.start() for m in re.finditer(r"^FROM\s", text, re.M | re.I)]
        if len(stages) >= 2:
            found.add("docker", "DOCKER-MULTI-STAGE", 3, line_of(text, stages[1]))
    elif COMPOSE_FILE.match(source.name):
        found.add("docker", "DOCKER-COMPOSE", 2, 1, last_line)
        _first(found, text, r"^\s+(healthcheck|networks):", "docker", "DOCKER-COMPOSE-HEALTH-OR-NETWORKS", 3)
    elif CI_FILE.search(source.path):
        found.add("ci-cd", "CI-PIPELINE", 2, 1, last_line)
        _first(found, text, r"^\s+(needs|matrix):", "ci-cd", "CI-MULTI-JOB", 3)
    else:
        skill, rule_id = LANGUAGE_FILES[source.extension]
        found.add(skill, rule_id, 2, 1, last_line)
        if source.extension in ("css", "scss"):
            _first(found, text, r"@media|grid-template|display\s*:\s*grid", "html-css", "CSS-RESPONSIVE-LAYOUT", 3)
        if source.extension == "sh":
            _first(found, text, r"set -e|^\s*\w+\s*\(\)\s*\{", "linux-shell", "SHELL-FUNCTIONS-OR-STRICT", 3)
    return found.matches()


def _first(found: Findings, text: str, pattern: str, skill: str, rule_id: str, level: int) -> None:
    match = re.search(pattern, text, re.M | re.I)
    if match:
        found.add(skill, rule_id, level, line_of(text, match.start()))
