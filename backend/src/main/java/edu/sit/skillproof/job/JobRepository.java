package edu.sit.skillproof.job;

import java.util.Collection;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobRepository extends JpaRepository<Job, Long> {

    boolean existsByUserIdAndStatusIn(long userId, Collection<Job.Status> statuses);
}
