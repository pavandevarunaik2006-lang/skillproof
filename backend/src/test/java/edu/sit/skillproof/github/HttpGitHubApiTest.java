package edu.sit.skillproof.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.intake.TestIntake;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class HttpGitHubApiTest {

    MockRestServiceServer server;
    HttpGitHubApi api;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        api = new HttpGitHubApi(TestIntake.properties(), builder);
    }

    @Test
    void exchangesTheCodeForTokens() {
        server.expect(requestTo("https://github.test/login/oauth/access_token"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("code=abc")))
                .andRespond(withSuccess("""
                        {"access_token":"ghu_1","expires_in":28800,"refresh_token":"ghr_1","refresh_token_expires_in":15897600}
                        """, MediaType.APPLICATION_JSON));

        assertThat(api.exchangeCode("abc")).isEqualTo(new GitHubApi.TokenGrant("ghu_1", 28800L, "ghr_1", 15897600L));
    }

    @Test
    void aBadCodeIsAClearError() {
        server.expect(requestTo("https://github.test/login/oauth/access_token"))
                .andRespond(withSuccess("{\"error\":\"bad_verification_code\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> api.exchangeCode("old"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-authorization-failed"));
    }

    @Test
    void listsReposAcrossInstallationsAndPages() {
        server.expect(requestTo("https://api.github.test/user/installations?per_page=100"))
                .andExpect(header("Authorization", "Bearer tok"))
                .andRespond(withSuccess("{\"installations\":[{\"id\":5}]}", MediaType.APPLICATION_JSON));
        String fullPage = IntStream.range(0, 100)
                .mapToObj(i -> "{\"id\":" + i + ",\"full_name\":\"me/r" + i + "\",\"default_branch\":\"main\",\"size\":10}")
                .collect(Collectors.joining(",", "{\"repositories\":[", "]}"));
        server.expect(requestTo("https://api.github.test/user/installations/5/repositories?per_page=100&page=1"))
                .andRespond(withSuccess(fullPage, MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://api.github.test/user/installations/5/repositories?per_page=100&page=2"))
                .andRespond(withSuccess("""
                        {"repositories":[{"id":200,"full_name":"me/last","default_branch":"dev","size":2048,"private":true}]}
                        """, MediaType.APPLICATION_JSON));

        var repos = api.accessibleRepos("tok");

        assertThat(repos).hasSize(101);
        assertThat(repos.get(100)).isEqualTo(new GitHubApi.GitHubRepo(200, "me/last", "dev", 2048, true, ""));
        server.verify();
    }

    @Test
    void missingEmailPermissionGivesAnEmptyList() {
        server.expect(requestTo("https://api.github.test/user/emails")).andRespond(withStatus(HttpStatus.FORBIDDEN));

        assertThat(api.verifiedEmails("tok")).isEmpty();
    }

    @Test
    void onlyVerifiedEmailsAreUsed() {
        server.expect(requestTo("https://api.github.test/user/emails")).andRespond(withSuccess("""
                [{"email":"a@x.edu","verified":true},{"email":"b@x.edu","verified":false}]
                """, MediaType.APPLICATION_JSON));

        assertThat(api.verifiedEmails("tok")).containsExactly("a@x.edu");
    }

    @Test
    void aRevokedTokenAsksToReconnect() {
        server.expect(requestTo("https://api.github.test/user")).andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> api.currentUser("tok"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("github-reconnect"));
    }

    @Test
    void gitHubOutagesAreBadGateway() {
        server.expect(requestTo("https://api.github.test/user")).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        assertThatThrownBy(() -> api.currentUser("tok"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    @Test
    void readsAPublicRepoAnonymously() {
        server.expect(requestTo("https://api.github.test/repos/octo/notes"))
                .andRespond(withSuccess("{\"id\":9,\"full_name\":\"octo/notes\",\"default_branch\":\"dev\",\"size\":300,\"private\":false}",
                        org.springframework.http.MediaType.APPLICATION_JSON));

        GitHubApi.GitHubRepo repo = api.publicRepo("octo", "notes");

        assertThat(repo.fullName()).isEqualTo("octo/notes");
        assertThat(repo.defaultBranch()).isEqualTo("dev");
        server.verify();
    }

    @Test
    void aMissingPublicRepoIsANotFoundProblem() {
        server.expect(requestTo("https://api.github.test/repos/octo/gone")).andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatThrownBy(() -> api.publicRepo("octo", "gone"))
                .isInstanceOfSatisfying(edu.sit.skillproof.common.ApiExceptionHandler.ApiException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void collectsDistinctCommitEmailsForALogin() {
        server.expect(requestTo("https://api.github.test/repos/octo/notes/commits?author=octo&per_page=100"))
                .andRespond(withSuccess("[{\"commit\":{\"author\":{\"email\":\"a@x.edu\"}}},"
                        + "{\"commit\":{\"author\":{\"email\":\"a@x.edu\"}}},{\"commit\":{\"author\":{\"email\":\"b@x.edu\"}}}]",
                        org.springframework.http.MediaType.APPLICATION_JSON));

        assertThat(api.publicCommitEmails("octo", "notes", "octo")).containsExactly("a@x.edu", "b@x.edu");
    }
}
