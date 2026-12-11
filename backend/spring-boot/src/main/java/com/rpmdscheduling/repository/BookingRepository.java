package com.rpmdscheduling.repository;

import com.rpmdscheduling.entity.BookingEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface BookingRepository extends JpaRepository<BookingEntity, UUID> {
    Optional<BookingEntity> findByBookingRef(String bookingRef);

    @Query("""
        SELECT COUNT(b) > 0 FROM BookingEntity b
        WHERE b.providerId = :providerId
          AND b.scheduledDate = :scheduledDate
          AND b.scheduledTime = :scheduledTime
          AND b.bookingStatus IN ('Confirmed', 'In Progress')
    """)
    boolean existsActiveSlotConflict(
        @Param("providerId") UUID providerId,
        @Param("scheduledDate") String scheduledDate,
        @Param("scheduledTime") String scheduledTime
    );
}
