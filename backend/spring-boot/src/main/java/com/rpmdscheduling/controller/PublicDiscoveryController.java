package com.rpmdscheduling.controller;

import com.rpmdscheduling.entity.ProviderEntity;
import com.rpmdscheduling.entity.ServiceListingEntity;
import com.rpmdscheduling.repository.ProviderRepository;
import com.rpmdscheduling.repository.ServiceListingRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/public")
public class PublicDiscoveryController {
    private final ProviderRepository providerRepo;
    private final ServiceListingRepository serviceRepo;

    public PublicDiscoveryController(ProviderRepository providerRepo, ServiceListingRepository serviceRepo) {
        this.providerRepo = providerRepo;
        this.serviceRepo = serviceRepo;
    }

    /** Public discovery exposes ONLY approved & active providers without private verification documents. */
    @GetMapping("/providers")
    public List<Map<String, Object>> publicProviders() {
        return providerRepo.findByVerificationStatusAndAccountStatus("Approved", "Active").stream()
            .map(p -> Map.<String, Object>of(
                "id", p.getId(),
                "code", p.getProviderCode(),
                "name", p.getFullName(),
                "category", p.getCategory(),
                "qualifications", p.getQualifications(),
                "rating", p.getRating(),
                "reviewsCount", p.getReviewsCount(),
                "verified", true
            ))
            .toList();
    }

    /** Public discovery exposes ONLY approved & published services. */
    @GetMapping("/services")
    public List<ServiceListingEntity> publicServices() {
        return serviceRepo.findByApprovalStatusAndPublishedTrue("Approved");
    }
}
