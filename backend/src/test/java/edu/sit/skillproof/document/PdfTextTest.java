package edu.sit.skillproof.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

/** FR-EV-3: text is extracted from uploaded PDFs. */
class PdfTextTest {

    @Test
    void extractsTextAndPageCount() throws Exception {
        PdfText.Extracted extracted = PdfText.extract(PdfFixtures.pdf(2, "Certificate of Completion", "Java Programming"), 10);

        assertThat(extracted.pages()).isEqualTo(2);
        assertThat(extracted.text()).contains("Certificate of Completion").contains("Java Programming");
    }

    @Test
    void rejectsFilesThatAreNotPdfs() {
        assertThatThrownBy(() -> PdfText.extract("hello".getBytes(StandardCharsets.UTF_8), 10))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("pdf-unreadable"));
    }

    @Test
    void rejectsPdfsWithoutText() throws Exception {
        byte[] scanned = PdfFixtures.pdf(1);

        assertThatThrownBy(() -> PdfText.extract(scanned, 10)).hasMessageContaining("No text found");
    }

    @Test
    void rejectsPasswordProtectedPdfs() throws Exception {
        byte[] locked = PdfFixtures.encryptedPdf("Secret");

        assertThatThrownBy(() -> PdfText.extract(locked, 10)).hasMessageContaining("password-protected");
    }

    @Test
    void rejectsPdfsOverThePageLimit() throws Exception {
        byte[] longPdf = PdfFixtures.pdf(3, "x");

        assertThatThrownBy(() -> PdfText.extract(longPdf, 2))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getProblemType()).isEqualTo("pdf-too-long"));
    }

    @Test
    void damagedPdfsAreRejected() {
        assertThatThrownBy(() -> PdfText.extract("%PDF-1.7 truncated".getBytes(StandardCharsets.UTF_8), 10))
                .hasMessageContaining("could not be read");
    }

    @Test
    void normalisesWhitespace() {
        assertThat(PdfText.normalise("a\r\nb")).isEqualTo("a\nb");
        assertThat(PdfText.normalise("a   \nb")).isEqualTo("a\nb");
        assertThat(PdfText.normalise("a\n\n\n\nb")).isEqualTo("a\n\nb");
        assertThat(PdfText.normalise("  padded  ")).isEqualTo("padded");
    }
}
