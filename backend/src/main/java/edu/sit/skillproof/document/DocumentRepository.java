package edu.sit.skillproof.document;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentRepository extends JpaRepository<Document, Long> {

    List<Document> findByUserIdOrderByCreatedAtDesc(long userId);

    Optional<Document> findByIdAndUserId(long id, long userId);

    boolean existsByUserIdAndSha256(long userId, String sha256);
}
