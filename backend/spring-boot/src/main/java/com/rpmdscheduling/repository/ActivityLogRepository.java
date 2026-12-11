package com.rpmdscheduling.repository;

import com.rpmdscheduling.entity.ActivityLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ActivityLogRepository extends JpaRepository<ActivityLogEntity, UUID> {
    List<ActivityLogEntity> findTop100ByOrderByCreatedAtDesc();
}
