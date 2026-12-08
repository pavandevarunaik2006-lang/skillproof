package edu.sit.skillproof.viva;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VivaSessionRepository extends JpaRepository<VivaSession, Long> {

    Optional<VivaSession> findByIdAndUserId(long id, long userId);

    List<VivaSession> findByClaimIdAndUserIdOrderByCreatedAtDesc(long claimId, long userId);
}
