package edu.sit.skillproof.resume;

import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.document.PdfText;
import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.skill.Skill;
import edu.sit.skillproof.skill.SkillRepository;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Resume check (D63): reads a resume PDF in memory and says which catalogue skills it names.
 * The file and its text are not stored, logged or sent to the LLM.
 */
@RestController
@RequestMapping("/api/v1/resume")
@PreAuthorize("hasRole('STUDENT')")
public class ResumeController {

    static final int MAX_PAGES = 5;

    public record ResumeView(int pages, int words, boolean githubLinked, int quantifiedLines,
                             List<ResumeAnalyzer.Found> skills) {
    }

    private final ConsentService consents;
    private final SkillRepository skills;

    public ResumeController(ConsentService consents, SkillRepository skills) {
        this.consents = consents;
        this.skills = skills;
    }

    @PostMapping(path = "/analyze", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResumeView analyse(@RequestParam("file") MultipartFile file, @AuthenticationPrincipal Jwt jwt)
            throws IOException {
        consents.requireActiveConsent(CurrentUser.id(jwt));
        if (file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "empty-file", "Empty file", "The uploaded file is empty.");
        }
        PdfText.Extracted pdf = PdfText.extract(file.getBytes(), MAX_PAGES);
        ResumeAnalyzer.Result result = ResumeAnalyzer.analyse(pdf.text(), catalogue());
        return new ResumeView(pdf.pages(), result.words(), result.githubLinked(), result.quantifiedLines(),
                result.skills());
    }

    private List<ResumeAnalyzer.SkillTerms> catalogue() {
        List<ResumeAnalyzer.SkillTerms> terms = new ArrayList<>();
        for (Skill s : skills.findAllByOrderByCategoryAscNameAsc()) {
            List<String> words = new ArrayList<>();
            words.add(s.getName());
            words.addAll(s.aliasList());
            terms.add(new ResumeAnalyzer.SkillTerms(s.getCode(), s.getName(), s.getCategory(), words));
        }
        return terms;
    }
}
