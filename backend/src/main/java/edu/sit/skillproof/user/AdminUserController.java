package edu.sit.skillproof.user;

import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.UserDtos.CreateStaffRequest;
import edu.sit.skillproof.user.UserDtos.UserView;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Admins create faculty and admin accounts (D4). */
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AccountService accounts;
    private final UserRepository users;

    public AdminUserController(AccountService accounts, UserRepository users) {
        this.accounts = accounts;
        this.users = users;
    }

    /** Staff accounts and how many students there are; student names and emails are not listed. */
    public record StaffList(java.util.List<UserView> staff, long students) {
    }

    @org.springframework.web.bind.annotation.GetMapping
    public StaffList staff() {
        return new StaffList(users.findByRoleInOrderByIdAsc(java.util.List.of(Role.FACULTY, Role.ADMIN)).stream()
                .map(UserView::of).toList(), users.countByRole(Role.STUDENT));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserView create(@Valid @RequestBody CreateStaffRequest request, @AuthenticationPrincipal Jwt jwt) {
        User admin = accounts.get(CurrentUser.id(jwt));
        return UserView.of(accounts.createStaff(request, admin.getPseudoId()));
    }
}
