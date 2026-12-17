package edu.sit.skillproof.liveproof;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

/** D51: five public re-check requests per client per hour. */
class RecheckRateLimiterTest {

    static class MovableClock extends Clock {
        Instant now = Instant.parse("2026-12-17T10:00:00Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @Test
    void fivePerHourPerClient() {
        MovableClock clock = new MovableClock();
        RecheckRateLimiter limiter = new RecheckRateLimiter(clock);

        for (int i = 0; i < RecheckRateLimiter.MAX_PER_WINDOW; i++) {
            assertThat(limiter.tryAcquire("1.2.3.4")).isTrue();
        }
        assertThat(limiter.tryAcquire("1.2.3.4")).isFalse();
        assertThat(limiter.tryAcquire("5.6.7.8")).isTrue();

        clock.now = clock.now.plus(RecheckRateLimiter.WINDOW).plusSeconds(1);
        assertThat(limiter.tryAcquire("1.2.3.4")).isTrue();
    }
}
