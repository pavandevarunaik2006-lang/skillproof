package edu.sit.skillproof;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.lang.reflect.Constructor;
import org.springframework.test.util.ReflectionTestUtils;

/** Test helpers. Builds JPA entities for unit tests without a database: the protected constructor, an id, fields. */
public final class TestEntities {

    private TestEntities() {
    }

    public static <T> T entity(Class<T> type, long id, Object... fieldsAndValues) {
        try {
            Constructor<T> constructor = type.getDeclaredConstructor();
            constructor.setAccessible(true);
            T value = constructor.newInstance();
            ReflectionTestUtils.setField(value, "id", id);
            for (int i = 0; i < fieldsAndValues.length; i += 2) {
                ReflectionTestUtils.setField(value, (String) fieldsAndValues[i], fieldsAndValues[i + 1]);
            }
            return value;
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Asserts that the call fails with an RFC 9457 problem of this type. */
    public static void assertProblem(Runnable call, String problemType) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getProblemType()).isEqualTo(problemType));
    }
}
