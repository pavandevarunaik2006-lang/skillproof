"""JavaScript, TypeScript, React, Redux, Express, Node.js and Jest rules (FR-CC-2)."""

import re

from app.analyzers.base import Findings, Match, SourceFile
from app.analyzers.syntax import field, lines, parse, text, walk

GRAMMAR_BY_EXTENSION = {"js": "javascript", "jsx": "javascript", "mjs": "javascript", "cjs": "javascript",
                        "ts": "typescript", "tsx": "tsx"}
BUILT_IN_HOOKS = {"useState", "useEffect", "useMemo", "useCallback", "useReducer", "useContext", "useRef",
                  "useLayoutEffect"}
CUSTOM_HOOK_NAME = re.compile(r"^use[A-Z]\w*$")
FUNCTION_NODES = {"function_declaration", "function_expression", "arrow_function", "method_definition"}
JSX_NODES = {"jsx_element", "jsx_self_closing_element"}
NODE_BUILT_INS = {"fs", "path", "http", "https", "os", "child_process", "crypto", "url"}
NODE_ADVANCED = {"stream", "events", "worker_threads", "cluster"}
HTTP_METHODS = {"get", "post", "put", "delete", "patch"}

CALL_RULES: dict[str, list[tuple[str, str, int]]] = {
    "createSlice": [("redux", "REDUX-SLICE", 2)],
    "configureStore": [("redux", "REDUX-SLICE", 2)],
    "useSelector": [("redux", "REDUX-SLICE", 2)],
    "createAsyncThunk": [("redux", "REDUX-ASYNC-OR-SELECTOR", 3)],
    "createSelector": [("redux", "REDUX-ASYNC-OR-SELECTOR", 3)],
    "express": [("express", "EXPRESS-APP", 2), ("nodejs", "NODE-SERVER", 2)],
    "useReducer": [("react-hooks", "REACT-REDUCER", 3)],
}


def analyze(source: SourceFile) -> list[Match]:
    grammar = GRAMMAR_BY_EXTENSION[source.extension]
    language_skill = "typescript" if grammar in ("typescript", "tsx") else "javascript"
    is_test_file = bool(re.search(r"\.(test|spec)\.[jt]sx?$", source.name))
    uses_vitest = "vitest" in source.text
    root = parse(grammar, source.text)
    found = Findings(source.path)

    for node in walk(root):
        kind = node.type
        if kind in FUNCTION_NODES:
            found.add(language_skill, "JS-FUNCTION" if language_skill == "javascript" else "TS-FUNCTION",
                      2, *lines(node))
        elif kind == "await_expression":
            found.add("javascript", "JS-ASYNC-AWAIT", 3, *lines(node))
        elif kind in ("interface_declaration", "type_alias_declaration"):
            found.add("typescript", "TS-TYPE-DECLARATION", 2, *lines(node))
        elif kind == "type_parameters":
            found.add("typescript", "TS-GENERICS", 3, *lines(node))
        elif kind in JSX_NODES:
            found.add("react", "REACT-COMPONENT", 2, *lines(node))
        elif kind == "call_expression":
            _call_rules(node, found, is_test_file, uses_vitest)
        elif kind == "import_statement":
            _module_rules(text(field(node, "source")).strip("\"'"), node, found)
        elif kind == "decorator" and text(node).startswith("@Component") and "@angular/core" in source.text:
            found.add("angular", "ANGULAR-COMPONENT", 2, *lines(node))

    for name, function_node in _named_functions(root):
        _function_rules(name, function_node, found)
    return found.matches()


def _named_functions(root):
    """(name, function node) for `function f() {}` and `const f = () => {}`."""
    for node in walk(root):
        if node.type == "function_declaration":
            yield text(field(node, "name")), node
        elif node.type == "variable_declarator":
            value = field(node, "value")
            if value is not None and value.type in FUNCTION_NODES:
                yield text(field(node, "name")), value


def _function_rules(name: str, node, found: Findings) -> None:
    called = [text(field(c, "function")) for c in walk(node) if c.type == "call_expression"]
    if CUSTOM_HOOK_NAME.match(name) and any(c in BUILT_IN_HOOKS or CUSTOM_HOOK_NAME.match(c) for c in called):
        found.add("react-hooks", "REACT-CUSTOM-HOOK", 3, *lines(node))
        found.add("react", "REACT-CUSTOM-HOOK", 3, *lines(node))
    if name and name in called:
        found.add("recursion", "RECURSIVE-FUNCTION", 2, *lines(node))


def _call_rules(node, found: Findings, is_test_file: bool, uses_vitest: bool) -> None:
    callee = field(node, "function")
    name = text(callee)
    last = name.rsplit(".", 1)[-1]

    if name in BUILT_IN_HOOKS:
        found.add("react-hooks", "REACT-HOOK-USE", 2, *lines(node))
    for skill, rule_id, level in CALL_RULES.get(name, []):
        found.add(skill, rule_id, level, *lines(node))
    if name == "require":
        module = text(field(node, "arguments")).strip("()\"'`")
        _module_rules(module, node, found)

    if callee is not None and callee.type == "member_expression":
        _route_and_middleware_rules(node, text(field(callee, "object")), last, found)

    if is_test_file:
        _test_rules(name, node, found, uses_vitest)


def _route_and_middleware_rules(node, receiver: str, method: str, found: Findings) -> None:
    if receiver not in ("app", "router", "server"):
        return
    arguments = [c for c in (field(node, "arguments").named_children if field(node, "arguments") else [])]
    if method in HTTP_METHODS and arguments and arguments[0].type in ("string", "template_string"):
        found.add("express", "EXPRESS-ROUTE", 2, *lines(node))
        found.add("rest-api", "REST-ENDPOINT", 2, *lines(node))
    if method == "use" and any(_parameter_count(a) >= 3 for a in arguments):
        found.add("express", "EXPRESS-MIDDLEWARE", 3, *lines(node))


def _parameter_count(node) -> int:
    if node.type not in FUNCTION_NODES:
        return 0
    params = field(node, "parameters")
    return len(params.named_children) if params is not None else 0


def _test_rules(name: str, node, found: Findings, uses_vitest: bool) -> None:
    if name in ("describe", "it", "test"):
        found.add("unit-testing", "UNIT-TEST", 2, *lines(node))
        if not uses_vitest:
            found.add("jest", "JEST-TEST", 2, *lines(node))
    if name in ("jest.mock", "jest.fn", "vi.mock", "vi.fn") or name.endswith(".toHaveBeenCalledWith"):
        found.add("unit-testing", "UNIT-TEST-MOCKS", 3, *lines(node))
        if not uses_vitest:
            found.add("jest", "JEST-MOCKS", 3, *lines(node))


def _module_rules(module: str, node, found: Findings) -> None:
    base = module.removeprefix("node:").split("/")[0]
    if base in NODE_BUILT_INS:
        found.add("nodejs", "NODE-BUILT-IN-MODULE", 2, *lines(node))
    elif base in NODE_ADVANCED:
        found.add("nodejs", "NODE-STREAMS-OR-EVENTS", 3, *lines(node))
