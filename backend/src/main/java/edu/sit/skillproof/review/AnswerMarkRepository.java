package edu.sit.skillproof.review;

import edu.sit.skillproof.viva.VivaAnswer;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AnswerMarkRepository extends JpaRepository<AnswerMark, Long> {

    boolean existsByAnswerIdAndReviewerId(long answerId, long reviewerId);

    long countByReviewerId(long reviewerId);

    long countByAnswerId(long answerId);

    /**
     * FR-FR-3: answers from finished assessed vivas whose grade is settled, that this reviewer has not
     * marked and that have fewer than {@code maxMarks} marks, oldest first.
     */
    @Query("""
            select a from VivaAnswer a, VivaQuestion q, VivaSession s
            where a.questionId = q.id and q.sessionId = s.id
              and s.mode = edu.sit.skillproof.viva.VivaSession.Mode.ASSESSED
              and s.status = edu.sit.skillproof.viva.VivaSession.Status.FINISHED
              and a.gradeStatus <> edu.sit.skillproof.viva.VivaAnswer.GradeStatus.PENDING
              and not exists (select m from AnswerMark m where m.answerId = a.id and m.reviewerId = :reviewerId)
              and (select count(m2) from AnswerMark m2 where m2.answerId = a.id) < :maxMarks
            order by a.id asc""")
    List<VivaAnswer> findMarkable(long reviewerId, long maxMarks, Pageable page);

    /** How many answers have at least {@code count} marks. */
    @Query("""
            select count(distinct m.answerId) from AnswerMark m
            where (select count(m2) from AnswerMark m2 where m2.answerId = m.answerId) >= :count""")
    long countAnswersWithMarks(long count);
}
