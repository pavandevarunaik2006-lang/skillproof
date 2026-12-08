package edu.sit.skillproof.review;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppealRepository extends JpaRepository<Appeal, Long> {

    List<Appeal> findByStatusOrderByCreatedAtAscIdAsc(Appeal.Status status);

    List<Appeal> findByVerdictIdInAndStatus(Collection<Long> verdictIds, Appeal.Status status);

    Optional<Appeal> findFirstByVerdictIdInOrderByCreatedAtDescIdDesc(Collection<Long> verdictIds);

    boolean existsByVerdictIdAndStatus(long verdictId, Appeal.Status status);
}
