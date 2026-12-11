package com.rpmdscheduling.service;

import com.rpmdscheduling.entity.*;
import com.rpmdscheduling.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

@Service
public class MarketplaceSyncService {
    private final ProviderRepository providerRepo;
    private final ServiceListingRepository serviceRepo;
    private final BookingRepository bookingRepo;
    private final ActivityLogRepository auditRepo;

    public MarketplaceSyncService(
        ProviderRepository providerRepo,
        ServiceListingRepository serviceRepo,
        BookingRepository bookingRepo,
        ActivityLogRepository auditRepo
    ) {
        this.providerRepo = providerRepo;
        this.serviceRepo = serviceRepo;
        this.bookingRepo = bookingRepo;
        this.auditRepo = auditRepo;
    }

    @Transactional
    public ProviderEntity verifyProvider(UUID providerId, String decision, String reason, String actor, String role) {
        ProviderEntity provider = providerRepo.findById(providerId)
            .orElseThrow(() -> new IllegalArgumentException("Provider not found"));
        String prev = provider.getVerificationStatus();
        provider.setVerificationStatus(decision);
        if ("Approved".equalsIgnoreCase(decision)) {
            provider.setAccountStatus("Active");
        }
        ProviderEntity saved = providerRepo.save(provider);
        logAudit(actor, role, "Provider Verification", provider.getProviderCode(), prev, decision, reason);
        return saved;
    }

    @Transactional
    public ServiceListingEntity approveService(UUID serviceId, String decision, String reason, String actor, String role) {
        ServiceListingEntity srv = serviceRepo.findById(serviceId)
            .orElseThrow(() -> new IllegalArgumentException("Service not found"));
        String prev = srv.getApprovalStatus();
        srv.setApprovalStatus(decision);
        srv.setPublished("Approved".equalsIgnoreCase(decision));
        srv.setCorrectionNote(reason);
        ServiceListingEntity saved = serviceRepo.save(srv);
        logAudit(actor, role, "Service Approval", srv.getServiceCode(), prev, decision, reason);
        return saved;
    }

    @Transactional
    public BookingEntity createBooking(BookingEntity request) {
        boolean isQuote = "Quotation Request".equalsIgnoreCase(request.getBookingModel());
        if (!isQuote && bookingRepo.existsActiveSlotConflict(
            request.getProviderId(), request.getScheduledDate(), request.getScheduledTime())) {
            throw new IllegalStateException("Slot already booked (double-booking prevented by backend).");
        }
        request.setBookingRef((isQuote ? "RDS-QT-" : "RDS-BK-") + (1000 + (int) (Math.random() * 8999)));
        request.setBookingStatus(isQuote ? "Requested" : "Awaiting Provider Response");
        request.setPaymentStatus(isQuote ? "Unpaid" : "Collected");
        if (isQuote) {
            request.setQuotationStatus("New Request");
            request.setCommissionAmount(BigDecimal.ZERO);
        } else {
            request.setCommissionAmount(request.getTotalAmount().multiply(BigDecimal.valueOf(0.14)).setScale(2, RoundingMode.HALF_UP));
        }
        BookingEntity saved = bookingRepo.save(request);
        logAudit(saved.getCustomerName(), "CUSTOMER", "Created Booking", saved.getBookingRef(), "None", saved.getBookingStatus(), saved.getBookingModel());
        return saved;
    }

    @Transactional
    public BookingEntity updateBooking(UUID bookingId, String bookingStatus, String paymentStatus, String quotationStatus, BigDecimal quotedAmount, String reason, String actor, String role) {
        BookingEntity bk = bookingRepo.findById(bookingId)
            .orElseThrow(() -> new IllegalArgumentException("Booking not found"));
        String prev = bk.getBookingStatus() + "/" + bk.getPaymentStatus();
        if (bookingStatus != null) bk.setBookingStatus(bookingStatus);
        if (paymentStatus != null) bk.setPaymentStatus(paymentStatus);
        if (quotationStatus != null) bk.setQuotationStatus(quotationStatus);
        if (quotedAmount != null) {
            bk.setQuotedAmount(quotedAmount);
            bk.setTotalAmount(quotedAmount);
            bk.setCommissionAmount(quotedAmount.multiply(BigDecimal.valueOf(0.14)).setScale(2, RoundingMode.HALF_UP));
        }
        BookingEntity saved = bookingRepo.save(bk);
        logAudit(actor, role, "Updated Booking", bk.getBookingRef(), prev, bk.getBookingStatus() + "/" + bk.getPaymentStatus(), reason);
        return saved;
    }

    private void logAudit(String actor, String role, String action, String record, String prev, String next, String reason) {
        ActivityLogEntity log = new ActivityLogEntity();
        log.setActor(actor != null ? actor : "System");
        log.setRole(role != null ? role : "SYSTEM");
        log.setAction(action);
        log.setRelatedRecord(record);
        log.setPreviousValue(prev);
        log.setNewValue(next);
        log.setReason(reason);
        auditRepo.save(log);
    }
}
