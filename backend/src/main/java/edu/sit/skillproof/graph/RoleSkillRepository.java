package edu.sit.skillproof.graph;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleSkillRepository extends JpaRepository<RoleSkill, Long> {

    List<RoleSkill> findByRoleId(long roleId);
}
