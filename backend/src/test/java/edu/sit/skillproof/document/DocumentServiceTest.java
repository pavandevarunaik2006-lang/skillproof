package edu.sit.skillproof.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.consent.ConsentService;
import edu.sit.skillproof.intake.TestIntake;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;

class DocumentServiceTest {

    DocumentRepository repository = mock(DocumentRepository.class);
    ConsentService consents = mock(ConsentService.class);
    AuditService audit = mock(AuditService.class);
    DocumentService service = new DocumentService(repository, consents, audit, TestIntake.properties());

    @Test
    void storesTheExtractedTextNotThePdf() throws Exception {
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));

        DocumentService.DocumentView view = service.upload(7, "p", Document.Kind.CERTIFICATE, "C:\\Users\\me\\cert.pdf",
                PdfFixtures.pdf(1, "Python for Everybody"));

        assertThat(view.filename()).isEqualTo("cert.pdf");
        assertThat(view.textPreview()).contains("Python for Everybody");
        verify(audit).record(eq("p"), eq("document"), any(), eq("UPLOAD"), any(), any());
    }

    @Test
    void uploadNeedsConsent() {
        doThrow(new ApiException(HttpStatus.FORBIDDEN, "consent-required", "t", "d")).when(consents).requireActiveConsent(7);

        assertThatThrownBy(() -> service.upload(7, "p", Document.Kind.REPORT, "r.pdf", new byte[]{1}))
                .hasMessage("d");
        verify(repository, never()).save(any());
    }

    @Test
    void duplicatesAreRejected() throws Exception {
        when(repository.existsByUserIdAndSha256(anyLong(), anyString())).thenReturn(true);

        assertThatThrownBy(() -> service.upload(7, "p", Document.Kind.REPORT, "r.pdf", PdfFixtures.pdf(1, "x")))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("duplicate-document"));
    }

    @Test
    void emptyAndOversizedFilesAreRejected() {
        assertThatThrownBy(() -> service.upload(7, "p", Document.Kind.REPORT, "r.pdf", new byte[0]))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("empty-file"));
        assertThatThrownBy(() -> service.upload(7, "p", Document.Kind.REPORT, "r.pdf", new byte[10 * 1024 * 1024 + 1]))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("file-too-large"));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', nullValues = "NULL", value = {
            "report.pdf|report.pdf",
            "../../etc/passwd|passwd",
            "C:\\\\docs\\\\My Cert (1).pdf|My Cert (1).pdf",
            "naïve<script>.pdf|na_ve_script_.pdf",
            "..|document.pdf",
            "NULL|document.pdf"})
    void filenamesAreSanitised(String original, String expected) {
        assertThat(DocumentService.safeFilename(original)).isEqualTo(expected);
    }

    @Test
    void studentsCanOnlyDeleteTheirOwnDocuments() {
        assertThatThrownBy(() -> service.delete(7, "p", 99))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
