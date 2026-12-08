package edu.sit.skillproof.llm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.ai.AiDtos;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

/** NFR-10: per-student daily LLM cap, and principle 8: every call logged under the pseudonymous ID. */
class LlmUsageTest {

    LlmCallRepository calls = mock(LlmCallRepository.class);
    Clock clock = Clock.fixed(Instant.parse("2026-12-08T17:30:00Z"), ZoneOffset.UTC);
    LlmUsage usage = new LlmUsage(calls, clock, 10);

    @ParameterizedTest(name = "{0} calls today -> allowed={1}")
    @CsvSource({"0, true", "9, true", "10, false", "50, false"})
    void theCapCountsTodaysCalls(long used, boolean allowed) {
        when(calls.countByActorIdAndCreatedAtGreaterThanEqual("p-1", Instant.parse("2026-12-08T00:00:00Z")))
                .thenReturn(used);

        if (allowed) {
            assertThatCode(() -> usage.requireWithinDailyCap("p-1")).doesNotThrowAnyException();
        } else {
            assertThatThrownBy(() -> usage.requireWithinDailyCap("p-1")).isInstanceOfSatisfying(ApiException.class, e -> {
                assertThat(e.getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                assertThat(e.getProblemType()).isEqualTo("llm-daily-cap");
            });
        }
    }

    @Test
    void callsAreLoggedWithThePromptHashAndActor() {
        usage.log(List.of(new AiDtos.LlmCall("viva_grade", "m-1", "a".repeat(64), 10, 5, 120, false)), "p-1");

        ArgumentCaptor<LlmCall> saved = ArgumentCaptor.forClass(LlmCall.class);
        verify(calls).save(saved.capture());
        assertThat(saved.getValue().getPurpose()).isEqualTo("viva_grade");
        assertThat(saved.getValue().getPromptHash()).isEqualTo("a".repeat(64));
    }

    @Test
    void nothingToLogIsFine() {
        usage.log(null, "p-1");
        verify(calls, org.mockito.Mockito.never()).save(any());
    }
}
