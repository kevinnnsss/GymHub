namespace GymHub.Domain.Exceptions;

public class DomainException(string message) : Exception(message);

public sealed class ConflictException(string message) : DomainException(message);

public sealed class UnauthorizedDomainException(string message) : DomainException(message);

public sealed class ForbiddenDomainException(string message) : DomainException(message);

public sealed class NotFoundDomainException(string message) : DomainException(message);
