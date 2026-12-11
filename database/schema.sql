-- RPM DHealth — Core PostgreSQL Database Schema (Phase 1)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(50) UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE,
  phone VARCHAR(30) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_id UUID NOT NULL REFERENCES roles(id),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  account_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE patients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dob DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(10),
  emergency_contact_name VARCHAR(150),
  emergency_contact_phone VARCHAR(30),
  preferred_language VARCHAR(50) DEFAULT 'English',
  wallet_balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE family_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  full_name VARCHAR(150) NOT NULL,
  relation VARCHAR(50) NOT NULL,
  age INT,
  gender VARCHAR(20),
  blood_group VARCHAR(10),
  can_view_records BOOLEAN NOT NULL DEFAULT TRUE,
  can_book_appointments BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE specialities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  healthcare_system VARCHAR(60) NOT NULL, -- Allopathy, Ayurveda, Siddha, Homeopathy, Unani, etc.
  name VARCHAR(120) NOT NULL
);

CREATE TABLE professionals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  speciality_id UUID REFERENCES specialities(id),
  qualifications TEXT NOT NULL,
  registration_number VARCHAR(100) NOT NULL,
  experience_years INT NOT NULL DEFAULT 0,
  hospital_clinic_name VARCHAR(200),
  consultation_fee NUMERIC(10,2) NOT NULL,
  online_available BOOLEAN NOT NULL DEFAULT TRUE,
  in_clinic_available BOOLEAN NOT NULL DEFAULT TRUE,
  verification_status VARCHAR(40) NOT NULL DEFAULT 'PENDING', -- PENDING, UNDER_REVIEW, CORRECTION_REQUIRED, APPROVED, REJECTED
  account_status VARCHAR(30) NOT NULL DEFAULT 'INACTIVE', -- ACTIVE, SUSPENDED, INACTIVE
  average_rating NUMERIC(3,2) DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_code VARCHAR(40) UNIQUE NOT NULL,
  patient_id UUID NOT NULL REFERENCES patients(id),
  family_member_id UUID REFERENCES family_members(id),
  professional_id UUID NOT NULL REFERENCES professionals(id),
  visit_type VARCHAR(20) NOT NULL, -- ONLINE, IN_CLINIC
  appointment_date DATE NOT NULL,
  time_slot VARCHAR(30) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, CONFIRMED, COMPLETED, CANCELLED, RESCHEDULED, MISSED
  total_amount NUMERIC(10,2) NOT NULL,
  payment_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appointments_patient ON appointments(patient_id, appointment_date);
CREATE INDEX idx_appointments_professional ON appointments(professional_id, appointment_date);

CREATE TABLE consultations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  mode VARCHAR(20) NOT NULL, -- VIDEO, AUDIO, CHAT
  status VARCHAR(30) NOT NULL DEFAULT 'UPCOMING',
  duration_minutes INT,
  clinical_summary TEXT,
  started_at TIMESTAMP,
  ended_at TIMESTAMP
);

CREATE TABLE prescriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  consultation_id UUID REFERENCES consultations(id),
  patient_id UUID NOT NULL REFERENCES patients(id),
  professional_id UUID REFERENCES professionals(id),
  title VARCHAR(200) NOT NULL,
  medications_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE lab_tests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(180) NOT NULL,
  category VARCHAR(100) NOT NULL,
  is_package BOOLEAN NOT NULL DEFAULT FALSE,
  price NUMERIC(10,2) NOT NULL,
  report_turnaround_hours INT DEFAULT 24
);

CREATE TABLE lab_bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_code VARCHAR(40) UNIQUE NOT NULL,
  patient_id UUID NOT NULL REFERENCES patients(id),
  lab_test_id UUID NOT NULL REFERENCES lab_tests(id),
  collection_mode VARCHAR(30) NOT NULL,
  scheduled_date DATE NOT NULL,
  time_slot VARCHAR(40) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'UPCOMING',
  report_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE medicines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  rx_required BOOLEAN NOT NULL DEFAULT FALSE,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE medicine_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_code VARCHAR(40) UNIQUE NOT NULL,
  patient_id UUID NOT NULL REFERENCES patients(id),
  prescription_id UUID REFERENCES prescriptions(id),
  total_amount NUMERIC(10,2) NOT NULL,
  delivery_address TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'NEW',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference_code VARCHAR(60) UNIQUE NOT NULL,
  patient_id UUID NOT NULL REFERENCES patients(id),
  service_type VARCHAR(40) NOT NULL, -- APPOINTMENT, LAB, PHARMACY, PROGRAMME, WALLET_TOPUP
  amount NUMERIC(12,2) NOT NULL,
  provider VARCHAR(40) NOT NULL DEFAULT 'RAZORPAY_TEST',
  provider_order_id VARCHAR(120),
  status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(60) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_activity_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_user_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(120) NOT NULL,
  target_entity VARCHAR(100),
  target_id UUID,
  details JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
