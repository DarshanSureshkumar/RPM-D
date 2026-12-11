package com.rpmdscheduling.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "service_listings")
public class ServiceListingEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "service_code", nullable = false, unique = true)
    private String serviceCode;

    @Column(name = "provider_id", nullable = false)
    private UUID providerId;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private String category;

    @Column(name = "expertise_area")
    private String expertiseArea;

    @Column(name = "pricing_model", nullable = false)
    private String pricingModel;

    @Column(name = "provider_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal providerPrice;

    @Column(name = "commission_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal commissionPct = BigDecimal.valueOf(14);

    @Column(name = "customer_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal customerPrice;

    @Column(name = "duration_mins", nullable = false)
    private Integer durationMins = 45;

    @Column(name = "booking_models_json", columnDefinition = "TEXT")
    private String bookingModelsJson;

    @Column(name = "delivery_modes_json", columnDefinition = "TEXT")
    private String deliveryModesJson;

    @Column(name = "approval_status", nullable = false)
    private String approvalStatus = "Pending"; // Draft, Pending, Approved, Rejected, Correction Required

    @Column(nullable = false)
    private boolean published = false;

    @Column(name = "correction_note")
    private String correctionNote;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }
    public UUID getProviderId() { return providerId; }
    public void setProviderId(UUID providerId) { this.providerId = providerId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getExpertiseArea() { return expertiseArea; }
    public void setExpertiseArea(String expertiseArea) { this.expertiseArea = expertiseArea; }
    public String getPricingModel() { return pricingModel; }
    public void setPricingModel(String pricingModel) { this.pricingModel = pricingModel; }
    public BigDecimal getProviderPrice() { return providerPrice; }
    public void setProviderPrice(BigDecimal providerPrice) { this.providerPrice = providerPrice; }
    public BigDecimal getCommissionPct() { return commissionPct; }
    public void setCommissionPct(BigDecimal commissionPct) { this.commissionPct = commissionPct; }
    public BigDecimal getCustomerPrice() { return customerPrice; }
    public void setCustomerPrice(BigDecimal customerPrice) { this.customerPrice = customerPrice; }
    public Integer getDurationMins() { return durationMins; }
    public void setDurationMins(Integer durationMins) { this.durationMins = durationMins; }
    public String getBookingModelsJson() { return bookingModelsJson; }
    public void setBookingModelsJson(String bookingModelsJson) { this.bookingModelsJson = bookingModelsJson; }
    public String getDeliveryModesJson() { return deliveryModesJson; }
    public void setDeliveryModesJson(String deliveryModesJson) { this.deliveryModesJson = deliveryModesJson; }
    public String getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(String approvalStatus) { this.approvalStatus = approvalStatus; }
    public boolean isPublished() { return published; }
    public void setPublished(boolean published) { this.published = published; }
    public String getCorrectionNote() { return correctionNote; }
    public void setCorrectionNote(String correctionNote) { this.correctionNote = correctionNote; }
}
