package edu.sit.skillproof.skill;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SkillRepository extends JpaRepository<Skill, Long> {

    List<Skill> findAllByOrderByCategoryAscNameAsc();

    java.util.Optional<Skill> findByCode(String code);
}
