package com.rpmdscheduling.repository;

import com.rpmdscheduling.entity.ProviderEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProviderRepository extends JpaRepository<ProviderEntity, UUID> {
    List<ProviderEntity> findByVerificationStatusAndAccountStatus(String verificationStatus, String accountStatus);
}
