package edu.sit.skillproof.liveproof;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface BadgeRepository extends JpaRepository<Badge, Long> {

    Optional<Badge> findByPublicSlug(String publicSlug);

    Optional<Badge> findByVerdictId(long verdictId);

    List<Badge> findByVerdictIdInOrderByIdDesc(Collection<Long> verdictIds);
}
