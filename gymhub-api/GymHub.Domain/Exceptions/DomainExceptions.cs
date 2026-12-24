namespace GymHub.Domain.Exceptions;

public class DomainException(string message) : Exception(message);

public class ConflictException(string message) : DomainException(message);

public sealed class SessionFullException() : ConflictException("Buổi tập đã đủ chỗ.");

public sealed class UnauthorizedDomainException(string message) : DomainException(message);

public sealed class ForbiddenDomainException(string message) : DomainException(message);

public sealed class NotFoundDomainException(string message) : DomainException(message);
