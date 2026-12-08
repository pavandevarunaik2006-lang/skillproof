package edu.sit.skillproof.skill;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** One skill from the seeded list (seed/skills.csv, D15). */
@Entity
@Table(name = "skills")
public class Skill extends BaseEntity {

    @Column(nullable = false, length = 64)
    private String code;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "taxonomy_source", nullable = false, length = 16)
    private String taxonomySource;

    @Column(name = "taxonomy_id")
    private String taxonomyId;

    @Column(nullable = false, length = 64)
    private String category;

    /** Alternative names, '|'-separated (V4 migration), used by claim normalisation (FR-CC-1). */
    @Column(length = 500)
    private String aliases;

    protected Skill() {
        // for JPA
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getTaxonomySource() {
        return taxonomySource;
    }

    public String getTaxonomyId() {
        return taxonomyId;
    }

    public String getCategory() {
        return category;
    }

    public java.util.List<String> aliasList() {
        if (aliases == null || aliases.isBlank()) {
            return java.util.List.of();
        }
        return java.util.Arrays.stream(aliases.split("\\|")).map(String::strip).filter(a -> !a.isEmpty()).toList();
    }
}
