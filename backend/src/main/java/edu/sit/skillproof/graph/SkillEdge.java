package edu.sit.skillproof.graph;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** A SkillGraph edge (FR-SG-1, D49): "from" is learned before "to", or the two are related. */
@Entity
@Table(name = "skill_edges")
public class SkillEdge extends BaseEntity {

    public enum Type { PREREQUISITE, RELATED }

    @Column(name = "from_skill_id", nullable = false)
    private long fromSkillId;

    @Column(name = "to_skill_id", nullable = false)
    private long toSkillId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Type type;

    protected SkillEdge() {
        // for JPA
    }

    public long getFromSkillId() {
        return fromSkillId;
    }

    public long getToSkillId() {
        return toSkillId;
    }

    public Type getType() {
        return type;
    }
}
