package com.rpmdscheduling.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "providers")
public class ProviderEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "provider_code", nullable = false, unique = true)
    private String providerCode;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(nullable = false)
    private String email;

    @Column(nullable = false)
    private String category;

    @Column(name = "expertise_area")
    private String expertiseArea;

    @Column(nullable = false)
    private String qualifications;

    @Column(name = "institution")
    private String institution;

    @Column(name = "graduation_year")
    private String graduationYear;

    @Column(name = "registration_number")
    private String registrationNumber;

    @Column(name = "documents_json", columnDefinition = "TEXT")
    private String documentsJson;

    @Column(name = "verification_status", nullable = false)
    private String verificationStatus = "Pending"; // Pending, Under Review, Correction Required, Approved, Rejected

    @Column(name = "account_status", nullable = false)
    private String accountStatus = "Pending"; // Active, Suspended, Pending

    @Column(name = "serviceable_localities")
    private String serviceableLocalities;

    @Column(name = "availability_json", columnDefinition = "TEXT")
    private String availabilityJson;

    @Column(precision = 3, scale = 2)
    private BigDecimal rating = BigDecimal.valueOf(5.0);

    @Column(name = "reviews_count")
    private Integer reviewsCount = 0;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getProviderCode() { return providerCode; }
    public void setProviderCode(String providerCode) { this.providerCode = providerCode; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getExpertiseArea() { return expertiseArea; }
    public void setExpertiseArea(String expertiseArea) { this.expertiseArea = expertiseArea; }
    public String getQualifications() { return qualifications; }
    public void setQualifications(String qualifications) { this.qualifications = qualifications; }
    public String getInstitution() { return institution; }
    public void setInstitution(String institution) { this.institution = institution; }
    public String getGraduationYear() { return graduationYear; }
    public void setGraduationYear(String graduationYear) { this.graduationYear = graduationYear; }
    public String getRegistrationNumber() { return registrationNumber; }
    public void setRegistrationNumber(String registrationNumber) { this.registrationNumber = registrationNumber; }
    public String getDocumentsJson() { return documentsJson; }
    public void setDocumentsJson(String documentsJson) { this.documentsJson = documentsJson; }
    public String getVerificationStatus() { return verificationStatus; }
    public void setVerificationStatus(String verificationStatus) { this.verificationStatus = verificationStatus; }
    public String getAccountStatus() { return accountStatus; }
    public void setAccountStatus(String accountStatus) { this.accountStatus = accountStatus; }
    public String getServiceableLocalities() { return serviceableLocalities; }
    public void setServiceableLocalities(String serviceableLocalities) { this.serviceableLocalities = serviceableLocalities; }
    public String getAvailabilityJson() { return availabilityJson; }
    public void setAvailabilityJson(String availabilityJson) { this.availabilityJson = availabilityJson; }
    public BigDecimal getRating() { return rating; }
    public void setRating(BigDecimal rating) { this.rating = rating; }
    public Integer getReviewsCount() { return reviewsCount; }
    public void setReviewsCount(Integer reviewsCount) { this.reviewsCount = reviewsCount; }
}
