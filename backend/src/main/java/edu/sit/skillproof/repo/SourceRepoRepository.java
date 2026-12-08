package edu.sit.skillproof.repo;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SourceRepoRepository extends JpaRepository<SourceRepo, Long> {

    List<SourceRepo> findByUserIdOrderByGithubFullNameAsc(long userId);

    List<SourceRepo> findByUserIdAndStatus(long userId, SourceRepo.Status status);

    Optional<SourceRepo> findByUserIdAndGithubFullName(long userId, String githubFullName);

    Optional<SourceRepo> findByIdAndUserId(long id, long userId);

    long countByUserId(long userId);
}
