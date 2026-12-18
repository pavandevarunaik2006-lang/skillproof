package edu.sit.skillproof.audit;

import java.time.Instant;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** FR-FR-4: read-only view of the append-only audit log. Actors appear only as pseudonymous IDs (D9). */
@RestController
@RequestMapping("/api/v1/admin/audit")
@PreAuthorize("hasRole('ADMIN')")
public class AuditController {

    private final AuditLogRepository entries;

    public AuditController(AuditLogRepository entries) {
        this.entries = entries;
    }

    public record AuditEntry(long id, Instant at, String actorId, String entity, String entityId, String action,
                             String oldValue, String newValue) {
    }

    public record AuditPage(long total, List<AuditEntry> latest) {
    }

    @GetMapping
    public AuditPage latest() {
        return new AuditPage(entries.count(), entries.findTop200ByOrderByIdDesc().stream()
                .map(e -> new AuditEntry(e.getId(), e.getAt(), e.getActorId(), e.getEntity(), e.getEntityId(),
                        e.getAction(), e.getOldValueJson(), e.getNewValueJson()))
                .toList());
    }
}
