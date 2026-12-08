"""SQL file rules (FR-CC-2). Plain regular expressions: SQL dialects vary too much for one grammar.

Comments are blanked out first (keeping line numbers), so commented-out SQL never counts.
"""

import re

from app.analyzers.base import Findings, Match, SourceFile, line_of

# (pattern, [(skill, rule ID, level)])
RULES: list[tuple[re.Pattern, list[tuple[str, str, int]]]] = [
    (re.compile(r"\bCREATE\s+TABLE\b", re.I), [("sql", "SQL-CREATE-TABLE", 2), ("db-design", "DB-SCHEMA", 2)]),
    (re.compile(r"\bSELECT\b[\s\S]+?\bFROM\b", re.I), [("sql", "SQL-SELECT", 2)]),
    (re.compile(r"\bJOIN\b", re.I), [("sql", "SQL-JOIN", 3)]),
    (re.compile(r"\bGROUP\s+BY\b[\s\S]+?\bHAVING\b", re.I), [("sql", "SQL-GROUP-HAVING", 3)]),
    (re.compile(r"\bOVER\s*\(", re.I), [("sql", "SQL-WINDOW-FUNCTION", 3)]),
    (re.compile(r"\b(FOREIGN\s+KEY|REFERENCES)\b", re.I), [("db-design", "DB-FOREIGN-KEY", 3)]),
    (re.compile(r"\bCREATE\s+(UNIQUE\s+)?INDEX\b", re.I), [("db-design", "DB-INDEX", 3)]),
    (re.compile(r"\bCREATE\s+(TRIGGER|PROCEDURE|FUNCTION)\b", re.I), [("sql", "SQL-PROCEDURAL", 3)]),
    (re.compile(r"\bAUTO_INCREMENT\b|\bENGINE\s*=", re.I), [("mysql", "MYSQL-DIALECT", 2)]),
    (re.compile(r"\b(BIG)?SERIAL\b|\bRETURNING\b|\bJSONB\b", re.I), [("postgresql", "POSTGRES-DIALECT", 2)]),
]

TRANSACTION_START = re.compile(r"\b(START\s+TRANSACTION|BEGIN\s*;|BEGIN\s+TRANSACTION)\b", re.I)
TRANSACTION_END = re.compile(r"\b(COMMIT|ROLLBACK)\b", re.I)


def _blank_comments(sql: str) -> str:
    def blank(match: re.Match) -> str:
        return re.sub(r"[^\n]", " ", match.group(0))

    return re.sub(r"--[^\n]*|/\*[\s\S]*?\*/", blank, sql)


def analyze(source: SourceFile) -> list[Match]:
    sql = _blank_comments(source.text)
    found = Findings(source.path)
    for pattern, rules in RULES:
        match = pattern.search(sql)
        if match:
            start, end = line_of(sql, match.start()), line_of(sql, match.end())
            for skill, rule_id, level in rules:
                found.add(skill, rule_id, level, start, end)

    start = TRANSACTION_START.search(sql)
    end = TRANSACTION_END.search(sql, start.end()) if start else None
    if start and end:
        found.add("transactions", "SQL-TRANSACTION-BLOCK", 3, line_of(sql, start.start()), line_of(sql, end.end()))
    return found.matches()
