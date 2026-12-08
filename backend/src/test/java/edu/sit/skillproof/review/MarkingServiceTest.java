package edu.sit.skillproof.review;

import static edu.sit.skillproof.TestEntities.entity;
import static edu.sit.skillproof.TestEntities.assertProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.claim.Claim;
import edu.sit.skillproof.claim.ClaimRepository;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import edu.sit.skillproof.user.UserRepository;
import edu.sit.skillproof.viva.VivaAnswer;
import edu.sit.skillproof.viva.VivaAnswerRepository;
import edu.sit.skillproof.viva.VivaQuestion;
import edu.sit.skillproof.viva.VivaQuestionRepository;
import edu.sit.skillproof.viva.VivaSession;
import edu.sit.skillproof.viva.VivaSessionRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** FR-FR-3: blind double-marking. Markers never see the LLM grade or who the student is. */
class MarkingServiceTest {

    AnswerMarkRepository marks = mock(AnswerMarkRepository.class);
    VivaAnswerRepository answers = mock(VivaAnswerRepository.class);
    VivaQuestionRepository questions = mock(VivaQuestionRepository.class);
    VivaSessionRepository sessions = mock(VivaSessionRepository.class);
    ClaimRepository claims = mock(ClaimRepository.class);
    SkillRepository skills = mock(SkillRepository.class);
    UserRepository users = mock(UserRepository.class);
    AuditService audit = mock(AuditService.class);

    MarkingService service = new MarkingService(marks, answers, questions, sessions, claims, skills, users, audit,
            new TransactionTemplate(mock(PlatformTransactionManager.class)));

    VivaAnswer answer = entity(VivaAnswer.class, 80, "questionId", 40L, "answerText", "It joins orders to users.",
            "gradeStatus", VivaAnswer.GradeStatus.GRADED, "llmScore", 3, "llmQuote", "joins orders",
            "llmRationale", "Refers to the code.");
    VivaSession session = entity(VivaSession.class, 30, "claimId", 7L, "mode", VivaSession.Mode.ASSESSED,
            "status", VivaSession.Status.FINISHED);

    @BeforeEach
    void setUp() {
        when(answers.findById(80L)).thenReturn(Optional.of(answer));
        when(questions.findById(40L)).thenReturn(Optional.of(entity(VivaQuestion.class, 40, "sessionId", 30L,
                "promptText", "Why the JOIN?", "filePath", "db.py", "lineStart", 3, "lineEnd", 9,
                "snippetText", "SELECT ...", "snippetStart", 1, "rubricJson", VivaQuestion.RUBRIC_JSON)));
        when(sessions.findById(30L)).thenReturn(Optional.of(session));
        when(claims.findById(7L)).thenReturn(Optional.of(entity(Claim.class, 7, "skillId", 2L)));
        when(skills.findById(2L)).thenReturn(Optional.of(entity(Skill.class, 2, "name", "SQL")));
        when(marks.save(any())).thenAnswer(i -> {
            AnswerMark m = i.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 1L);
            return m;
        });
    }

    @Test
    void theItemHidesTheGradeAndTheStudent() {
        when(marks.findMarkable(eq(9L), eq(2L), any())).thenReturn(List.of(answer));

        MarkingService.MarkItem item = service.next(9).orElseThrow();

        assertThat(item.answer()).isEqualTo("It joins orders to users.");
        assertThat(item.skillName()).isEqualTo("SQL");
        assertThat(item.toString()).doesNotContain("Refers to the code").doesNotContain("joins orders,")
                .doesNotContain("llm");
        assertThat(MarkingService.MarkItem.class.getRecordComponents())
                .extracting(c -> c.getName()).doesNotContain("llmScore", "studentRef", "userId");
    }

    @Test
    void nothingLeftToMark() {
        when(marks.findMarkable(eq(9L), eq(2L), any())).thenReturn(List.of());

        assertThat(service.next(9)).isEmpty();
    }

    @Test
    void aMarkIsStoredOncePerReviewer() {
        service.mark(9, 80, 2, "  ok  ");
        verify(audit).record(any(), eq("answer_mark"), eq(1L), eq("MARK"), any(), any());

        when(marks.existsByAnswerIdAndReviewerId(80L, 9L)).thenReturn(true);
        assertProblem(() -> service.mark(9, 80, 2, null), "already-marked");
    }

    @Test
    void onlyFinishedAssessedAnswersWithFewerThanTwoMarks() {
        when(marks.countByAnswerId(80L)).thenReturn(2L);
        assertProblem(() -> service.mark(9, 80, 1, null), "not-markable");

        when(marks.countByAnswerId(80L)).thenReturn(0L);
        ReflectionTestUtils.setField(session, "mode", VivaSession.Mode.PRACTICE);
        assertProblem(() -> service.mark(9, 80, 1, null), "not-markable");

        assertProblem(() -> service.mark(9, 80, 4, null), "mark-score");
        verify(marks, never()).save(any());
    }

    @Test
    void statsCountSingleAndDoubleMarkedAnswers() {
        when(marks.countByReviewerId(9L)).thenReturn(12L);
        when(marks.countAnswersWithMarks(1)).thenReturn(30L);
        when(marks.countAnswersWithMarks(2)).thenReturn(11L);

        assertThat(service.stats(9)).isEqualTo(new MarkingService.Stats(12, 30, 11, 2));
        verify(marks, never()).countByAnswerId(anyLong());
    }
}
