package edu.sit.skillproof.claim;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClaimRepository extends JpaRepository<Claim, Long> {

    List<Claim> findByUserIdOrderByCreatedAtDesc(long userId);

    Optional<Claim> findByIdAndUserId(long id, long userId);

    boolean existsByUserIdAndSkillId(long userId, long skillId);
}
