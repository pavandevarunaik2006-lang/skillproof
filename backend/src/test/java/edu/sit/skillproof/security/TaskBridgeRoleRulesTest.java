package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.graph.SkillGraphController;
import edu.sit.skillproof.graph.SkillGraphService;
import edu.sit.skillproof.taskbridge.TaskBridgeController;
import edu.sit.skillproof.taskbridge.TaskBridgeService;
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

/** NFR-4 for M4: anyone signed in sees the graph and roles; gap reports and challenges are students only. */
@WebMvcTest(controllers = {SkillGraphController.class, TaskBridgeController.class})
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class TaskBridgeRoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    SkillGraphService graph;
    @MockitoBean
    TaskBridgeService taskBridge;

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/taskbridge/roles/backend-developer/gap",
            "GET, /api/v1/taskbridge/skills/sql/challenges?language=python",
            "POST, /api/v1/taskbridge/skills/sql/challenges",
            "GET, /api/v1/taskbridge/challenges/3",
            "POST, /api/v1/taskbridge/challenges/3/attempts"})
    void onlyStudentsUseTaskBridge(String method, String path) throws Exception {
        for (Role staff : new Role[] {Role.FACULTY, Role.ADMIN}) {
            mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path).with(as(staff))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path)).andExpect(status().isUnauthorized());
    }

    @Test
    void everyoneSignedInSeesTheGraphAndRoles() throws Exception {
        for (Role role : Role.values()) {
            mvc.perform(get("/api/v1/skills/graph").with(as(role))).andExpect(status().isOk());
            mvc.perform(get("/api/v1/taskbridge/roles").with(as(role))).andExpect(status().isOk());
        }
        verify(graph).graph(7L);   // only the student's call asks for claim states
        verify(graph, org.mockito.Mockito.times(2)).graph(null);
    }

    @Test
    void anUnknownLanguageIsRejectedBeforeTheService() throws Exception {
        mvc.perform(post("/api/v1/taskbridge/skills/sql/challenges").with(as(Role.STUDENT))
                .contentType(MediaType.APPLICATION_JSON).content("{\"language\":\"ruby\"}"))
                .andExpect(status().isBadRequest());
        verify(taskBridge, never()).request(anyLong(), anyString(), anyString());
    }

    @Test
    void anEmptyAttemptIsRejected() throws Exception {
        mvc.perform(post("/api/v1/taskbridge/challenges/3/attempts").with(as(Role.STUDENT))
                .contentType(MediaType.APPLICATION_JSON).content("{\"content\":\"  \"}"))
                .andExpect(status().isBadRequest());
    }
}
