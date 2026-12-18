package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.consent.ConsentController;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.skill.SkillController;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.AccountService;
import edu.sit.skillproof.user.AdminUserController;
import edu.sit.skillproof.user.Role;
import edu.sit.skillproof.user.User;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Role checks on every protected endpoint (FR-AC-1, NFR-4), tested at the HTTP layer. */
@WebMvcTest(controllers = {AdminUserController.class, ConsentController.class, SkillController.class,
        edu.sit.skillproof.audit.AuditController.class, edu.sit.skillproof.resume.ResumeController.class})
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class RoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    AccountService accounts;

    @MockitoBean
    ConsentService consents;

    @MockitoBean
    SkillRepository skills;

    @MockitoBean
    edu.sit.skillproof.user.UserRepository users;

    @MockitoBean
    edu.sit.skillproof.audit.AuditLogRepository auditEntries;

    @Test
    void onlyStudentsCanAnalyseAResume() throws Exception {
        var pdf = new org.springframework.mock.web.MockMultipartFile("file", "cv.pdf", "application/pdf", new byte[] {1});
        for (Role role : new Role[] {Role.FACULTY, Role.ADMIN}) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart("/api/v1/resume/analyze")
                            .file(pdf).with(as(role)).with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf()))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        }
    }

    @Test
    void onlyAdminsCanListStaffOrReadTheAuditLog() throws Exception {
        for (Role role : new Role[] {Role.STUDENT, Role.FACULTY}) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/admin/users").with(as(role)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/admin/audit").with(as(role)))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        }
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/admin/audit").with(as(Role.ADMIN)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/admin/users").with(as(Role.ADMIN)))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    }

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Test
    void requestsWithoutATokenAreRejected() throws Exception {
        mvc.perform(get("/api/v1/skills")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/consents/current")).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest(name = "{0} creating staff -> {1}")
    @CsvSource({"STUDENT, 403", "FACULTY, 403", "ADMIN, 201"})
    void onlyAdminsCreateStaffAccounts(Role role, int expectedStatus) throws Exception {
        User admin = new User("admin@example.com", "hash", Role.ADMIN, "Admin", null);
        User created = new User("prof@example.com", "hash", Role.FACULTY, "Prof", null);
        when(accounts.get(anyLong())).thenReturn(admin);
        when(accounts.createStaff(any(), anyString())).thenReturn(created);

        mvc.perform(post("/api/v1/admin/users").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"prof@example.com","password":"correct-horse-1","name":"Prof","role":"FACULTY"}
                                """))
                .andExpect(status().is(expectedStatus));
    }

    @ParameterizedTest(name = "{0} reading consent -> {1}")
    @CsvSource({"STUDENT, 200", "FACULTY, 403", "ADMIN, 403"})
    void onlyStudentsUseTheConsentEndpoints(Role role, int expectedStatus) throws Exception {
        when(consents.currentVersion()).thenReturn("2026-12-v1");
        when(consents.currentScope()).thenReturn("github-read");

        mvc.perform(get("/api/v1/consents/current").with(as(role)))
                .andExpect(status().is(expectedStatus));
    }

    @Test
    void anySignedInRoleCanReadTheSkillList() throws Exception {
        when(skills.findAllByOrderByCategoryAscNameAsc()).thenReturn(List.of());

        for (Role role : Role.values()) {
            mvc.perform(get("/api/v1/skills").with(as(role))).andExpect(status().isOk());
        }
    }

    @Test
    void invalidStaffRequestReturnsProblemDetails() throws Exception {
        mvc.perform(post("/api/v1/admin/users").with(as(Role.ADMIN))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"not-an-email\",\"password\":\"short\",\"name\":\"\",\"role\":\"FACULTY\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }
}
