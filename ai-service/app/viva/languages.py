"""Languages a modify task can run in, and how files are laid out for the sandbox (FR-CV-4).

The sandbox runner owns the test commands; this side only decides the language, the file
layout (src/ for the student's file, test/ for the hidden tests) and what the LLM is told.
"""

import re
from dataclasses import dataclass
from pathlib import PurePosixPath


@dataclass(frozen=True)
class Language:
    name: str  # also the sandbox runner's language key
    test_name: re.Pattern[str]
    notes: str  # filled with {module}, {basename}, {cls}, {package}


PYTHON = Language("python", re.compile(r"^test_[A-Za-z0-9_]{1,60}\.py$"),
                  "Python 3.11 with pytest. The student's file is importable as the module `{module}` "
                  "(its folder is on sys.path). Name the test file test_<something>.py.")
NODE = Language("node", re.compile(r"^[A-Za-z0-9_-]{1,60}\.test\.mjs$"),
                "Node.js 22 with the built-in node:test runner and node:assert/strict. The test file is in "
                "test/ and the student's file is at ../src/{basename}; import it with that relative path. "
                "TypeScript types are stripped before running. Name the test file <something>.test.mjs.")
JAVA = Language("java", re.compile(r"^[A-Z][A-Za-z0-9_]{0,60}Test\.java$"),
                "Java 21 with JUnit 5 (org.junit.jupiter.api). The student's class {cls} is in {package}; "
                "put the test class in the same package. Only the JDK and JUnit are available. "
                "Name the test file <ClassName>Test.java.")

BY_EXTENSION = {".py": PYTHON, ".js": NODE, ".mjs": NODE, ".cjs": NODE, ".ts": NODE, ".java": JAVA}
PACKAGE = re.compile(r"^\s*package\s+([\w.]+)\s*;", re.MULTILINE)


def language_for(file_path: str) -> Language | None:
    return BY_EXTENSION.get(PurePosixPath(file_path).suffix.lower())


def runner_notes(language: Language, file_path: str, content: str) -> str:
    path = PurePosixPath(file_path)
    package = PACKAGE.search(content)
    return language.notes.format(
        module=path.stem, basename=path.name, cls=path.stem,
        package=f"package `{package.group(1)}`" if package else "the default package (no package line)")


def sandbox_files(file_path: str, student_content: str, test_name: str, test_content: str) -> dict[str, str]:
    return {f"src/{PurePosixPath(file_path).name}": student_content, f"test/{test_name}": test_content}
