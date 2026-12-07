package edu.sit.skillproof.common;

import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Turns domain exceptions into RFC 9457 problem details. */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    @ExceptionHandler(ApiException.class)
    ProblemDetail handleApiException(ApiException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(ex.getStatus(), ex.getMessage());
        problem.setType(URI.create("https://skillproof.local/problems/" + ex.getProblemType()));
        problem.setTitle(ex.getTitle());
        return problem;
    }

    /** Base class for errors the client can act on. */
    public static class ApiException extends RuntimeException {
        private final HttpStatus status;
        private final String problemType;
        private final String title;

        public ApiException(HttpStatus status, String problemType, String title, String detail) {
            super(detail);
            this.status = status;
            this.problemType = problemType;
            this.title = title;
        }

        public HttpStatus getStatus() {
            return status;
        }

        public String getProblemType() {
            return problemType;
        }

        public String getTitle() {
            return title;
        }
    }
}
