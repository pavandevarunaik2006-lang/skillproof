"""Java and Spring Boot rules (FR-CC-2), read from the tree-sitter syntax tree.

Rule IDs are stable: they are stored with each evidence item and cited in explanations.
"""

from app.analyzers.base import Findings, Match, SourceFile
from app.analyzers.syntax import field, lines, parse, text, walk

# annotation name -> (skill, rule ID, level)
ANNOTATION_RULES: dict[str, list[tuple[str, str, int]]] = {
    "RestController": [("spring-boot", "SPRING-CONTROLLER", 2)],
    "Controller": [("spring-boot", "SPRING-CONTROLLER", 2)],
    "Service": [("spring-boot", "SPRING-BEAN", 2)],
    "Component": [("spring-boot", "SPRING-BEAN", 2)],
    "Repository": [("spring-boot", "SPRING-BEAN", 2)],
    "Configuration": [("spring-boot", "SPRING-BEAN", 2)],
    "SpringBootApplication": [("spring-boot", "SPRING-BEAN", 2)],
    "Transactional": [("spring-boot", "SPRING-TRANSACTIONAL", 3), ("transactions", "TX-ANNOTATION", 3)],
    "ControllerAdvice": [("spring-boot", "SPRING-ERROR-HANDLING", 3)],
    "RestControllerAdvice": [("spring-boot", "SPRING-ERROR-HANDLING", 3)],
    "ExceptionHandler": [("spring-boot", "SPRING-ERROR-HANDLING", 3)],
    "Entity": [("jpa-hibernate", "JPA-ENTITY", 2)],
    "OneToMany": [("jpa-hibernate", "JPA-RELATIONSHIP", 3)],
    "ManyToOne": [("jpa-hibernate", "JPA-RELATIONSHIP", 3)],
    "ManyToMany": [("jpa-hibernate", "JPA-RELATIONSHIP", 3)],
    "OneToOne": [("jpa-hibernate", "JPA-RELATIONSHIP", 3)],
    "Query": [("jpa-hibernate", "JPA-CUSTOM-QUERY", 3)],
    "EnableWebSecurity": [("spring-security", "SECURITY-CONFIG", 2)],
    "EnableMethodSecurity": [("spring-security", "SECURITY-CONFIG", 2)],
    "PreAuthorize": [("spring-security", "SECURITY-METHOD-RULE", 3)],
    "Test": [("junit", "JUNIT-TEST", 2), ("unit-testing", "UNIT-TEST", 2)],
    "ParameterizedTest": [("junit", "JUNIT-PARAMETERIZED", 3), ("unit-testing", "UNIT-TEST-TABLE", 3)],
}

MAPPING_ANNOTATIONS = {"GetMapping", "PostMapping", "PutMapping", "DeleteMapping", "PatchMapping", "RequestMapping"}


def analyze(source: SourceFile) -> list[Match]:
    root = parse("java", source.text)
    found = Findings(source.path)
    annotation_names: set[str] = set()

    for node in walk(root):
        kind = node.type
        if kind == "class_declaration":
            _class_rules(node, found)
        elif kind == "interface_declaration":
            found.add("oop", "OOP-INTERFACE", 3, *lines(node))
        elif kind == "type_parameters":
            found.add("java", "JAVA-GENERICS", 3, *lines(node))
        elif kind == "lambda_expression":
            found.add("java", "JAVA-LAMBDA", 3, *lines(node))
        elif kind in ("marker_annotation", "annotation"):
            name = text(field(node, "name")).rsplit(".", 1)[-1]
            annotation_names.add(name)
            for skill, rule_id, level in ANNOTATION_RULES.get(name, []):
                found.add(skill, rule_id, level, *lines(node))
            if name in MAPPING_ANNOTATIONS:
                found.add("rest-api", "REST-ENDPOINT", 2, *lines(node))
        elif kind == "method_declaration":
            _method_rules(node, found)
        elif kind == "import_declaration" and "java.util.concurrent" in text(node):
            found.add("concurrency", "JAVA-CONCURRENT-API", 3, *lines(node))
        elif kind == "synchronized_statement":
            found.add("concurrency", "JAVA-SYNCHRONIZED", 2, *lines(node))
        elif kind == "object_creation_expression" and text(field(node, "type")) == "Thread":
            found.add("concurrency", "JAVA-THREAD", 2, *lines(node))

    # Request validation only counts inside a file that defines endpoints.
    if annotation_names & MAPPING_ANNOTATIONS and "Valid" in annotation_names:
        for node in walk(root):
            if node.type in ("marker_annotation", "annotation") and text(field(node, "name")) == "Valid":
                found.add("rest-api", "REST-VALIDATED-INPUT", 3, *lines(node))
                break
    return found.matches()


def _class_rules(node, found: Findings) -> None:
    found.add("java", "JAVA-CLASS", 2, *lines(node))
    if field(node, "superclass") is not None or field(node, "interfaces") is not None:
        found.add("oop", "OOP-INHERITANCE", 2, *lines(node))
    modifiers = next((c for c in node.children if c.type == "modifiers"), None)
    if modifiers is not None and "abstract" in text(modifiers).split():
        found.add("oop", "OOP-ABSTRACT-CLASS", 3, *lines(node))


def _method_rules(node, found: Findings) -> None:
    if text(field(node, "type")) == "SecurityFilterChain":
        found.add("spring-security", "SECURITY-FILTER-CHAIN", 3, *lines(node))
    name = text(field(node, "name"))
    body = field(node, "body")
    if body is None:
        return
    for inner in walk(body):
        if inner.type == "method_invocation" and text(field(inner, "name")) == name:
            target = field(inner, "object")
            if target is None or text(target) == "this":
                found.add("recursion", "RECURSIVE-METHOD", 2, *lines(node))
                return
