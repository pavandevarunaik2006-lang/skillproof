package edu.sit.skillproof.claim;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface EvidenceItemRepository extends JpaRepository<EvidenceItem, Long> {

    List<EvidenceItem> findByClaimIdOrderByLevelDescFilePathAsc(long claimId);

    long countByClaimId(long claimId);

    @Modifying
    @Query("delete from EvidenceItem e where e.claimId = :claimId")
    void deleteByClaimId(long claimId);
}
