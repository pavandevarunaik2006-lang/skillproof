package edu.sit.skillproof.skill;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/skills")
public class SkillController {

    private final SkillRepository skills;

    public SkillController(SkillRepository skills) {
        this.skills = skills;
    }

    public record SkillView(Long id, String code, String name, String category) {
    }

    @GetMapping
    public List<SkillView> list() {
        return skills.findAllByOrderByCategoryAscNameAsc().stream()
                .map(s -> new SkillView(s.getId(), s.getCode(), s.getName(), s.getCategory()))
                .toList();
    }
}
