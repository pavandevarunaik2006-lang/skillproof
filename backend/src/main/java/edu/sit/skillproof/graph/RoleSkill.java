package edu.sit.skillproof.graph;

import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** A skill a role needs, at a minimum level. */
@Entity
@Table(name = "role_skills")
public class RoleSkill extends BaseEntity {

    @Column(name = "role_id", nullable = false)
    private long roleId;

    @Column(name = "skill_id", nullable = false)
    private long skillId;

    @Enumerated(EnumType.STRING)
    @Column(name = "min_level", nullable = false, length = 16)
    private Claim.Level minLevel;

    protected RoleSkill() {
        // for JPA
    }

    public long getRoleId() {
        return roleId;
    }

    public long getSkillId() {
        return skillId;
    }

    public Claim.Level getMinLevel() {
        return minLevel;
    }
}
