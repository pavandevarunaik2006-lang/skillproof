package edu.sit.skillproof.taskbridge;

import edu.sit.skillproof.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** TaskBridge gap report (FR-TB-1) and sandbox-checked practice challenges (FR-TB-2). Students only. */
@RestController
@RequestMapping("/api/v1/taskbridge")
@PreAuthorize("hasRole('STUDENT')")
public class TaskBridgeController {

    private final TaskBridgeService taskBridge;

    public TaskBridgeController(TaskBridgeService taskBridge) {
        this.taskBridge = taskBridge;
    }

    public record GenerateRequest(@NotNull @Pattern(regexp = "python|node|java") String language) {
    }

    public record AttemptRequest(@NotBlank @Size(max = TaskBridgeService.MAX_ATTEMPT_CHARS) String content) {
    }

    @GetMapping("/roles/{roleCode}/gap")
    public TaskBridgeService.GapView gap(@PathVariable String roleCode, @AuthenticationPrincipal Jwt jwt) {
        return taskBridge.gap(CurrentUser.id(jwt), roleCode);
    }

    @GetMapping("/skills/{skillCode}/challenges")
    public TaskBridgeService.SkillChallenges challenges(@PathVariable String skillCode,
                                                        @RequestParam String language) {
        return taskBridge.list(skillCode, language);
    }

    @PostMapping("/skills/{skillCode}/challenges")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public TaskBridgeService.RequestResult requestChallenge(@PathVariable String skillCode,
                                                            @Valid @RequestBody GenerateRequest request,
                                                            @AuthenticationPrincipal Jwt jwt) {
        return taskBridge.request(CurrentUser.id(jwt), skillCode, request.language());
    }

    @GetMapping("/challenges/{challengeId}")
    public TaskBridgeService.ChallengeView challenge(@PathVariable long challengeId, @AuthenticationPrincipal Jwt jwt) {
        return taskBridge.view(CurrentUser.id(jwt), challengeId);
    }

    @PostMapping("/challenges/{challengeId}/attempts")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public TaskBridgeService.AttemptResult attempt(@PathVariable long challengeId,
                                                   @Valid @RequestBody AttemptRequest request,
                                                   @AuthenticationPrincipal Jwt jwt) {
        return taskBridge.attempt(CurrentUser.id(jwt), challengeId, request.content());
    }
}
