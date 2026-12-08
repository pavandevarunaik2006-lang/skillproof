package edu.sit.skillproof.viva;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModifyTaskRepository extends JpaRepository<ModifyTask, Long> {

    Optional<ModifyTask> findBySessionId(long sessionId);
}
