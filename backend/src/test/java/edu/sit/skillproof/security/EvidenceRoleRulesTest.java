package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.claim.ClaimController;
import edu.sit.skillproof.claim.ClaimService;
import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.document.DocumentController;
import edu.sit.skillproof.document.DocumentService;
import edu.sit.skillproof.github.GitHubController;
import edu.sit.skillproof.github.GitHubService;
import edu.sit.skillproof.job.JobController;
import edu.sit.skillproof.job.JobService;
import edu.sit.skillproof.review.EvidenceCardService;
import edu.sit.skillproof.repo.RepoController;
import edu.sit.skillproof.repo.RepoService;
import edu.sit.skillproof.user.AccountService;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.user.User;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** NFR-4: role checks on every M1 endpoint. Students own their evidence; faculty may read it (FR-CC-3). */
@WebMvcTest(controllers = {GitHubController.class, RepoController.class, DocumentController.class,
        ClaimController.class, JobController.class})
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class EvidenceRoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    AccountService accounts;
    @MockitoBean
    GitHubService github;
    @MockitoBean
    RepoService repos;
    @MockitoBean
    DocumentService documents;
    @MockitoBean
    ClaimService claims;
    @MockitoBean
    JobService jobs;
    @MockitoBean
    EvidenceCardService cards;

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @BeforeEach
    void setUp() {
        when(accounts.get(anyLong())).thenReturn(new User("s@x.edu", "h", Role.STUDENT, "S", null));
    }

    @ParameterizedTest(name = "{0} {1} as FACULTY -> 403")
    @CsvSource({
            "GET, /api/v1/github/status",
            "GET, /api/v1/github/oauth/start",
            "GET, /api/v1/repos",
            "GET, /api/v1/repos/available",
            "GET, /api/v1/uploads",
            "GET, /api/v1/claims",
            "POST, /api/v1/claims/5/analyze",
            "GET, /api/v1/jobs/1"})
    void studentOnlyEndpointsRejectStaff(String method, String path) throws Exception {
        for (Role staff : List.of(Role.FACULTY, Role.ADMIN)) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                            .request(HttpMethod.valueOf(method), path).with(as(staff)))
                    .andExpect(status().isForbidden());
        }
    }

    @ParameterizedTest(name = "{0} {1} without a token -> 401")
    @CsvSource({"GET, /api/v1/repos", "GET, /api/v1/claims/5/evidence", "GET, /api/v1/jobs/1"})
    void everythingNeedsAToken(String method, String path) throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .request(HttpMethod.valueOf(method), path)).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest(name = "{0} reads evidence as staff={1}")
    @CsvSource({"STUDENT, false", "FACULTY, true", "ADMIN, true"})
    void evidenceIsReadableByOwnerAndStaff(Role role, boolean staff) throws Exception {
        mvc.perform(get("/api/v1/claims/5/evidence").with(as(role))).andExpect(status().isOk());

        verify(claims).evidenceList(7L, staff, 5L);
    }

    @Test
    void repoSelectionValidatesTheName() throws Exception {
        mvc.perform(post("/api/v1/repos").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"../etc\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/repos").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"me/shop\"}"))
                .andExpect(status().isAccepted());
        verify(repos).select(eq(7L), any(), eq("me/shop"));
    }

    @Test
    void claimsNeedALevelAndSkill() throws Exception {
        mvc.perform(post("/api/v1/claims").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"skillCode\":\"java\",\"rawText\":\"Java\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void uploadsTakeAFileAndAKind() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "cert.pdf", "application/pdf", new byte[]{'%', 'P'});

        mvc.perform(multipart("/api/v1/uploads").file(file).param("kind", "CERTIFICATE").with(as(Role.STUDENT)))
                .andExpect(status().isCreated());
        mvc.perform(multipart("/api/v1/uploads").file(file).param("kind", "SELFIE").with(as(Role.STUDENT)))
                .andExpect(status().isBadRequest());
        verify(documents).upload(eq(7L), anyString(), eq(edu.sit.skillproof.document.Document.Kind.CERTIFICATE),
                eq("cert.pdf"), any());
    }

    @Test
    void githubCallbackNeedsCodeAndState() throws Exception {
        mvc.perform(post("/api/v1/github/oauth/callback").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"abc\"}"))
                .andExpect(status().isBadRequest());
    }
}
