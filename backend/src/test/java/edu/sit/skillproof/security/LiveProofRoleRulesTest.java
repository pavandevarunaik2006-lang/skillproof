package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.liveproof.LiveProofController;
import edu.sit.skillproof.liveproof.LiveProofService;
import edu.sit.skillproof.user.Role;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** NFR-4 for LiveProof: the badge page and re-check request are public; the rest is the student's. */
@WebMvcTest(controllers = LiveProofController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class LiveProofRoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    LiveProofService liveProof;

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Test
    void anyoneCanSeeABadgeAndAskForARecheck() throws Exception {
        mvc.perform(get("/api/v1/public/badges/abc")).andExpect(status().isOk());
        mvc.perform(post("/api/v1/public/badges/abc/recheck").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"hr@example.com\"}").header("X-Forwarded-For", "6.6.6.6, 1.2.3.4"))
                .andExpect(status().isAccepted());
        verify(liveProof).requestRecheck("abc", "hr@example.com", "1.2.3.4");
    }

    @Test
    void aRecheckNeedsAnEmail() throws Exception {
        mvc.perform(post("/api/v1/public/badges/abc/recheck").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"not-an-email\"}")).andExpect(status().isBadRequest());
        verify(liveProof, never()).requestRecheck(eq("abc"), anyString(), anyString());
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/badges",
            "POST, /api/v1/badges",
            "DELETE, /api/v1/badges/3",
            "POST, /api/v1/recheck-requests/3/accept",
            "POST, /api/v1/recheck-requests/3/decline"})
    void onlyStudentsManageBadges(String method, String path) throws Exception {
        for (Role staff : new Role[] {Role.FACULTY, Role.ADMIN}) {
            mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path).with(as(staff))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"claimId\":1}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path)).andExpect(status().isUnauthorized());
    }
}
