package com.rpmdscheduling.repository;

import com.rpmdscheduling.entity.ServiceListingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ServiceListingRepository extends JpaRepository<ServiceListingEntity, UUID> {
    List<ServiceListingEntity> findByApprovalStatusAndPublishedTrue(String approvalStatus);
}
