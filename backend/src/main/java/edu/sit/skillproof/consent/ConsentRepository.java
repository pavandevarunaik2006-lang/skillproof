package edu.sit.skillproof.consent;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConsentRepository extends JpaRepository<Consent, Long> {

    Optional<Consent> findFirstByUserIdOrderByGrantedAtDesc(Long userId);

    List<Consent> findByUserIdAndRevokedAtIsNull(Long userId);
}
