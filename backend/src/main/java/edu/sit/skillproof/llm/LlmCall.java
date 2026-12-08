package edu.sit.skillproof.llm;

import edu.sit.skillproof.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** One LLM call (principle 8, NFR-10): which prompt version, model, tokens, and whether output was valid. */
@Entity
@Table(name = "llm_calls")
public class LlmCall extends BaseEntity {

    @Column(nullable = false, length = 32)
    private String purpose;

    @Column(nullable = false, length = 100)
    private String model;

    @Column(name = "prompt_hash", nullable = false, length = 64, columnDefinition = "CHAR(64)")
    private String promptHash;

    @Column(name = "input_tokens", nullable = false)
    private int inputTokens;

    @Column(name = "output_tokens", nullable = false)
    private int outputTokens;

    @Column(name = "latency_ms", nullable = false)
    private int latencyMs;

    @Column(name = "schema_valid", nullable = false)
    private boolean schemaValid;

    /** Pseudonymous ID of the student whose action caused the call (D9). */
    @Column(name = "actor_id", length = 36, columnDefinition = "CHAR(36)")
    private String actorId;

    protected LlmCall() {
        // for JPA
    }

    public LlmCall(String purpose, String model, String promptHash, int inputTokens, int outputTokens,
                   int latencyMs, boolean schemaValid, String actorId) {
        this.purpose = purpose;
        this.model = model;
        this.promptHash = promptHash;
        this.inputTokens = inputTokens;
        this.outputTokens = outputTokens;
        this.latencyMs = latencyMs;
        this.schemaValid = schemaValid;
        this.actorId = actorId;
    }

    public String getPurpose() {
        return purpose;
    }

    public String getPromptHash() {
        return promptHash;
    }

    public boolean isSchemaValid() {
        return schemaValid;
    }

    public String getActorId() {
        return actorId;
    }
}
