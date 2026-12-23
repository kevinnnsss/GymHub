namespace GymHub.Domain.Enums;

public enum UserRole
{
    Member,
    Trainer,
    Admin
}

public enum MembershipStatus
{
    PendingPayment,
    Active,
    Expired
}

public enum BookingStatus
{
    Booked,
    Waitlisted,
    Cancelled,
    CheckedIn,
    NoShow
}
