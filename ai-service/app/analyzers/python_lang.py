"""Python, its web frameworks, data libraries and pytest (FR-CC-2)."""

from app.analyzers.base import Findings, Match, SourceFile
from app.analyzers.syntax import field, lines, parse, text, walk

COMPREHENSIONS = {"list_comprehension", "dictionary_comprehension", "set_comprehension", "generator_expression"}

# Last part of a called name -> rules, applied only when the library is imported.
LIBRARY_CALLS: dict[str, dict[str, list[tuple[str, str, int]]]] = {
    "pandas": {
        "read_csv": [("pandas", "PANDAS-LOAD", 2)],
        "DataFrame": [("pandas", "PANDAS-LOAD", 2)],
        "groupby": [("pandas", "PANDAS-TRANSFORM", 3)],
        "merge": [("pandas", "PANDAS-TRANSFORM", 3)],
        "pivot_table": [("pandas", "PANDAS-TRANSFORM", 3)],
    },
    "numpy": {
        "array": [("numpy", "NUMPY-ARRAY", 2)],
        "zeros": [("numpy", "NUMPY-ARRAY", 2)],
        "arange": [("numpy", "NUMPY-ARRAY", 2)],
        "einsum": [("numpy", "NUMPY-LINEAR-ALGEBRA", 3)],
        "dot": [("numpy", "NUMPY-LINEAR-ALGEBRA", 3)],
        "inv": [("numpy", "NUMPY-LINEAR-ALGEBRA", 3)],
    },
    "sklearn": {
        "fit": [("scikit-learn", "SKLEARN-FIT", 2), ("machine-learning", "ML-TRAIN-MODEL", 2)],
        "Pipeline": [("scikit-learn", "SKLEARN-PIPELINE", 3), ("machine-learning", "ML-EVALUATION", 3)],
        "GridSearchCV": [("scikit-learn", "SKLEARN-PIPELINE", 3), ("machine-learning", "ML-EVALUATION", 3)],
        "cross_val_score": [("scikit-learn", "SKLEARN-PIPELINE", 3), ("machine-learning", "ML-EVALUATION", 3)],
    },
    "torch": {"backward": [("machine-learning", "ML-TRAIN-MODEL", 2)]},
    "tensorflow": {"fit": [("machine-learning", "ML-TRAIN-MODEL", 2)]},
    "fastapi": {"Depends": [("fastapi", "FASTAPI-DEPENDENCY", 3)]},
    "flask": {"Blueprint": [("flask", "FLASK-BLUEPRINT", 3)]},
    "django": {
        "filter": [("django", "DJANGO-ORM-QUERY", 3)],
        "annotate": [("django", "DJANGO-ORM-QUERY", 3)],
        "select_related": [("django", "DJANGO-ORM-QUERY", 3)],
    },
    "asyncio": {"gather": [("concurrency", "PY-CONCURRENT-TASKS", 3)]},
    "concurrent": {
        "ThreadPoolExecutor": [("concurrency", "PY-CONCURRENT-TASKS", 3)],
        "ProcessPoolExecutor": [("concurrency", "PY-CONCURRENT-TASKS", 3)],
    },
}

CONCURRENCY_MODULES = {"threading", "multiprocessing", "asyncio", "concurrent"}
HTTP_METHODS = {"get", "post", "put", "delete", "patch"}


def analyze(source: SourceFile) -> list[Match]:
    root = parse("python", source.text)
    found = Findings(source.path)
    imported = _imported_modules(root)
    is_test_file = source.name.startswith("test_") or source.name.endswith("_test.py")

    for node in walk(root):
        kind = node.type
        if kind == "function_definition":
            _function_rules(node, found, is_test_file)
        elif kind == "class_definition":
            _class_rules(node, found, imported)
        elif kind == "yield":
            found.add("python", "PY-GENERATOR", 3, *lines(node))
        elif kind in COMPREHENSIONS:
            found.add("python", "PY-COMPREHENSION", 3, *lines(node))
        elif kind == "decorator":
            _decorator_rules(node, found, imported, is_test_file)
        elif kind == "call":
            _call_rules(node, found, imported)
        elif kind in ("import_statement", "import_from_statement"):
            if _root_modules(node) & CONCURRENCY_MODULES:
                found.add("concurrency", "PY-CONCURRENCY-IMPORT", 2, *lines(node))
    return found.matches()


def _imported_modules(root) -> set[str]:
    modules: set[str] = set()
    for node in walk(root):
        if node.type in ("import_statement", "import_from_statement"):
            modules |= _root_modules(node)
    return modules


def _root_modules(node) -> set[str]:
    if node.type == "import_from_statement":
        return {text(field(node, "module_name")).split(".")[0]}
    return {text(c).split(" ")[0].split(".")[0] for c in node.children
            if c.type in ("dotted_name", "aliased_import")}


def _function_rules(node, found: Findings, is_test_file: bool) -> None:
    name = text(field(node, "name"))
    found.add("python", "PY-FUNCTION", 2, *lines(node))
    if is_test_file and name.startswith("test_"):
        found.add("pytest", "PYTEST-TEST", 2, *lines(node))
        found.add("unit-testing", "UNIT-TEST", 2, *lines(node))
    body = field(node, "body")
    for inner in walk(body) if body is not None else []:
        if inner.type == "call" and text(field(inner, "function")) == name:
            found.add("recursion", "RECURSIVE-FUNCTION", 2, *lines(node))
            break


def _class_rules(node, found: Findings, imported: set[str]) -> None:
    found.add("oop", "OOP-CLASS", 2, *lines(node))
    bases = text(field(node, "superclasses")).strip("()").replace(" ", "")
    if bases and bases != "object":
        found.add("oop", "OOP-INHERITANCE", 3, *lines(node))
    if "django" in imported and "models.Model" in bases.split(","):
        found.add("django", "DJANGO-MODEL", 2, *lines(node))
    if "fastapi" in imported and "BaseModel" in bases.split(","):
        found.add("rest-api", "REST-VALIDATED-INPUT", 3, *lines(node))


def _decorator_rules(node, found: Findings, imported: set[str], is_test_file: bool) -> None:
    decorator = text(node).lstrip("@")
    called = decorator.split("(", 1)[0]
    last = called.rsplit(".", 1)[-1]
    if is_test_file and called in ("pytest.fixture", "pytest.mark.parametrize"):
        found.add("pytest", "PYTEST-FIXTURE-OR-PARAM", 3, *lines(node))
        found.add("unit-testing", "UNIT-TEST-TABLE", 3, *lines(node))
    if "flask" in imported and last == "route":
        found.add("flask", "FLASK-ROUTE", 2, *lines(node))
        found.add("rest-api", "REST-ENDPOINT", 2, *lines(node))
    if "fastapi" in imported and last in HTTP_METHODS and "." in called:
        found.add("fastapi", "FASTAPI-ROUTE", 2, *lines(node))
        found.add("rest-api", "REST-ENDPOINT", 2, *lines(node))


def _call_rules(node, found: Findings, imported: set[str]) -> None:
    last = text(field(node, "function")).rsplit(".", 1)[-1]
    for module, calls in LIBRARY_CALLS.items():
        if module in imported:
            for skill, rule_id, level in calls.get(last, []):
                found.add(skill, rule_id, level, *lines(node))
