package edu.sit.skillproof.viva;

import edu.sit.skillproof.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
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

/** FR-CV-1..5: start a viva, answer its questions in order, submit the modify task, finish. Students only. */
@RestController
@RequestMapping("/api/v1")
@PreAuthorize("hasRole('STUDENT')")
public class VivaController {

    private final VivaService vivas;

    public VivaController(VivaService vivas) {
        this.vivas = vivas;
    }

    public record StartRequest(@NotNull VivaSession.Mode mode) {
    }

    public record AnswerRequest(@NotNull Long questionId, @NotNull @Size(max = 10_000) String answer) {
    }

    public record ModifyRequest(@NotNull @Size(max = 200_000) String content) {
    }

    @PostMapping("/claims/{claimId}/viva")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public VivaService.StartResult start(@PathVariable long claimId, @Valid @RequestBody StartRequest request,
                                         @AuthenticationPrincipal Jwt jwt) {
        return vivas.start(CurrentUser.id(jwt), claimId, request.mode());
    }

    @GetMapping("/claims/{claimId}/viva")
    public List<VivaService.SessionSummary> list(@PathVariable long claimId, @AuthenticationPrincipal Jwt jwt) {
        return vivas.list(CurrentUser.id(jwt), claimId);
    }

    @GetMapping("/viva/{sessionId}")
    public VivaService.SessionView view(@PathVariable long sessionId, @AuthenticationPrincipal Jwt jwt) {
        return vivas.view(CurrentUser.id(jwt), sessionId);
    }

    @PostMapping("/viva/{sessionId}/answers")
    public VivaService.SessionView answer(@PathVariable long sessionId, @Valid @RequestBody AnswerRequest request,
                                          @AuthenticationPrincipal Jwt jwt) {
        return vivas.answer(CurrentUser.id(jwt), sessionId, request.questionId(), request.answer());
    }

    @PostMapping("/viva/{sessionId}/modify")
    public VivaService.SessionView modify(@PathVariable long sessionId, @Valid @RequestBody ModifyRequest request,
                                          @AuthenticationPrincipal Jwt jwt) {
        return vivas.submitModify(CurrentUser.id(jwt), sessionId, request.content());
    }

    @PostMapping("/viva/{sessionId}/finish")
    public VivaService.SessionView finish(@PathVariable long sessionId, @AuthenticationPrincipal Jwt jwt) {
        return vivas.finish(CurrentUser.id(jwt), sessionId);
    }
}
