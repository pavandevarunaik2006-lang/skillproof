package edu.sit.skillproof.viva;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VivaQuestionRepository extends JpaRepository<VivaQuestion, Long> {

    List<VivaQuestion> findBySessionIdOrderByPositionAsc(long sessionId);

    List<VivaQuestion> findBySessionIdInOrderByIdAsc(Collection<Long> sessionIds);
}
