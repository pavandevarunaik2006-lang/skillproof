package edu.sit.skillproof.taskbridge;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ChallengeAttemptRepository extends JpaRepository<ChallengeAttempt, Long> {

    List<ChallengeAttempt> findTop10ByChallengeIdAndUserIdOrderByIdDesc(long challengeId, long userId);

    Optional<ChallengeAttempt> findByIdAndUserId(long id, long userId);

    boolean existsByChallengeIdAndUserIdAndStatus(long challengeId, long userId, ChallengeAttempt.Status status);
}
