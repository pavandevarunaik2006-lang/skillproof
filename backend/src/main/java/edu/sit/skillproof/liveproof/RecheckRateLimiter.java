package edu.sit.skillproof.liveproof;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * D51: a sliding-window limit on public re-check requests per client. In memory, which is enough
 * for the single backend of NFR-12; the per-badge limits in the database still hold after a restart.
 */
@Component
public class RecheckRateLimiter {

    static final int MAX_PER_WINDOW = 5;
    static final Duration WINDOW = Duration.ofHours(1);
    private static final int MAX_CLIENTS = 10_000;

    private final Clock clock;
    private final Map<String, Deque<Instant>> hits = new HashMap<>();

    @Autowired
    public RecheckRateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** True and counted if this client may make another request now. */
    public synchronized boolean tryAcquire(String clientKey) {
        Instant now = Instant.now(clock);
        Instant cutoff = now.minus(WINDOW);
        if (hits.size() > MAX_CLIENTS) {
            hits.values().removeIf(q -> q.isEmpty() || q.peekLast().isBefore(cutoff));
        }
        Deque<Instant> mine = hits.computeIfAbsent(clientKey == null ? "" : clientKey, k -> new ArrayDeque<>());
        while (!mine.isEmpty() && mine.peekFirst().isBefore(cutoff)) {
            mine.pollFirst();
        }
        if (mine.size() >= MAX_PER_WINDOW) {
            return false;
        }
        mine.addLast(now);
        return true;
    }
}
