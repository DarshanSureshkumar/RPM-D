package com.rpmdscheduling.security;

import java.util.List;
import java.util.Map;

public final class RolePermissions {
    private RolePermissions() {}

    public static final Map<String, List<String>> BY_ROLE = Map.of(
        "SUPER_ADMIN", List.of(
            "provider.verify", "service.approve", "booking.manage", "refund.approve",
            "payout.process", "commission.manage", "settings.manage", "admin.manage"
        ),
        "OPERATIONS_ADMIN", List.of("provider.verify", "service.approve", "booking.manage"),
        "FINANCE_ADMIN", List.of("refund.approve", "payout.process", "commission.manage"),
        "SUPPORT_ADMIN", List.of("booking.manage"),
        "PROVIDER", List.of("service.create", "booking.respond", "availability.manage"),
        "CUSTOMER", List.of("booking.create", "review.create", "ticket.create")
    );

    public static List<String> forRole(String role) {
        return BY_ROLE.getOrDefault(role, List.of());
    }
}
