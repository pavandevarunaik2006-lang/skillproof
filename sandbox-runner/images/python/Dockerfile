# Runner image for Python modify tasks (FR-CV-4). Started only by the sandbox runner with
# no network, 1 CPU, 512 MB and a read-only root (NFR-5). /work is a volume the runner fills.
FROM python:3.11-slim
RUN pip install --no-cache-dir "pytest>=8.3,<9" \
    && useradd --uid 10001 --create-home runner
ENV PYTHONDONTWRITEBYTECODE=1
USER 10001
WORKDIR /work
VOLUME /work
