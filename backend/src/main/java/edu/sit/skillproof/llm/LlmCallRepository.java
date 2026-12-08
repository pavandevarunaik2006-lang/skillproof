package edu.sit.skillproof.llm;

import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LlmCallRepository extends JpaRepository<LlmCall, Long> {

    long countByActorIdAndCreatedAtGreaterThanEqual(String actorId, Instant since);
}
