package com.rpmdscheduling.controller;

import com.rpmdscheduling.entity.*;
import com.rpmdscheduling.repository.*;
import com.rpmdscheduling.service.MarketplaceSyncService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class MarketplaceController {
    private final MarketplaceSyncService syncService;
    private final ProviderRepository providerRepo;
    private final ServiceListingRepository serviceRepo;
    private final BookingRepository bookingRepo;
    private final ActivityLogRepository auditRepo;

    public MarketplaceController(
        MarketplaceSyncService syncService,
        ProviderRepository providerRepo,
        ServiceListingRepository serviceRepo,
        BookingRepository bookingRepo,
        ActivityLogRepository auditRepo
    ) {
        this.syncService = syncService;
        this.providerRepo = providerRepo;
        this.serviceRepo = serviceRepo;
        this.bookingRepo = bookingRepo;
        this.auditRepo = auditRepo;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
            "status", "UP",
            "mode", "Java Spring Boot 3.4 + PostgreSQL + JWT RBAC",
            "city", "Chennai",
            "timestamp", Instant.now().toString()
        );
    }

    @GetMapping("/providers")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','OPERATIONS_ADMIN','SUPPORT_ADMIN')")
    public List<ProviderEntity> allProviders() {
        return providerRepo.findAll();
    }

    @PatchMapping("/providers/{id}/verify")
    @PreAuthorize("hasAuthority('provider.verify')")
    public ProviderEntity verifyProvider(@PathVariable UUID id, @RequestBody Map<String, String> body, Authentication auth) {
        return syncService.verifyProvider(
            id,
            body.getOrDefault("decision", "Approved"),
            body.getOrDefault("reason", ""),
            auth != null ? auth.getName() : "Admin",
            body.getOrDefault("role", "OPERATIONS_ADMIN")
        );
    }

    @PostMapping("/services")
    @PreAuthorize("hasAnyRole('PROVIDER','SUPER_ADMIN')")
    public ServiceListingEntity createService(@RequestBody ServiceListingEntity srv) {
        srv.setServiceCode("SRV-CHN-" + (300 + (int) (Math.random() * 699)));
        srv.setPublished(false);
        return serviceRepo.save(srv);
    }

    @PatchMapping("/services/{id}/approve")
    @PreAuthorize("hasAuthority('service.approve')")
    public ServiceListingEntity approveService(@PathVariable UUID id, @RequestBody Map<String, String> body, Authentication auth) {
        return syncService.approveService(
            id,
            body.getOrDefault("decision", "Approved"),
            body.getOrDefault("reason", ""),
            auth != null ? auth.getName() : "Admin",
            body.getOrDefault("role", "OPERATIONS_ADMIN")
        );
    }

    @GetMapping("/bookings")
    @PreAuthorize("isAuthenticated()")
    public List<BookingEntity> allBookings() {
        return bookingRepo.findAll();
    }

    @PostMapping("/bookings")
    @PreAuthorize("hasAnyRole('CUSTOMER','SUPER_ADMIN','OPERATIONS_ADMIN')")
    public BookingEntity createBooking(@RequestBody BookingEntity booking) {
        return syncService.createBooking(booking);
    }

    @PatchMapping("/bookings/{id}")
    @PreAuthorize("isAuthenticated()")
    public BookingEntity updateBooking(@PathVariable UUID id, @RequestBody Map<String, Object> body, Authentication auth) {
        BigDecimal quoted = body.get("quotedAmount") != null ? new BigDecimal(String.valueOf(body.get("quotedAmount"))) : null;
        return syncService.updateBooking(
            id,
            (String) body.get("bookingStatus"),
            (String) body.get("paymentStatus"),
            (String) body.get("quotationStatus"),
            quoted,
            (String) body.getOrDefault("reason", "Updated via API"),
            auth != null ? auth.getName() : "User",
            (String) body.getOrDefault("role", "USER")
        );
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','OPERATIONS_ADMIN','FINANCE_ADMIN')")
    public List<ActivityLogEntity> auditLogs() {
        return auditRepo.findTop100ByOrderByCreatedAtDesc();
    }
}
