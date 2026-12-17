package edu.sit.skillproof.graph;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** A TaskBridge target role (FR-TB-1, D48), seeded from seed/role_profiles.csv. */
@Entity
@Table(name = "role_profiles")
public class RoleProfile extends BaseEntity {

    @Column(nullable = false, length = 64)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    /** The sandbox language this role's practice challenges use when a skill has none of its own. */
    @Column(nullable = false, length = 16)
    private String language;

    protected RoleProfile() {
        // for JPA
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getLanguage() {
        return language;
    }
}
