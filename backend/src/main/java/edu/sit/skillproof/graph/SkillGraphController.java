package edu.sit.skillproof.graph;

import edu.sit.skillproof.security.CurrentUser;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** SkillGraph (FR-SG-1) and the TaskBridge role list (FR-TB-1). */
@RestController
@RequestMapping("/api/v1")
public class SkillGraphController {

    private final SkillGraphService graph;

    public SkillGraphController(SkillGraphService graph) {
        this.graph = graph;
    }

    /** Every signed-in user sees the graph; students also see their own claim states on it. */
    @GetMapping("/skills/graph")
    @PreAuthorize("isAuthenticated()")
    public SkillGraphService.Graph skillGraph(@AuthenticationPrincipal Jwt jwt, Authentication auth) {
        boolean student = auth.getAuthorities().stream().anyMatch(a -> "ROLE_STUDENT".equals(a.getAuthority()));
        return graph.graph(student ? CurrentUser.id(jwt) : null);
    }

    @GetMapping("/taskbridge/roles")
    @PreAuthorize("isAuthenticated()")
    public List<SkillGraphService.RoleView> roles() {
        return graph.roles();
    }
}
