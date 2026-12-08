package edu.sit.skillproof.user;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "users")
public class User extends BaseEntity {

    /** Stable pseudonymous ID: the only user identifier written to the audit log or sent to the LLM. */
    @Column(name = "pseudo_id", nullable = false, updatable = false, length = 36, columnDefinition = "CHAR(36)")
    private String pseudoId;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Role role;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 20)
    private String usn;

    protected User() {
        // for JPA
    }

    public User(String email, String passwordHash, Role role, String name, String usn) {
        this.pseudoId = UUID.randomUUID().toString();
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
        this.name = name;
        this.usn = usn;
    }

    public String getPseudoId() {
        return pseudoId;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public String getName() {
        return name;
    }

    public String getUsn() {
        return usn;
    }
}
