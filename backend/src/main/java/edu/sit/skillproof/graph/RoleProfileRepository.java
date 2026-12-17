package edu.sit.skillproof.graph;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleProfileRepository extends JpaRepository<RoleProfile, Long> {

    List<RoleProfile> findAllByOrderByNameAsc();

    Optional<RoleProfile> findByCode(String code);
}
