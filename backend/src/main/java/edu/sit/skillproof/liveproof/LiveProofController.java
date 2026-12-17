package edu.sit.skillproof.liveproof;

import edu.sit.skillproof.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * LiveProof (FR-LP-1, FR-LP-2). The badge page and the re-check request are public; making,
 * deleting and answering re-checks are for the student who owns the badge.
 */
@RestController
public class LiveProofController {

    private final LiveProofService liveProof;

    public LiveProofController(LiveProofService liveProof) {
        this.liveProof = liveProof;
    }

    public record CreateBadge(long claimId, @Size(max = 120) String holderName) {
    }

    public record RecheckBody(@NotBlank @Email @Size(max = 254) String email) {
    }

    // -------------------------------------------------------------- public

    @GetMapping("/api/v1/public/badges/{slug}")
    public LiveProofService.PublicBadge publicBadge(@PathVariable String slug) {
        return liveProof.publicView(slug);
    }

    @PostMapping("/api/v1/public/badges/{slug}/recheck")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void requestRecheck(@PathVariable String slug, @Valid @RequestBody RecheckBody body,
                               HttpServletRequest request) {
        liveProof.requestRecheck(slug, body.email(), clientKey(request));
    }

    // -------------------------------------------------------------- student

    @GetMapping("/api/v1/badges")
    @PreAuthorize("hasRole('STUDENT')")
    public List<LiveProofService.MyBadge> mine(@AuthenticationPrincipal Jwt jwt) {
        return liveProof.mine(CurrentUser.id(jwt));
    }

    @PostMapping("/api/v1/badges")
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.CREATED)
    public LiveProofService.MyBadge create(@Valid @RequestBody CreateBadge body, @AuthenticationPrincipal Jwt jwt) {
        return liveProof.create(CurrentUser.id(jwt), body.claimId(), body.holderName());
    }

    @DeleteMapping("/api/v1/badges/{badgeId}")
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long badgeId, @AuthenticationPrincipal Jwt jwt) {
        liveProof.delete(CurrentUser.id(jwt), badgeId);
    }

    @PostMapping("/api/v1/recheck-requests/{requestId}/accept")
    @PreAuthorize("hasRole('STUDENT')")
    public LiveProofService.AcceptResult accept(@PathVariable long requestId, @AuthenticationPrincipal Jwt jwt) {
        return liveProof.accept(CurrentUser.id(jwt), requestId);
    }

    @PostMapping("/api/v1/recheck-requests/{requestId}/decline")
    @PreAuthorize("hasRole('STUDENT')")
    public LiveProofService.RequestView decline(@PathVariable long requestId, @AuthenticationPrincipal Jwt jwt) {
        return liveProof.decline(CurrentUser.id(jwt), requestId);
    }

    /**
     * The client as nginx saw it: nginx appends the peer address to X-Forwarded-For, so the last
     * entry is the one a client cannot forge. Without a proxy, the socket address.
     */
    static String clientKey(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            String[] parts = forwarded.split(",");
            return parts[parts.length - 1].strip();
        }
        return request.getRemoteAddr();
    }
}
