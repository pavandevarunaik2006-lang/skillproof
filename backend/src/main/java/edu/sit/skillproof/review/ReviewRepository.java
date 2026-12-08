package edu.sit.skillproof.review;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    Optional<Review> findFirstByVerdictIdOrderByCreatedAtDescIdDesc(long verdictId);

    List<Review> findByVerdictIdIn(Collection<Long> verdictIds);

    boolean existsByVerdictId(long verdictId);
}
