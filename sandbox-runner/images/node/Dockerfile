# Runner image for JavaScript/TypeScript modify tasks: Node 22's built-in test runner (FR-CV-4).
FROM node:22-slim
RUN useradd --uid 10001 --create-home runner
USER 10001
WORKDIR /work
VOLUME /work
