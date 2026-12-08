package edu.sit.skillproof.llm;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Logs LLM calls under the student's pseudonymous ID (principle 8, D9) and enforces the
 * per-student daily cap from config (NFR-10).
 */
@Component
public class LlmUsage {

    private final LlmCallRepository calls;
    private final Clock clock;
    private final int dailyCap;

    public LlmUsage(LlmCallRepository calls, Clock clock, @Value("${skillproof.llm.daily-cap-per-student:200}") int dailyCap) {
        this.calls = calls;
        this.clock = clock;
        this.dailyCap = dailyCap;
    }

    public void log(List<AiDtos.LlmCall> records, String actorPseudoId) {
        if (records == null) {
            return;
        }
        records.forEach(c -> calls.save(new LlmCall(c.purpose(), c.model(), c.promptHash(), c.inputTokens(),
                c.outputTokens(), c.latencyMs(), c.schemaValid(), actorPseudoId)));
    }

    /** Refuses new LLM-heavy work once the student has used today's allowance (UTC day). */
    public void requireWithinDailyCap(String actorPseudoId) {
        var startOfDay = LocalDate.now(clock).atStartOfDay().toInstant(ZoneOffset.UTC);
        if (calls.countByActorIdAndCreatedAtGreaterThanEqual(actorPseudoId, startOfDay) >= dailyCap) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "llm-daily-cap", "Daily limit reached",
                    "You have reached today's limit for vivas. Try again tomorrow.");
        }
    }
}
