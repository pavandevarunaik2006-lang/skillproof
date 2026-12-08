package edu.sit.skillproof.github;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GitHubConnectionRepository extends JpaRepository<GitHubConnection, Long> {

    Optional<GitHubConnection> findByUserId(long userId);

    void deleteByUserId(long userId);
}
