package edu.sit.skillproof.viva;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VivaAnswerRepository extends JpaRepository<VivaAnswer, Long> {

    List<VivaAnswer> findByQuestionIdIn(Collection<Long> questionIds);

    boolean existsByQuestionId(long questionId);
}
