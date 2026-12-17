package edu.sit.skillproof.taskbridge;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ChallengeRepository extends JpaRepository<Challenge, Long> {

    List<Challenge> findBySkillIdAndLanguageOrderByIdAsc(long skillId, String language);

    List<Challenge> findByStatusOrderByIdAsc(Challenge.Status status);
}
