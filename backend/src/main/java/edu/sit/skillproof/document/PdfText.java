package edu.sit.skillproof.document;

import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import java.io.IOException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;

/** Extracts the text layer of a PDF with Apache PDFBox. Scanned PDFs (images only) have none. */
public final class PdfText {

    public static final int MAX_TEXT_CHARS = 1_000_000;

    public record Extracted(String text, int pages) {
    }

    private PdfText() {
    }

    public static boolean looksLikePdf(byte[] bytes) {
        return bytes.length >= 5 && bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F'
                && bytes[4] == '-';
    }

    public static Extracted extract(byte[] bytes, int maxPages) {
        if (!looksLikePdf(bytes)) {
            throw unreadable("The file is not a PDF.");
        }
        try (PDDocument pdf = Loader.loadPDF(bytes)) {
            int pages = pdf.getNumberOfPages();
            if (pages > maxPages) {
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "pdf-too-long", "PDF too long",
                        "The PDF has " + pages + " pages; the limit is " + maxPages + ".");
            }
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String text = normalise(stripper.getText(pdf));
            if (text.isBlank()) {
                throw unreadable("No text found in the PDF. Scanned images cannot be read; upload a PDF with selectable text.");
            }
            return new Extracted(text.length() > MAX_TEXT_CHARS ? text.substring(0, MAX_TEXT_CHARS) : text, pages);
        } catch (InvalidPasswordException e) {
            throw unreadable("The PDF is password-protected. Upload an unprotected copy.");
        } catch (IOException e) {
            throw unreadable("The PDF could not be read. It may be damaged.");
        }
    }

    /** Unix line endings, no trailing spaces, at most one blank line in a row. */
    static String normalise(String text) {
        return text.replace("\r\n", "\n").replace('\r', '\n')
                .replaceAll("[ \\t]+\\n", "\n")
                .replaceAll("\\n{3,}", "\n\n")
                .strip();
    }

    private static ApiException unreadable(String detail) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "pdf-unreadable", "PDF not readable", detail);
    }
}
