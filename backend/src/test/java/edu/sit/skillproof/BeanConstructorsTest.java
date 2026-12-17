package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.lang.reflect.Constructor;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.stereotype.Component;

/**
 * Spring can only pick a constructor on its own when a bean has exactly one, or one marked
 * {@code @Autowired}. The full context only starts in the Docker tests, so this check runs the
 * same rule without a database and fails fast on any machine.
 */
class BeanConstructorsTest {

    @Test
    void everyBeanHasOneConstructorSpringCanChoose() throws IOException, ClassNotFoundException {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Component.class));

        List<String> ambiguous = new ArrayList<>();
        for (var definition : scanner.findCandidateComponents("edu.sit.skillproof")) {
            Class<?> type = Class.forName(definition.getBeanClassName());
            Constructor<?>[] constructors = type.getDeclaredConstructors();
            long autowired = Arrays.stream(constructors).filter(c -> c.isAnnotationPresent(Autowired.class)).count();
            if (constructors.length > 1 && autowired != 1) {
                ambiguous.add(type.getSimpleName());
            }
        }

        assertThat(ambiguous).as("beans with several constructors and no single @Autowired one").isEmpty();
    }
}
