package edu.sit.skillproof.scoring;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface VerdictRepository extends JpaRepository<Verdict, Long> {

    Optional<Verdict> findFirstByClaimIdOrderByComputedAtDescIdDesc(long claimId);

    List<Verdict> findByClaimIdOrderByComputedAtDescIdDesc(long claimId);

    /** FR-FR-1: the latest verdict of each claim that needs review, oldest first. */
    @Query("""
            select v from Verdict v
            where v.needsReview = true
              and v.id = (select max(w.id) from Verdict w where w.claimId = v.claimId)
            order by v.computedAt asc, v.id asc""")
    List<Verdict> findLatestNeedingReview();
}
