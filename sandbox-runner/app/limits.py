"""Hard limits for every sandboxed test run (NFR-5). Changing these needs a DECISIONS.md entry."""

from pydantic import BaseModel


class SandboxLimits(BaseModel, frozen=True):
    network_mode: str = "none"
    cpus: float = 1.0
    memory_mb: int = 512
    timeout_s: int = 30
    read_only_root: bool = True
    pids_limit: int = 128


SANDBOX_LIMITS = SandboxLimits()


def docker_run_kwargs(limits: SandboxLimits = SANDBOX_LIMITS) -> dict:
    """Arguments for docker-py's containers.run(), so the limits live in one place."""
    return {
        "network_mode": limits.network_mode,
        "nano_cpus": int(limits.cpus * 1_000_000_000),
        "mem_limit": f"{limits.memory_mb}m",
        "memswap_limit": f"{limits.memory_mb}m",
        "read_only": limits.read_only_root,
        "pids_limit": limits.pids_limit,
        "cap_drop": ["ALL"],
        "security_opt": ["no-new-privileges"],
    }
