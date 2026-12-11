-- RPM DScheduling — Multi-Category Expertise & Services Marketplace PostgreSQL Schema
-- Initial Launch: Chennai, Tamil Nadu (Configurable for future cities without code changes)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Granular RBAC
CREATE TABLE admin_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(50) UNIQUE NOT NULL -- Super Admin, Operations Admin, Finance Admin, Support Admin
);

CREATE TABLE admin_permissions (
  code VARCHAR(60) PRIMARY KEY -- provider.verify, service.approve, booking.manage, refund.approve, payout.process, commission.manage, settings.manage, admin.manage
);

CREATE TABLE role_permissions (
  role_id UUID NOT NULL REFERENCES admin_roles(id) ON DELETE CASCADE,
  permission_code VARCHAR(60) NOT NULL REFERENCES admin_permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_code)
);

-- 2. Cities & Service Areas (Chennai first, future cities via data config)
CREATE TABLE service_areas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  locality VARCHAR(120) NOT NULL,
  pincode VARCHAR(12) NOT NULL,
  online_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  customer_location_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  travel_charge NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (city, locality, pincode)
);

-- 3. Marketplace Hierarchy: Category -> Area of Expertise -> Service -> Provider Offering
CREATE TABLE service_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(120) UNIQUE NOT NULL,
  description TEXT,
  verification_requirement TEXT NOT NULL,
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 12.00,
  display_order INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE areas_of_expertise (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id UUID REFERENCES service_categories(id),
  name VARCHAR(140) NOT NULL,
  description TEXT,
  icon_or_image TEXT,
  display_order INT NOT NULL DEFAULT 1,
  qualification_field VARCHAR(160),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  customer_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Customers & Providers
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_code VARCHAR(40) UNIQUE NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  phone VARCHAR(30) UNIQUE NOT NULL,
  service_area_id UUID REFERENCES service_areas(id),
  account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, RESTRICTED
  restriction_reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE providers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider_code VARCHAR(40) UNIQUE NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  phone VARCHAR(30) UNIQUE NOT NULL,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  expertise_area_id UUID REFERENCES areas_of_expertise(id),
  qualifications TEXT NOT NULL,
  experience_years INT NOT NULL DEFAULT 0,
  verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, UNDER_REVIEW, CORRECTION_REQUIRED, APPROVED, REJECTED
  account_status VARCHAR(20) NOT NULL DEFAULT 'INACTIVE', -- ACTIVE, INACTIVE, RESTRICTED
  restriction_reason TEXT,
  availability_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE provider_verification_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  reviewer_name VARCHAR(120) NOT NULL,
  decision VARCHAR(30) NOT NULL,
  reason TEXT NOT NULL,
  reviewed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 5. Service Listings (Separate Pricing Model, Booking Models & Delivery Modes)
CREATE TABLE service_listings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  service_code VARCHAR(40) UNIQUE NOT NULL,
  provider_id UUID NOT NULL REFERENCES providers(id),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  expertise_area_id UUID REFERENCES areas_of_expertise(id),
  name VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  pricing_model VARCHAR(40) NOT NULL, -- Fixed, Hourly, Per-Session, Package, Starting Price, Custom Quotation
  provider_price NUMERIC(10,2) NOT NULL,
  session_count INT NOT NULL DEFAULT 1,
  duration_mins INT NOT NULL DEFAULT 45,
  travel_charge NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_pct NUMERIC(5,2) NOT NULL,
  customer_price NUMERIC(10,2) NOT NULL,
  booking_models JSONB NOT NULL, -- Array of supported booking models
  delivery_modes JSONB NOT NULL, -- Array of supported delivery modes
  approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 6. Bookings (Independent Payment Status + Quotation Workflow + Double-Booking Protection)
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_code VARCHAR(40) UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id),
  provider_id UUID NOT NULL REFERENCES providers(id),
  service_id UUID NOT NULL REFERENCES service_listings(id),
  booking_model VARCHAR(40) NOT NULL,
  delivery_mode VARCHAR(40) NOT NULL,
  scheduled_date DATE NOT NULL,
  scheduled_time VARCHAR(30) NOT NULL,
  duration_mins INT NOT NULL,
  quoted_price NUMERIC(10,2),
  final_price NUMERIC(10,2) NOT NULL,
  quotation_status VARCHAR(40), -- Requirement Submitted, Quote Sent, Customer Accepted, Customer Declined
  booking_status VARCHAR(40) NOT NULL DEFAULT 'REQUESTED',
  payment_status VARCHAR(30) NOT NULL DEFAULT 'UNPAID', -- Independent of booking_status
  version INT NOT NULL DEFAULT 0, -- Optimistic locking for concurrency control
  admin_notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_provider_active_slot
  ON bookings(provider_id, scheduled_date, scheduled_time)
  WHERE booking_status IN ('CONFIRMED', 'IN_PROGRESS');

-- 7. Finance (Idempotent Transactions, Refunds, Payouts)
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  txn_code VARCHAR(50) UNIQUE NOT NULL,
  idempotency_key VARCHAR(100) UNIQUE NOT NULL,
  booking_id UUID NOT NULL REFERENCES bookings(id),
  gross_amount NUMERIC(12,2) NOT NULL,
  collected_amount NUMERIC(12,2) NOT NULL,
  commission_amount NUMERIC(12,2) NOT NULL,
  provider_payable NUMERIC(12,2) NOT NULL,
  payment_method VARCHAR(40) NOT NULL,
  gateway_ref VARCHAR(120),
  status VARCHAR(30) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  refund_code VARCHAR(50) UNIQUE NOT NULL,
  transaction_id UUID NOT NULL REFERENCES transactions(id),
  amount NUMERIC(12,2) NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
  approved_by VARCHAR(120),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE provider_payouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payout_code VARCHAR(50) UNIQUE NOT NULL,
  provider_id UUID NOT NULL REFERENCES providers(id),
  period_label VARCHAR(60) NOT NULL,
  gross_earnings NUMERIC(12,2) NOT NULL,
  commission_deducted NUMERIC(12,2) NOT NULL,
  refund_adjustments NUMERIC(12,2) NOT NULL DEFAULT 0,
  payable_amount NUMERIC(12,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  processed_at TIMESTAMP
);

-- 8. Bilingual Templates (English & Tamil) + Activity Audit Logs
CREATE TABLE message_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(120) NOT NULL,
  trigger_event VARCHAR(120) NOT NULL,
  channel VARCHAR(60) NOT NULL,
  english_body TEXT NOT NULL,
  tamil_body TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE activity_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(60) NOT NULL,
  action VARCHAR(120) NOT NULL,
  related_record VARCHAR(160) NOT NULL,
  previous_value TEXT,
  new_value TEXT,
  reason TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 10. Dispute & Resolution Centre
CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  dispute_code VARCHAR(40) UNIQUE NOT NULL,
  booking_id UUID REFERENCES bookings(id),
  customer_id UUID REFERENCES customers(id),
  provider_id UUID REFERENCES providers(id),
  category VARCHAR(60) NOT NULL, -- Customer Complaint, Expert Complaint, Payment Dispute, Service Quality, No-show Report, Refund Request
  description TEXT NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'Medium', -- Low, Medium, High, Critical
  severity VARCHAR(20) NOT NULL DEFAULT 'Moderate',
  status VARCHAR(40) NOT NULL DEFAULT 'New', -- New, Under Review, Awaiting Information, Investigation, Resolution Proposed, Resolved, Escalated
  assigned_admin VARCHAR(120),
  sla_deadline TIMESTAMP,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  internal_notes TEXT,
  investigation_findings TEXT,
  resolution_decision TEXT,
  refund_amount NUMERIC(10,2) DEFAULT 0,
  refund_status VARCHAR(30) DEFAULT 'None',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP
);

CREATE TABLE dispute_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  actor VARCHAR(120) NOT NULL,
  action VARCHAR(80) NOT NULL,
  from_status VARCHAR(40),
  to_status VARCHAR(40),
  note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 11. Demand & Coverage Analytics (Deduplicated Search & Unfulfilled Request Telemetry)
CREATE TABLE demand_search_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_key VARCHAR(160) UNIQUE NOT NULL,
  query_text VARCHAR(200) NOT NULL,
  category_name VARCHAR(120),
  expertise_name VARCHAR(140),
  city VARCHAR(80) NOT NULL DEFAULT 'Chennai',
  locality VARCHAR(120),
  results_count INT NOT NULL DEFAULT 0,
  converted_to_booking BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
