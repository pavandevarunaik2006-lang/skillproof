# Runner image for Java modify tasks: JDK 21 plus the JUnit 5 console launcher (FR-CV-4).
FROM eclipse-temurin:21-jdk
ARG JUNIT_VERSION=1.11.4
ADD https://repo1.maven.org/maven2/org/junit/platform/junit-platform-console-standalone/${JUNIT_VERSION}/junit-platform-console-standalone-${JUNIT_VERSION}.jar /opt/junit/junit.jar
RUN chmod 0644 /opt/junit/junit.jar && useradd --uid 10001 --create-home runner
USER 10001
WORKDIR /work
VOLUME /work
