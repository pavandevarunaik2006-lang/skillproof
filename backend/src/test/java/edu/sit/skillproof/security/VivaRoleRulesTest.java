package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.viva.VivaController;
import edu.sit.skillproof.viva.VivaService;
import edu.sit.skillproof.viva.VivaSession;
import java.util.List;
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

/** NFR-4: CodeViva endpoints are for students only, and need a token. */
@WebMvcTest(controllers = VivaController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class VivaRoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    VivaService vivas;

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "POST, /api/v1/claims/5/viva",
            "GET, /api/v1/claims/5/viva",
            "GET, /api/v1/viva/1",
            "POST, /api/v1/viva/1/answers",
            "POST, /api/v1/viva/1/modify",
            "POST, /api/v1/viva/1/finish"})
    void staffAreRejectedAndAnonymousNeedsAToken(String method, String path) throws Exception {
        for (Role staff : List.of(Role.FACULTY, Role.ADMIN)) {
            mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path).with(as(staff))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path)).andExpect(status().isUnauthorized());
    }

    @Test
    void startNeedsAModeAndReturnsAccepted() throws Exception {
        mvc.perform(post("/api/v1/claims/5/viva").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                .content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/claims/5/viva").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"mode\":\"PRACTICE\"}")).andExpect(status().isAccepted());
        verify(vivas).start(7L, 5L, VivaSession.Mode.PRACTICE);
    }

    @Test
    void answersAreCappedAtTenThousandCharacters() throws Exception {
        String tooLong = "x".repeat(10_001);
        mvc.perform(post("/api/v1/viva/1/answers").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionId\":2,\"answer\":\"" + tooLong + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/viva/1/answers").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionId\":2,\"answer\":\"\"}")).andExpect(status().isOk());
        verify(vivas).answer(anyLong(), anyLong(), anyLong(), org.mockito.ArgumentMatchers.eq(""));
    }
}
