package edu.sit.skillproof.review;

import edu.sit.skillproof.scoring.ScoringResult;
import edu.sit.skillproof.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * FR-EC-4 (students request review) and FR-FR-1..3 (faculty review and blind double-marking).
 * URL role rules in {@code SecurityConfig} run before body validation; the annotations repeat them.
 */
@RestController
@RequestMapping("/api/v1")
public class ReviewController {

    private final EvidenceCardService cards;
    private final ReviewService reviews;
    private final MarkingService marking;

    public ReviewController(EvidenceCardService cards, ReviewService reviews, MarkingService marking) {
        this.cards = cards;
        this.reviews = reviews;
        this.marking = marking;
    }

    public record AppealRequest(@NotBlank @Size(max = 2000) String reason) {
    }

    public record DecisionRequest(@NotNull Review.Action action, ScoringResult.State newState,
                                  @NotBlank @Size(max = 4000) String note) {
    }

    public record ScoreRequest(@NotNull @Min(0) @Max(3) Integer score) {
    }

    public record ExtendRequest(@NotNull @Min(1) @Max(ReviewService.MAX_EXTENSION_S) Integer seconds) {
    }

    public record MarkRequest(@NotNull @Min(0) @Max(3) Integer score, @Size(max = 2000) String note) {
    }

    @PostMapping("/verdicts/{verdictId}/appeal")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('STUDENT')")
    public EvidenceCardService.AppealView appeal(@PathVariable long verdictId, @Valid @RequestBody AppealRequest request,
                                                 @AuthenticationPrincipal Jwt jwt) {
        return cards.appeal(CurrentUser.id(jwt), verdictId, request.reason());
    }

    @GetMapping("/review/queue")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public List<ReviewService.QueueItem> queue() {
        return reviews.queue();
    }

    @GetMapping("/review/verdicts/{verdictId}")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public ReviewService.Detail detail(@PathVariable long verdictId) {
        return reviews.detail(verdictId);
    }

    @PostMapping("/review/verdicts/{verdictId}/decision")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public ReviewService.HistoryLine decide(@PathVariable long verdictId, @Valid @RequestBody DecisionRequest request,
                                            @AuthenticationPrincipal Jwt jwt) {
        return reviews.decide(CurrentUser.id(jwt), verdictId, request.action(), request.newState(), request.note());
    }

    @PostMapping("/review/answers/{answerId}/score")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public ReviewService.Detail score(@PathVariable long answerId, @Valid @RequestBody ScoreRequest request,
                                      @AuthenticationPrincipal Jwt jwt) {
        return reviews.scoreAnswer(CurrentUser.id(jwt), answerId, request.score());
    }

    @PostMapping("/review/vivas/{sessionId}/extend-time")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public Map<String, Integer> extend(@PathVariable long sessionId, @Valid @RequestBody ExtendRequest request,
                                       @AuthenticationPrincipal Jwt jwt) {
        return Map.of("timeExtensionS", reviews.extendTimer(CurrentUser.id(jwt), sessionId, request.seconds()));
    }

    /** 204 when there is nothing left to mark. */
    @GetMapping("/marking/next")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public ResponseEntity<MarkingService.MarkItem> next(@AuthenticationPrincipal Jwt jwt) {
        return marking.next(CurrentUser.id(jwt)).map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/marking/stats")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public MarkingService.Stats stats(@AuthenticationPrincipal Jwt jwt) {
        return marking.stats(CurrentUser.id(jwt));
    }

    @PostMapping("/marking/answers/{answerId}")
    @PreAuthorize("hasAnyRole('FACULTY', 'ADMIN')")
    public MarkingService.Stats mark(@PathVariable long answerId, @Valid @RequestBody MarkRequest request,
                                     @AuthenticationPrincipal Jwt jwt) {
        return marking.mark(CurrentUser.id(jwt), answerId, request.score(), request.note());
    }
}
