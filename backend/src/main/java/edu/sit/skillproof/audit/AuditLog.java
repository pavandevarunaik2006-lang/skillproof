package edu.sit.skillproof.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * One row per change (FR-FR-4). Append-only: the entity is immutable here and the
 * database rejects UPDATE and DELETE with triggers (V1 migration).
 */
@Entity
@Immutable
@Table(name = "audit_log")
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Pseudonymous ID of who did it (D9); null for system actions. */
    @Column(name = "actor_id", length = 36, columnDefinition = "CHAR(36)")
    private String actorId;

    @Column(nullable = false, length = 64)
    private String entity;

    @Column(name = "entity_id", length = 64)
    private String entityId;

    @Column(nullable = false, length = 64)
    private String action;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "old_value_json")
    private String oldValueJson;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "new_value_json")
    private String newValueJson;

    @Column(nullable = false)
    private Instant at;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AuditLog() {
        // for JPA
    }

    AuditLog(String actorId, String entity, String entityId, String action,
             String oldValueJson, String newValueJson, Instant at) {
        this.actorId = actorId;
        this.entity = entity;
        this.entityId = entityId;
        this.action = action;
        this.oldValueJson = oldValueJson;
        this.newValueJson = newValueJson;
        this.at = at;
        this.createdAt = at;
        this.updatedAt = at;
    }

    public Long getId() {
        return id;
    }

    public String getActorId() {
        return actorId;
    }

    public String getEntity() {
        return entity;
    }

    public String getEntityId() {
        return entityId;
    }

    public String getAction() {
        return action;
    }

    public String getOldValueJson() {
        return oldValueJson;
    }

    public String getNewValueJson() {
        return newValueJson;
    }

    public Instant getAt() {
        return at;
    }
}
