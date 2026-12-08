"""Small helpers over tree-sitter so the analyzers read like plain rules."""

from collections.abc import Iterator
from functools import lru_cache

import tree_sitter_java
import tree_sitter_javascript
import tree_sitter_python
import tree_sitter_typescript
from tree_sitter import Language, Node, Parser

_GRAMMARS = {
    "java": tree_sitter_java.language,
    "python": tree_sitter_python.language,
    "javascript": tree_sitter_javascript.language,
    "typescript": tree_sitter_typescript.language_typescript,
    "tsx": tree_sitter_typescript.language_tsx,
}


@lru_cache
def _parser(grammar: str) -> Parser:
    return Parser(Language(_GRAMMARS[grammar]()))


def parse(grammar: str, text: str) -> Node:
    return _parser(grammar).parse(text.encode("utf-8")).root_node


def walk(root: Node) -> Iterator[Node]:
    """Every node under root, depth first, without recursion (deep files stay safe)."""
    stack = [root]
    while stack:
        node = stack.pop()
        yield node
        stack.extend(reversed(node.children))


def text(node: Node | None) -> str:
    if node is None or node.text is None:
        return ""
    return node.text.decode("utf-8", errors="replace")


def lines(node: Node) -> tuple[int, int]:
    """1-based first and last line of a node."""
    return node.start_point[0] + 1, node.end_point[0] + 1


def field(node: Node, name: str) -> Node | None:
    return node.child_by_field_name(name)
