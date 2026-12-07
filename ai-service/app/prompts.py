"""Versioned prompt files (principle 8).

Each prompt lives in prompts/<name>.v<N>.md. Its SHA-256 hash is stored with every
LLM call, so a grade can always be traced to the exact prompt text that produced it.
"""

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path

PROMPT_FILE = re.compile(r"^(?P<name>[a-z_]+)\.v(?P<version>\d+)\.md$")


@dataclass(frozen=True)
class Prompt:
    name: str
    version: int
    text: str

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.text.encode("utf-8")).hexdigest()

    @property
    def id(self) -> str:
        return f"{self.name}.v{self.version}"

    def render(self, variables: dict[str, str]) -> str:
        """Fills {{placeholders}}. Unknown or missing placeholders are an error, not silent."""
        missing = set(re.findall(r"\{\{(\w+)\}\}", self.text)) - variables.keys()
        if missing:
            raise KeyError(f"Prompt {self.id} is missing variables: {sorted(missing)}")
        return re.sub(r"\{\{(\w+)\}\}", lambda m: variables[m.group(1)], self.text)


class PromptRegistry:
    """Loads every prompt file once; `latest(name)` returns the highest version."""

    def __init__(self, prompts_dir: Path):
        self._prompts: dict[str, dict[int, Prompt]] = {}
        for path in sorted(prompts_dir.glob("*.md")):
            match = PROMPT_FILE.match(path.name)
            if not match:
                continue
            prompt = Prompt(match["name"], int(match["version"]), path.read_text(encoding="utf-8"))
            self._prompts.setdefault(prompt.name, {})[prompt.version] = prompt

    def latest(self, name: str) -> Prompt:
        versions = self._prompts.get(name)
        if not versions:
            raise KeyError(f"No prompt named {name!r}")
        return versions[max(versions)]

    def get(self, name: str, version: int) -> Prompt:
        return self._prompts[name][version]

    def summary(self) -> dict[str, str]:
        """Prompt name -> 'name.vN (hash prefix)' for the health endpoint."""
        return {name: f"{self.latest(name).id} ({self.latest(name).sha256[:12]})" for name in sorted(self._prompts)}
