"""Build and dependency files (FR-CC-2). A dependency is a mention, so these are level 1 (MANIFEST)."""

import json
import re

from app.analyzers.base import EvidenceType, Findings, Match, SourceFile, line_of

# Substring in a Maven/Gradle file -> (skill, rule ID)
JVM_DEPENDENCIES = [
    ("spring-boot", "spring-boot", "MANIFEST-SPRING-BOOT"),
    ("spring-boot-starter-security", "spring-security", "MANIFEST-SPRING-SECURITY"),
    ("spring-boot-starter-data-jpa", "jpa-hibernate", "MANIFEST-JPA"),
    ("hibernate", "jpa-hibernate", "MANIFEST-JPA"),
    ("junit", "junit", "MANIFEST-JUNIT"),
    ("mysql-connector", "mysql", "MANIFEST-MYSQL-DRIVER"),
    ("com.mysql", "mysql", "MANIFEST-MYSQL-DRIVER"),
    ("org.postgresql", "postgresql", "MANIFEST-POSTGRES-DRIVER"),
    ("kotlin", "kotlin", "MANIFEST-KOTLIN"),
    ("com.android", "android", "MANIFEST-ANDROID"),
]

# npm package name -> [(skill, rule ID)]
NPM_PACKAGES = {
    "react": [("react", "MANIFEST-REACT")],
    "redux": [("redux", "MANIFEST-REDUX")],
    "@reduxjs/toolkit": [("redux", "MANIFEST-REDUX")],
    "next": [("nextjs", "MANIFEST-NEXTJS")],
    "@angular/core": [("angular", "MANIFEST-ANGULAR")],
    "express": [("express", "MANIFEST-EXPRESS"), ("nodejs", "MANIFEST-NODE-SERVER")],
    "tailwindcss": [("tailwind", "MANIFEST-TAILWIND")],
    "jest": [("jest", "MANIFEST-JEST")],
    "typescript": [("typescript", "MANIFEST-TYPESCRIPT")],
    "graphql": [("graphql", "MANIFEST-GRAPHQL")],
    "@apollo/client": [("graphql", "MANIFEST-GRAPHQL")],
    "mongoose": [("mongodb", "MANIFEST-MONGODB")],
    "mongodb": [("mongodb", "MANIFEST-MONGODB")],
    "mysql2": [("mysql", "MANIFEST-MYSQL-DRIVER")],
    "pg": [("postgresql", "MANIFEST-POSTGRES-DRIVER")],
}

# PyPI distribution name -> [(skill, rule ID)]
PYPI_PACKAGES = {
    "django": [("django", "MANIFEST-DJANGO")],
    "flask": [("flask", "MANIFEST-FLASK")],
    "fastapi": [("fastapi", "MANIFEST-FASTAPI")],
    "pandas": [("pandas", "MANIFEST-PANDAS")],
    "numpy": [("numpy", "MANIFEST-NUMPY")],
    "scikit-learn": [("scikit-learn", "MANIFEST-SCIKIT-LEARN"), ("machine-learning", "MANIFEST-ML-LIBRARY")],
    "tensorflow": [("machine-learning", "MANIFEST-ML-LIBRARY")],
    "torch": [("machine-learning", "MANIFEST-ML-LIBRARY")],
    "pytest": [("pytest", "MANIFEST-PYTEST")],
    "pymongo": [("mongodb", "MANIFEST-MONGODB")],
    "psycopg": [("postgresql", "MANIFEST-POSTGRES-DRIVER")],
    "psycopg2": [("postgresql", "MANIFEST-POSTGRES-DRIVER")],
    "psycopg2-binary": [("postgresql", "MANIFEST-POSTGRES-DRIVER")],
    "pymysql": [("mysql", "MANIFEST-MYSQL-DRIVER")],
    "mysqlclient": [("mysql", "MANIFEST-MYSQL-DRIVER")],
}

MANIFEST_NAMES = {"pom.xml", "build.gradle", "build.gradle.kts", "package.json", "pyproject.toml", "Pipfile",
                  "AndroidManifest.xml"}
REQUIREMENTS_FILE = re.compile(r"^requirements[\w.-]*\.txt$")


def is_manifest(source: SourceFile) -> bool:
    return source.name in MANIFEST_NAMES or bool(REQUIREMENTS_FILE.match(source.name))


def analyze(source: SourceFile) -> list[Match]:
    found = Findings(source.path, EvidenceType.MANIFEST)
    if source.name in ("pom.xml", "build.gradle", "build.gradle.kts"):
        _jvm(source.text, found)
    elif source.name == "package.json":
        _npm(source.text, found)
    elif source.name == "AndroidManifest.xml":
        found.add("android", "MANIFEST-ANDROID", 1, 1)
    else:
        _python(source.text, found)
    return found.matches()


def _first_line(text: str, needle: str) -> int:
    index = text.find(needle)
    return line_of(text, index) if index >= 0 else 1


def _jvm(text: str, found: Findings) -> None:
    found.add("java", "MANIFEST-JVM-BUILD", 1, 1)
    for needle, skill, rule_id in JVM_DEPENDENCIES:
        if needle in text:
            found.add(skill, rule_id, 1, _first_line(text, needle))


def _npm(text: str, found: Findings) -> None:
    found.add("javascript", "MANIFEST-PACKAGE-JSON", 1, 1)
    try:
        manifest = json.loads(text)
    except json.JSONDecodeError:
        return
    if not isinstance(manifest, dict):
        return
    for section in ("dependencies", "devDependencies"):
        for package in (manifest.get(section) or {}):
            for skill, rule_id in NPM_PACKAGES.get(package, []):
                found.add(skill, rule_id, 1, _first_line(text, f'"{package}"'))


def _python(text: str, found: Findings) -> None:
    found.add("python", "MANIFEST-PYTHON-PROJECT", 1, 1)
    for number, raw in enumerate(text.splitlines(), start=1):
        line = raw.split("#", 1)[0].strip().strip("\"',").lower()
        package = re.split(r"[\s<>=!~;\[]", line, maxsplit=1)[0] if line else ""
        for skill, rule_id in PYPI_PACKAGES.get(package, []):
            found.add(skill, rule_id, 1, number)
