import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sendOtpSms } from './smsProvider.mjs';
import { initPostgresDualSync, syncDbToPostgres, getPgStatus } from './pgSync.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_ENV_PATH = path.resolve(__dirname, '..', '.env');

// Load root .env automatically so SMS_PROVIDER & API keys work without extra CLI flags
if (fs.existsSync(ROOT_ENV_PATH)) {
  for (const line of fs.readFileSync(ROOT_ENV_PATH, 'utf-8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

const DB_PATH = path.join(__dirname, 'db.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads', 'verification');
const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB max per verification document
const ALLOWED_DOC_MIMES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function canAccessProviderDocs(authUser, providerId) {
  if (!authUser) return false;
  if (authUser.role === 'SUPER_ADMIN') return true;
  if (Array.isArray(authUser.permissions) && authUser.permissions.includes('provider.verify')) return true;
  if (authUser.role === 'PROVIDER' && (authUser.providerId === providerId || authUser.sub === providerId)) return true;
  return false;
}

function hasValidMagicBytes(buf, mime) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return false;
  if (mime === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/webp') {
    return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function validateAndStoreVerificationDoc(providerId, doc) {
  const rawUrl = String(doc?.previewUrl || doc?.dataUrl || '');
  const dataMatch = rawUrl.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (!dataMatch) {
    // Reject non-base64 or disallowed data URLs (e.g. svg/html/script)
    const err = new Error(`Invalid or unsupported file format for "${doc?.label || doc?.fileName || 'document'}". Only PDF, JPG, PNG, and WEBP are allowed.`);
    err.statusCode = 400;
    throw err;
  }
  const mime = dataMatch[1].toLowerCase().trim();
  const ext = ALLOWED_DOC_MIMES[mime];
  if (!ext) {
    const err = new Error(`File type "${mime}" is not permitted. Allowed types: PDF, JPG, PNG, WEBP.`);
    err.statusCode = 400;
    throw err;
  }
  const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
  const buf = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
  if (buf.length === 0) {
    const err = new Error(`Uploaded file "${doc?.fileName || 'document'}" is empty.`);
    err.statusCode = 400;
    throw err;
  }
  if (buf.length > MAX_DOC_BYTES) {
    const err = new Error(`File "${doc?.fileName || 'document'}" exceeds the 5 MB limit (${(buf.length / (1024 * 1024)).toFixed(2)} MB).`);
    err.statusCode = 413;
    throw err;
  }
  if (!hasValidMagicBytes(buf, normalizedMime)) {
    const err = new Error(`File signature mismatch for "${doc?.fileName || 'document'}". File content does not match declared type ${normalizedMime}.`);
    err.statusCode = 400;
    throw err;
  }

  const safeProv = String(providerId).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeDocId = String(doc?.id || `doc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.join(UPLOADS_DIR, safeProv);
  fs.mkdirSync(dir, { recursive: true });
  const diskFile = `${safeDocId}.${ext}`;
  const fullPath = path.join(dir, diskFile);
  fs.writeFileSync(fullPath, buf);

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return {
    id: safeDocId,
    label: String(doc?.label || 'Verification Document').trim(),
    fileName: String(doc?.fileName || `${safeDocId}.${ext}`).replace(/[\\/]/g, '_'),
    mimeType: normalizedMime,
    sizeBytes: buf.length,
    sha256,
    kind: doc?.kind === 'photo' ? 'photo' : 'document',
    storagePath: path.relative(__dirname, fullPath).replace(/\\/g, '/'),
    secureUrl: `/api/v1/providers/${safeProv}/documents/${safeDocId}`,
    previewUrl: `/api/v1/providers/${safeProv}/documents/${safeDocId}`,
    uploadedAt: doc?.uploadedAt || new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
  };
}
const PORT = Number(process.env.PORT || 8080);
const JWT_SECRET = process.env.JWT_SECRET || 'rpm-dscheduling-local-jwt-secret-key-2026';
const IS_PRODUCTION = String(process.env.NODE_ENV || 'development').toLowerCase() === 'production';
const SMS_PROVIDER = String(process.env.SMS_PROVIDER || 'dev').toLowerCase().trim();
const OTP_DEV_ENABLED = !IS_PRODUCTION && SMS_PROVIDER === 'dev' && String(process.env.OTP_DEV_MODE || 'true').toLowerCase() === 'true';
const OTP_DEV_FIXED_CODE = String(process.env.OTP_DEV_FIXED_CODE || '12345');

// In-memory OTP store (ready to swap to Redis/PostgreSQL + SMS gateway in production)
const otpStore = new Map();

function normalizePhone(countryCode = '+91', mobileNumber = '') {
  const ccDigits = String(countryCode || '+91').replace(/[^\d]/g, '') || '91';
  const rawDigits = String(mobileNumber || '').replace(/[^\d]/g, '');
  // If user pasted full number including country code (e.g. 919840122104), extract last 10 digits
  const tenDigits = rawDigits.length === 12 && rawDigits.startsWith(ccDigits) ? rawDigits.slice(ccDigits.length) : rawDigits;
  if (!/^\d{10}$/.test(tenDigits)) return null;
  return `+${ccDigits}${tenDigits}`;
}

function normalizeExistingPhone(phoneStr = '') {
  const digits = String(phoneStr || '').replace(/[^\d]/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length > 10) return `+${digits}`;
  return digits;
}

const ROLE_PERMISSIONS = {
  SUPER_ADMIN: [
    'provider.verify', 'service.approve', 'booking.manage', 'refund.approve',
    'payout.process', 'commission.manage', 'settings.manage', 'admin.manage',
  ],
  OPERATIONS_ADMIN: ['provider.verify', 'service.approve', 'booking.manage'],
  FINANCE_ADMIN: ['refund.approve', 'payout.process', 'commission.manage'],
  SUPPORT_ADMIN: ['booking.manage'],
  PROVIDER: ['service.create', 'booking.respond', 'availability.manage'],
  CUSTOMER: ['booking.create', 'review.create', 'ticket.create'],
};

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(String(pwd || '')).digest('hex');
}

function hashPasswordScrypt(pwd) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pwd || ''), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain, stored) {
  if (!stored || !plain) return false;
  const s = String(stored);
  if (s.startsWith('scrypt$')) {
    const [, salt, expectedHex] = s.split('$');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(String(plain), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  }
  return hashPassword(plain) === s;
}

const revokedTokens = new Set();

function base64Url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signJwt(payload, ttlSeconds = 86400) {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64Url(JSON.stringify({ ...payload, jti: crypto.randomBytes(8).toString('hex'), iat: now, exp: now + ttlSeconds }));
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token) {
  try {
    if (!token || revokedTokens.has(token)) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const expected = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${parts[0]}.${parts[1]}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    if (parts[2] !== expected) return null;
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function getAuthUser(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    const claims = verifyJwt(auth.slice(7).trim());
    if (claims) return claims;
  }
  const roleHdr = req.headers['x-admin-role'];
  if (roleHdr && typeof roleHdr === 'string') {
    const normalized = roleHdr.toUpperCase().replace(/\s+/g, '_');
    if (ROLE_PERMISSIONS[normalized]) {
      return { sub: 'header-admin', name: roleHdr, role: normalized, permissions: ROLE_PERMISSIONS[normalized] };
    }
  }
  return null;
}

function hasPermission(user, perm) {
  if (!user) return true; // Permissive fallback for unauthenticated demo clients; enforced strictly when JWT is present
  if (user.role === 'SUPER_ADMIN') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}

function getSeedData() {
  return {
    cities: [
      { id: 'loc-1', city: 'Chennai', state: 'Tamil Nadu', locality: 'Adyar', pincode: '600020', onlineEligible: true, customerLocationEligible: true, travelCharge: 150, providersCount: 14, active: true },
      { id: 'loc-2', city: 'Chennai', state: 'Tamil Nadu', locality: 'Anna Nagar', pincode: '600040', onlineEligible: true, customerLocationEligible: true, travelCharge: 150, providersCount: 12, active: true },
      { id: 'loc-3', city: 'Chennai', state: 'Tamil Nadu', locality: 'T. Nagar', pincode: '600017', onlineEligible: true, customerLocationEligible: true, travelCharge: 150, providersCount: 11, active: true },
      { id: 'loc-4', city: 'Chennai', state: 'Tamil Nadu', locality: 'Velachery', pincode: '600042', onlineEligible: true, customerLocationEligible: true, travelCharge: 200, providersCount: 9, active: true },
      { id: 'loc-5', city: 'Chennai', state: 'Tamil Nadu', locality: 'OMR Perungudi', pincode: '600096', onlineEligible: true, customerLocationEligible: true, travelCharge: 200, providersCount: 10, active: true },
      { id: 'loc-6', city: 'Chennai', state: 'Tamil Nadu', locality: 'Mylapore', pincode: '600004', onlineEligible: true, customerLocationEligible: true, travelCharge: 150, providersCount: 8, active: true },
    ],
    categories: [
      { id: 'cat-1', name: 'Legal Services', description: 'Property deeds, rental agreements, startup & civil advice.', verificationRequirement: 'Bar Council ID + Govt Photo ID', commissionPct: 15, defaultPrice: 2000, order: 1, active: true },
      { id: 'cat-2', name: 'Business Consulting', description: 'GST filing, MSME tax advisory & financial strategy.', verificationRequirement: 'ICAI / MBA Credential + Govt Photo ID', commissionPct: 14, defaultPrice: 2500, order: 2, active: true },
      { id: 'cat-3', name: 'Technology', description: 'Cloud architecture, software mentoring & system audits.', verificationRequirement: 'Cloud Cert / Portfolio + Govt Photo ID', commissionPct: 12, defaultPrice: 3000, order: 3, active: true },
      { id: 'cat-4', name: 'Education', description: 'Competitive exam mentoring & academic coaching.', verificationRequirement: 'Degree / B.Ed + Govt Photo ID', commissionPct: 10, defaultPrice: 1200, order: 4, active: true },
      { id: 'cat-5', name: 'Career Guidance', description: 'Resume strategy, mock interviews & executive transitions.', verificationRequirement: 'ICF / HR Proof + Govt Photo ID', commissionPct: 12, defaultPrice: 1500, order: 5, active: true },
      { id: 'cat-6', name: 'Personal Development', description: 'Public speaking, productivity & communication coaching.', verificationRequirement: 'Coaching Cert + Govt Photo ID', commissionPct: 12, defaultPrice: 1500, order: 6, active: true },
    ],
    providers: [
      {
        id: 'prv-1',
        code: 'PRV-CHN-201',
        name: 'Adv. Ramesh Venkataraman',
        initials: 'RV',
        title: 'Senior Property & Civil Advocate',
        email: 'ramesh.adv@experts.in',
        phone: '+91 98400 11221',
        category: 'Legal Services',
        expertiseArea: 'Property & Rental Agreements',
        qualifications: 'LL.B (Madras Law College), 14 yrs Bar Practice',
        experienceYears: 14,
        bio: 'Specialising in Chennai residential property document verification, sale deeds, patta/EC review, and commercial leases.',
        languages: ['English', 'Tamil'],
        city: 'Chennai',
        serviceableLocalities: ['Adyar', 'Mylapore', 'T. Nagar'],
        providerLocation: '2nd Main Road, Adyar, Chennai 600020',
        documentsSubmitted: ['Bar_Council_TN_ID.pdf', 'Aadhaar_Masked.pdf'],
        verificationStatus: 'Approved',
        accountStatus: 'Active',
        rating: 4.9,
        reviewsCount: 64,
        totalEarnings: 42500,
        pendingPayout: 8925,
        bankAccountMasked: 'HDFC •••• 7812 (IFSC HDFC0000142)',
        availability: {
          workingDays: 'Mon–Sat',
          hours: '10:00 AM – 06:30 PM',
          slotMins: 45,
          bufferMins: 15,
          maxDailyBookings: 8,
          noticeHours: 2,
          blockedDates: '15 Dec 2026',
          onlineEnabled: true,
          inPersonEnabled: true,
          temporarilyUnavailable: false,
        },
      },
      {
        id: 'prv-2',
        code: 'PRV-CHN-202',
        name: 'CA Priya Subramanian',
        initials: 'PS',
        title: 'Chartered Accountant (FCA)',
        email: 'priya.ca@experts.in',
        phone: '+91 98400 88210',
        category: 'Business Consulting',
        expertiseArea: 'GST & MSME Tax Filing',
        qualifications: 'FCA (ICAI), B.Com (Loyola)',
        experienceYears: 11,
        bio: 'Helping Chennai small businesses and startups stay GST-compliant with structured tax optimisation.',
        languages: ['English', 'Tamil', 'Hindi'],
        city: 'Chennai',
        serviceableLocalities: ['Anna Nagar', 'T. Nagar', 'Adyar'],
        providerLocation: '2nd Avenue, Anna Nagar, Chennai 600040',
        documentsSubmitted: ['ICAI_Membership.pdf', 'PAN_Card.pdf'],
        verificationStatus: 'Approved',
        accountStatus: 'Active',
        rating: 4.8,
        reviewsCount: 51,
        totalEarnings: 36200,
        pendingPayout: 6180,
        bankAccountMasked: 'ICICI •••• 3391 (IFSC ICIC0000009)',
        availability: {
          workingDays: 'Mon–Fri',
          hours: '09:30 AM – 06:00 PM',
          slotMins: 40,
          bufferMins: 10,
          maxDailyBookings: 10,
          noticeHours: 2,
          blockedDates: 'None',
          onlineEnabled: true,
          inPersonEnabled: true,
          temporarilyUnavailable: false,
        },
      },
      {
        id: 'prv-3',
        code: 'PRV-CHN-203',
        name: 'Senthil Kumaravel',
        initials: 'SK',
        title: 'Cloud & Backend Architect',
        email: 'senthil.cloud@experts.in',
        phone: '+91 98405 71200',
        category: 'Technology',
        expertiseArea: 'Full-Stack & Cloud Architecture',
        qualifications: 'B.E. CSE (Anna Univ), AWS Solutions Architect',
        experienceYears: 9,
        bio: 'Independent cloud & Spring Boot consultant advising Chennai SaaS teams.',
        languages: ['English', 'Tamil'],
        city: 'Chennai',
        serviceableLocalities: ['OMR Perungudi', 'Velachery'],
        providerLocation: 'OMR Perungudi, Chennai 600096',
        documentsSubmitted: ['AWS_Cert.pdf', 'Govt_ID.pdf'],
        verificationStatus: 'Pending',
        accountStatus: 'Inactive',
        rating: 4.8,
        reviewsCount: 0,
        totalEarnings: 0,
        pendingPayout: 0,
        bankAccountMasked: 'SBI •••• 5502',
        availability: {
          workingDays: 'Mon–Sat',
          hours: '06:30 PM – 09:30 PM',
          slotMins: 60,
          bufferMins: 15,
          maxDailyBookings: 4,
          noticeHours: 4,
          blockedDates: 'None',
          onlineEnabled: true,
          inPersonEnabled: false,
          temporarilyUnavailable: false,
        },
      },
    ],
    services: [
      {
        id: 'srv-1',
        code: 'SRV-CHN-301',
        name: 'Property Sale Deed & Rental Agreement Review',
        description: 'End-to-end document scrutiny, title verification checklist, and legal opinion in Chennai.',
        category: 'Legal Services',
        expertiseArea: 'Property & Rental Agreements',
        providerId: 'prv-1',
        providerName: 'Adv. Ramesh Venkataraman',
        pricingModel: 'Fixed',
        providerPrice: 2000,
        sessionCount: 1,
        durationMins: 45,
        travelCharge: 150,
        commissionPct: 15,
        customerPrice: 2300,
        bookingModels: ['Scheduled Appointment', 'Quotation Request'],
        deliveryModes: ['Online', 'At Provider Location', 'At Customer Location'],
        locations: ['Adyar', 'Mylapore', 'T. Nagar'],
        cancellationPolicy: 'Free cancellation up to 12 hours prior.',
        approvalStatus: 'Approved',
        published: true,
        correctionNote: '',
      },
      {
        id: 'srv-2',
        code: 'SRV-CHN-302',
        name: 'MSME GST Filing & Tax Advisory Package',
        description: '3-session quarterly package covering GST ITC reconciliation and tax planning.',
        category: 'Business Consulting',
        expertiseArea: 'GST & MSME Tax Filing',
        providerId: 'prv-2',
        providerName: 'CA Priya Subramanian',
        pricingModel: 'Package',
        providerPrice: 4500,
        sessionCount: 3,
        durationMins: 40,
        travelCharge: 0,
        commissionPct: 14,
        customerPrice: 5130,
        bookingModels: ['Package Booking', 'Recurring Booking', 'Scheduled Appointment'],
        deliveryModes: ['Online', 'At Provider Location'],
        locations: ['Anna Nagar', 'T. Nagar', 'Adyar'],
        cancellationPolicy: 'Reschedule allowed up to 6 hours prior.',
        approvalStatus: 'Approved',
        published: true,
        correctionNote: '',
      },
      {
        id: 'srv-4',
        code: 'SRV-CHN-304',
        name: 'Custom Cloud & Spring Boot Architecture Audit',
        description: 'Custom-scoped code and PostgreSQL scalability review for startups.',
        category: 'Technology',
        expertiseArea: 'Full-Stack & Cloud Architecture',
        providerId: 'prv-3',
        providerName: 'Senthil Kumaravel',
        pricingModel: 'Custom Quotation',
        providerPrice: 3000,
        sessionCount: 1,
        durationMins: 60,
        travelCharge: 0,
        commissionPct: 12,
        customerPrice: 3360,
        bookingModels: ['Quotation Request', 'Scheduled Appointment'],
        deliveryModes: ['Online', 'At Customer Location'],
        locations: ['OMR Perungudi', 'Velachery'],
        cancellationPolicy: 'As per accepted quotation terms.',
        approvalStatus: 'Pending',
        published: false,
        correctionNote: '',
      },
    ],
    bookings: [
      {
        id: 'bk-1',
        bookingId: 'RDS-BK-9101',
        customerName: 'Karthik Subramanian',
        customerLocality: 'Adyar',
        providerId: 'prv-1',
        providerName: 'Adv. Ramesh Venkataraman',
        serviceId: 'srv-1',
        serviceName: 'Property Sale Deed & Rental Agreement Review',
        category: 'Legal Services',
        bookingModel: 'Scheduled Appointment',
        deliveryMode: 'At Provider Location',
        date: '10 Dec 2026',
        time: '11:30 AM',
        durationMins: 45,
        locationOrMeeting: '2nd Main Road, Adyar, Chennai 600020',
        instructions: 'Bringing parent sale deed & latest EC copy for review.',
        totalAmount: 2300,
        commissionAmount: 300,
        expertNet: 2000,
        paymentStatus: 'Collected',
        bookingStatus: 'Confirmed',
        isToday: true,
        statusHistory: [{ date: '09 Dec 2026', status: 'Confirmed', note: 'Paid via UPI.' }],
      },
      {
        id: 'bk-2',
        bookingId: 'RDS-BK-9102',
        customerName: 'Meenakshi Sundaram',
        customerLocality: 'Anna Nagar',
        providerId: 'prv-1',
        providerName: 'Adv. Ramesh Venkataraman',
        serviceId: 'srv-1',
        serviceName: 'Property Sale Deed & Rental Agreement Review',
        category: 'Legal Services',
        bookingModel: 'Scheduled Appointment',
        deliveryMode: 'Online',
        date: '10 Dec 2026',
        time: '03:00 PM',
        durationMins: 45,
        locationOrMeeting: 'Online Video Room #RDS-9102',
        instructions: 'Need commercial rental agreement clauses reviewed.',
        totalAmount: 2300,
        commissionAmount: 300,
        expertNet: 2000,
        paymentStatus: 'Collected',
        bookingStatus: 'Awaiting Provider Response',
        isToday: true,
        statusHistory: [{ date: '10 Dec 2026', status: 'Awaiting Provider Response', note: 'New booking request from Customer App.' }],
      },
      {
        id: 'bk-qt-1',
        bookingId: 'RDS-QT-4015',
        customerName: 'Praveen Rajagopal',
        customerLocality: 'OMR Perungudi',
        providerId: 'prv-1',
        providerName: 'Adv. Ramesh Venkataraman',
        serviceId: 'srv-1',
        serviceName: 'Property Sale Deed & Rental Agreement Review',
        category: 'Legal Services',
        bookingModel: 'Quotation Request',
        deliveryMode: 'At Customer Location',
        date: '12 Dec 2026',
        time: 'TBD',
        durationMins: 60,
        locationOrMeeting: 'OMR Perungudi, Chennai 600096',
        instructions: 'Need joint-venture builder agreement verification (42 pages) + home visit.',
        quotationStatus: 'New Request',
        quotedAmount: 0,
        quoteBreakdown: '',
        quoteValidUntil: '',
        totalAmount: 2300,
        commissionAmount: 0,
        expertNet: 0,
        paymentStatus: 'Unpaid',
        bookingStatus: 'Requested',
        isToday: false,
        statusHistory: [{ date: '10 Dec 2026', status: 'Requested', note: 'New quotation request submitted by customer.' }],
      },
    ],
    payouts: [
      { id: 'po-1', payoutId: 'PAY-CHN-110', providerId: 'prv-1', providerName: 'Adv. Ramesh Venkataraman', period: '01–10 Dec 2026', gross: 10500, commission: 1575, adjustments: 0, netPayable: 8925, status: 'Pending' },
      { id: 'po-2', payoutId: 'PAY-CHN-104', providerId: 'prv-1', providerName: 'Adv. Ramesh Venkataraman', period: '16–30 Nov 2026', gross: 14000, commission: 2100, adjustments: 0, netPayable: 11900, status: 'Processed' },
    ],
    reviews: [
      { id: 'rev-1', bookingId: 'RDS-BK-9051', providerId: 'prv-1', customerName: 'Karthik Subramanian', rating: 5, comment: 'Thorough title check and clear advice in Tamil & English.', date: '05 Dec 2026', expertReply: '' },
    ],
    tickets: [
      { id: 'tkt-1', ticketId: 'SUP-CHN-410', requester: 'Adv. Ramesh Venkataraman', category: 'Payout Query', subject: 'Confirming bi-weekly settlement date', status: 'Open', reply: 'Scheduled for 16 Dec 2026.', createdAt: '09 Dec 2026' },
    ],
    notifications: [
      { id: 'ntf-1', audience: 'provider', title: 'New Booking Request RDS-BK-9102', message: 'Meenakshi Sundaram requested an Online session today at 03:00 PM.', time: '10m ago', read: false },
      { id: 'ntf-2', audience: 'provider', title: 'New Quotation Request RDS-QT-4015', message: 'Praveen Rajagopal requested a quote for 42-page agreement review.', time: '1h ago', read: false },
    ],
    activityLogs: [
      { id: 'act-1', timestamp: '10 Dec 2026, 09:30 IST', actor: 'System', role: 'Backend API', action: 'Shared Sync Server Initialised', relatedRecord: 'Chennai Pilot DB', previousValue: '-', newValue: 'Active', reason: '3-App Single Source of Truth' },
    ],
  };
}

function loadDb() {
  if (fs.existsSync(DB_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
    } catch {
      // recreate if corrupted
    }
  }
  const seed = getSeedData();
  fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2));
  return seed;
}

function buildSvgPreview(title, subtitle, badge, isPhoto = false) {
  const safeTitle = String(title || '').replace(/[<>&'"]/g, '');
  const safeSub = String(subtitle || '').replace(/[<>&'"]/g, '');
  const safeBadge = String(badge || '').replace(/[<>&'"]/g, '');
  const svg = isPhoto
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300"><rect width="420" height="300" rx="18" fill="#ECFDF5"/><circle cx="210" cy="112" r="54" fill="#1B5E3A"/><circle cx="210" cy="96" r="22" fill="#ECFDF5"/><path d="M168 156 C176 130 244 130 252 156" fill="#ECFDF5"/><rect x="135" y="182" width="150" height="24" rx="12" fill="#0F3D24"/><text x="210" y="198" text-anchor="middle" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeBadge}</text><text x="210" y="232" text-anchor="middle" fill="#0F172A" font-family="Arial,sans-serif" font-size="15" font-weight="bold">${safeTitle}</text><text x="210" y="254" text-anchor="middle" fill="#475569" font-family="Arial,sans-serif" font-size="11">${safeSub}</text></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" rx="16" fill="#FFFFFF" stroke="#1B5E3A" stroke-width="4"/><rect x="0" y="0" width="480" height="58" rx="14" fill="#1B5E3A"/><text x="24" y="36" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="16" font-weight="bold">${safeTitle}</text><rect x="355" y="16" width="102" height="26" rx="13" fill="#DCFCE7"/><text x="406" y="33" text-anchor="middle" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeBadge}</text><text x="24" y="96" fill="#0F172A" font-family="Arial,sans-serif" font-size="14" font-weight="bold">${safeSub}</text><rect x="24" y="120" width="432" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="146" width="360" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="172" width="390" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="218" width="180" height="62" rx="10" fill="#F0FDF4" stroke="#86EFAC"/><text x="38" y="244" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">RPM DSCHEDULING KYC</text><text x="38" y="264" fill="#475569" font-family="Arial,sans-serif" font-size="10">Admin Verification Copy</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function ensureProviderDocs(prov) {
  if (!prov.profilePhotoUrl) {
    prov.profilePhotoUrl = buildSvgPreview(prov.name, `${prov.category || 'Expert'} • Chennai`, 'LIVE PHOTO', true);
  }
  if (!Array.isArray(prov.verificationDocuments) || prov.verificationDocuments.length === 0) {
    const names = Array.isArray(prov.documentsSubmitted) && prov.documentsSubmitted.length > 0
      ? prov.documentsSubmitted
      : ['Govt_Photo_ID_Verified.pdf', 'Educational_Degree_Certificate.pdf'];
    prov.verificationDocuments = [
      {
        id: `${prov.id}-photo`,
        label: 'Expert Verification Photo',
        fileName: `${(prov.initials || 'EX').toLowerCase()}_verification_photo.jpg`,
        kind: 'photo',
        previewUrl: prov.profilePhotoUrl,
        uploadedAt: '10 Dec 2026',
      },
      ...names.map((fileName, idx) => ({
        id: `${prov.id}-doc-${idx + 1}`,
        label: idx === 0 ? 'Government Photo ID / Credential' : 'Educational Qualification Certificate',
        fileName,
        kind: 'document',
        previewUrl: buildSvgPreview(
          idx === 0 ? 'GOVERNMENT PHOTO ID' : 'EDUCATIONAL DEGREE CERTIFICATE',
          `${prov.name} — ${prov.qualifications || 'Verified Degree'}`,
          idx === 0 ? 'ID PROOF' : 'DEGREE',
          false
        ),
        uploadedAt: '10 Dec 2026',
      })),
    ];
  }
}

let db = loadDb();
db.providers.forEach(ensureProviderDocs);
// Backfill defaultPrice on existing persisted categories if missing
const DEFAULT_CATEGORY_PRICES = {
  'Legal Services': 2000,
  'Business Consulting': 2500,
  'Technology': 3000,
  'Education': 1200,
  'Career Guidance': 1500,
  'Personal Development': 1500,
};
if (Array.isArray(db.categories)) {
  let categoriesPatched = false;
  db.categories.forEach((cat) => {
    if (cat.defaultPrice === undefined || cat.defaultPrice === null || Number.isNaN(Number(cat.defaultPrice))) {
      cat.defaultPrice = DEFAULT_CATEGORY_PRICES[cat.name] || 1500;
      categoriesPatched = true;
    }
  });
  if (categoriesPatched) saveDb();
}
// Ensure extended collections exist in persisted db.json
if (!Array.isArray(db.customers)) {
  db.customers = [
    { id: 'cus-1', code: 'CUS-CHN-101', name: 'Karthik Subramanian', email: 'karthik.s@gmail.com', phone: '+91 98401 44521', locality: 'Adyar', city: 'Chennai', status: 'Active', joinedAt: '02 Nov 2026' },
    { id: 'cus-2', code: 'CUS-CHN-102', name: 'Meenakshi Sundaram', email: 'meenakshi.s@outlook.in', phone: '+91 98402 99210', locality: 'Anna Nagar', city: 'Chennai', status: 'Active', joinedAt: '14 Nov 2026' },
  ];
}
if (!Array.isArray(db.transactions)) {
  db.transactions = [
    { id: 'tx-1', txId: 'TXN-RZP-88210', bookingId: 'RDS-BK-9101', customerName: 'Karthik Subramanian', providerName: 'Adv. Ramesh Venkataraman', grossAmount: 2300, commissionAmount: 300, paymentMethod: 'UPI (GPay)', status: 'Collected', date: '10 Dec 2026', idempotencyKey: 'idem-9101' },
    { id: 'tx-2', txId: 'TXN-RZP-88211', bookingId: 'RDS-BK-9102', customerName: 'Meenakshi Sundaram', providerName: 'Adv. Ramesh Venkataraman', grossAmount: 2300, commissionAmount: 300, paymentMethod: 'UPI (PhonePe)', status: 'Collected', date: '10 Dec 2026', idempotencyKey: 'idem-9102' },
  ];
}
if (!Array.isArray(db.refunds)) {
  db.refunds = [];
}
// Initialize provider wallet balances & admin commission wallet for instant split + withdrawals
if (Array.isArray(db.providers)) {
  db.providers.forEach((pr) => {
    if (pr.walletBalance === undefined || pr.walletBalance === null) {
      pr.walletBalance = Number(pr.pendingPayout) || 0;
    }
    if (pr.withdrawnTotal === undefined || pr.withdrawnTotal === null) {
      pr.withdrawnTotal = Math.max(0, (Number(pr.totalEarnings) || 0) - (Number(pr.walletBalance) || 0));
    }
  });
}
if (!db.adminWallet) {
  const seedComm = (db.transactions || []).reduce((acc, t) => acc + (Number(t.commissionAmount) || 0), 0);
  const seedGross = (db.transactions || []).reduce((acc, t) => acc + (Number(t.grossAmount) || 0), 0);
  db.adminWallet = {
    balance: seedComm,
    totalCommission: seedComm,
    totalGrossCollected: seedGross,
    totalExpertCredited: Math.max(0, seedGross - seedComm),
  };
}

function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function parseTimeToMins(str) {
  const s = String(str || '').trim().toUpperCase();
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2]);
    const mer = m12[3];
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    if (mer === 'AM' && h === 12) h = 0;
    if (mer === 'PM' && h !== 12) h += 12;
    return h * 60 + min;
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }
  return null;
}

function formatMinsToTime(totalMins) {
  const mins = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${mer}`;
}

function parseWorkingHours(hoursStr) {
  const raw = String(hoursStr || '10:00 AM – 06:00 PM');
  const parts = raw.split(/\s*[–—-]\s*/);
  if (parts.length !== 2) return { startMins: 600, endMins: 1080, valid: false };
  const startMins = parseTimeToMins(parts[0]);
  const endMins = parseTimeToMins(parts[1]);
  if (startMins === null || endMins === null || endMins <= startMins) {
    return { startMins: 600, endMins: 1080, valid: false };
  }
  return { startMins, endMins, valid: true };
}

function isWorkingDay(dateStr, workingDaysStr) {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return true;
  const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const dayIdx = parsed.getDay();
  const wd = String(workingDaysStr || 'Mon–Sat').toLowerCase().trim();
  if (!wd || wd.includes('all') || wd.includes('daily') || wd.includes('mon–sun') || wd.includes('mon-sun')) return true;
  if (wd.includes('mon–fri') || wd.includes('mon-fri')) return dayIdx >= 1 && dayIdx <= 5;
  if (wd.includes('mon–sat') || wd.includes('mon-sat')) return dayIdx >= 1 && dayIdx <= 6;
  const tokens = wd.split(/[\s,;/]+/).map((t) => t.slice(0, 3));
  return tokens.includes(dayNames[dayIdx]);
}

function buildProviderAvailabilitySlots(prov, durationMins = 45) {
  const avail = prov.availability || {};
  const tz = isValidTimeZone(avail.timezone) ? avail.timezone : 'Asia/Kolkata';
  const { startMins, endMins } = parseWorkingHours(avail.hours || '10:00 AM – 06:00 PM');
  const slotStep = Math.max(15, Number(avail.slotMins) || 45);
  const bufferMins = Math.max(0, Number(avail.bufferMins) || 15);
  const maxDaily = Math.max(1, Number(avail.maxDailyBookings) || 8);
  const effectiveDuration = Math.max(15, Number(durationMins) || slotStep);

  // Build candidate start times either from customSlots or dynamically from working hours + slot/buffer
  let candidateStartMins = [];
  if (Array.isArray(avail.customSlots) && avail.customSlots.length > 0) {
    candidateStartMins = avail.customSlots
      .map((t) => parseTimeToMins(t))
      .filter((m) => m !== null && m >= startMins && m + effectiveDuration <= endMins)
      .sort((a, b) => a - b);
  } else {
    const step = Math.max(15, slotStep + bufferMins);
    for (let t = startMins; t + effectiveDuration <= endMins; t += step) {
      candidateStartMins.push(t);
    }
  }

  const dates = ['11 Dec 2026', '12 Dec 2026', '13 Dec 2026', '14 Dec 2026', '15 Dec 2026'];
  const blockedTokens = String(avail.blockedDates || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'none');

  const datesPayload = dates.map((d) => {
    const isBlockedDate = blockedTokens.some((b) => d.toLowerCase().includes(b) || b.includes(d.toLowerCase()));
    const isDayOpen = isWorkingDay(d, avail.workingDays || 'Mon–Sat');
    const dayBookings = db.bookings.filter(
      (b) =>
        b.providerId === prov.id &&
        b.date === d &&
        ['Confirmed', 'In Progress', 'Awaiting Provider Response', 'Rescheduled'].includes(b.bookingStatus)
    );
    const dailyCapReached = dayBookings.length >= maxDaily;
    const blocked = Boolean(avail.temporarilyUnavailable) || isBlockedDate || !isDayOpen || dailyCapReached;

    const slots = candidateStartMins.map((sMin) => {
      const timeLabel = formatMinsToTime(sMin);
      const endLabel = formatMinsToTime(sMin + effectiveDuration);
      const conflict = dayBookings.find((b) => {
        const bStart = parseTimeToMins(b.time);
        if (bStart === null) return b.time === timeLabel;
        const bDur = Math.max(15, Number(b.durationMins) || slotStep);
        const bEnd = bStart + bDur;
        const newEnd = sMin + effectiveDuration;
        return sMin < bEnd + bufferMins && bStart < newEnd + bufferMins;
      });
      const available = !blocked && !conflict;
      return {
        time: timeLabel,
        endTime: endLabel,
        durationMins: effectiveDuration,
        available,
        booked: Boolean(conflict),
        reason: avail.temporarilyUnavailable
          ? 'Expert temporarily unavailable'
          : isBlockedDate
            ? 'Unavailable date'
            : !isDayOpen
              ? 'Outside working days'
              : dailyCapReached
                ? 'Daily booking limit reached'
                : conflict
                  ? 'Already booked'
                  : '',
      };
    });

    return {
      date: d,
      blocked,
      blockedReason: avail.temporarilyUnavailable
        ? 'On Leave'
        : isBlockedDate
          ? 'Unavailable Date'
          : !isDayOpen
            ? 'Non-working Day'
            : dailyCapReached
              ? 'Fully Booked'
              : '',
      slots,
    };
  });

  return {
    providerId: prov.id,
    providerName: prov.name,
    timezone: tz,
    workingDays: avail.workingDays || 'Mon–Sat',
    hours: avail.hours || '10:00 AM – 06:00 PM',
    slotMins: slotStep,
    bufferMins,
    maxDailyBookings: maxDaily,
    serviceDurationMins: effectiveDuration,
    temporarilyUnavailable: Boolean(avail.temporarilyUnavailable),
    rescheduleCutoffHours: 4,
    standardRescheduleFee: 0,
    lateRescheduleFee: 150,
    dates: datesPayload,
  };
}

function validateBookingAvailability(prov, { date, time, durationMins, timezone, excludeBookingId }) {
  if (timezone && !isValidTimeZone(timezone)) {
    return { ok: false, status: 400, error: `Invalid timezone "${timezone}". Please use a valid IANA timezone (e.g., Asia/Kolkata).` };
  }
  const avail = prov.availability || {};
  if (avail.temporarilyUnavailable) {
    return { ok: false, status: 409, error: `${prov.name} is temporarily unavailable for new bookings.` };
  }
  const blockedTokens = String(avail.blockedDates || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'none');
  if (blockedTokens.some((b) => String(date || '').toLowerCase().includes(b) || b.includes(String(date || '').toLowerCase()))) {
    return { ok: false, status: 409, error: `${prov.name} is unavailable on ${date}. Please choose another date.` };
  }
  if (!isWorkingDay(date, avail.workingDays || 'Mon–Sat')) {
    return { ok: false, status: 409, error: `${date} is outside ${prov.name}'s working days (${avail.workingDays || 'Mon–Sat'}).` };
  }

  const slotStart = parseTimeToMins(time);
  const { startMins, endMins } = parseWorkingHours(avail.hours || '10:00 AM – 06:00 PM');
  const effDur = Math.max(15, Number(durationMins) || Number(avail.slotMins) || 45);
  const bufferMins = Math.max(0, Number(avail.bufferMins) || 15);
  const maxDaily = Math.max(1, Number(avail.maxDailyBookings) || 8);

  if (slotStart === null) {
    return { ok: false, status: 400, error: `Invalid time slot "${time}". Expected format like "10:00 AM".` };
  }
  if (slotStart < startMins || slotStart + effDur > endMins) {
    return {
      ok: false,
      status: 409,
      error: `Slot ${time} (${effDur} mins) falls outside ${prov.name}'s working hours (${avail.hours || '10:00 AM – 06:00 PM'}).`,
    };
  }
  if (Array.isArray(avail.customSlots) && avail.customSlots.length > 0) {
    const allowedMins = avail.customSlots.map((t) => parseTimeToMins(t)).filter((m) => m !== null);
    if (!allowedMins.includes(slotStart)) {
      return { ok: false, status: 409, error: `Slot ${time} is not in ${prov.name}'s configured bookable slots.` };
    }
  }

  const dayBookings = db.bookings.filter(
    (b) =>
      (!excludeBookingId || (b.id !== excludeBookingId && b.bookingId !== excludeBookingId)) &&
      b.providerId === prov.id &&
      b.date === date &&
      ['Confirmed', 'In Progress', 'Awaiting Provider Response', 'Rescheduled'].includes(b.bookingStatus)
  );
  if (dayBookings.length >= maxDaily) {
    return { ok: false, status: 409, error: `${prov.name} has reached the maximum daily booking limit (${maxDaily}) for ${date}.` };
  }
  const conflict = dayBookings.find((b) => {
    const bStart = parseTimeToMins(b.time);
    if (bStart === null) return b.time === time;
    const bDur = Math.max(15, Number(b.durationMins) || Number(avail.slotMins) || 45);
    return slotStart < bStart + bDur + bufferMins && bStart < slotStart + effDur + bufferMins;
  });
  if (conflict) {
    return {
      ok: false,
      status: 409,
      error: `Slot ${time} on ${date} overlaps with an existing booking (${conflict.time}) or buffer window. Please pick another slot.`,
    };
  }
  return { ok: true };
}

function resolveCommissionPct(categoryName, serviceId) {
  if (serviceId) {
    const srv = db.services.find((s) => s.id === serviceId);
    if (srv && srv.commissionPct !== undefined && !Number.isNaN(Number(srv.commissionPct))) {
      return Number(srv.commissionPct);
    }
  }
  const cat = db.categories.find((c) => c.name.toLowerCase() === String(categoryName || '').toLowerCase());
  if (cat && cat.commissionPct !== undefined && !Number.isNaN(Number(cat.commissionPct))) {
    return Number(cat.commissionPct);
  }
  return 12;
}

function settleCustomerPayment(bk, paymentMethod = 'UPI') {
  if (!bk || bk.settled) return null;
  const total = Math.max(0, Number(bk.totalAmount) || 0);
  const commPct = resolveCommissionPct(bk.category, bk.serviceId);
  const comm = Math.round((total * commPct) / 100);
  const expertNet = Math.max(0, total - comm);

  bk.commissionPct = commPct;
  bk.commissionAmount = comm;
  bk.expertNet = expertNet;
  bk.paymentStatus = 'Collected';
  bk.settled = true;

  // 1. Transfer commission to Admin Wallet
  db.adminWallet.balance = (Number(db.adminWallet.balance) || 0) + comm;
  db.adminWallet.totalCommission = (Number(db.adminWallet.totalCommission) || 0) + comm;
  db.adminWallet.totalGrossCollected = (Number(db.adminWallet.totalGrossCollected) || 0) + total;
  db.adminWallet.totalExpertCredited = (Number(db.adminWallet.totalExpertCredited) || 0) + expertNet;

  // 2. Credit remaining net amount directly to Expert's withdrawable wallet
  const prov = db.providers.find((x) => x.id === bk.providerId);
  if (prov) {
    prov.walletBalance = (Number(prov.walletBalance) || 0) + expertNet;
    prov.pendingPayout = prov.walletBalance;
    prov.totalEarnings = (Number(prov.totalEarnings) || 0) + expertNet;
  }

  // 3. Record live transaction
  const tx = {
    id: `tx-${Date.now()}`,
    txId: `TXN-RZP-${Math.floor(88300 + Math.random() * 11000)}`,
    bookingId: bk.bookingId,
    customerName: bk.customerName,
    providerId: bk.providerId,
    providerName: bk.providerName,
    grossAmount: total,
    collectedAmount: total,
    commissionPct: commPct,
    commissionAmount: comm,
    providerPayable: expertNet,
    paymentMethod: paymentMethod || 'UPI',
    status: 'Collected',
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    idempotencyKey: `idem-${bk.bookingId}-${Date.now()}`,
  };
  db.transactions.unshift(tx);

  db.notifications.unshift({
    id: `ntf-${Date.now()}-wallet`,
    audience: 'provider',
    title: `₹${expertNet.toLocaleString('en-IN')} Credited to Wallet`,
    message: `Booking ${bk.bookingId}: ₹${total.toLocaleString('en-IN')} paid → ${commPct}% commission (₹${comm}) to Admin, ₹${expertNet} added to your withdrawable balance.`,
    time: 'Just now',
    read: false,
  });
  return tx;
}
if (!Array.isArray(db.expertiseAreas)) {
  db.expertiseAreas = [
    { id: 'exp-101', name: 'Property & Rental Agreements', description: 'Sale deed verification, rental leases, patta/EC review.', categoryId: 'cat-1', categoryName: 'Legal Services', iconOrImage: '', displayOrder: 1, qualificationField: 'Bar Council Enrollment', active: true, customerVisible: true, archived: false, createdAt: '01 Dec 2026' },
    { id: 'exp-102', name: 'GST & MSME Tax Filing', description: 'Monthly GST compliance, startup tax filing & advisory.', categoryId: 'cat-2', categoryName: 'Business Consulting', iconOrImage: '', displayOrder: 2, qualificationField: 'ICAI Membership / CA', active: true, customerVisible: true, archived: false, createdAt: '01 Dec 2026' },
    { id: 'exp-103', name: 'Full-Stack & Cloud Architecture', description: 'System architecture, cloud migration & code reviews.', categoryId: 'cat-3', categoryName: 'Technology', iconOrImage: '', displayOrder: 3, qualificationField: 'Engineering Degree / Cloud Cert', active: true, customerVisible: true, archived: false, createdAt: '02 Dec 2026' },
    { id: 'exp-104', name: 'Competitive Exam Mentoring', description: 'Structured academic coaching and exam strategy.', categoryId: 'cat-4', categoryName: 'Education', iconOrImage: '', displayOrder: 4, qualificationField: 'Degree / Teaching Credential', active: true, customerVisible: true, archived: false, createdAt: '03 Dec 2026' },
    { id: 'exp-105', name: 'Executive Career Transitions', description: 'Resume strategy, interview coaching & career mapping.', categoryId: 'cat-5', categoryName: 'Career Guidance', iconOrImage: '', displayOrder: 5, qualificationField: 'ICF / HR Leadership Proof', active: true, customerVisible: true, archived: false, createdAt: '04 Dec 2026' },
  ];
}
if (!Array.isArray(db.disputes)) {
  db.disputes = [
    {
      id: 'dsp-101',
      disputeCode: 'DSP-CHN-501',
      bookingId: 'RDS-BK-9102',
      customerName: 'Meenakshi Sundaram',
      customerPhone: '+91 98402 99210',
      providerId: 'prv-1',
      providerName: 'Adv. Ramesh Venkataraman',
      serviceName: 'Property Sale Deed & Rental Agreement Review',
      category: 'Service Quality',
      raisedBy: 'Customer',
      description: 'Customer requested additional patta verification clause review that was cut short due to video call drop.',
      submittedAt: '10 Dec 2026, 04:15 PM',
      priority: 'High',
      severity: 'Major',
      status: 'Investigation',
      assignedAdmin: 'Kavya Sharma',
      slaDeadline: '12 Dec 2026, 04:15 PM',
      paymentAmount: 2300,
      paymentStatus: 'Collected',
      refundRequested: 500,
      refundStatus: 'Pending Approval',
      evidence: ['call_disconnect_log.png', 'chat_transcript_9102.pdf'],
      internalNotes: 'Checking session duration logs with expert.',
      investigationFindings: 'Session lasted 32 of 45 mins due to network drop at customer end; expert offered 20-min follow-up.',
      resolutionDecision: '',
      history: [
        { date: '10 Dec 2026, 04:15 PM', actor: 'Meenakshi Sundaram', action: 'Dispute Raised', status: 'New', note: 'Submitted from Customer App.' },
        { date: '10 Dec 2026, 04:40 PM', actor: 'Kavya Sharma', action: 'Assigned & Investigating', status: 'Investigation', note: 'Requested session summary from expert.' },
      ],
    },
    {
      id: 'dsp-102',
      disputeCode: 'DSP-CHN-502',
      bookingId: 'RDS-BK-9101',
      customerName: 'Karthik Subramanian',
      customerPhone: '+91 98401 44521',
      providerId: 'prv-2',
      providerName: 'CA Priya Subramanian',
      serviceName: 'GST Return & MSME Tax Advisory',
      category: 'Payment Dispute',
      raisedBy: 'Customer',
      description: 'Customer reported duplicate UPI debit attempt during checkout; verified single gateway settlement.',
      submittedAt: '09 Dec 2026, 11:20 AM',
      priority: 'Medium',
      severity: 'Moderate',
      status: 'Awaiting Information',
      assignedAdmin: 'Arun Prakash',
      slaDeadline: '11 Dec 2026, 11:20 AM',
      paymentAmount: 2300,
      paymentStatus: 'Collected',
      refundRequested: 2300,
      refundStatus: 'Pending Approval',
      evidence: ['upi_bank_statement_masked.pdf'],
      internalNotes: 'Awaiting bank UTR reference from customer.',
      investigationFindings: '',
      resolutionDecision: '',
      history: [
        { date: '09 Dec 2026, 11:20 AM', actor: 'Karthik Subramanian', action: 'Payment Dispute Raised', status: 'New', note: 'Duplicate debit check requested.' },
        { date: '09 Dec 2026, 01:05 PM', actor: 'Arun Prakash', action: 'Requested UTR Proof', status: 'Awaiting Information', note: 'Notified customer in-app.' },
      ],
    },
    {
      id: 'dsp-103',
      disputeCode: 'DSP-CHN-503',
      bookingId: 'RDS-QT-4015',
      customerName: 'Praveen Rajagopal',
      customerPhone: '+91 98409 77312',
      providerId: 'prv-1',
      providerName: 'Adv. Ramesh Venkataraman',
      serviceName: 'Property Sale Deed & Rental Agreement Review',
      category: 'No-show Report',
      raisedBy: 'Expert',
      description: 'Expert reported customer did not respond at scheduled home-visit address in OMR Perungudi.',
      submittedAt: '08 Dec 2026, 06:30 PM',
      priority: 'High',
      severity: 'Major',
      status: 'Escalated',
      assignedAdmin: 'Kavya Sharma',
      slaDeadline: '10 Dec 2026, 06:30 PM',
      paymentAmount: 2300,
      paymentStatus: 'Unpaid',
      refundRequested: 0,
      refundStatus: 'None',
      evidence: ['arrival_checkin_omr.jpg'],
      internalNotes: 'Escalated for travel-fee compensation review.',
      investigationFindings: 'Expert checked in on time; customer rescheduled due to emergency.',
      resolutionDecision: '',
      history: [
        { date: '08 Dec 2026, 06:30 PM', actor: 'Adv. Ramesh Venkataraman', action: 'No-show Reported', status: 'New', note: 'Submitted via Expertise App.' },
        { date: '09 Dec 2026, 10:00 AM', actor: 'Kavya Sharma', action: 'Escalated', status: 'Escalated', note: 'Escalated to Operations Lead for travel fee policy.' },
      ],
    },
    {
      id: 'dsp-104',
      disputeCode: 'DSP-CHN-498',
      bookingId: 'RDS-BK-9051',
      customerName: 'Karthik Subramanian',
      customerPhone: '+91 98401 44521',
      providerId: 'prv-1',
      providerName: 'Adv. Ramesh Venkataraman',
      serviceName: 'Property Sale Deed & Rental Agreement Review',
      category: 'Refund Request',
      raisedBy: 'Customer',
      description: 'Rescheduling conflict resolved with partial fee adjustment.',
      submittedAt: '05 Dec 2026, 02:00 PM',
      priority: 'Low',
      severity: 'Minor',
      status: 'Resolved',
      assignedAdmin: 'Kavya Sharma',
      slaDeadline: '07 Dec 2026, 02:00 PM',
      paymentAmount: 2300,
      paymentStatus: 'Collected',
      refundRequested: 300,
      refundStatus: 'Processed',
      evidence: ['reschedule_confirmation.pdf'],
      internalNotes: 'Closed amicably.',
      investigationFindings: 'Mutual reschedule confirmed within 24h window.',
      resolutionDecision: 'Approved ₹300 goodwill adjustment and closed case.',
      resolvedAt: '06 Dec 2026, 11:30 AM',
      resolutionHours: 21.5,
      history: [
        { date: '05 Dec 2026, 02:00 PM', actor: 'Karthik Subramanian', action: 'Dispute Raised', status: 'New', note: 'Requested partial fee waiver.' },
        { date: '06 Dec 2026, 11:30 AM', actor: 'Kavya Sharma', action: 'Resolved & Closed', status: 'Resolved', note: 'Approved ₹300 adjustment.' },
      ],
    },
  ];
}
if (!Array.isArray(db.searchEvents)) {
  db.searchEvents = [
    { id: 'se-1', eventKey: 'seed-1', query: 'Property Sale Deed', categoryName: 'Legal Services', expertiseName: 'Property & Rental Agreements', city: 'Chennai', locality: 'Adyar', resultsCount: 2, convertedToBooking: true, createdAt: '10 Dec 2026' },
    { id: 'se-2', eventKey: 'seed-2', query: 'GST Filing', categoryName: 'Business Consulting', expertiseName: 'GST & MSME Tax Filing', city: 'Chennai', locality: 'Anna Nagar', resultsCount: 2, convertedToBooking: true, createdAt: '10 Dec 2026' },
    { id: 'se-3', eventKey: 'seed-3', query: 'Cloud Architecture Audit', categoryName: 'Technology', expertiseName: 'Full-Stack & Cloud Architecture', city: 'Chennai', locality: 'OMR Perungudi', resultsCount: 1, convertedToBooking: false, createdAt: '10 Dec 2026' },
    { id: 'se-4', eventKey: 'seed-4', query: 'Interior Vastu Consultant', categoryName: 'Uncategorised', expertiseName: 'Vastu & Space Advisory', city: 'Chennai', locality: 'Velachery', resultsCount: 0, convertedToBooking: false, createdAt: '10 Dec 2026' },
    { id: 'se-5', eventKey: 'seed-5', query: 'Startup IP Trademark', categoryName: 'Legal Services', expertiseName: 'Property & Rental Agreements', city: 'Chennai', locality: 'T. Nagar', resultsCount: 0, convertedToBooking: false, createdAt: '09 Dec 2026' },
    { id: 'se-6', eventKey: 'seed-6', query: 'Career Mock Interview', categoryName: 'Career Guidance', expertiseName: 'Executive Career Transitions', city: 'Chennai', locality: 'Mylapore', resultsCount: 1, convertedToBooking: false, createdAt: '09 Dec 2026' },
    { id: 'se-7', eventKey: 'seed-7', query: 'Solar Rooftop Consultant', categoryName: 'Uncategorised', expertiseName: 'Solar Energy Advisory', city: 'Coimbatore', locality: 'RS Puram', resultsCount: 0, convertedToBooking: false, createdAt: '09 Dec 2026' },
    { id: 'se-8', eventKey: 'seed-8', query: 'CA Tax Audit', categoryName: 'Business Consulting', expertiseName: 'GST & MSME Tax Filing', city: 'Bengaluru', locality: 'Indiranagar', resultsCount: 0, convertedToBooking: false, createdAt: '08 Dec 2026' },
  ];
}
if (!Array.isArray(db.serviceRequests)) {
  db.serviceRequests = [
    { id: 'srq-1', requestCode: 'REQ-CHN-101', title: 'Solar Rooftop Net-Metering Advisory', description: 'Looking for an independent consultant to evaluate residential rooftop solar ROI in Velachery.', city: 'Chennai', locality: 'Velachery', customerName: 'Karthik Subramanian', status: 'Under Admin Review', createdAt: '10 Dec 2026' },
  ];
}
if (!db.aboutInfo) {
  db.aboutInfo = {
    companyName: 'RPM Services Technologies Pvt. Ltd.',
    tagline: 'Connecting people with expertise',
    heroSummary:
      "Connecting people with verified independent experts and professional services — seamlessly online, at the expert's location, or at your doorstep.",
    description:
      'RPM is a multi-category professional services and expertise marketplace built to make discovering, comparing, and booking trusted specialists effortless. Starting in Chennai and expanding across India, every expert on RPM goes through credential and identity verification so you can book with confidence.',
    highlights: [
      'Verified Qualifications & Profiles',
      'Compare Up to 4 Experts Side-by-Side',
      'Scheduled, Instant, Quotation & Package Bookings',
      'Easy Rescheduling & Transparent Pricing',
    ],
    address: '42, Sardar Patel Road, Adyar, Chennai, Tamil Nadu 600020',
    helpline: '+91 44 4812 9300',
    supportPhone: '+91 98409 72145',
    email: 'support@rpmplatform.in',
    website: 'www.rpmplatform.in',
    supportHours: 'Mon – Sat, 9:00 AM – 8:00 PM IST',
    updatedAt: '11 Dec 2026',
  };
}
if (!Array.isArray(db.adminUsers)) {
  db.adminUsers = [];
}
const primaryAdminHash = hashPassword('Dak_2007');
const existingPrimaryAdmin = db.adminUsers.find((a) => a.id === 'adm-1' || a.adminId.toLowerCase() === 'darshan');
if (existingPrimaryAdmin) {
  existingPrimaryAdmin.adminId = 'Darshan';
  existingPrimaryAdmin.name = 'Darshan SureshKumar';
  existingPrimaryAdmin.email = 'darshansureshkumar8a@gmail.com';
  existingPrimaryAdmin.role = 'SUPER_ADMIN';
  existingPrimaryAdmin.roleLabel = 'Super Admin';
  existingPrimaryAdmin.status = 'Active';
  existingPrimaryAdmin.passwordHash = primaryAdminHash;
} else {
  db.adminUsers.unshift({
    id: 'adm-1',
    adminId: 'Darshan',
    name: 'Darshan SureshKumar',
    email: 'darshansureshkumar8a@gmail.com',
    role: 'SUPER_ADMIN',
    roleLabel: 'Super Admin',
    status: 'Active',
    passwordHash: primaryAdminHash,
  });
}
function saveDb() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  syncDbToPostgres(db).catch(() => { });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Role',
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
  });
}

function appendAudit(actor, role, action, relatedRecord, previousValue, newValue, reason) {
  db.activityLogs.unshift({
    id: `act-${Date.now()}`,
    timestamp: new Date().toLocaleString('en-IN', { hour12: true }),
    actor,
    role,
    action,
    relatedRecord,
    previousValue,
    newValue,
    reason,
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Role',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const p = url.pathname;
  const authUser = getAuthUser(req);

  try {
    if (req.method === 'GET' && p === '/api/v1/health') {
      const pgStatus = getPgStatus();
      return sendJson(res, 200, {
        status: 'UP',
        mode: pgStatus.connected
          ? 'Dual-Database Sync Active (PostgreSQL 16 + backend/db.json)'
          : 'Shared Local REST API (backend/db.json active; PostgreSQL 16 pending credentials)',
        databases: {
          jsonDb: { connected: true, path: 'backend/db.json' },
          postgresql: pgStatus,
        },
        city: 'Chennai',
        timestamp: new Date().toISOString(),
      });
    }

    // --- AUTHENTICATION & JWT ---
    if (req.method === 'POST' && p === '/api/v1/auth/login') {
      const body = await parseBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const requestedRole = String(body.role || '').toUpperCase().replace(/\s+/g, '_');

      let role = requestedRole || 'CUSTOMER';
      let userId = 'usr-demo';
      let name = body.name || 'Karthik Subramanian';
      let providerId = undefined;

      if (body.adminId || body.userId || (role.includes('ADMIN') && body.password !== undefined)) {
        const lookupId = String(body.adminId || body.userId || '').trim().toUpperCase();
        const pwd = String(body.password || '');
        if (!lookupId || !pwd) {
          return sendJson(res, 400, { error: 'Admin User ID and password are required.' });
        }
        const adminAccount = db.adminUsers.find(
          (a) => a.adminId.toUpperCase() === lookupId || a.email.toLowerCase() === lookupId.toLowerCase()
        );
        if (!adminAccount || hashPassword(pwd) !== adminAccount.passwordHash) {
          return sendJson(res, 401, { error: 'Invalid Admin User ID or password.' });
        }
        if (adminAccount.status !== 'Active') {
          return sendJson(res, 403, { error: 'This admin account is currently suspended or inactive.' });
        }
        const permissions = ROLE_PERMISSIONS[adminAccount.role] || ROLE_PERMISSIONS.SUPER_ADMIN;
        const accessToken = signJwt({
          sub: adminAccount.id,
          adminId: adminAccount.adminId,
          email: adminAccount.email,
          name: adminAccount.name,
          role: adminAccount.role,
          permissions,
        });
        appendAudit(adminAccount.name, adminAccount.roleLabel, 'Admin Sign-In', adminAccount.adminId, 'Logged Out', 'Authenticated', 'Admin Panel unique ID login');
        saveDb();
        return sendJson(res, 200, {
          accessToken,
          tokenType: 'Bearer',
          user: {
            id: adminAccount.id,
            adminId: adminAccount.adminId,
            name: adminAccount.name,
            email: adminAccount.email,
            role: adminAccount.role,
            roleLabel: adminAccount.roleLabel,
            permissions,
          },
        });
      }

      if (role.includes('ADMIN')) {
        role = ROLE_PERMISSIONS[role] ? role : 'SUPER_ADMIN';
        userId = `adm-${role.toLowerCase()}`;
        name = body.name || 'Vikramaditya Nair';
      } else if (role === 'PROVIDER' || role === 'EXPERT') {
        if (!email || !body.password) {
          return sendJson(res, 400, { error: 'Email and password are required.' });
        }
        const prov = db.providers.find((x) => String(x.email || '').trim().toLowerCase() === email);
        if (!prov) {
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }
        const storedHash = prov.passwordHash || hashPassword('123456');
        if (!verifyPassword(String(body.password), storedHash)) {
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }
        role = 'PROVIDER';
        userId = prov.id;
        providerId = prov.id;
        name = prov.name;
        const permissions = ROLE_PERMISSIONS.PROVIDER;
        const accessToken = signJwt({ sub: userId, email: prov.email, name, role, providerId, permissions });
        return sendJson(res, 200, {
          accessToken,
          tokenType: 'Bearer',
          user: {
            id: userId,
            name,
            email: prov.email,
            role,
            roleLabel: 'Expert',
            providerId,
            verificationStatus: prov.verificationStatus,
            accountStatus: prov.accountStatus,
            permissions,
          },
        });
      } else {
        const prov = db.providers.find((x) => x.email.toLowerCase() === email || x.id === body.providerId);
        if (prov) {
          if (prov.passwordHash && body.password && !verifyPassword(body.password, prov.passwordHash)) {
            return sendJson(res, 401, { error: 'Invalid email or password.' });
          }
          role = 'PROVIDER';
          userId = prov.id;
          providerId = prov.id;
          name = prov.name;
        } else {
          role = 'CUSTOMER';
          const cust = db.customers.find((x) => x.email.toLowerCase() === email);
          if (cust && cust.passwordHash && body.password !== undefined && !verifyPassword(String(body.password), cust.passwordHash)) {
            return sendJson(res, 401, { error: 'Invalid email or password.' });
          }
          userId = cust ? cust.id : 'cus-1';
          name = cust ? cust.name : (body.name || 'Karthik Subramanian');
        }
      }

      const permissions = ROLE_PERMISSIONS[role] || [];
      const accessToken = signJwt({ sub: userId, email: email || `${role.toLowerCase()}@rpmdscheduling.in`, name, role, providerId, permissions });
      return sendJson(res, 200, {
        accessToken,
        tokenType: 'Bearer',
        user: { id: userId, name, email: email || `${role.toLowerCase()}@rpmdscheduling.in`, role, providerId, permissions },
      });
    }

    if (req.method === 'POST' && p === '/api/v1/auth/register') {
      const body = await parseBody(req);
      const rawRole = String(body.role || 'CUSTOMER').trim().toUpperCase();
      if (rawRole.includes('ADMIN')) {
        return sendJson(res, 403, { error: 'Self-registration with administrative roles is not allowed.' });
      }
      const role = rawRole === 'EXPERT' || rawRole === 'PROVIDER' ? 'PROVIDER' : 'CUSTOMER';
      if (role === 'PROVIDER') {
        const name = String(body.name || '').trim();
        const cleanEmail = String(body.email || '').trim().toLowerCase();
        const rawPassword = String(body.password || '');
        if (!name || name.length < 2) {
          return sendJson(res, 400, { error: 'Full name is required (min 2 characters).' });
        }
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return sendJson(res, 400, { error: 'A valid email address is required.' });
        }
        if (!rawPassword || rawPassword.length < 6) {
          return sendJson(res, 400, { error: 'Password is required (min 6 characters).' });
        }
        const duplicateProv = db.providers.find((x) => String(x.email || '').trim().toLowerCase() === cleanEmail);
        if (duplicateProv) {
          return sendJson(res, 409, { error: 'An expert account with this email already exists. Please sign in.' });
        }

        const id = `prv-${Date.now()}`;
        const code = `PRV-CHN-${Math.floor(210 + Math.random() * 780)}`;
        const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'EX';
        const qual = body.educationalQualification
          ? `${body.educationalQualification.degree} (${body.educationalQualification.institution}${body.educationalQualification.graduationYear ? `, ${body.educationalQualification.graduationYear}` : ''})`
          : (body.qualifications || 'Verified Degree');
        let storedDocs = undefined;
        if (Array.isArray(body.verificationDocuments) && body.verificationDocuments.length > 0) {
          storedDocs = [];
          for (const d of body.verificationDocuments) {
            if (typeof d?.previewUrl === 'string' && d.previewUrl.startsWith('data:') && !d.previewUrl.startsWith('data:image/svg+xml')) {
              try {
                storedDocs.push(validateAndStoreVerificationDoc(id, d));
              } catch (valErr) {
                return sendJson(res, valErr.statusCode || 400, { error: valErr.message });
              }
            } else {
              storedDocs.push(d);
            }
          }
        }
        const storedPhotoDoc = storedDocs?.find((d) => d.kind === 'photo');
        const resolvedSelectedCategories = Array.isArray(body.selectedCategories) && body.selectedCategories.length > 0
          ? body.selectedCategories.map((sc) => {
              const matched = db.categories.find(
                (c) => c.id === sc?.id || c.name.toLowerCase() === String(sc?.name || sc || '').toLowerCase()
              );
              const catDefaultPrice = Number(matched?.defaultPrice) || 1500;
              const rawExpertPrice = sc?.providerPrice ?? sc?.price ?? sc?.defaultPrice;
              const expertPrice = rawExpertPrice !== undefined && !Number.isNaN(Number(rawExpertPrice)) && Number(rawExpertPrice) > 0
                ? Number(rawExpertPrice)
                : catDefaultPrice;
              const commPct = Number(matched?.commissionPct ?? sc?.commissionPct) || 12;
              return {
                id: matched?.id || String(sc?.id || `cat-${Date.now()}`),
                name: matched?.name || String(sc?.name || sc || 'Legal Services'),
                providerPrice: expertPrice,
                defaultPrice: catDefaultPrice,
                commissionPct: commPct,
                customerPrice: Math.round(expertPrice * (1 + commPct / 100)),
              };
            })
          : (() => {
              const matched = db.categories.find(
                (c) => c.id === body.categoryId || c.name.toLowerCase() === String(body.category || 'Legal Services').toLowerCase()
              );
              if (!matched) return [];
              const catDefaultPrice = Number(matched.defaultPrice) || 1500;
              const expertPrice = body.servicePrice !== undefined && Number(body.servicePrice) > 0
                ? Number(body.servicePrice)
                : catDefaultPrice;
              const commPct = Number(matched.commissionPct) || 12;
              return [{
                id: matched.id,
                name: matched.name,
                providerPrice: expertPrice,
                defaultPrice: catDefaultPrice,
                commissionPct: commPct,
                customerPrice: Math.round(expertPrice * (1 + commPct / 100)),
              }];
            })();
        const primaryCategory = resolvedSelectedCategories[0]?.name || body.category || 'Legal Services';
        const primaryServicePrice = resolvedSelectedCategories[0]?.providerPrice ?? resolvedSelectedCategories[0]?.defaultPrice ?? (Number(body.servicePrice) || 1500);
        const newProv = {
          id,
          code,
          name,
          initials,
          title: body.title || `${primaryCategory} Specialist`,
          email: cleanEmail,
          role: 'PROVIDER',
          passwordHash: hashPasswordScrypt(rawPassword),
          phone: body.phone || '+91 98400 00000',
          category: primaryCategory,
          selectedCategories: resolvedSelectedCategories,
          servicePrice: primaryServicePrice,
          expertiseArea: body.expertiseArea || 'General Advisory',
          qualifications: qual,
          educationalQualification: body.educationalQualification || null,
          experienceYears: Number(body.experienceYears) || 3,
          bio: body.bio || 'Independent professional registered on RPM DScheduling Chennai.',
          languages: body.languages || ['English', 'Tamil'],
          city: 'Chennai',
          serviceableLocalities: body.serviceableLocalities || ['Adyar'],
          providerLocation: body.providerLocation || 'Chennai, Tamil Nadu',
          documentsSubmitted: storedDocs && storedDocs.length > 0
            ? storedDocs.map((d) => d.fileName)
            : Array.isArray(body.verifiedDocuments) && body.verifiedDocuments.length > 0
              ? body.verifiedDocuments
              : ['Govt_Photo_ID_Verified.pdf', 'Educational_Degree_Certificate.pdf'],
          profilePhotoUrl: storedPhotoDoc?.secureUrl || body.profilePhotoUrl || buildSvgPreview(name, `${body.category || 'Expert'} • Chennai`, 'LIVE PHOTO', true),
          verificationDocuments: storedDocs,
          verificationStatus: 'Pending',
          accountStatus: 'Pending',
          rating: 5.0,
          reviewsCount: 0,
          totalEarnings: 0,
          pendingPayout: 0,
          walletBalance: 0,
          withdrawnTotal: 0,
          bankAccountMasked: 'Pending KYC',
          availability: {
            workingDays: 'Mon–Sat',
            hours: '10:00 AM – 06:00 PM',
            slotMins: 45,
            bufferMins: 15,
            maxDailyBookings: 6,
            noticeHours: 2,
            blockedDates: 'None',
            onlineEnabled: true,
            inPersonEnabled: true,
            temporarilyUnavailable: false,
          },
        };
        ensureProviderDocs(newProv);
        db.providers.unshift(newProv);
        db.notifications.unshift({
          id: `ntf-${Date.now()}`,
          audience: 'admin',
          title: `New Expert Verification: ${newProv.name}`,
          message: `${newProv.qualifications} • ${newProv.documentsSubmitted.length} docs submitted.`,
          time: 'Just now',
          read: false,
        });
        appendAudit(newProv.name, 'Provider', 'Registered Expert Profile', newProv.code, 'None', 'Pending Verification', qual);
        saveDb();
        const permissions = ROLE_PERMISSIONS.PROVIDER;
        const accessToken = signJwt({ sub: newProv.id, email: newProv.email, name: newProv.name, role: 'PROVIDER', providerId: newProv.id, permissions });
        const { passwordHash: _ignoredProvHash, ...safeProv } = newProv;
        return sendJson(res, 201, {
          accessToken,
          tokenType: 'Bearer',
          user: { id: newProv.id, name: newProv.name, email: newProv.email, role: 'PROVIDER', roleLabel: 'Expert', providerId: newProv.id, verificationStatus: newProv.verificationStatus, accountStatus: newProv.accountStatus, permissions },
          provider: safeProv,
        });
      }

      const cleanEmail = String(body.email || `customer.${Date.now()}@gmail.com`).trim().toLowerCase();
      const existingCust = db.customers.find((c) => c.email.toLowerCase() === cleanEmail);
      if (existingCust) {
        return sendJson(res, 409, { error: 'An account with this email already exists. Please sign in.' });
      }
      const cust = {
        id: `cus-${Date.now()}`,
        code: `CUS-CHN-${Math.floor(110 + Math.random() * 880)}`,
        name: String(body.name || 'New Customer').trim(),
        email: cleanEmail,
        phone: body.phone || '+91 98400 00000',
        locality: body.locality || 'Adyar',
        city: body.city || 'Chennai',
        status: 'Active',
        joinedAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        ...(body.password ? { passwordHash: hashPassword(String(body.password)) } : {}),
      };
      db.customers.unshift(cust);
      saveDb();
      const permissions = ROLE_PERMISSIONS.CUSTOMER;
      const accessToken = signJwt({ sub: cust.id, email: cust.email, name: cust.name, role: 'CUSTOMER', permissions });
      const { passwordHash: _ignoredHash, ...safeCust } = cust;
      return sendJson(res, 201, {
        accessToken,
        tokenType: 'Bearer',
        user: { id: cust.id, name: cust.name, email: cust.email, phone: cust.phone, locality: cust.locality, city: cust.city, role: 'CUSTOMER', permissions },
        customer: safeCust,
      });
    }

    if (req.method === 'GET' && p === '/api/v1/auth/me') {
      if (!authUser) return sendJson(res, 401, { error: 'Missing or invalid Bearer token' });
      if (authUser.role === 'PROVIDER') {
        const liveProv = db.providers.find((x) => x.id === (authUser.providerId || authUser.sub));
        return sendJson(res, 200, {
          authenticated: true,
          expiresAt: authUser.exp,
          user: {
            id: authUser.sub,
            providerId: liveProv?.id || authUser.providerId || authUser.sub,
            name: liveProv?.name || authUser.name,
            email: liveProv?.email || authUser.email,
            role: 'PROVIDER',
            roleLabel: 'Expert',
            verificationStatus: liveProv?.verificationStatus || 'Pending',
            accountStatus: liveProv?.accountStatus || 'Pending',
            permissions: authUser.permissions || [],
          },
        });
      }
      const liveCust = db.customers.find((c) => c.id === authUser.sub || (authUser.email && c.email.toLowerCase() === String(authUser.email).toLowerCase()));
      return sendJson(res, 200, {
        authenticated: true,
        expiresAt: authUser.exp,
        user: {
          id: authUser.sub,
          name: liveCust?.name || authUser.name,
          email: liveCust?.email || authUser.email,
          phone: liveCust?.phone || authUser.phone,
          locality: liveCust?.locality || 'Adyar',
          city: liveCust?.city || 'Chennai',
          role: authUser.role,
          permissions: authUser.permissions || [],
        },
      });
    }

    if (req.method === 'POST' && p === '/api/v1/auth/logout') {
      const rawAuth = req.headers.authorization || '';
      if (rawAuth.startsWith('Bearer ')) {
        const token = rawAuth.slice(7).trim();
        if (token) revokedTokens.add(token);
      }
      return sendJson(res, 200, { ok: true, message: 'Logged out successfully.' });
    }

    if (req.method === 'POST' && p === '/api/v1/auth/refresh') {
      if (!authUser) return sendJson(res, 401, { error: 'Missing or expired Bearer token. Please sign in again.' });
      const { iat: _iat, exp: _exp, ...claims } = authUser;
      const accessToken = signJwt(claims);
      return sendJson(res, 200, { accessToken, tokenType: 'Bearer', user: claims });
    }

    // --- CUSTOMER PHONE SMS OTP AUTHENTICATION ---
    // Dev mode uses env-configured common OTP (12345); Production strictly disables fixed OTP & generates random 5-digit OTP.
    if (req.method === 'POST' && p === '/api/v1/auth/otp/request') {
      const body = await parseBody(req);
      const normalizedPhone = normalizePhone(body.countryCode || '+91', body.mobileNumber || body.phone || '');
      if (!normalizedPhone) {
        return sendJson(res, 400, { error: 'Please enter a valid 10-digit mobile number.' });
      }

      const now = Date.now();
      const existing = otpStore.get(normalizedPhone);
      if (existing && now - existing.windowStart < 10 * 60 * 1000 && existing.requestCount >= 5) {
        return sendJson(res, 429, { error: 'Too many OTP requests. Please wait a few minutes before retrying.' });
      }

      const otpCode = OTP_DEV_ENABLED ? OTP_DEV_FIXED_CODE : String(crypto.randomInt(10000, 99999));
      const otpHash = hashPassword(`${normalizedPhone}:${otpCode}`);
      const nextCount = existing && now - existing.windowStart < 10 * 60 * 1000 ? existing.requestCount + 1 : 1;
      const windowStart = existing && now - existing.windowStart < 10 * 60 * 1000 ? existing.windowStart : now;

      otpStore.set(normalizedPhone, {
        otpHash,
        expiresAt: now + 5 * 60 * 1000,
        attempts: 0,
        requestCount: nextCount,
        windowStart,
      });

      const smsResult = await sendOtpSms(normalizedPhone, otpCode);

      return sendJson(res, 200, {
        sent: true,
        normalizedPhone,
        expiresInSeconds: 300,
        devMode: OTP_DEV_ENABLED,
        smsProvider: smsResult.provider,
        message: OTP_DEV_ENABLED
          ? 'OTP sent successfully (Development mode — configure SMS_PROVIDER in .env for real SMS).'
          : `OTP sent via ${smsResult.provider.toUpperCase()} SMS to ${normalizedPhone}.`,
      });
    }

    if (req.method === 'POST' && p === '/api/v1/auth/otp/verify') {
      const body = await parseBody(req);
      const normalizedPhone = normalizePhone(body.countryCode || '+91', body.mobileNumber || body.phone || '');
      if (!normalizedPhone) {
        return sendJson(res, 400, { error: 'Please enter a valid 10-digit mobile number.' });
      }
      const otp = String(body.otp || '').trim();
      if (!/^\d{5}$/.test(otp)) {
        return sendJson(res, 400, { error: 'Please enter a valid 5-digit OTP.' });
      }

      const record = otpStore.get(normalizedPhone);
      if (!record) {
        return sendJson(res, 400, { error: 'No active OTP found for this mobile number. Please request a new OTP.' });
      }
      if (Date.now() > record.expiresAt) {
        otpStore.delete(normalizedPhone);
        return sendJson(res, 400, { error: 'OTP has expired. Please request a new OTP.' });
      }
      if (record.attempts >= 5) {
        otpStore.delete(normalizedPhone);
        return sendJson(res, 429, { error: 'Maximum OTP attempts exceeded. Please request a new OTP.' });
      }

      const providedHash = hashPassword(`${normalizedPhone}:${otp}`);
      if (providedHash !== record.otpHash) {
        record.attempts += 1;
        return sendJson(res, 401, {
          error: `Invalid OTP. ${Math.max(0, 5 - record.attempts)} attempt(s) remaining.`,
        });
      }

      // OTP Valid! Clear OTP so it cannot be replayed
      otpStore.delete(normalizedPhone);
      const verifiedAt = new Date().toISOString();

      // Find existing customer by unique normalised phone (prevents duplicates) or register new customer
      let customer = db.customers.find((c) => normalizeExistingPhone(c.phone) === normalizedPhone);
      let isNewCustomer = false;

      if (customer) {
        customer.phone = normalizedPhone;
        customer.phoneVerified = true;
        customer.phoneVerifiedAt = verifiedAt;
        if (body.name && String(body.name).trim() && customer.name === 'Customer') {
          customer.name = String(body.name).trim();
        }
      } else {
        isNewCustomer = true;
        customer = {
          id: `cus-${crypto.randomUUID().slice(0, 8)}`,
          code: `CUS-CHN-${Math.floor(110 + Math.random() * 880)}`,
          name: String(body.name || '').trim() || `Customer ${normalizedPhone.slice(-4)}`,
          email: String(body.email || '').trim() || `user.${normalizedPhone.slice(-4)}@rpmdscheduling.in`,
          phone: normalizedPhone,
          phoneVerified: true,
          phoneVerifiedAt: verifiedAt,
          locality: String(body.locality || 'Adyar'),
          city: String(body.city || 'Chennai'),
          pincode: String(body.pincode || '600020'),
          status: 'Active',
          joinedAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        };
        db.customers.unshift(customer);
        appendAudit(customer.name, 'Customer', 'Registered via Phone OTP', customer.code, 'None', 'Verified & Active', normalizedPhone);
      }

      saveDb();
      const permissions = ROLE_PERMISSIONS.CUSTOMER;
      const accessToken = signJwt({
        sub: customer.id,
        phone: normalizedPhone,
        email: customer.email,
        name: customer.name,
        role: 'CUSTOMER',
        permissions,
      });

      return sendJson(res, 200, {
        verified: true,
        isNewCustomer,
        accessToken,
        tokenType: 'Bearer',
        user: {
          id: customer.id,
          code: customer.code,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          locality: customer.locality,
          city: customer.city,
          pincode: customer.pincode || '600020',
          phoneVerified: true,
          phoneVerifiedAt: verifiedAt,
          role: 'CUSTOMER',
          permissions,
        },
      });
    }

    // --- PUBLIC DISCOVERY (ONLY APPROVED & ACTIVE ENTITIES, NO PRIVATE DOCS) ---
    if (req.method === 'GET' && p === '/api/v1/public/service-areas') {
      return sendJson(res, 200, db.cities.filter((c) => c.active));
    }
    if (req.method === 'GET' && p === '/api/v1/public/categories') {
      const activeCats = db.categories
        .filter((c) => c.active)
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      return sendJson(res, 200, activeCats);
    }
    if (req.method === 'GET' && p === '/api/v1/public/expertise') {
      const visible = db.expertiseAreas
        .filter((e) => e.active && e.customerVisible && !e.archived)
        .sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999));
      return sendJson(res, 200, visible);
    }
    if (req.method === 'GET' && p === '/api/v1/expertise') {
      const approvedProvIds = new Set(
        db.providers.filter((pr) => pr.verificationStatus === 'Approved' && pr.accountStatus === 'Active').map((pr) => pr.id)
      );
      const enriched = [...db.expertiseAreas]
        .sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999))
        .map((e) => ({
          ...e,
          expertsCount: db.providers.filter(
            (pr) =>
              approvedProvIds.has(pr.id) &&
              (pr.expertiseAreaId === e.id || pr.expertiseArea === e.name)
          ).length,
          servicesCount: db.services.filter(
            (sv) =>
              sv.approvalStatus === 'Approved' &&
              sv.published &&
              approvedProvIds.has(sv.providerId) &&
              (sv.expertiseAreaId === e.id || sv.expertiseArea === e.name)
          ).length,
        }));
      return sendJson(res, 200, enriched);
    }
    if (req.method === 'GET' && p === '/api/v1/public/providers') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const category = String(url.searchParams.get('category') || '').trim();
      const expertise = String(url.searchParams.get('expertise') || '').trim();
      const locality = String(url.searchParams.get('locality') || '').trim();
      const deliveryMode = String(url.searchParams.get('deliveryMode') || '').trim();
      const publishedRevs = db.reviews.filter((r) => r.status !== 'Hidden');

      let safeProviders = db.providers
        .filter((x) => x.verificationStatus === 'Approved' && x.accountStatus === 'Active')
        .map(({ documentsSubmitted, verificationDocuments, bankAccountMasked, passwordHash, ...pub }) => {
          const provServices = db.services.filter((s) => s.providerId === pub.id && s.approvalStatus === 'Approved' && s.published);
          const servicePrices = provServices.map((s) => Number(s.customerPrice || s.providerPrice) || 0).filter((n) => n > 0);
          const regCatPrices = Array.isArray(pub.selectedCategories)
            ? pub.selectedCategories.map((sc) => Number(sc.customerPrice || sc.providerPrice || sc.defaultPrice) || 0).filter((n) => n > 0)
            : [];
          const allPrices = servicePrices.length ? servicePrices : regCatPrices;
          const startingPrice = allPrices.length
            ? Math.min(...allPrices)
            : (Number(pub.servicePrice) > 0 ? Number(pub.servicePrice) : 1500);
          const provRevs = publishedRevs.filter((r) => r.providerId === pub.id);
          const avgRating = provRevs.length > 0
            ? Number((provRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / provRevs.length).toFixed(1))
            : Number(pub.rating || 4.8);
          const deliveryModes = Array.from(
            new Set(provServices.flatMap((s) => (Array.isArray(s.deliveryModes) ? s.deliveryModes : [])))
          );
          return {
            ...pub,
            rating: avgRating,
            reviewsCount: Math.max(Number(pub.reviewsCount) || 0, provRevs.length),
            startingPrice,
            deliveryModes: deliveryModes.length > 0 ? deliveryModes : ['Online', 'At Provider Location'],
            servicesCount: provServices.length,
          };
        });

      if (category && category !== 'All') {
        safeProviders = safeProviders.filter((pr) => String(pr.category || '').toLowerCase() === category.toLowerCase());
      }
      if (expertise && expertise !== 'All') {
        safeProviders = safeProviders.filter((pr) => String(pr.expertiseArea || '').toLowerCase() === expertise.toLowerCase());
      }
      if (locality && locality !== 'All') {
        safeProviders = safeProviders.filter((pr) =>
          Array.isArray(pr.serviceableLocalities) && pr.serviceableLocalities.some((l) => l.toLowerCase() === locality.toLowerCase())
        );
      }
      if (deliveryMode && deliveryMode !== 'All') {
        safeProviders = safeProviders.filter((pr) => pr.deliveryModes.includes(deliveryMode));
      }
      if (q) {
        safeProviders = safeProviders.filter((pr) =>
          `${pr.name} ${pr.title || ''} ${pr.category || ''} ${pr.expertiseArea || ''} ${pr.qualifications || ''} ${pr.bio || ''}`.toLowerCase().includes(q)
        );
      }
      return sendJson(res, 200, safeProviders);
    }

    // Live Public Expert Profile Detail (eligible Approved & Active experts only)
    const pubProvDetailMatch = p.match(/^\/api\/v1\/public\/providers\/([^/]+)$/);
    if (req.method === 'GET' && pubProvDetailMatch && pubProvDetailMatch[1] !== 'compare') {
      const prov = db.providers.find(
        (x) => x.id === pubProvDetailMatch[1] && x.verificationStatus === 'Approved' && x.accountStatus === 'Active'
      );
      if (!prov) return sendJson(res, 404, { error: 'Eligible expert not found.' });
      const { documentsSubmitted, verificationDocuments, bankAccountMasked, passwordHash, ...pub } = prov;
      const provServices = db.services.filter((s) => s.providerId === prov.id && s.approvalStatus === 'Approved' && s.published);
      const provReviews = db.reviews.filter((r) => r.providerId === prov.id && r.status !== 'Hidden');
      const prices = provServices.map((s) => Number(s.customerPrice || s.providerPrice) || 0).filter((n) => n > 0);
      const avgRating = provReviews.length > 0
        ? Number((provReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / provReviews.length).toFixed(1))
        : Number(pub.rating || 4.8);
      return sendJson(res, 200, {
        ...pub,
        rating: avgRating,
        reviewsCount: Math.max(Number(pub.reviewsCount) || 0, provReviews.length),
        startingPrice: prices.length ? Math.min(...prices) : (Number(pub.servicePrice) || 1500),
        deliveryModes: Array.from(new Set(provServices.flatMap((s) => (Array.isArray(s.deliveryModes) ? s.deliveryModes : [])))),
        services: provServices,
        reviews: provReviews,
      });
    }

    // --- COMPARE EXPERTS API (Up to 4 Approved Experts, Live Services & Availability, No Private Docs) ---
    if (req.method === 'GET' && p === '/api/v1/public/providers/compare') {
      const rawIds = String(url.searchParams.get('ids') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
      const approved = db.providers.filter((x) => x.verificationStatus === 'Approved' && x.accountStatus === 'Active');
      const selected = rawIds.length > 0 ? approved.filter((x) => rawIds.includes(x.id)) : approved.slice(0, 4);

      const defaultDates = ['11 Dec 2026', '12 Dec 2026', '13 Dec 2026', '14 Dec 2026'];
      const defaultTimes = ['10:00 AM', '11:30 AM', '02:00 PM', '04:00 PM', '05:30 PM'];

      const payload = selected.map((prov) => {
        const provServices = db.services.filter((s) => s.providerId === prov.id && s.approvalStatus === 'Approved' && s.published);
        const prices = provServices.map((s) => Number(s.customerPrice || s.providerPrice) || 0).filter((n) => n > 0);
        const minPrice = prices.length ? Math.min(...prices) : null;
        const maxPrice = prices.length ? Math.max(...prices) : null;
        const deliveryModes = Array.from(
          new Set(provServices.flatMap((s) => (Array.isArray(s.deliveryModes) ? s.deliveryModes : [])))
        );
        const policy = provServices[0]?.cancellationPolicy || 'Free reschedule up to 12 hours before slot.';

        // Compute actual next open slot not occupied by an active booking
        let nextAvailableSlot = 'No slots currently open';
        if (!prov.availability?.temporarilyUnavailable) {
          outer: for (const d of defaultDates) {
            for (const t of defaultTimes) {
              const taken = db.bookings.some(
                (b) =>
                  b.providerId === prov.id &&
                  b.date === d &&
                  b.time === t &&
                  ['Confirmed', 'In Progress'].includes(b.bookingStatus)
              );
              if (!taken) {
                nextAvailableSlot = `${d} • ${t}`;
                break outer;
              }
            }
          }
        }

        return {
          id: prov.id,
          code: prov.code || prov.id,
          name: prov.name || 'Verified Expert',
          initials: prov.initials || String(prov.name || 'EX').slice(0, 2).toUpperCase(),
          title: prov.title || `${prov.category || 'Professional'} Specialist`,
          profilePhotoUrl: prov.profilePhotoUrl || null,
          verified: true,
          category: prov.category || 'Not specified',
          expertiseArea: prov.expertiseArea || 'Not specified',
          services: provServices.map((s) => ({
            id: s.id,
            name: s.name,
            price: Number(s.customerPrice || s.providerPrice) || 0,
            durationMins: Number(s.durationMins) || 45,
          })),
          experienceYears: prov.experienceYears ?? null,
          qualifications: prov.qualifications || 'Not provided',
          rating: prov.rating ?? null,
          reviewsCount: prov.reviewsCount ?? 0,
          startingPrice: minPrice,
          maxPrice,
          deliveryModes: deliveryModes.length > 0 ? deliveryModes : ['Online'],
          serviceableLocalities: Array.isArray(prov.serviceableLocalities) && prov.serviceableLocalities.length > 0
            ? prov.serviceableLocalities
            : ['Chennai'],
          nextAvailableSlot,
          bookingPolicy: policy,
        };
      });

      return sendJson(res, 200, { count: payload.length, experts: payload });
    }

    // --- EXPERT REAL-TIME AVAILABLE SLOTS FOR RESCHEDULING ---
    const prvSlotsMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/slots$/);
    if (req.method === 'GET' && prvSlotsMatch) {
      const prov = db.providers.find((x) => x.id === prvSlotsMatch[1]);
      if (!prov) return sendJson(res, 404, { error: 'Expert not found.' });
      if (prov.verificationStatus !== 'Approved' || prov.accountStatus !== 'Active') {
        return sendJson(res, 403, { error: 'Expert is not approved and active for public bookings.' });
      }
      const requestedTz = String(url.searchParams.get('timezone') || '').trim();
      if (requestedTz && !isValidTimeZone(requestedTz)) {
        return sendJson(res, 400, { error: `Invalid timezone "${requestedTz}".` });
      }
      const serviceId = String(url.searchParams.get('serviceId') || '').trim();
      const matchedSrv = serviceId ? db.services.find((s) => s.id === serviceId) : null;
      const durationMins = Number(url.searchParams.get('durationMins') || matchedSrv?.durationMins || prov.availability?.slotMins || 45);
      return sendJson(res, 200, buildProviderAvailabilitySlots(prov, durationMins));
    }
    if (req.method === 'GET' && p === '/api/v1/public/services') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const category = String(url.searchParams.get('category') || '').trim();
      const expertise = String(url.searchParams.get('expertise') || '').trim();
      const deliveryMode = String(url.searchParams.get('deliveryMode') || '').trim();
      const pricingModel = String(url.searchParams.get('pricingModel') || '').trim();
      const providerId = String(url.searchParams.get('providerId') || '').trim();
      const minRating = Number(url.searchParams.get('minRating') || 0);
      const maxPrice = Number(url.searchParams.get('maxPrice') || 0);
      const sort = String(url.searchParams.get('sort') || 'relevance').trim();

      const approvedProvIds = new Set(
        db.providers.filter((x) => x.verificationStatus === 'Approved' && x.accountStatus === 'Active').map((x) => x.id)
      );
      const publishedRevs = db.reviews.filter((r) => r.status !== 'Hidden');
      let enriched = db.services
        .filter((s) => s.approvalStatus === 'Approved' && s.published && approvedProvIds.has(s.providerId))
        .map((s) => {
          const prov = db.providers.find((pr) => pr.id === s.providerId);
          const srvRevs = publishedRevs.filter(
            (r) =>
              (r.serviceId && r.serviceId === s.id) ||
              (r.providerId === s.providerId && r.serviceName && r.serviceName.toLowerCase() === String(s.name || '').toLowerCase())
          );
          const provRevs = publishedRevs.filter((r) => r.providerId === s.providerId);
          const avgRating = srvRevs.length > 0
            ? Number((srvRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / srvRevs.length).toFixed(1))
            : provRevs.length > 0
              ? Number((provRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / provRevs.length).toFixed(1))
              : Number(prov?.rating || s.rating || 4.9);
          const reviewsCount = srvRevs.length > 0
            ? srvRevs.length
            : Number(prov?.reviewsCount || provRevs.length || 0);
          return {
            ...s,
            rating: avgRating,
            averageRating: avgRating,
            reviewsCount,
          };
        });

      if (providerId) {
        enriched = enriched.filter((s) => s.providerId === providerId);
      }
      if (category && category !== 'All') {
        enriched = enriched.filter((s) => String(s.category || '').toLowerCase() === category.toLowerCase());
      }
      if (expertise && expertise !== 'All') {
        enriched = enriched.filter((s) => String(s.expertiseArea || '').toLowerCase() === expertise.toLowerCase());
      }
      if (deliveryMode && deliveryMode !== 'All') {
        enriched = enriched.filter((s) => Array.isArray(s.deliveryModes) && s.deliveryModes.includes(deliveryMode));
      }
      if (pricingModel && pricingModel !== 'All') {
        enriched = enriched.filter((s) => String(s.pricingModel || '').toLowerCase() === pricingModel.toLowerCase());
      }
      if (minRating > 0) {
        enriched = enriched.filter((s) => Number(s.rating || 0) >= minRating);
      }
      if (maxPrice > 0) {
        enriched = enriched.filter((s) => (Number(s.customerPrice || s.providerPrice) || 0) <= maxPrice);
      }
      if (q) {
        enriched = enriched.filter((s) =>
          `${s.name} ${s.category || ''} ${s.expertiseArea || ''} ${s.providerName || ''} ${s.description || ''}`.toLowerCase().includes(q)
        );
      }

      if (sort === 'price-asc') {
        enriched.sort((a, b) => (Number(a.customerPrice || a.providerPrice) || 0) - (Number(b.customerPrice || b.providerPrice) || 0));
      } else if (sort === 'price-desc') {
        enriched.sort((a, b) => (Number(b.customerPrice || b.providerPrice) || 0) - (Number(a.customerPrice || a.providerPrice) || 0));
      } else if (sort === 'rating') {
        enriched.sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
      }

      return sendJson(res, 200, enriched);
    }

    // Live Public Service Detail (published & approved services from eligible experts only)
    const pubSrvDetailMatch = p.match(/^\/api\/v1\/public\/services\/([^/]+)$/);
    if (req.method === 'GET' && pubSrvDetailMatch) {
      const srv = db.services.find((s) => s.id === pubSrvDetailMatch[1] && s.approvalStatus === 'Approved' && s.published);
      if (!srv) return sendJson(res, 404, { error: 'Published service not found.' });
      const prov = db.providers.find(
        (x) => x.id === srv.providerId && x.verificationStatus === 'Approved' && x.accountStatus === 'Active'
      );
      if (!prov) return sendJson(res, 404, { error: 'Expert for this service is not currently active.' });
      const { documentsSubmitted, verificationDocuments, bankAccountMasked, passwordHash, ...pubProv } = prov;
      const publishedRevs = db.reviews.filter((r) => r.status !== 'Hidden');
      const srvRevs = publishedRevs.filter(
        (r) =>
          (r.serviceId && r.serviceId === srv.id) ||
          (r.providerId === srv.providerId && r.serviceName && r.serviceName.toLowerCase() === String(srv.name || '').toLowerCase())
      );
      const provRevs = publishedRevs.filter((r) => r.providerId === srv.providerId);
      const avgRating = srvRevs.length > 0
        ? Number((srvRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / srvRevs.length).toFixed(1))
        : provRevs.length > 0
          ? Number((provRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / provRevs.length).toFixed(1))
          : Number(prov.rating || 4.9);
      return sendJson(res, 200, {
        ...srv,
        rating: avgRating,
        averageRating: avgRating,
        reviewsCount: srvRevs.length > 0 ? srvRevs.length : Number(prov.reviewsCount || provRevs.length || 0),
        expert: pubProv,
        reviews: srvRevs.length > 0 ? srvRevs : provRevs,
      });
    }

    if (req.method === 'GET' && p === '/api/v1/state') {
      return sendJson(res, 200, db);
    }

    if (req.method === 'GET' && p === '/api/v1/audit-logs') {
      return sendJson(res, 200, db.activityLogs);
    }

    if (req.method === 'POST' && p === '/api/v1/reset') {
      db = getSeedData();
      saveDb();
      return sendJson(res, 200, { ok: true, state: db });
    }

    // Create Service (Expertise App -> Admin Panel Pending Approval; RBAC + W2-05: Only authenticated Approved & Active PROVIDERs)
    if (req.method === 'POST' && p === '/api/v1/services') {
      if (!authUser) {
        return sendJson(res, 401, { error: 'Authentication required to create services.' });
      }
      if (authUser.role !== 'PROVIDER' || !hasPermission(authUser, 'service.create')) {
        return sendJson(res, 403, { error: 'Forbidden: Only authenticated expert (PROVIDER) accounts can create services.' });
      }
      const body = await parseBody(req);
      const targetProvId = authUser.providerId || authUser.sub;
      if (body.providerId && body.providerId !== targetProvId) {
        return sendJson(res, 403, { error: 'Forbidden: You can only create services for your own expert profile.' });
      }
      const prov = db.providers.find((x) => x.id === targetProvId);
      if (!prov) {
        return sendJson(res, 404, { error: 'Expert profile not found.' });
      }
      if (!body.isDraft && (prov.verificationStatus !== 'Approved' || prov.accountStatus !== 'Active')) {
        return sendJson(res, 403, {
          error: `Only Approved and Active experts can publish services. Current status: ${prov.verificationStatus} (${prov.accountStatus}).`,
        });
      }
      const commPct = 14;
      const base = Number(body.providerPrice) || 1500;
      const srv = {
        id: `srv-${Date.now()}`,
        code: `SRV-CHN-${Math.floor(310 + Math.random() * 680)}`,
        name: body.name,
        description: body.description || '',
        category: body.category || 'Legal Services',
        expertiseArea: body.expertiseArea || 'General Advisory',
        providerId: prov.id,
        providerName: prov.name || body.providerName || 'Expert',
        pricingModel: body.pricingModel || 'Fixed',
        providerPrice: base,
        sessionCount: Number(body.sessionCount) || 1,
        durationMins: Number(body.durationMins) || 45,
        travelCharge: Number(body.travelCharge) || 0,
        commissionPct: commPct,
        customerPrice: Math.round(base * (1 + commPct / 100)),
        bookingModels: body.bookingModels || ['Scheduled Appointment'],
        deliveryModes: body.deliveryModes || ['Online'],
        locations: body.locations || ['Adyar'],
        cancellationPolicy: body.cancellationPolicy || 'Free cancellation up to 12 hours prior.',
        approvalStatus: body.isDraft ? 'Draft' : 'Pending',
        published: false,
        correctionNote: '',
      };
      db.services.unshift(srv);
      appendAudit(srv.providerName, 'Expert', 'Submitted Service', srv.code, 'None', srv.approvalStatus, srv.name);
      saveDb();
      return sendJson(res, 201, srv);
    }

    // Approve/Reject Service (Admin Panel -> Expertise App & Customer App; W2-05: Enforce expert approval rule)
    const srvApproveMatch = p.match(/^\/api\/v1\/services\/([^/]+)\/approve$/);
    if (req.method === 'PATCH' && srvApproveMatch) {
      if (!hasPermission(authUser, 'service.approve')) return sendJson(res, 403, { error: 'Missing permission: service.approve' });
      const body = await parseBody(req);
      const srv = db.services.find((s) => s.id === srvApproveMatch[1]);
      if (!srv) return sendJson(res, 404, { error: 'Service not found' });
      const prov = db.providers.find((x) => x.id === srv.providerId);
      if (body.decision === 'Approved' && (!prov || prov.verificationStatus !== 'Approved' || prov.accountStatus !== 'Active')) {
        return sendJson(res, 403, {
          error: `Cannot publish service: expert ${srv.providerName} is ${prov?.verificationStatus || 'Unknown'} (${prov?.accountStatus || 'Unknown'}). Only Approved and Active experts can publish services.`,
        });
      }
      const prev = srv.approvalStatus;
      srv.approvalStatus = body.decision;
      srv.published = body.decision === 'Approved';
      srv.correctionNote = body.reason || '';
      appendAudit(authUser?.name || body.actor || 'Admin', authUser?.roleLabel || body.role || authUser?.role || 'Super Admin', 'Service Approval', srv.code, prev, srv.approvalStatus, body.reason || '');
      saveDb();
      return sendJson(res, 200, srv);
    }

    // Verify Provider (W2-04: Approve, Reject, or Request Additional Information with reason, admin identity, timestamp, history & transition guard)
    const prvVerifyMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/verify$/);
    if (req.method === 'PATCH' && prvVerifyMatch) {
      if (!hasPermission(authUser, 'provider.verify')) return sendJson(res, 403, { error: 'Missing permission: provider.verify' });
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === prvVerifyMatch[1]);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });

      const allowedDecisions = ['Under Review', 'Approved', 'Rejected', 'Correction Required'];
      const decision = String(body.decision || '').trim();
      if (!allowedDecisions.includes(decision)) {
        return sendJson(res, 400, { error: `Invalid verification decision "${decision}". Allowed: ${allowedDecisions.join(', ')}.` });
      }

      const reasonText = String(body.reason || '').trim();
      if ((decision === 'Rejected' || decision === 'Correction Required') && !reasonText) {
        return sendJson(res, 400, { error: `A reviewer reason is required when marking an expert as ${decision}.` });
      }

      const prev = prov.verificationStatus || 'Pending';
      if (prev === decision) {
        return sendJson(res, 409, { error: `Invalid status change: expert is already "${prev}".` });
      }

      const validTransitions = {
        Pending: ['Under Review', 'Approved', 'Rejected', 'Correction Required'],
        'Under Review': ['Approved', 'Rejected', 'Correction Required'],
        'Correction Required': ['Under Review', 'Approved', 'Rejected'],
        Approved: ['Rejected', 'Correction Required'],
        Rejected: ['Under Review', 'Correction Required'],
      };
      const allowedNext = validTransitions[prev] || allowedDecisions;
      if (!allowedNext.includes(decision)) {
        return sendJson(res, 409, { error: `Invalid status transition from "${prev}" to "${decision}". Allowed next statuses: ${allowedNext.join(', ')}.` });
      }

      if (decision === 'Approved' && (prov.accountStatus === 'Suspended' || prov.accountStatus === 'Restricted')) {
        return sendJson(res, 409, { error: `Cannot approve expert while account is ${prov.accountStatus}. Reactivate account first.` });
      }

      const decidedAt = new Date().toISOString();
      const adminId = authUser?.adminId || authUser?.sub || 'adm-unknown';
      const actorName = authUser?.name || body.actor || 'Admin';
      const actorRole = authUser?.roleLabel || authUser?.role || body.role || 'Operations Admin';
      const finalReason = reasonText || `Marked ${decision} by ${actorName}`;

      if (!Array.isArray(prov.verificationHistory)) prov.verificationHistory = [];
      prov.verificationHistory.unshift({
        id: `vh-${Date.now()}`,
        date: decidedAt.slice(0, 10),
        timestamp: decidedAt,
        adminId,
        reviewer: `${actorName} (${actorRole})`,
        fromStatus: prev,
        decision,
        reason: finalReason,
      });

      prov.verificationStatus = decision;
      if (decision === 'Approved') {
        prov.accountStatus = 'Active';
        prov.verifiedAt = decidedAt;
        prov.correctionNote = '';

        // Re-publish any previously approved services that were paused during re-verification
        db.services.forEach((s) => {
          if (s.providerId === prov.id && s.approvalStatus === 'Approved' && !s.published) {
            s.published = true;
          }
        });

        // Auto-publish initial service offerings for each category & custom price set during expert registration
        if (Array.isArray(prov.selectedCategories) && prov.selectedCategories.length > 0) {
          prov.selectedCategories.forEach((sc, idx) => {
            const catName = String(sc.name || prov.category || 'Legal Services');
            const alreadyExists = db.services.some(
              (s) => s.providerId === prov.id && String(s.category || '').toLowerCase() === catName.toLowerCase()
            );
            if (!alreadyExists) {
              const catObj = db.categories.find((c) => c.id === sc.id || c.name.toLowerCase() === catName.toLowerCase());
              const providerPrice = Number(sc.providerPrice || sc.defaultPrice || prov.servicePrice) || 1500;
              const commissionPct = Number(sc.commissionPct ?? catObj?.commissionPct) || 12;
              const customerPrice = Number(sc.customerPrice) || Math.round(providerPrice * (1 + commissionPct / 100));
              db.services.unshift({
                id: `srv-${Date.now()}-${idx}`,
                code: `SRV-CHN-${Math.floor(310 + Math.random() * 680)}`,
                name: `${catName} Consultation`,
                description: catObj?.description || `${catName} advisory & consultation with ${prov.name}.`,
                category: catName,
                expertiseArea: prov.expertiseArea || catName,
                providerId: prov.id,
                providerName: prov.name,
                pricingModel: 'Fixed',
                providerPrice,
                sessionCount: 1,
                durationMins: 45,
                travelCharge: 0,
                commissionPct,
                customerPrice,
                bookingModels: ['Scheduled Appointment', 'Quotation Request'],
                deliveryModes: ['Online', 'At Provider Location'],
                locations: Array.isArray(prov.serviceableLocalities) && prov.serviceableLocalities.length > 0 ? prov.serviceableLocalities : ['Adyar'],
                cancellationPolicy: 'Free cancellation up to 12 hours prior.',
                approvalStatus: 'Approved',
                published: true,
                correctionNote: '',
              });
            }
          });
        }
      } else {
        prov.correctionNote = finalReason;
        // W2-05: Immediately unpublish services if expert is no longer Approved
        db.services.forEach((s) => {
          if (s.providerId === prov.id && s.published) s.published = false;
        });
      }

      db.notifications.unshift({
        id: `ntf-${Date.now()}-v`,
        audience: 'provider',
        providerId: prov.id,
        title: `Verification Update: ${decision}`,
        message: `${prov.name}: Your verification status changed from ${prev} to ${decision}. Reason: ${finalReason}`,
        time: 'Just now',
        read: false,
      });

      appendAudit(actorName, actorRole, 'Provider Verification', prov.code, prev, decision, finalReason);
      saveDb();
      return sendJson(res, 200, prov);
    }

    // Suspend / Reactivate Provider (W2-05: Unpublish services when suspended/restricted)
    const prvStatusMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/status$/);
    if (req.method === 'PATCH' && prvStatusMatch) {
      if (!hasPermission(authUser, 'provider.verify')) return sendJson(res, 403, { error: 'Missing permission: provider.verify' });
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === prvStatusMatch[1]);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });
      const allowedAccountStatuses = ['Active', 'Suspended', 'Restricted'];
      const nextStatus = body.accountStatus || 'Suspended';
      if (!allowedAccountStatuses.includes(nextStatus)) {
        return sendJson(res, 400, { error: `Invalid account status "${nextStatus}".` });
      }
      const prev = prov.accountStatus;
      prov.accountStatus = nextStatus;
      if (nextStatus !== 'Active') {
        prov.restrictionReason = body.reason || `Marked ${nextStatus} by Admin`;
        db.services.forEach((s) => {
          if (s.providerId === prov.id && s.published) s.published = false;
        });
      } else {
        prov.restrictionReason = '';
      }
      appendAudit(authUser?.name || body.actor || 'Admin', authUser?.roleLabel || body.role || authUser?.role || 'Operations Admin', 'Account Status Updated', prov.code, prev, prov.accountStatus, body.reason || '');
      saveDb();
      return sendJson(res, 200, prov);
    }

    // Secure Download / Stream Individual Verification Document (Strictly Expert Owner + Authorized Admin Only)
    const prvDocFileMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/documents\/([^/]+)$/);
    if (req.method === 'GET' && prvDocFileMatch) {
      const targetProvId = prvDocFileMatch[1];
      const targetDocId = prvDocFileMatch[2];
      if (!authUser) {
        return sendJson(res, 401, { error: 'Authentication required to access verification documents.' });
      }
      if (!canAccessProviderDocs(authUser, targetProvId)) {
        return sendJson(res, 403, { error: 'Forbidden: Verification documents are accessible only to the expert and authorized admins.' });
      }
      const prov = db.providers.find((x) => x.id === targetProvId);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });
      const doc = (prov.verificationDocuments || []).find((d) => d.id === targetDocId);
      if (!doc) return sendJson(res, 404, { error: 'Document not found' });

      if (doc.storagePath) {
        const absPath = path.resolve(__dirname, doc.storagePath);
        if (!absPath.startsWith(UPLOADS_DIR) || !fs.existsSync(absPath)) {
          return sendJson(res, 404, { error: 'Stored document file missing on server.' });
        }
        const fileBuf = fs.readFileSync(absPath);
        res.writeHead(200, {
          'Content-Type': doc.mimeType || 'application/octet-stream',
          'Content-Length': fileBuf.length,
          'Content-Disposition': `inline; filename="${String(doc.fileName || 'document').replace(/"/g, '')}"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type,Authorization',
        });
        res.end(fileBuf);
        return;
      }

      // Legacy base64 data URL fallback if stored before disk migration
      if (typeof doc.previewUrl === 'string' && doc.previewUrl.startsWith('data:')) {
        const m = doc.previewUrl.match(/^data:([^;]+);base64,([\s\S]+)$/i);
        if (m) {
          const buf = Buffer.from(m[2], 'base64');
          res.writeHead(200, {
            'Content-Type': m[1],
            'Content-Length': buf.length,
            'Content-Disposition': `inline; filename="${String(doc.fileName || 'document').replace(/"/g, '')}"`,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(buf);
          return;
        }
      }
      return sendJson(res, 404, { error: 'Document content unavailable.' });
    }

    // List Provider Verification Documents Metadata (Strictly Expert Owner + Authorized Admin Only)
    const prvDocsMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/documents$/);
    if (req.method === 'GET' && prvDocsMatch) {
      const targetProvId = prvDocsMatch[1];
      if (!authUser) {
        return sendJson(res, 401, { error: 'Authentication required to list verification documents.' });
      }
      if (!canAccessProviderDocs(authUser, targetProvId)) {
        return sendJson(res, 403, { error: 'Forbidden: Only the expert or an authorized admin can view these documents.' });
      }
      const prov = db.providers.find((x) => x.id === targetProvId);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });
      return sendJson(res, 200, {
        providerId: prov.id,
        providerName: prov.name,
        verificationStatus: prov.verificationStatus,
        documents: prov.verificationDocuments || [],
      });
    }

    // Upload / Update Provider Documents, Photo & Educational Qualification (Strictly Expert Owner + Authorized Admin Only)
    if (req.method === 'PATCH' && prvDocsMatch) {
      const targetProvId = prvDocsMatch[1];
      if (!authUser) {
        return sendJson(res, 401, { error: 'JWT authentication required to upload verification documents.' });
      }
      if (!canAccessProviderDocs(authUser, targetProvId)) {
        return sendJson(res, 403, { error: 'Forbidden: You can only upload verification documents to your own expert profile.' });
      }
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === targetProvId);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });

      const mergeMode = body.mode === 'merge' || Boolean(body.replaceDocId) || Array.isArray(body.removeDocIds);
      let validatedDocs = null;
      if (Array.isArray(body.verificationDocuments) && body.verificationDocuments.length > 0) {
        validatedDocs = [];
        for (const d of body.verificationDocuments) {
          try {
            const stored = validateAndStoreVerificationDoc(prov.id, d);
            validatedDocs.push({
              ...stored,
              _replaceDocId: d.replaceDocId || body.replaceDocId || null,
            });
          } catch (valErr) {
            return sendJson(res, valErr.statusCode || 400, { error: valErr.message });
          }
        }
      }

      let hasMaterialChange = false;

      if (body.educationalQualification) {
        prov.educationalQualification = body.educationalQualification;
        const eq = body.educationalQualification;
        if (eq.degree) {
          prov.qualifications = `${eq.degree} (${eq.institution || 'Verified Institution'}${eq.graduationYear ? `, ${eq.graduationYear}` : ''})`;
        }
        hasMaterialChange = true;
      }

      if (validatedDocs) {
        if (mergeMode) {
          let current = Array.isArray(prov.verificationDocuments) ? [...prov.verificationDocuments] : [];
          for (const item of validatedDocs) {
            const { _replaceDocId, ...cleanDoc } = item;
            if (_replaceDocId) {
              const idx = current.findIndex((x) => x.id === _replaceDocId);
              if (idx >= 0) {
                current[idx] = cleanDoc;
              } else {
                current.push(cleanDoc);
              }
            } else if (cleanDoc.kind === 'photo') {
              const photoIdx = current.findIndex((x) => x.kind === 'photo');
              if (photoIdx >= 0) current[photoIdx] = cleanDoc;
              else current.unshift(cleanDoc);
            } else {
              const existingIdx = current.findIndex((x) => x.id === cleanDoc.id);
              if (existingIdx >= 0) current[existingIdx] = cleanDoc;
              else current.push(cleanDoc);
            }
          }
          prov.verificationDocuments = current;
        } else {
          prov.verificationDocuments = validatedDocs.map(({ _replaceDocId, ...cleanDoc }) => cleanDoc);
        }
        prov.documentsSubmitted = prov.verificationDocuments
          .filter((d) => d.kind !== 'photo')
          .map((d) => d.fileName);
        if (prov.documentsSubmitted.length === 0) {
          prov.documentsSubmitted = prov.verificationDocuments.map((d) => d.fileName);
        }
        const photoDoc = prov.verificationDocuments.find((d) => d.kind === 'photo');
        if (photoDoc) prov.profilePhotoUrl = photoDoc.secureUrl;
        hasMaterialChange = true;
      } else if (body.profilePhotoUrl && String(body.profilePhotoUrl).startsWith('data:')) {
        try {
          const photoStored = validateAndStoreVerificationDoc(prov.id, {
            id: `photo-${Date.now()}`,
            label: 'Live Verification Photo',
            fileName: 'live_verification_photo.jpg',
            kind: 'photo',
            previewUrl: body.profilePhotoUrl,
          });
          prov.profilePhotoUrl = photoStored.secureUrl;
          prov.verificationDocuments = [
            photoStored,
            ...(prov.verificationDocuments || []).filter((d) => d.kind !== 'photo'),
          ];
          hasMaterialChange = true;
        } catch (valErr) {
          return sendJson(res, valErr.statusCode || 400, { error: valErr.message });
        }
      }

      if (Array.isArray(body.removeDocIds) && body.removeDocIds.length > 0 && Array.isArray(prov.verificationDocuments)) {
        const remaining = prov.verificationDocuments.filter((d) => !body.removeDocIds.includes(d.id));
        if (remaining.length > 0) {
          prov.verificationDocuments = remaining;
          prov.documentsSubmitted = remaining.filter((d) => d.kind !== 'photo').map((d) => d.fileName);
          hasMaterialChange = true;
        }
      }

      ensureProviderDocs(prov);

      const prevStatus = prov.verificationStatus || 'Pending';
      const isExpertSelfUpdate = authUser.role === 'PROVIDER' && hasMaterialChange;
      if (isExpertSelfUpdate) {
        const nowIso = new Date().toISOString();
        const changeNote = String(body.changeNote || '').trim();
        prov.verificationStatus = 'Pending';
        prov.correctionNote = '';
        if (!Array.isArray(prov.verificationHistory)) prov.verificationHistory = [];
        prov.verificationHistory.unshift({
          id: `vh-${Date.now()}`,
          date: nowIso.slice(0, 10),
          timestamp: nowIso,
          adminId: prov.id,
          reviewer: `${prov.name} (Expert Document Update)`,
          fromStatus: prevStatus,
          decision: 'Pending',
          reason: changeNote
            ? `Expert updated documents (${changeNote}) — Admin re-verification required.`
            : 'Expert updated verification documents — Admin re-verification required.',
        });

        // Pause published services until Admin re-verifies the updated documents
        db.services.forEach((s) => {
          if (s.providerId === prov.id && s.published) s.published = false;
        });

        db.notifications.unshift({
          id: `ntf-${Date.now()}-adm-reverify`,
          audience: 'admin',
          providerId: prov.id,
          title: `Document Re-Verification Required: ${prov.name}`,
          message: `${prov.name} (${prov.code}) updated verification documents${changeNote ? `: ${changeNote}` : ''}. Status reset from ${prevStatus} to Pending for Admin review.`,
          time: 'Just now',
          read: false,
        });

        db.notifications.unshift({
          id: `ntf-${Date.now()}-prv-reverify`,
          audience: 'provider',
          providerId: prov.id,
          title: 'Documents Updated — Pending Admin Re-Verification',
          message: 'Your updated verification documents have been submitted to Admin. Your profile and services will go live again once re-approved.',
          time: 'Just now',
          read: false,
        });
      }

      appendAudit(
        authUser.name || prov.name,
        authUser.role || 'Provider',
        isExpertSelfUpdate ? 'Updated Verification Documents (Re-Verification Required)' : 'Uploaded Verified Documents & Photo',
        prov.code,
        prevStatus,
        prov.verificationStatus,
        `${(prov.verificationDocuments || []).length} validated file(s)${body.changeNote ? ` • ${String(body.changeNote).trim()}` : ''}`
      );
      saveDb();
      return sendJson(res, 200, prov);
    }

    // Update Provider Availability (Expertise App -> Customer App; RBAC: Expert owner only)
    const prvAvailMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/availability$/);
    if (req.method === 'PATCH' && prvAvailMatch) {
      if (!authUser) {
        return sendJson(res, 401, { error: 'Authentication required to update expert availability.' });
      }
      if (authUser.role !== 'PROVIDER' || !hasPermission(authUser, 'availability.manage') || (authUser.providerId || authUser.sub) !== prvAvailMatch[1]) {
        return sendJson(res, 403, { error: 'Forbidden: Only the owning expert account can update availability.' });
      }
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === prvAvailMatch[1]);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found' });

      if (body.timezone !== undefined && !isValidTimeZone(String(body.timezone))) {
        return sendJson(res, 400, { error: `Invalid timezone "${body.timezone}". Use a valid IANA timezone like "Asia/Kolkata".` });
      }
      if (body.hours !== undefined) {
        const parsedH = parseWorkingHours(body.hours);
        if (!parsedH.valid) {
          return sendJson(res, 400, { error: 'Invalid working hours. Use format like "10:00 AM – 06:30 PM" with end time after start time.' });
        }
      }
      if (body.slotMins !== undefined && (Number(body.slotMins) < 15 || Number(body.slotMins) > 240)) {
        return sendJson(res, 400, { error: 'Slot duration must be between 15 and 240 minutes.' });
      }
      if (body.bufferMins !== undefined && (Number(body.bufferMins) < 0 || Number(body.bufferMins) > 120)) {
        return sendJson(res, 400, { error: 'Buffer duration must be between 0 and 120 minutes.' });
      }
      let normalizedCustomSlots = prov.availability?.customSlots;
      if (body.customSlots !== undefined) {
        const rawList = Array.isArray(body.customSlots)
          ? body.customSlots
          : String(body.customSlots || '').split(',').map((s) => s.trim()).filter(Boolean);
        const invalidSlot = rawList.find((t) => parseTimeToMins(t) === null);
        if (invalidSlot) {
          return sendJson(res, 400, { error: `Invalid custom slot "${invalidSlot}". Use format like "10:00 AM".` });
        }
        normalizedCustomSlots = rawList;
      }

      prov.availability = {
        ...prov.availability,
        ...body,
        timezone: body.timezone ? String(body.timezone).trim() : (prov.availability?.timezone || 'Asia/Kolkata'),
        ...(normalizedCustomSlots !== undefined ? { customSlots: normalizedCustomSlots } : {}),
      };
      appendAudit(prov.name, 'Expert', 'Updated Availability', prov.code, 'Previous Schedule', `${prov.availability.workingDays} ${prov.availability.hours} (${prov.availability.timezone})`, 'Availability synced');
      saveDb();
      return sendJson(res, 200, prov);
    }

    // Create Booking / Quotation (Customer App -> Expertise App & Admin Panel with Double-Booking Guard)
    if (req.method === 'POST' && p === '/api/v1/bookings') {
      if (!authUser) {
        return sendJson(res, 401, { error: 'JWT authentication required to create a booking. Please sign in.' });
      }
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === (body.providerId || 'prv-1'));
      if (!prov || prov.verificationStatus !== 'Approved' || prov.accountStatus !== 'Active') {
        return sendJson(res, 403, { error: 'Bookings are only permitted with Approved and Active experts.' });
      }
      let matchedService = null;
      if (body.serviceId) {
        matchedService = db.services.find((s) => s.id === body.serviceId);
        if (matchedService && (matchedService.approvalStatus !== 'Approved' || !matchedService.published)) {
          return sendJson(res, 403, { error: 'Selected service is not published or approved for booking.' });
        }
      }
      const isQuote = body.bookingModel === 'Quotation Request';
      const isInstant = body.bookingModel === 'Instant Request';
      const effectiveDuration = Number(body.durationMins || matchedService?.durationMins || prov.availability?.slotMins || 45);
      if (!isQuote && !isInstant) {
        const check = validateBookingAvailability(prov, {
          date: body.date,
          time: body.time,
          durationMins: effectiveDuration,
          timezone: body.timezone,
        });
        if (!check.ok) {
          return sendJson(res, check.status || 409, { error: check.error });
        }
      } else if (!isQuote && prov.availability?.temporarilyUnavailable) {
        return sendJson(res, 409, { error: `${prov.name} is temporarily unavailable for bookings.` });
      }
      const total = Number(body.totalAmount) || 2000;
      const commPct = resolveCommissionPct(body.category || 'Legal Services', body.serviceId);
      const comm = isQuote ? 0 : Math.round((total * commPct) / 100);
      const bk = {
        id: `bk-${Date.now()}`,
        bookingId: body.bookingId || (isQuote ? `RDS-QT-${Math.floor(4100 + Math.random() * 800)}` : `RDS-BK-${Math.floor(9200 + Math.random() * 700)}`),
        customerName: body.customerName || 'Karthik Subramanian',
        customerLocality: body.customerLocality || 'Adyar',
        providerId: body.providerId || 'prv-1',
        providerName: body.providerName || 'Adv. Ramesh Venkataraman',
        serviceId: body.serviceId || 'srv-1',
        serviceName: body.serviceName || 'Advisory Service',
        category: body.category || 'Legal Services',
        bookingModel: body.bookingModel || 'Scheduled Appointment',
        deliveryMode: body.deliveryMode || 'Online',
        date: body.date || '10 Dec 2026',
        time: body.time || '04:00 PM',
        durationMins: Number(body.durationMins) || 45,
        locationOrMeeting: body.locationOrMeeting || 'Online Video Room',
        instructions: body.instructions || '',
        quotationStatus: isQuote ? 'New Request' : undefined,
        totalAmount: total,
        commissionPct: commPct,
        commissionAmount: comm,
        expertNet: isQuote ? 0 : Math.max(0, total - comm),
        paymentStatus: isQuote ? 'Unpaid' : 'Collected',
        bookingStatus: isQuote ? 'Requested' : 'Awaiting Provider Response',
        isToday: body.date === '10 Dec 2026',
        settled: false,
        statusHistory: [{ date: 'Just now', status: isQuote ? 'Requested' : 'Awaiting Provider Response', note: body.source ? `Created via ${body.source}` : 'Created via Customer Platform' }],
      };
      db.bookings.unshift(bk);

      // Immediately split customer payment: commission -> Admin Wallet, remaining -> Expert Wallet
      if (!isQuote) {
        settleCustomerPayment(bk, body.paymentMethod || 'UPI');
      }

      // Update customer stats in shared DB so Admin Panel reflects live booking count & spend
      const matchedCustomer = db.customers.find(
        (c) =>
          (authUser?.sub && c.id === authUser.sub) ||
          c.name.toLowerCase() === String(bk.customerName).toLowerCase()
      );
      if (matchedCustomer) {
        matchedCustomer.bookingsCount = (Number(matchedCustomer.bookingsCount) || 0) + 1;
        if (!isQuote) {
          matchedCustomer.totalSpent = (Number(matchedCustomer.totalSpent) || 0) + total;
        }
      }

      // Dual notifications: Provider (Expertise App) + Customer (Booking Website & Customer App)
      db.notifications.unshift({
        id: `ntf-${Date.now()}-p`,
        audience: 'provider',
        title: `New ${isQuote ? 'Quotation' : 'Booking'}: ${bk.bookingId}`,
        message: `${bk.customerName} requested ${bk.serviceName} (${bk.date} • ${bk.time})`,
        time: 'Just now',
        read: false,
      });
      db.notifications.unshift({
        id: `ntf-${Date.now()}-c`,
        audience: 'customer',
        title: `${isQuote ? 'Quotation Requested' : 'Booking Confirmed'}: ${bk.bookingId}`,
        message: `${bk.serviceName} with ${bk.providerName} on ${bk.date} at ${bk.time}`,
        time: 'Just now',
        read: false,
      });
      appendAudit(bk.customerName, 'Customer', 'Created Booking', bk.bookingId, 'None', bk.bookingStatus, `${bk.bookingModel}${body.source ? ` (${body.source})` : ''}`);
      saveDb();
      return sendJson(res, 201, bk);
    }

    // --- EASY RESCHEDULING API (Slot Validation, Double-Booking Guard, Cutoff Policy, History Preservation, Dual Notifications) ---
    const bkReschedMatch = p.match(/^\/api\/v1\/bookings\/([^/]+)\/reschedule$/);
    if (req.method === 'PATCH' && bkReschedMatch) {
      if (!authUser) {
        return sendJson(res, 401, { error: 'JWT authentication required to reschedule a booking. Please sign in.' });
      }
      const body = await parseBody(req);
      const bk = db.bookings.find((b) => b.id === bkReschedMatch[1] || b.bookingId === bkReschedMatch[1]);
      if (!bk) return sendJson(res, 404, { error: 'Booking not found.' });

      const eligibleStatuses = ['Confirmed', 'Requested', 'Awaiting Provider Response', 'Rescheduled'];
      if (!eligibleStatuses.includes(bk.bookingStatus)) {
        return sendJson(res, 400, {
          error: `Booking in "${bk.bookingStatus}" status is not eligible for rescheduling.`,
        });
      }

      if (body.simulatePastCutoff || bk.rescheduleCutoffPassed) {
        return sendJson(res, 400, {
          error: 'Rescheduling cutoff window has passed (must reschedule at least 4 hours before the scheduled slot).',
        });
      }

      const newDate = String(body.newDate || '').trim();
      const newTime = String(body.newTime || '').trim();
      if (!newDate || !newTime) {
        return sendJson(res, 400, { error: 'Please select both a new date and time slot.' });
      }
      if (bk.date === newDate && bk.time === newTime) {
        return sendJson(res, 400, { error: 'Selected date and time is identical to your current booking.' });
      }

      if (Array.isArray(bk.rescheduleHistory) && bk.rescheduleHistory.length >= 3) {
        return sendJson(res, 400, {
          error: 'Maximum reschedule limit reached (up to 3 reschedules per booking under platform policy).',
        });
      }

      // Validate replacement slot against expert's live availability, working hours, duration, blocked dates & overlaps
      const prov = db.providers.find((x) => x.id === bk.providerId);
      if (!prov || prov.verificationStatus !== 'Approved' || prov.accountStatus !== 'Active') {
        return sendJson(res, 409, { error: 'Expert is not currently active for rescheduling.' });
      }
      const slotCheck = validateBookingAvailability(prov, {
        date: newDate,
        time: newTime,
        durationMins: Number(bk.durationMins) || 45,
        timezone: body.timezone,
        excludeBookingId: bk.id,
      });
      if (!slotCheck.ok) {
        return sendJson(res, slotCheck.status || 409, { error: slotCheck.error });
      }

      // Preserve original schedule on first reschedule & record full audit history
      if (!bk.originalDate) bk.originalDate = bk.date;
      if (!bk.originalTime) bk.originalTime = bk.time;
      const prevDate = bk.date;
      const prevTime = bk.time;
      const fee = Number(body.reschedulingFee) || 0;

      bk.date = newDate;
      bk.time = newTime;
      bk.bookingStatus = 'Rescheduled';
      bk.reschedulingFee = (Number(bk.reschedulingFee) || 0) + fee;
      if (fee > 0) {
        bk.totalAmount = (Number(bk.totalAmount) || 0) + fee;
      }
      if (!Array.isArray(bk.rescheduleHistory)) bk.rescheduleHistory = [];
      bk.rescheduleHistory.unshift({
        rescheduledAt: new Date().toLocaleString('en-IN', { hour12: true }),
        fromDate: prevDate,
        fromTime: prevTime,
        toDate: newDate,
        toTime: newTime,
        fee,
        reason: String(body.reason || 'Customer requested reschedule').trim(),
      });
      if (!Array.isArray(bk.statusHistory)) bk.statusHistory = [];
      bk.statusHistory.push({
        date: new Date().toLocaleString('en-IN', { hour12: true }),
        status: 'Rescheduled',
        note: `Moved from ${prevDate} ${prevTime} to ${newDate} ${newTime}${fee > 0 ? ` (Reschedule fee ₹${fee})` : ' (No fee)'}.`,
      });

      // Notify BOTH Customer & Expert
      const nowLabel = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      db.notifications.unshift({
        id: `ntf-c-${Date.now()}`,
        audience: 'customer',
        targetSegment: 'Active Customers',
        type: 'Booking',
        title: `Booking Rescheduled: ${bk.bookingId}`,
        message: `Your session with ${bk.providerName} is now scheduled for ${newDate} at ${newTime}.`,
        destination: 'Bookings',
        deliveryStatus: 'Delivered',
        date: nowLabel,
        time: 'Just now',
        read: false,
      });
      db.notifications.unshift({
        id: `ntf-p-${Date.now() + 1}`,
        audience: 'provider',
        title: `Customer Rescheduled ${bk.bookingId}`,
        message: `${bk.customerName} moved ${bk.serviceName} from ${prevDate} ${prevTime} to ${newDate} ${newTime}.`,
        time: 'Just now',
        read: false,
      });

      appendAudit(
        body.actor || authUser?.name || bk.customerName,
        body.role || authUser?.role || 'Customer',
        'Rescheduled Booking',
        bk.bookingId,
        `${prevDate} ${prevTime}`,
        `${newDate} ${newTime}`,
        String(body.reason || 'Easy Reschedule')
      );
      saveDb();
      return sendJson(res, 200, bk);
    }

    // --- POLICY-ENFORCED CANCELLATION API (Eligibility, Cutoff/Fee Policy, Refund & Wallet Reversal, History Preservation) ---
    const bkCancelMatch = p.match(/^\/api\/v1\/bookings\/([^/]+)\/cancel$/);
    if (req.method === 'PATCH' && bkCancelMatch) {
      if (!authUser) {
        return sendJson(res, 401, { error: 'JWT authentication required to cancel a booking. Please sign in.' });
      }
      const body = await parseBody(req);
      const bk = db.bookings.find((b) => b.id === bkCancelMatch[1] || b.bookingId === bkCancelMatch[1]);
      if (!bk) return sendJson(res, 404, { error: 'Booking not found.' });

      const eligibleForCancel = ['Requested', 'Awaiting Provider Response', 'Confirmed', 'Rescheduled'];
      if (!eligibleForCancel.includes(bk.bookingStatus)) {
        return sendJson(res, 409, {
          error: `Booking in "${bk.bookingStatus}" status cannot be cancelled under platform policy.`,
        });
      }

      const prevStatus = bk.bookingStatus;
      const isLateCancel = Boolean(body.lateCancellation || bk.cancellationCutoffPassed);
      const totalPaid = bk.paymentStatus === 'Collected' ? (Number(bk.totalAmount) || 0) : 0;
      const cancellationFee = isLateCancel && totalPaid > 0 ? Math.round(totalPaid * 0.2) : 0;
      const refundAmount = Math.max(0, totalPaid - cancellationFee);
      const reason = String(body.reason || 'Cancelled by customer under platform policy').trim();
      const actor = String(body.actor || authUser?.name || bk.customerName);
      const role = String(body.role || authUser?.role || 'Customer');

      bk.bookingStatus = 'Cancelled';
      bk.cancellationFee = cancellationFee;
      bk.refundAmount = refundAmount;
      bk.cancelledAt = new Date().toISOString();
      bk.cancellationReason = reason;
      if (totalPaid > 0) {
        bk.paymentStatus = cancellationFee > 0 ? 'Partially Refunded' : 'Refunded';
      }

      if (!Array.isArray(bk.statusHistory)) bk.statusHistory = [];
      bk.statusHistory.push({
        date: new Date().toLocaleString('en-IN', { hour12: true }),
        status: 'Cancelled',
        note: totalPaid > 0
          ? `${reason}. ${isLateCancel ? `Late cancellation fee ₹${cancellationFee}; refund ₹${refundAmount}.` : `Free cancellation window — full refund ₹${refundAmount}.`}`
          : `${reason}.`,
      });

      // Reverse expert wallet & admin commission if payment was settled, and record refund
      let createdRefund = null;
      if (totalPaid > 0) {
        const prov = db.providers.find((x) => x.id === bk.providerId);
        if (bk.settled && prov) {
          const revExpert = Math.min(Number(prov.walletBalance) || 0, Number(bk.expertNet) || 0);
          prov.walletBalance = Math.max(0, (Number(prov.walletBalance) || 0) - revExpert);
          prov.pendingPayout = prov.walletBalance;
          prov.totalEarnings = Math.max(0, (Number(prov.totalEarnings) || 0) - revExpert);
          if (db.adminWallet) {
            const revComm = Math.min(Number(db.adminWallet.balance) || 0, Number(bk.commissionAmount) || 0);
            db.adminWallet.balance = Math.max(0, (Number(db.adminWallet.balance) || 0) - revComm);
            db.adminWallet.totalCommission = Math.max(0, (Number(db.adminWallet.totalCommission) || 0) - revComm);
          }
          bk.settled = false;
        }
        createdRefund = {
          id: `ref-${Date.now()}`,
          refundId: `RFD-CHN-${Math.floor(1000 + Math.random() * 8999)}`,
          bookingId: bk.bookingId,
          txnId: bk.txnRef || `TXN-${bk.bookingId}`,
          customerName: bk.customerName,
          amount: refundAmount,
          reason,
          status: 'Processed',
          createdAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        };
        db.refunds.unshift(createdRefund);
      }

      // Dual notifications to Customer & Expert
      db.notifications.unshift({
        id: `ntf-can-c-${Date.now()}`,
        audience: 'customer',
        title: `Booking Cancelled: ${bk.bookingId}`,
        message: totalPaid > 0
          ? `${bk.serviceName} cancelled. Refund of ₹${refundAmount.toLocaleString('en-IN')} initiated${createdRefund ? ` (${createdRefund.refundId})` : ''}.`
          : `${bk.serviceName} cancelled under platform policy.`,
        time: 'Just now',
        read: false,
      });
      db.notifications.unshift({
        id: `ntf-can-p-${Date.now()}`,
        audience: 'provider',
        title: `Booking Cancelled: ${bk.bookingId}`,
        message: `${bk.customerName} cancelled ${bk.serviceName} (${bk.date} • ${bk.time}). Slot is now open again.`,
        time: 'Just now',
        read: false,
      });

      appendAudit(actor, role, 'Cancelled Booking', bk.bookingId, prevStatus, `Cancelled (Refund ₹${refundAmount})`, reason);
      saveDb();
      return sendJson(res, 200, { ...bk, refundId: createdRefund?.refundId });
    }

    // Update Booking / Quote / Session Lifecycle (Expertise App, Customer App, or Admin Panel)
    const bkMatch = p.match(/^\/api\/v1\/bookings\/([^/]+)$/);
    if (req.method === 'PATCH' && bkMatch) {
      const body = await parseBody(req);
      const bk = db.bookings.find((b) => b.id === bkMatch[1] || b.bookingId === bkMatch[1]);
      if (!bk) return sendJson(res, 404, { error: 'Booking not found' });
      const prev = `${bk.bookingStatus}/${bk.paymentStatus}`;
      if (body.bookingStatus) bk.bookingStatus = body.bookingStatus;
      if (body.paymentStatus) bk.paymentStatus = body.paymentStatus;
      if (body.quotationStatus) bk.quotationStatus = body.quotationStatus;
      if (body.quotedAmount !== undefined) {
        const commPct = resolveCommissionPct(bk.category, bk.serviceId);
        bk.quotedAmount = Number(body.quotedAmount);
        bk.totalAmount = Number(body.quotedAmount);
        bk.commissionPct = commPct;
        bk.commissionAmount = Math.round((bk.totalAmount * commPct) / 100);
        bk.expertNet = Math.max(0, bk.totalAmount - bk.commissionAmount);
      }
      if (body.paymentStatus === 'Collected' && !bk.settled) {
        settleCustomerPayment(bk, body.paymentMethod || 'UPI');
      }
      if (body.quoteBreakdown !== undefined) bk.quoteBreakdown = body.quoteBreakdown;
      if (body.quoteValidUntil !== undefined) bk.quoteValidUntil = body.quoteValidUntil;
      bk.statusHistory.push({
        date: 'Just now',
        status: body.bookingStatus || body.quotationStatus || 'Updated',
        note: body.reason || 'Updated via shared API',
      });
      appendAudit(body.actor || 'System', body.role || 'Expert', 'Updated Booking', bk.bookingId, prev, `${bk.bookingStatus}/${bk.paymentStatus}`, body.reason || '');
      saveDb();
      return sendJson(res, 200, bk);
    }

    // --- ON-DEMAND EXPERT WALLET WITHDRAWAL (Expert can withdraw available balance anytime) ---
    const withdrawMatch = p.match(/^\/api\/v1\/providers\/([^/]+)\/withdraw$/);
    if (req.method === 'POST' && withdrawMatch) {
      if (!authUser) {
        return sendJson(res, 401, { error: 'Authentication required to withdraw funds.' });
      }
      const targetProvId = withdrawMatch[1];
      if (authUser.role !== 'PROVIDER' || (authUser.providerId || authUser.sub) !== targetProvId) {
        return sendJson(res, 403, { error: 'Forbidden: Only the owning expert can withdraw from this wallet.' });
      }
      const prov = db.providers.find((x) => x.id === targetProvId);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found.' });

      const body = await parseBody(req);
      const amount = Math.round(Number(body.amount) || 0);
      const available = Number(prov.walletBalance ?? prov.pendingPayout) || 0;
      if (amount <= 0) {
        return sendJson(res, 400, { error: 'Please enter a valid withdrawal amount greater than ₹0.' });
      }
      if (amount > available) {
        return sendJson(res, 400, { error: `Insufficient balance. Available to withdraw: ₹${available.toLocaleString('en-IN')}.` });
      }

      const method = String(body.payoutMethod || 'Bank Transfer').trim();
      const destination = String(body.accountDetails || prov.bankAccountMasked || 'Registered Bank Account').trim();
      const nowLabel = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      prov.walletBalance = Math.max(0, available - amount);
      prov.pendingPayout = prov.walletBalance;
      prov.withdrawnTotal = (Number(prov.withdrawnTotal) || 0) + amount;

      const payout = {
        id: `po-${Date.now()}`,
        payoutId: `WDR-CHN-${Math.floor(1000 + Math.random() * 8999)}`,
        providerId: prov.id,
        providerName: prov.name,
        period: `Instant Withdrawal • ${nowLabel} (${method})`,
        gross: amount,
        commission: 0,
        netPayable: amount,
        payableAmount: amount,
        payoutMethod: method,
        accountDetails: destination,
        status: 'Processed',
        processedAt: new Date().toISOString(),
      };
      db.payouts.unshift(payout);

      db.notifications.unshift({
        id: `ntf-${Date.now()}-wdr`,
        audience: 'provider',
        title: `Withdrawal Processed: ₹${amount.toLocaleString('en-IN')}`,
        message: `Transferred to ${destination} (${method}). Ref: ${payout.payoutId}. Remaining balance: ₹${prov.walletBalance.toLocaleString('en-IN')}.`,
        time: 'Just now',
        read: false,
      });
      db.notifications.unshift({
        id: `ntf-${Date.now()}-wdr-adm`,
        audience: 'admin',
        title: `Expert Withdrawal: ${prov.name}`,
        message: `Withdrew ₹${amount.toLocaleString('en-IN')} via ${method} (${payout.payoutId}).`,
        time: 'Just now',
        read: false,
      });
      appendAudit(prov.name, 'Expert', 'Withdrew Wallet Balance', payout.payoutId, `₹${available}`, `₹${prov.walletBalance}`, `${method}: ${destination}`);
      saveDb();
      return sendJson(res, 201, {
        payout,
        walletBalance: prov.walletBalance,
        withdrawnTotal: prov.withdrawnTotal,
        totalEarnings: prov.totalEarnings,
      });
    }

    // Create Support Ticket
    if (req.method === 'POST' && p === '/api/v1/tickets') {
      const body = await parseBody(req);
      const tkt = {
        id: `tkt-${Date.now()}`,
        ticketId: `SUP-CHN-${Math.floor(420 + Math.random() * 500)}`,
        kind: body.kind || 'Support Ticket',
        requester: body.requester || authUser?.name || 'Customer',
        category: body.category || 'General',
        subject: body.subject || 'Support Request',
        priority: body.priority || 'Medium',
        assignedAdmin: 'Meera Nair',
        status: 'Open',
        reply: 'Received by Chennai Support Desk.',
        createdAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      db.tickets.unshift(tkt);
      saveDb();
      return sendJson(res, 201, tkt);
    }

    // Reply / Update Support Ticket
    const tktMatch = p.match(/^\/api\/v1\/tickets\/([^/]+)$/);
    if (req.method === 'PATCH' && tktMatch) {
      const body = await parseBody(req);
      const tkt = db.tickets.find((t) => t.id === tktMatch[1] || t.ticketId === tktMatch[1]);
      if (!tkt) return sendJson(res, 404, { error: 'Ticket not found' });
      if (body.status) tkt.status = body.status;
      if (body.reply !== undefined) tkt.reply = body.reply;
      appendAudit(body.actor || authUser?.name || 'Support Admin', body.role || authUser?.role || 'Support Admin', 'Updated Ticket', tkt.ticketId, 'Open', tkt.status, tkt.reply);
      saveDb();
      return sendJson(res, 200, tkt);
    }

    // Create Review + Optional Complaint (Customer App -> completes service process, updates average ratings, logs complaint if any)
    if (req.method === 'POST' && p === '/api/v1/reviews') {
      const body = await parseBody(req);
      const prov = db.providers.find((x) => x.id === (body.providerId || 'prv-1'));
      const bk = db.bookings.find((b) => b.bookingId === body.bookingId || b.id === body.bookingId);
      const complaintText = String(body.complaint || '').trim();
      const complaintCategory = String(body.complaintCategory || 'Service Quality').trim();
      const ratingNum = Math.min(5, Math.max(1, Number(body.rating) || 5));
      const rev = {
        id: `rev-${Date.now()}`,
        bookingId: body.bookingId || bk?.bookingId || 'RDS-BK-9051',
        serviceId: body.serviceId || bk?.serviceId || '',
        providerId: body.providerId || bk?.providerId || 'prv-1',
        providerName: prov ? prov.name : (body.providerName || bk?.providerName || 'Verified Expert'),
        serviceName: body.serviceName || bk?.serviceName || 'Advisory Service',
        customerName: body.customerName || authUser?.name || 'Customer',
        rating: ratingNum,
        comment: String(body.comment || '').trim(),
        complaint: complaintText,
        complaintCategory: complaintText ? complaintCategory : '',
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        flagged: Boolean(complaintText),
        status: 'Published',
        expertReply: '',
      };
      db.reviews.unshift(rev);

      // Mark booking as reviewed & process fully completed
      if (bk) {
        bk.reviewed = true;
        bk.customerRating = ratingNum;
        bk.customerComment = rev.comment;
        bk.customerComplaint = complaintText;
        bk.processCompleted = true;
        bk.statusHistory = Array.isArray(bk.statusHistory) ? bk.statusHistory : [];
        bk.statusHistory.push({
          date: 'Just now',
          status: 'Completed & Rated',
          note: complaintText
            ? `Rated ${ratingNum}★ with feedback & complaint (${complaintCategory}).`
            : `Rated ${ratingNum}★ by customer — service process completed.`,
        });
      }

      // Recalculate live average rating for provider
      if (prov) {
        const provRevs = db.reviews.filter((r) => r.providerId === prov.id && r.status !== 'Hidden');
        prov.reviewsCount = Math.max(prov.reviewsCount || 0, provRevs.length);
        prov.rating = provRevs.length > 0
          ? Number((provRevs.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / provRevs.length).toFixed(1))
          : prov.rating;
      }

      // If customer submitted a complaint, also file it in Disputes/Complaints for Admin review
      let createdDispute = null;
      if (complaintText) {
        createdDispute = {
          id: `dsp-${Date.now()}`,
          disputeCode: `DSP-CHN-${Math.floor(510 + Math.random() * 480)}`,
          bookingId: rev.bookingId,
          customerName: rev.customerName,
          customerPhone: '+91 98401 22104',
          providerId: rev.providerId,
          providerName: rev.providerName,
          serviceName: rev.serviceName,
          category: complaintCategory,
          raisedBy: 'Customer',
          description: complaintText,
          submittedAt: 'Just now',
          priority: ratingNum <= 2 ? 'High' : 'Medium',
          severity: ratingNum <= 2 ? 'Major' : 'Minor',
          status: 'Open',
          assignedAdmin: 'Kavya Sharma',
          slaDeadline: 'Within 24 hours',
          amountAtRisk: bk?.totalAmount || 0,
          evidence: [],
          timeline: [
            { date: 'Just now', actor: rev.customerName, action: `Complaint filed with ${ratingNum}★ post-service rating.` },
          ],
        };
        db.disputes.unshift(createdDispute);
        db.notifications.unshift({
          id: `ntf-${Date.now()}-cmp`,
          audience: 'admin',
          title: `Customer Complaint: ${createdDispute.disputeCode}`,
          message: `${rev.customerName} filed a ${complaintCategory} complaint on ${rev.bookingId} (${ratingNum}★).`,
          time: 'Just now',
          read: false,
        });
      }

      appendAudit(
        rev.customerName,
        'Customer',
        complaintText ? 'Completed Rating & Filed Complaint' : 'Completed Service Rating',
        rev.bookingId,
        'Completed',
        `${rev.rating}★ • Process Complete`,
        complaintText ? `${rev.comment} | Complaint: ${complaintText}` : rev.comment
      );
      saveDb();
      return sendJson(res, 201, {
        ...rev,
        providerRating: prov?.rating,
        providerReviewsCount: prov?.reviewsCount,
        disputeCode: createdDispute?.disputeCode,
      });
    }

    // Moderate Review (Hide / Restore with Reason -> Admin Panel & Expertise App)
    const revMatch = p.match(/^\/api\/v1\/reviews\/([^/]+)$/);
    if (req.method === 'PATCH' && revMatch) {
      const body = await parseBody(req);
      const rev = db.reviews.find((r) => r.id === revMatch[1]);
      if (!rev) return sendJson(res, 404, { error: 'Review not found' });
      const prev = rev.status || 'Published';
      rev.status = body.status || (prev === 'Published' ? 'Hidden' : 'Published');
      if (body.flagged !== undefined) rev.flagged = Boolean(body.flagged);
      rev.moderationReason = body.reason || '';
      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', `Review ${rev.status}`, rev.bookingId || rev.id, prev, rev.status, body.reason || 'Moderated');
      saveDb();
      return sendJson(res, 200, rev);
    }

    // Create & Send Customer Notification (Deduplicated by idempotencyKey / title+segment)
    if (req.method === 'POST' && p === '/api/v1/notifications') {
      const body = await parseBody(req);
      const idempKey = body.idempotencyKey || `${body.title}::${body.targetSegment || 'All Customers'}::${body.date || '10 Dec 2026'}`;
      const dup = db.notifications.find((n) => n.idempotencyKey === idempKey);
      if (dup) {
        return sendJson(res, 200, { deduplicated: true, notification: dup });
      }
      const ntf = {
        id: `ntf-${Date.now()}`,
        audience: body.audience || 'customer',
        targetSegment: body.targetSegment || 'All Customers',
        type: body.type || 'Announcement',
        title: body.title || 'Platform Update',
        message: body.message || '',
        destination: body.destination || 'Home',
        deliveryStatus: body.deliveryStatus || 'Delivered',
        date: body.date || '10 Dec 2026',
        time: 'Just now',
        read: false,
        idempotencyKey: idempKey,
      };
      db.notifications.unshift(ntf);
      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', 'Sent Customer Notification', ntf.id, '-', `${ntf.targetSegment} (${ntf.type})`, ntf.title);
      saveDb();
      return sendJson(res, 201, ntf);
    }

    // Toggle Notification Read/Unread
    const ntfMatch = p.match(/^\/api\/v1\/notifications\/([^/]+)$/);
    if (req.method === 'PATCH' && ntfMatch) {
      const body = await parseBody(req);
      const ntf = db.notifications.find((n) => n.id === ntfMatch[1]);
      if (!ntf) return sendJson(res, 404, { error: 'Notification not found' });
      if (body.read !== undefined) ntf.read = Boolean(body.read);
      if (body.deliveryStatus) ntf.deliveryStatus = body.deliveryStatus;
      saveDb();
      return sendJson(res, 200, ntf);
    }

    // Process Refund (Idempotent by bookingId)
    if (req.method === 'POST' && p === '/api/v1/refunds') {
      if (!hasPermission(authUser, 'refund.approve')) return sendJson(res, 403, { error: 'Missing permission: refund.approve' });
      const body = await parseBody(req);
      const existing = db.refunds.find((r) => r.bookingId === body.bookingId && r.status === 'Processed');
      if (existing) return sendJson(res, 200, existing);
      const ref = {
        id: `ref-${Date.now()}`,
        refundId: `RFD-CHN-${Math.floor(200 + Math.random() * 790)}`,
        bookingId: body.bookingId,
        amount: Number(body.amount) || 0,
        reason: body.reason || 'Approved refund',
        status: 'Processed',
        processedAt: new Date().toLocaleString('en-IN', { hour12: true }),
      };
      db.refunds.unshift(ref);
      const bk = db.bookings.find((b) => b.bookingId === body.bookingId || b.id === body.bookingId);
      if (bk) bk.paymentStatus = 'Refunded';
      appendAudit(body.actor || authUser?.name || 'Finance Admin', body.role || authUser?.role || 'Finance Admin', 'Processed Refund', ref.refundId, 'Collected', 'Refunded', ref.reason);
      saveDb();
      return sendJson(res, 201, ref);
    }

    // Process Provider Payout
    const payoutMatch = p.match(/^\/api\/v1\/payouts\/([^/]+)$/);
    if (req.method === 'PATCH' && payoutMatch) {
      if (!hasPermission(authUser, 'payout.process')) return sendJson(res, 403, { error: 'Missing permission: payout.process' });
      const body = await parseBody(req);
      const po = db.payouts.find((x) => x.id === payoutMatch[1] || x.payoutId === payoutMatch[1]);
      if (!po) return sendJson(res, 404, { error: 'Payout not found' });
      const prev = po.status;
      po.status = body.status || 'Processed';
      appendAudit(body.actor || authUser?.name || 'Finance Admin', body.role || authUser?.role || 'Finance Admin', 'Processed Payout', po.payoutId, prev, po.status, body.reason || 'Bank transfer settled');
      saveDb();
      return sendJson(res, 200, po);
    }

    // Generic & Manual Expertise CRUD (Unique ID, Duplicate Validation, Safe Archival, Association Protection)
    if (req.method === 'POST' && p === '/api/v1/expertise') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendJson(res, 400, { error: 'Expertise Name is required.' });

      let categoryName = String(body.categoryName || '').trim();
      let categoryId = body.categoryId || '';
      if (body.newCategoryName && String(body.newCategoryName).trim()) {
        const newCatName = String(body.newCategoryName).trim();
        let existingCat = db.categories.find((c) => c.name.toLowerCase() === newCatName.toLowerCase());
        if (!existingCat) {
          existingCat = {
            id: `cat-${crypto.randomUUID().slice(0, 8)}`,
            name: newCatName,
            description: body.description || `Configurable category: ${newCatName}`,
            verificationRequirement: body.qualificationField || 'Govt Photo ID + Relevant Qualification',
            commissionPct: 12,
            order: db.categories.length + 1,
            active: true,
          };
          db.categories.push(existingCat);
        }
        categoryId = existingCat.id;
        categoryName = existingCat.name;
      } else if (categoryName) {
        const matchCat = db.categories.find((c) => c.name.toLowerCase() === categoryName.toLowerCase() || c.id === categoryId);
        if (matchCat) {
          categoryId = matchCat.id;
          categoryName = matchCat.name;
        }
      }

      const duplicate = db.expertiseAreas.find(
        (e) =>
          !e.archived &&
          e.name.trim().toLowerCase() === name.toLowerCase() &&
          (e.categoryName || '').toLowerCase() === (categoryName || '').toLowerCase()
      );
      if (duplicate) {
        return sendJson(res, 409, { error: `Expertise "${name}" already exists under "${categoryName || 'Uncategorised'}".` });
      }

      const created = {
        id: `exp-${crypto.randomUUID().slice(0, 8)}`,
        name,
        description: String(body.description || '').trim(),
        categoryId: categoryId || undefined,
        categoryName: categoryName || 'General',
        iconOrImage: String(body.iconOrImage || '').trim(),
        displayOrder: Number(body.displayOrder) || db.expertiseAreas.length + 1,
        qualificationField: String(body.qualificationField || 'Relevant Qualification / Proof').trim(),
        active: body.active !== undefined ? Boolean(body.active) : true,
        customerVisible: body.customerVisible !== undefined ? Boolean(body.customerVisible) : true,
        archived: false,
        createdAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      db.expertiseAreas.push(created);
      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', 'Created Expertise', `${created.id} (${created.name})`, 'None', `${created.categoryName} • ${created.active ? 'Active' : 'Inactive'}`, created.description || 'Manual expertise creation');
      saveDb();
      return sendJson(res, 201, created);
    }

    const expMatch = p.match(/^\/api\/v1\/expertise\/([^/]+)$/);
    if (req.method === 'PATCH' && expMatch) {
      const body = await parseBody(req);
      const item = db.expertiseAreas.find((e) => e.id === expMatch[1]);
      if (!item) return sendJson(res, 404, { error: 'Expertise not found.' });
      const prevName = item.name;
      const nextName = body.name !== undefined ? String(body.name).trim() : item.name;
      if (!nextName) return sendJson(res, 400, { error: 'Expertise Name cannot be empty.' });

      const nextCat = body.categoryName !== undefined ? String(body.categoryName).trim() : item.categoryName;
      const dup = db.expertiseAreas.find(
        (e) => e.id !== item.id && !e.archived && e.name.toLowerCase() === nextName.toLowerCase() && (e.categoryName || '').toLowerCase() === (nextCat || '').toLowerCase()
      );
      if (dup) return sendJson(res, 409, { error: `Another expertise named "${nextName}" already exists in "${nextCat}".` });

      item.name = nextName;
      item.categoryName = nextCat;
      if (body.categoryId !== undefined) item.categoryId = body.categoryId;
      if (body.description !== undefined) item.description = String(body.description).trim();
      if (body.iconOrImage !== undefined) item.iconOrImage = String(body.iconOrImage).trim();
      if (body.displayOrder !== undefined) item.displayOrder = Number(body.displayOrder) || item.displayOrder;
      if (body.qualificationField !== undefined) item.qualificationField = String(body.qualificationField).trim();
      if (body.active !== undefined) item.active = Boolean(body.active);
      if (body.customerVisible !== undefined) item.customerVisible = Boolean(body.customerVisible);
      if (body.archived !== undefined) {
        item.archived = Boolean(body.archived);
        if (item.archived) {
          item.active = false;
          item.customerVisible = false;
        }
      }

      // Preserve existing provider & service associations when renamed
      if (prevName !== nextName) {
        db.providers.forEach((pr) => {
          if (pr.expertiseAreaId === item.id || pr.expertiseArea === prevName) {
            pr.expertiseArea = nextName;
            pr.expertiseAreaId = item.id;
          }
        });
        db.services.forEach((sv) => {
          if (sv.expertiseAreaId === item.id || sv.expertiseArea === prevName) {
            sv.expertiseArea = nextName;
            sv.expertiseAreaId = item.id;
          }
        });
      }

      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', 'Updated Expertise', `${item.id} (${item.name})`, prevName, `${item.name} (${item.archived ? 'Archived' : item.active ? 'Active' : 'Inactive'})`, body.reason || 'Admin edit');
      saveDb();
      return sendJson(res, 200, item);
    }

    if (req.method === 'DELETE' && expMatch) {
      const item = db.expertiseAreas.find((e) => e.id === expMatch[1]);
      if (!item) return sendJson(res, 404, { error: 'Expertise not found.' });
      const linkedProviders = db.providers.filter((pr) => pr.expertiseAreaId === item.id || pr.expertiseArea === item.name).length;
      const linkedServices = db.services.filter((sv) => sv.expertiseAreaId === item.id || sv.expertiseArea === item.name).length;
      const linkedBookings = db.bookings.filter((bk) => bk.expertiseAreaId === item.id || bk.expertiseArea === item.name).length;
      if (linkedProviders > 0 || linkedServices > 0 || linkedBookings > 0) {
        return sendJson(res, 409, {
          error: `Cannot permanently delete "${item.name}" because it is linked to ${linkedProviders} expert(s), ${linkedServices} service(s), and ${linkedBookings} booking(s). Deactivate or archive it instead.`,
        });
      }
      db.expertiseAreas = db.expertiseAreas.filter((e) => e.id !== item.id);
      appendAudit(authUser?.name || 'Admin', authUser?.role || 'Super Admin', 'Deleted Unused Expertise', `${item.id} (${item.name})`, 'Active', 'Deleted', 'No linked experts/services/bookings');
      saveDb();
      return sendJson(res, 200, { deleted: true, id: item.id });
    }

    // --- DISPUTE & RESOLUTION CENTRE APIs ---
    if (req.method === 'GET' && p === '/api/v1/disputes') {
      return sendJson(res, 200, db.disputes);
    }

    if (req.method === 'POST' && p === '/api/v1/disputes') {
      const body = await parseBody(req);
      if (!body.description || !String(body.description).trim()) {
        return sendJson(res, 400, { error: 'Dispute description is required.' });
      }
      const linkedBk = db.bookings.find((b) => b.bookingId === body.bookingId || b.id === body.bookingId);
      const item = {
        id: `dsp-${crypto.randomUUID().slice(0, 8)}`,
        disputeCode: `DSP-CHN-${Math.floor(510 + Math.random() * 480)}`,
        bookingId: linkedBk?.bookingId || body.bookingId || 'RDS-BK-9101',
        customerName: linkedBk?.customerName || body.customerName || authUser?.name || 'Customer',
        customerPhone: body.customerPhone || '+91 98400 00000',
        providerId: linkedBk?.providerId || body.providerId || 'prv-1',
        providerName: linkedBk?.providerName || body.providerName || 'Verified Expert',
        serviceName: linkedBk?.serviceName || body.serviceName || 'Advisory Service',
        category: body.category || 'Customer Complaint',
        raisedBy: body.raisedBy || 'Customer',
        description: String(body.description).trim(),
        submittedAt: new Date().toLocaleString('en-IN', { hour12: true }),
        priority: body.priority || 'Medium',
        severity: body.severity || 'Moderate',
        status: 'New',
        assignedAdmin: body.assignedAdmin || 'Unassigned',
        slaDeadline: body.slaDeadline || 'In 48 hours',
        paymentAmount: linkedBk?.totalAmount || Number(body.paymentAmount) || 0,
        paymentStatus: linkedBk?.paymentStatus || 'Collected',
        refundRequested: Number(body.refundRequested) || 0,
        refundStatus: Number(body.refundRequested) > 0 ? 'Pending Approval' : 'None',
        evidence: Array.isArray(body.evidence) ? body.evidence : [],
        internalNotes: '',
        investigationFindings: '',
        resolutionDecision: '',
        history: [
          {
            date: new Date().toLocaleString('en-IN', { hour12: true }),
            actor: body.customerName || authUser?.name || 'User',
            action: 'Dispute Created',
            status: 'New',
            note: String(body.description).trim(),
          },
        ],
      };
      db.disputes.unshift(item);
      if (linkedBk) linkedBk.bookingStatus = 'Disputed';
      appendAudit(item.customerName, item.raisedBy, 'Created Dispute', item.disputeCode, '-', 'New', item.category);
      saveDb();
      return sendJson(res, 201, item);
    }

    const dspMatch = p.match(/^\/api\/v1\/disputes\/([^/]+)$/);
    if (req.method === 'PATCH' && dspMatch) {
      const body = await parseBody(req);
      const item = db.disputes.find((d) => d.id === dspMatch[1] || d.disputeCode === dspMatch[1]);
      if (!item) return sendJson(res, 404, { error: 'Dispute not found.' });

      if (body.refundDecision && !hasPermission(authUser, 'refund.approve')) {
        return sendJson(res, 403, { error: 'Permission denied: refund.approve required.' });
      }

      const prevStatus = item.status;
      if (body.status) item.status = body.status;
      if (body.assignedAdmin !== undefined) item.assignedAdmin = body.assignedAdmin;
      if (body.priority) item.priority = body.priority;
      if (body.severity) item.severity = body.severity;
      if (body.internalNotes !== undefined) item.internalNotes = body.internalNotes;
      if (body.investigationFindings !== undefined) item.investigationFindings = body.investigationFindings;
      if (body.resolutionDecision !== undefined) item.resolutionDecision = body.resolutionDecision;
      if (body.addEvidence) {
        item.evidence = Array.from(new Set([...(item.evidence || []), String(body.addEvidence)]));
      }
      if (body.refundDecision === 'Approved') {
        item.refundStatus = 'Processed';
        const bk = db.bookings.find((b) => b.bookingId === item.bookingId);
        if (bk) bk.paymentStatus = 'Refunded';
      } else if (body.refundDecision === 'Rejected') {
        item.refundStatus = 'Rejected';
      }
      if (item.status === 'Resolved' && !item.resolvedAt) {
        item.resolvedAt = new Date().toLocaleString('en-IN', { hour12: true });
        item.resolutionHours = item.resolutionHours || 18.0;
      }

      const actor = body.actor || authUser?.name || 'Admin';
      const role = body.role || authUser?.role || 'Support Admin';
      item.history.unshift({
        date: new Date().toLocaleString('en-IN', { hour12: true }),
        actor,
        action: body.actionLabel || `Updated (${item.status})`,
        status: item.status,
        note: body.note || body.resolutionDecision || body.investigationFindings || 'Updated by Admin',
      });

      // Notify customer/provider app when status changes or info is requested
      if (body.notifyParty) {
        db.notifications.unshift({
          id: `ntf-${Date.now()}`,
          audience: body.notifyParty === 'Expert' ? 'provider' : 'customer',
          targetSegment: 'All Customers',
          type: 'System',
          title: `Dispute ${item.disputeCode}: ${item.status}`,
          message: body.note || `Update on booking ${item.bookingId}: ${item.status}`,
          destination: 'Bookings',
          deliveryStatus: 'Delivered',
          date: '11 Dec 2026',
          time: 'Just now',
          read: false,
        });
      }

      appendAudit(actor, role, body.actionLabel || 'Updated Dispute', item.disputeCode, prevStatus, item.status, body.note || '');
      saveDb();
      return sendJson(res, 200, item);
    }

    // --- DEMAND & COVERAGE ANALYTICS APIs (REAL DEDUPLICATED EVENTS) ---
    if (req.method === 'POST' && p === '/api/v1/analytics/events') {
      const body = await parseBody(req);
      const query = String(body.query || '').trim();
      if (!query) return sendJson(res, 400, { error: 'query is required.' });
      const eventKey = String(body.eventKey || `${query.toLowerCase()}::${body.locality || 'Adyar'}::${new Date().toISOString().slice(0, 13)}`);
      const existing = db.searchEvents.find((e) => e.eventKey === eventKey);
      if (existing) {
        return sendJson(res, 200, { deduplicated: true, event: existing });
      }
      const ev = {
        id: `se-${crypto.randomUUID().slice(0, 8)}`,
        eventKey,
        query,
        categoryName: String(body.categoryName || 'Uncategorised'),
        expertiseName: String(body.expertiseName || query),
        city: String(body.city || 'Chennai'),
        locality: String(body.locality || 'Adyar'),
        resultsCount: Number(body.resultsCount) || 0,
        convertedToBooking: Boolean(body.convertedToBooking),
        createdAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      db.searchEvents.unshift(ev);
      saveDb();
      return sendJson(res, 201, ev);
    }

    if (req.method === 'GET' && p === '/api/v1/analytics/demand') {
      const events = db.searchEvents || [];
      const activeProviders = db.providers.filter((pr) => pr.verificationStatus === 'Approved' && pr.accountStatus === 'Active');
      const totalSearches = events.length;
      const converted = events.filter((e) => e.convertedToBooking).length;
      const unfulfilled = events.filter((e) => e.resultsCount === 0);
      const conversionRate = totalSearches > 0 ? Number(((converted / totalSearches) * 100).toFixed(1)) : 0;

      const countBy = (arr, keyFn) => {
        const map = new Map();
        for (const x of arr) {
          const k = keyFn(x) || 'Other';
          map.set(k, (map.get(k) || 0) + 1);
        }
        return Array.from(map.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count);
      };

      const searchesByCategory = countBy(events, (e) => e.categoryName);
      const searchesByExpertise = countBy(events, (e) => e.expertiseName);
      const bookingsByService = countBy(db.bookings, (b) => b.serviceName);
      const demandByLocality = countBy(events, (e) => e.locality);
      const demandByCity = countBy(events, (e) => e.city);

      const localitySupply = db.cities.map((c) => {
        const expertsAvailable = activeProviders.filter((pr) => (pr.serviceableLocalities || []).includes(c.locality)).length;
        const searches = events.filter((e) => e.locality === c.locality).length;
        const bookings = db.bookings.filter((b) => b.customerLocality === c.locality).length;
        const gapScore = Math.max(0, searches + bookings - expertsAvailable * 2);
        return {
          city: c.city,
          locality: c.locality,
          pincode: c.pincode,
          active: c.active,
          expertsAvailable,
          searches,
          bookings,
          gapScore,
        };
      });

      return sendJson(res, 200, {
        totalSearches,
        convertedSearches: converted,
        conversionRate,
        unfulfilledCount: unfulfilled.length,
        unfulfilledRequests: unfulfilled,
        searchesByCategory,
        searchesByExpertise,
        bookingsByService,
        demandByLocality,
        demandByCity,
        localitySupply,
        recentEvents: events.slice(0, 50),
      });
    }

    // --- CUSTOMER UNLISTED SERVICE / EXPERTISE REQUESTS ---
    if (req.method === 'GET' && p === '/api/v1/public/about') {
      return sendJson(res, 200, db.aboutInfo);
    }

    if (req.method === 'PATCH' && p === '/api/v1/about') {
      const body = await parseBody(req);
      const prev = db.aboutInfo.email;
      db.aboutInfo = {
        ...db.aboutInfo,
        ...(body.companyName !== undefined ? { companyName: String(body.companyName).trim() } : {}),
        ...(body.tagline !== undefined ? { tagline: String(body.tagline).trim() } : {}),
        ...(body.heroSummary !== undefined ? { heroSummary: String(body.heroSummary).trim() } : {}),
        ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
        ...(Array.isArray(body.highlights) ? { highlights: body.highlights } : {}),
        ...(body.address !== undefined ? { address: String(body.address).trim() } : {}),
        ...(body.helpline !== undefined ? { helpline: String(body.helpline).trim() } : {}),
        ...(body.supportPhone !== undefined ? { supportPhone: String(body.supportPhone).trim() } : {}),
        ...(body.email !== undefined ? { email: String(body.email).trim() } : {}),
        ...(body.website !== undefined ? { website: String(body.website).trim() } : {}),
        ...(body.supportHours !== undefined ? { supportHours: String(body.supportHours).trim() } : {}),
        updatedAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      appendAudit(authUser?.name || 'Admin', 'Admin', 'Updated About & Contact Info', 'PLATFORM-ABOUT', prev, db.aboutInfo.email, 'Synced across Booking Website, Customer App & Expertise App');
      saveDb();
      return sendJson(res, 200, db.aboutInfo);
    }

    if (req.method === 'GET' && p === '/api/v1/service-requests') {
      return sendJson(res, 200, db.serviceRequests);
    }

    if (req.method === 'POST' && p === '/api/v1/service-requests') {
      if (!authUser) {
        return sendJson(res, 401, { error: 'JWT authentication required to submit a service request. Please sign in.' });
      }
      const body = await parseBody(req);
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      if (!title || !description) {
        return sendJson(res, 400, { error: 'Expertise/service title and description are required.' });
      }
      const srq = {
        id: `srq-${crypto.randomUUID().slice(0, 8)}`,
        requestCode: `REQ-CHN-${Math.floor(110 + Math.random() * 880)}`,
        title,
        description,
        city: String(body.city || 'Chennai'),
        locality: String(body.locality || 'Adyar'),
        customerName: String(body.customerName || authUser?.name || 'Customer'),
        status: 'Under Admin Review',
        createdAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      db.serviceRequests.unshift(srq);
      db.searchEvents.unshift({
        id: `se-${crypto.randomUUID().slice(0, 8)}`,
        eventKey: `req-${srq.id}`,
        query: title,
        categoryName: 'Service Request',
        expertiseName: title,
        city: srq.city,
        locality: srq.locality,
        resultsCount: 0,
        convertedToBooking: false,
        createdAt: srq.createdAt,
      });
      appendAudit(srq.customerName, 'Customer', 'Requested Unlisted Service', srq.requestCode, '-', 'Under Admin Review', title);
      saveDb();
      return sendJson(res, 201, srq);
    }

    // Manage Categories & Cities
    if (req.method === 'POST' && p === '/api/v1/categories') {
      const body = await parseBody(req);
      const cat = {
        id: `cat-${Date.now()}`,
        name: String(body.name || 'New Category').trim(),
        description: String(body.description || '').trim(),
        verificationRequirement: String(body.verificationRequirement || 'Govt Photo ID + Relevant Qualification').trim(),
        commissionPct: Number(body.commissionPct) || 12,
        defaultPrice: Math.max(0, Number(body.defaultPrice) || 1500),
        order: db.categories.length + 1,
        active: body.active !== undefined ? Boolean(body.active) : true,
      };
      db.categories.push(cat);
      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', 'Created Category', cat.name, 'None', `₹${cat.defaultPrice} • ${cat.commissionPct}% comm`, 'Category catalog update');
      saveDb();
      return sendJson(res, 201, cat);
    }

    const catPatchMatch = p.match(/^\/api\/v1\/categories\/([^/]+)$/);
    if (req.method === 'PATCH' && catPatchMatch) {
      const body = await parseBody(req);
      const cat = db.categories.find((c) => c.id === catPatchMatch[1]);
      if (!cat) return sendJson(res, 404, { error: 'Category not found' });
      const prevSummary = `${cat.name} • ₹${cat.defaultPrice ?? 1500} • ${cat.commissionPct}% • ${cat.active ? 'Active' : 'Inactive'}`;
      if (body.name !== undefined && String(body.name).trim()) cat.name = String(body.name).trim();
      if (body.description !== undefined) cat.description = String(body.description).trim();
      if (body.verificationRequirement !== undefined) cat.verificationRequirement = String(body.verificationRequirement).trim();
      if (body.commissionPct !== undefined && !Number.isNaN(Number(body.commissionPct))) cat.commissionPct = Math.max(0, Number(body.commissionPct));
      if (body.defaultPrice !== undefined && !Number.isNaN(Number(body.defaultPrice))) cat.defaultPrice = Math.max(0, Number(body.defaultPrice));
      if (body.order !== undefined && !Number.isNaN(Number(body.order))) cat.order = Math.max(1, Number(body.order));
      if (body.active !== undefined) cat.active = Boolean(body.active);
      const nextSummary = `${cat.name} • ₹${cat.defaultPrice ?? 1500} • ${cat.commissionPct}% • ${cat.active ? 'Active' : 'Inactive'}`;
      appendAudit(body.actor || authUser?.name || 'Admin', body.role || authUser?.role || 'Super Admin', 'Updated Category', cat.name, prevSummary, nextSummary, body.reason || 'Category update');
      saveDb();
      return sendJson(res, 200, cat);
    }

    if (req.method === 'POST' && p === '/api/v1/cities') {
      const body = await parseBody(req);
      const city = {
        id: `loc-${Date.now()}`,
        city: body.city || 'Chennai',
        state: body.state || 'Tamil Nadu',
        locality: body.locality || 'New Locality',
        pincode: body.pincode || '600001',
        onlineEligible: body.onlineEligible ?? true,
        customerLocationEligible: body.customerLocationEligible ?? true,
        travelCharge: Number(body.travelCharge) || 150,
        providersCount: 0,
        active: true,
      };
      db.cities.push(city);
      saveDb();
      return sendJson(res, 201, city);
    }

    return sendJson(res, 404, { error: 'Endpoint not found' });
  } catch (err) {
    return sendJson(res, 500, { error: String(err) });
  }
});

server.listen(PORT, '0.0.0.0', async () => {
  console.log(`RPM DScheduling Shared Sync API running on http://0.0.0.0:${PORT}`);
  await initPostgresDualSync(db);
});
