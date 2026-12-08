package edu.sit.skillproof.document;

import edu.sit.skillproof.audit.AuditService;
import edu.sit.skillproof.common.ApiExceptionHandler.ApiException;
import edu.sit.skillproof.config.IntakeProperties;
import edu.sit.skillproof.consent.ConsentService;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Certificate and report uploads (FR-EV-3). Their evidence is never above level 1 (V1 CHECK constraint). */
@Service
public class DocumentService {

    private static final int PREVIEW_CHARS = 280;

    private final DocumentRepository documents;
    private final ConsentService consents;
    private final AuditService audit;
    private final IntakeProperties.Limits limits;

    public DocumentService(DocumentRepository documents, ConsentService consents, AuditService audit,
                           IntakeProperties properties) {
        this.documents = documents;
        this.consents = consents;
        this.audit = audit;
        this.limits = properties.limits();
    }

    public record DocumentView(Long id, Document.Kind kind, String filename, int pages, int sizeBytes,
                               String textPreview, Instant uploadedAt) {
    }

    @Transactional
    public DocumentView upload(long userId, String actorPseudoId, Document.Kind kind, String originalName,
                               byte[] bytes) {
        consents.requireActiveConsent(userId);
        if (bytes.length == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "empty-file", "Empty file", "The uploaded file is empty.");
        }
        if (bytes.length > limits.maxUploadMb() * 1024 * 1024) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "file-too-large", "File too large",
                    "The limit is " + limits.maxUploadMb() + " MB.");
        }
        String hash = sha256(bytes);
        if (documents.existsByUserIdAndSha256(userId, hash)) {
            throw new ApiException(HttpStatus.CONFLICT, "duplicate-document", "Already uploaded",
                    "You have already uploaded this file.");
        }
        PdfText.Extracted extracted = PdfText.extract(bytes, limits.maxPdfPages());
        Document saved = documents.save(new Document(userId, kind, safeFilename(originalName), hash, bytes.length,
                extracted.pages(), extracted.text()));
        audit.record(actorPseudoId, "document", saved.getId(), "UPLOAD", null, Map.of("kind", kind.name()));
        return view(saved);
    }

    @Transactional(readOnly = true)
    public List<DocumentView> list(long userId) {
        return documents.findByUserIdOrderByCreatedAtDesc(userId).stream().map(DocumentService::view).toList();
    }

    @Transactional(readOnly = true)
    public List<Document> forAnalysis(long userId) {
        return documents.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional
    public void delete(long userId, String actorPseudoId, long documentId) {
        Document document = documents.findByIdAndUserId(documentId, userId).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND, "document-not-found", "Document not found",
                        "No document " + documentId + "."));
        documents.delete(document);
        audit.record(actorPseudoId, "document", documentId, "DELETE", Map.of("kind", document.getKind().name()), null);
    }

    /** Keeps only the last path segment and safe characters; never trusts the client's name. */
    static String safeFilename(String original) {
        String name = original == null ? "" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).replaceAll("[^\\w.() -]", "_").strip();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) {
            name = "document.pdf";
        }
        return name.length() > 255 ? name.substring(name.length() - 255) : name;
    }

    private static DocumentView view(Document d) {
        String text = d.getText();
        String preview = text.length() > PREVIEW_CHARS ? text.substring(0, PREVIEW_CHARS) + "…" : text;
        return new DocumentView(d.getId(), d.getKind(), d.getFilename(), d.getPages(), d.getSizeBytes(), preview,
                d.getCreatedAt());
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
