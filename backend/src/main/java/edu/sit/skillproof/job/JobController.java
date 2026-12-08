package edu.sit.skillproof.job;

import edu.sit.skillproof.security.CurrentUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Job status for polling (D12). A student only ever sees their own jobs. */
@RestController
@RequestMapping("/api/v1/jobs")
@PreAuthorize("hasRole('STUDENT')")
public class JobController {

    private final JobService jobs;

    public JobController(JobService jobs) {
        this.jobs = jobs;
    }

    @GetMapping("/{id}")
    public JobService.JobView get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return jobs.get(CurrentUser.id(jwt), id);
    }
}
