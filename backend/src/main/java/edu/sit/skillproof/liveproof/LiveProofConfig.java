package edu.sit.skillproof.liveproof;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Turns on the daily LiveProof clean-up (D51: expire old requests, remove requester emails). */
@Configuration
@EnableScheduling
public class LiveProofConfig {
}
