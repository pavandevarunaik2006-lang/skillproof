package edu.sit.skillproof.audit;

import java.util.List;
import org.springframework.data.repository.Repository;

/** Deliberately exposes only insert and read: there is no update or delete method. */
public interface AuditLogRepository extends Repository<AuditLog, Long> {

    AuditLog save(AuditLog entry);

    List<AuditLog> findByEntityAndEntityIdOrderByAtAsc(String entity, String entityId);

    long count();

    /** The newest entries first, for the admin view (FR-FR-4). */
    List<AuditLog> findTop200ByOrderByIdDesc();
}
