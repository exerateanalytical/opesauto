package com.operator.transport.platform;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

/**
 * RFC 9457 Problem Details handler (no stack traces leaked to client).
 * Maps PostgreSQL exclusion constraint SQLSTATE 23P01 to 409 SEAT_UNAVAILABLE.
 */
@Component("transportProblemDetailsAdvice")
@RestControllerAdvice
public class ProblemDetailsExceptionHandler {

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleDataIntegrity(DataIntegrityViolationException ex) {
        Throwable root = ex;
        while (root.getCause() != null) {
            root = root.getCause();
        }
        if (root instanceof SQLException sqlEx && "23P01".equals(sqlEx.getSQLState())) {
            ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Requested seat segment is no longer available.");
            pd.setType(URI.create("https://transport-erp.local/problems/seat-unavailable"));
            pd.setTitle("Seat Unavailable");
            pd.setProperty("code", "SEAT_UNAVAILABLE");
            pd.setProperty("correlationId", UUID.randomUUID().toString());
            return pd;
        }
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Database integrity or version constraint rejected this mutation.");
        pd.setType(URI.create("https://transport-erp.local/problems/conflict"));
        pd.setTitle("Conflict");
        pd.setProperty("code", "DATA_CONFLICT");
        pd.setProperty("correlationId", UUID.randomUUID().toString());
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        List<String> errors = ex.getBindingResult().getFieldErrors().stream()
            .map(fe -> fe.getField() + ": " + fe.getDefaultMessage())
            .toList();
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, "Validation failed.");
        pd.setType(URI.create("https://transport-erp.local/problems/validation-failed"));
        pd.setTitle("Unprocessable Entity");
        pd.setProperty("code", "VALIDATION_ERROR");
        pd.setProperty("fieldErrors", errors);
        pd.setProperty("correlationId", UUID.randomUUID().toString());
        return pd;
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail handleResponseStatus(ResponseStatusException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(ex.getStatusCode(), ex.getReason() != null ? ex.getReason() : "Request rejected.");
        pd.setType(URI.create("https://transport-erp.local/problems/" + ex.getStatusCode().value()));
        pd.setTitle("Operation Rejected");
        pd.setProperty("code", "HTTP_" + ex.getStatusCode().value());
        pd.setProperty("correlationId", UUID.randomUUID().toString());
        return pd;
    }
}
