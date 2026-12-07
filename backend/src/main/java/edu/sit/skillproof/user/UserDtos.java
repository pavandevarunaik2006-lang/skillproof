package edu.sit.skillproof.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request and response bodies for accounts. */
public final class UserDtos {

    private UserDtos() {
    }

    public record RegisterRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 10, max = 72, message = "must be 10 to 72 characters") String password,
            @NotBlank @Size(max = 120) String name,
            @Size(max = 20) @Pattern(regexp = "^[A-Za-z0-9]*$", message = "letters and digits only") String usn) {
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {
    }

    public record CreateStaffRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 10, max = 72, message = "must be 10 to 72 characters") String password,
            @NotBlank @Size(max = 120) String name,
            @NotNull Role role) {
    }

    public record TokenResponse(String accessToken, String tokenType, long expiresInSeconds, UserView user) {
    }

    public record UserView(Long id, String email, String name, Role role) {
        public static UserView of(User user) {
            return new UserView(user.getId(), user.getEmail(), user.getName(), user.getRole());
        }
    }

    public record MeResponse(UserView user, boolean consentGranted, String consentVersion) {
    }
}
