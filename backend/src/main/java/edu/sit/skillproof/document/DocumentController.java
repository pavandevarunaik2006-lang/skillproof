package edu.sit.skillproof.document;

import edu.sit.skillproof.security.CurrentUser;
import edu.sit.skillproof.user.AccountService;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** FR-EV-3: upload PDF certificates and project reports. */
@RestController
@RequestMapping("/api/v1/uploads")
@PreAuthorize("hasRole('STUDENT')")
public class DocumentController {

    private final DocumentService documents;
    private final AccountService accounts;

    public DocumentController(DocumentService documents, AccountService accounts) {
        this.documents = documents;
        this.accounts = accounts;
    }

    @GetMapping
    public List<DocumentService.DocumentView> list(@AuthenticationPrincipal Jwt jwt) {
        return documents.list(CurrentUser.id(jwt));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentService.DocumentView upload(@RequestParam("file") MultipartFile file,
                                               @RequestParam("kind") Document.Kind kind,
                                               @AuthenticationPrincipal Jwt jwt) throws IOException {
        long userId = CurrentUser.id(jwt);
        return documents.upload(userId, accounts.get(userId).getPseudoId(), kind, file.getOriginalFilename(),
                file.getBytes());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        long userId = CurrentUser.id(jwt);
        documents.delete(userId, accounts.get(userId).getPseudoId(), id);
    }
}
