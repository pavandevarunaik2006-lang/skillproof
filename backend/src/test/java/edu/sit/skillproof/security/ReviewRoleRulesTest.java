package edu.sit.skillproof.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import edu.sit.skillproof.common.ApiExceptionHandler;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.review.EvidenceCardService;
import edu.sit.skillproof.review.MarkingService;
import edu.sit.skillproof.review.Review;
import edu.sit.skillproof.review.ReviewController;
import edu.sit.skillproof.review.ReviewService;
import edu.sit.skillproof.user.AccountService;
import edu.sit.skillproof.user.DataDeletionService;
import edu.sit.skillproof.user.MeController;
import edu.sit.skillproof.user.Role;
import java.util.Optional;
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

/** NFR-4 for M3: students appeal and delete; only faculty and admins review and mark. */
@WebMvcTest(controllers = {ReviewController.class, MeController.class})
@Import({SecurityConfig.class, ApiExceptionHandler.class})
@TestPropertySource(properties = "skillproof.jwt.secret=test-secret-that-is-at-least-32-characters-long")
class ReviewRoleRulesTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    EvidenceCardService cards;
    @MockitoBean
    ReviewService reviews;
    @MockitoBean
    MarkingService marking;
    @MockitoBean
    AccountService accounts;
    @MockitoBean
    ConsentService consents;
    @MockitoBean
    DataDeletionService deletion;

    static JwtRequestPostProcessor as(Role role) {
        return jwt().jwt(j -> j.subject("7").claim("role", role.name()))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({
            "GET, /api/v1/review/queue",
            "GET, /api/v1/review/verdicts/3",
            "POST, /api/v1/review/verdicts/3/decision",
            "POST, /api/v1/review/answers/3/score",
            "POST, /api/v1/review/vivas/3/extend-time",
            "GET, /api/v1/marking/next",
            "GET, /api/v1/marking/stats",
            "POST, /api/v1/marking/answers/3"})
    void studentsCannotReviewOrMark(String method, String path) throws Exception {
        mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path).with(as(Role.STUDENT))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path)).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest(name = "{0} {1}")
    @CsvSource({"POST, /api/v1/verdicts/3/appeal", "DELETE, /api/v1/me/data"})
    void onlyStudentsAppealOrDeleteTheirData(String method, String path) throws Exception {
        for (Role staff : new Role[] {Role.FACULTY, Role.ADMIN}) {
            mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(method), path).with(as(staff))
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void aDecisionNeedsANote() throws Exception {
        mvc.perform(post("/api/v1/review/verdicts/3/decision").with(as(Role.FACULTY))
                .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"CONFIRM\",\"note\":\" \"}"))
                .andExpect(status().isBadRequest());
        verify(reviews, never()).decide(anyLong(), anyLong(), any(), any(), any());

        mvc.perform(post("/api/v1/review/verdicts/3/decision").with(as(Role.FACULTY))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"action\":\"CONFIRM\",\"note\":\"Answers match the code.\"}"))
                .andExpect(status().isOk());
        verify(reviews).decide(7L, 3L, Review.Action.CONFIRM, null, "Answers match the code.");
    }

    @Test
    void scoresStayOnTheRubric() throws Exception {
        mvc.perform(post("/api/v1/marking/answers/3").with(as(Role.FACULTY)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"score\":4}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/review/answers/3/score").with(as(Role.ADMIN)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"score\":-1}")).andExpect(status().isBadRequest());
    }

    @Test
    void nothingToMarkIsNoContent() throws Exception {
        when(marking.next(7L)).thenReturn(Optional.empty());

        mvc.perform(get("/api/v1/marking/next").with(as(Role.FACULTY))).andExpect(status().isNoContent());
    }

    @Test
    void deletionPassesTheConfirmationWord() throws Exception {
        mvc.perform(delete("/api/v1/me/data").with(as(Role.STUDENT)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirm\":\"DELETE\"}")).andExpect(status().isOk());
        verify(deletion).deleteAll(7L, "DELETE");
    }
}
