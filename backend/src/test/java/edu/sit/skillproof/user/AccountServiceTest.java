package edu.sit.skillproof.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.user.UserDtos.CreateStaffRequest;
import edu.sit.skillproof.user.UserDtos.RegisterRequest;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AccountServiceTest {

    @Mock
    UserRepository users;

    @Mock
    AuditService audit;

    final PasswordEncoder encoder = new BCryptPasswordEncoder(4);

    AccountService service;

    @BeforeEach
    void setUp() {
        service = new AccountService(users, encoder, audit);
    }

    @Test
    void registerAlwaysCreatesStudentWithHashedPasswordAndNormalisedEmail() {
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User user = service.registerStudent(new RegisterRequest(" Asha@Example.COM ", "correct-horse-1", "Asha", "4sn23cs001"));

        assertThat(user.getRole()).isEqualTo(Role.STUDENT);
        assertThat(user.getEmail()).isEqualTo("asha@example.com");
        assertThat(user.getUsn()).isEqualTo("4SN23CS001");
        assertThat(user.getPasswordHash()).isNotEqualTo("correct-horse-1");
        assertThat(encoder.matches("correct-horse-1", user.getPasswordHash())).isTrue();
        assertThat(user.getPseudoId()).hasSize(36);
        verify(audit).record(eq(user.getPseudoId()), eq("user"), any(), eq("REGISTER"), eq(null), any());
    }

    @Test
    void blankUsnIsStoredAsNull() {
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User user = service.registerStudent(new RegisterRequest("b@example.com", "correct-horse-1", "B", "  "));

        assertThat(user.getUsn()).isNull();
    }

    @Test
    void duplicateEmailIsRejectedWithConflict() {
        when(users.existsByEmailIgnoreCase("asha@example.com")).thenReturn(true);

        assertThatThrownBy(() -> service.registerStudent(
                new RegisterRequest("asha@example.com", "correct-horse-1", "Asha", null)))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(HttpStatus.CONFLICT);
        verify(users, never()).save(any());
    }

    @Test
    void adminCannotCreateStudentAccounts() {
        assertThatThrownBy(() -> service.createStaff(
                new CreateStaffRequest("s@example.com", "correct-horse-1", "S", Role.STUDENT), "admin-pseudo"))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void adminCreatesFacultyAndIsRecordedAsActor() {
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User faculty = service.createStaff(
                new CreateStaffRequest("prof@example.com", "correct-horse-1", "Prof", Role.FACULTY), "admin-pseudo");

        assertThat(faculty.getRole()).isEqualTo(Role.FACULTY);
        verify(audit).record(eq("admin-pseudo"), eq("user"), any(), eq("CREATE_STAFF"), eq(null), any());
    }

    @Test
    void authenticateAcceptsCorrectPassword() {
        User stored = new User("asha@example.com", encoder.encode("correct-horse-1"), Role.STUDENT, "Asha", null);
        when(users.findByEmailIgnoreCase("asha@example.com")).thenReturn(Optional.of(stored));

        assertThat(service.authenticate("Asha@example.com", "correct-horse-1")).isSameAs(stored);
    }

    @Test
    void authenticateGivesTheSameErrorForWrongPasswordAndUnknownEmail() {
        User stored = new User("asha@example.com", encoder.encode("correct-horse-1"), Role.STUDENT, "Asha", null);
        when(users.findByEmailIgnoreCase("asha@example.com")).thenReturn(Optional.of(stored));
        when(users.findByEmailIgnoreCase("nobody@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.authenticate("asha@example.com", "wrong-password"))
                .hasMessage("Email or password is incorrect.");
        assertThatThrownBy(() -> service.authenticate("nobody@example.com", "whatever"))
                .hasMessage("Email or password is incorrect.");
        verify(users, never()).existsByEmailIgnoreCase(anyString());
    }
}
