package edu.sit.skillproof.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes audit entries. Callers pass pseudonymous actor IDs and values without personal
 * data (no names, emails or USNs), so a student's deletion never requires editing the log (D9).
 */
@Service
public class AuditService {

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public AuditService(AuditLogRepository repository, ObjectMapper objectMapper, Clock clock) {
        this.repository = repository;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public AuditLog record(String actorPseudoId, String entity, Object entityId, String action,
                           Object oldValue, Object newValue) {
        AuditLog entry = new AuditLog(
                actorPseudoId,
                entity,
                entityId == null ? null : String.valueOf(entityId),
                action,
                toJson(oldValue),
                toJson(newValue),
                Instant.now(clock));
        return repository.save(entry);
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Audit value is not serialisable", e);
        }
    }
}
