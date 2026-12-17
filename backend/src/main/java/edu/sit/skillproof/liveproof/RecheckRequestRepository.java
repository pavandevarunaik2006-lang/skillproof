package edu.sit.skillproof.liveproof;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RecheckRequestRepository extends JpaRepository<RecheckRequest, Long> {

    List<RecheckRequest> findByBadgeIdOrderByIdDesc(long badgeId);

    List<RecheckRequest> findByBadgeIdInOrderByIdDesc(Collection<Long> badgeIds);

    long countByBadgeIdAndCreatedAtAfter(long badgeId, Instant since);

    Optional<RecheckRequest> findByVivaSessionId(long sessionId);

    List<RecheckRequest> findByStatusAndCreatedAtBefore(RecheckRequest.Status status, Instant before);

    List<RecheckRequest> findByRequesterEmailIsNotNullAndClosedAtBefore(Instant before);
}
