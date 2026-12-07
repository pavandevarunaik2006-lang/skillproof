package edu.sit.skillproof.user;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.user.UserDtos.CreateStaffRequest;
import edu.sit.skillproof.user.UserDtos.RegisterRequest;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates accounts and checks passwords (FR-AC-1, D4). */
@Service
public class AccountService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;

    public AccountService(UserRepository users, PasswordEncoder passwordEncoder, AuditService audit) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
    }

    /** Public sign-up always creates a STUDENT; staff accounts come only from an admin. */
    @Transactional
    public User registerStudent(RegisterRequest request) {
        User user = create(request.email(), request.password(), Role.STUDENT, request.name(), blankToNull(request.usn()));
        audit.record(user.getPseudoId(), "user", user.getId(), "REGISTER", null, Map.of("role", user.getRole()));
        return user;
    }

    @Transactional
    public User createStaff(CreateStaffRequest request, String adminPseudoId) {
        if (request.role() == Role.STUDENT) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "invalid-role", "Invalid role",
                    "Students register themselves; admins create FACULTY or ADMIN accounts only.");
        }
        User user = create(request.email(), request.password(), request.role(), request.name(), null);
        audit.record(adminPseudoId, "user", user.getId(), "CREATE_STAFF", null, Map.of("role", user.getRole()));
        return user;
    }

    /** Used once at startup to seed the first admin from environment variables. */
    @Transactional
    public User createSeedAdmin(String email, String password, String name) {
        User user = create(email, password, Role.ADMIN, name, null);
        audit.record(null, "user", user.getId(), "SEED_ADMIN", null, Map.of("role", user.getRole()));
        return user;
    }

    @Transactional(readOnly = true)
    public User authenticate(String email, String password) {
        User user = users.findByEmailIgnoreCase(normalise(email)).orElse(null);
        if (user == null || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad-credentials", "Sign-in failed",
                    "Email or password is incorrect.");
        }
        return user;
    }

    @Transactional(readOnly = true)
    public User get(long userId) {
        return users.findById(userId).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED,
                "unknown-user", "Unknown user", "This account no longer exists."));
    }

    private User create(String email, String password, Role role, String name, String usn) {
        String normalisedEmail = normalise(email);
        if (users.existsByEmailIgnoreCase(normalisedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "email-taken", "Email already registered",
                    "An account with this email already exists.");
        }
        User user = new User(normalisedEmail, passwordEncoder.encode(password), role, name.trim(), usn);
        return users.save(user);
    }

    private static String normalise(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim().toUpperCase(Locale.ROOT);
    }
}
