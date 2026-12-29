# RPM Expertise App — QA Test Case Suite

> [!NOTE]
> **Target App:** RPM Expertise App (`apps/expertise-app`, Expo React Native)  
> **Integrated Systems:** Shared Backend API (`:8080`), Admin Panel (`:5174`), Customer App (`:8081`)  
> **Prepared:** 29 Dec 2026

---

## 1. Test Environment & Pre-Requisites

| Item | Value / Requirement |
| :--- | :--- |
| **Backend Health** | `http://localhost:8080/api/v1/health` returns `{"status":"UP"}` |
| **Admin Panel** | `http://localhost:5174/` (Super Admin role) |
| **Expertise App (Expo Go)** | `exp://<LAN_IP>:8082` (Android / iOS on same Wi-Fi) |
| **Customer App (Expo Go)** | `exp://<LAN_IP>:8081` (for cross-app sync checks) |
| **Approved Expert Account** | `ramesh.adv@experts.in` / `123456` (`Adv. Ramesh Venkataraman`) |
| **Pending Expert Account** | `senthil.cloud@experts.in` (or newly registered expert) |

---

## 2. Module 1 — Authentication & Session Management

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-AUTH-01** | Valid Expert Sign In | App open on Sign In tab | 1. Enter `ramesh.adv@experts.in` and `123456`.<br>2. Tap **Sign In**. | JWT issued by `/api/v1/auth/login`; user lands on Home dashboard showing **Approved** status and live synced data. | P0 |
| **EXP-AUTH-02** | Invalid Credentials / Short Password | App open on Sign In tab | 1. Enter valid email with `< 6` char password → tap **Sign In**.<br>2. Enter wrong password (`000000`) → tap **Sign In**. | 1. Client validation alert shown.<br>2. Backend returns auth error alert; user stays on Sign In screen. | P0 |
| **EXP-AUTH-03** | Pending Expert Verification Gate | Logged in as Pending expert | 1. Tap **Preview Pending Expert** (or log in as newly registered unapproved expert).<br>2. Attempt to publish a service. | Yellow **Verification Status: Pending** warning banner shown on Home; backend blocks publishing services until Admin approves the expert. | P0 |
| **EXP-AUTH-04** | Secure Logout & Token Revocation | Logged in on Expertise App | 1. Navigate to **Profile** tab.<br>2. Tap **Logout**. | Calls `/api/v1/auth/logout`, clears JWT, and returns to Sign In screen. | P0 |

---

## 3. Module 2 — Expert Registration, Category Pricing & KYC Verification

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-REG-01** | Load Existing Service Categories Dynamically | Backend running with 6 default categories | 1. Tap **Register & Verify** tab.<br>2. Scroll to **Select Service Categories**. | All active categories from `/api/v1/public/categories` appear as selectable chips (including any category added in Admin Panel). | P0 |
| **EXP-REG-02** | Multi-Category Selection & Live Price List | On **Register & Verify** screen | 1. Tap `Legal Services` and `Business Consulting`.<br>2. Observe **Set Your Service Price (₹)** section below. | Both selected categories appear in the pricing list pre-filled with their default prices (`₹2,000` and `₹2,500`) and live customer-facing price (`+commission %`). | P0 |
| **EXP-REG-03** | Expert Sets Custom Service Price | 1+ categories selected | 1. Change `Legal Services` price from `2000` to `2800`.<br>2. Observe the **Customer** price line. | Input accepts digits only; **Customer** price updates immediately to `₹3,220` (`2800 + 15%`). | P0 |
| **EXP-REG-04** | Invalid Price Validation (`₹0` or Empty) | Category selected | 1. Clear the price field or enter `0`.<br>2. Fill remaining fields and tap **Submit for Admin Verification**. | Validation alert blocks submission: *"Please enter a valid price (₹) greater than 0"*. | P1 |
| **EXP-REG-05** | Live Photo & Document Upload Validation | On **Register & Verify** screen | 1. Capture photo via **Take Live Photo** or **Upload from Gallery**.<br>2. Attach required **Government Photo ID** and **Educational Qualification** (PDF/JPG/PNG/WEBP ≤ 5 MB).<br>3. Try adding a custom document via **+ Add**. | Live thumbnail / PDF badge appears with green checkmark icon (`CheckCircle2`); files > 5 MB or unsupported types are rejected with an alert. | P0 |
| **EXP-REG-06** | End-to-End Registration → Admin Verification → Customer App | Complete registration form | 1. Submit registration with custom price `₹2,800`.<br>2. Open Admin Panel → **Provider Verification**.<br>3. Approve the expert.<br>4. Open Customer App → **Explore**. | 1. Expert appears in Admin Panel with live photo, docs, selected categories, and custom price `₹2,800` (with default noted).<br>2. After Admin approval, expert & auto-published consultation service appear live in Customer App at `₹3,220`. | P0 |

---

## 4. Module 3 — Home Dashboard & Theme / UI-UX

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-UI-01** | Editorial Theme & Animated Translucent Backdrop | Logged in on Home | 1. Inspect background, header, hero card, and cards.<br>2. Observe background for 5–10 seconds. | Soft lime-tinted backdrop (`#F6FAF2`) with gently drifting translucent lime/mint orbs visible behind frosted white cards; text remains crisp and readable. | P1 |
| **EXP-UI-02** | Vector Icons (Zero Emojis) | Browse all 5 tabs & sub-screens | Inspect Home hero, KPIs, Quick Actions, Reviews, About RPM, and Bottom Bar. | All icons render as crisp Lucide vector icons; **no** system emojis appear anywhere in the app. | P1 |
| **EXP-UI-03** | Editorial Hero & 3-Column Stat Bar | Logged in on Home | Inspect the hero card and soft-lime stat strip. | Displays expert name, category, city, `95% Profile` badge, and 3-column stat bar (`★ Rating`, `Today`, `Withdrawable`). | P1 |
| **EXP-UI-04** | Quick Actions Navigation | Logged in on Home | Tap each Quick Action tile: **Add Service**, **Availability**, **Bookings**, **Profile**. | Each tile navigates to the corresponding modal, sub-screen, or tab without error. | P1 |
| **EXP-UI-05** | Floating Bottom Bar Active State | Logged in on Home | Tap each of the 5 bottom icons (Home, Services, Bookings, Earnings, Profile). | Floating white pill bar shows icon-only tabs with an **electric-lime circle (`#C5F839`)** behind the active icon and dark charcoal stroke; inactive icons are muted outline. | P1 |

---

## 5. Module 4 — Services Management

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-SRV-01** | Filter Services by Status | On **Services** tab | Tap filter chips: `All`, `Active`, `Pending`, `Draft`, `Inactive`. | Active chip turns deep forest green (`#0D3324`) with white text; list filters accurately. | P1 |
| **EXP-SRV-02** | Create Service — Save as Draft | Approved expert on **Services** tab | 1. Tap **+ Add Service**.<br>2. Enter name, description, price (`₹2,200`), duration (`45`), pricing/booking/delivery models.<br>3. Tap **Save Draft**. | Service is saved in `Draft` status and does **not** appear in Customer App. | P1 |
| **EXP-SRV-03** | Submit Service for Admin Approval | Approved expert on **Services** tab | 1. Create a new service and tap **Submit for Approval**.<br>2. Approve it in Admin Panel → **Service Approval**. | Service moves from `Pending` → `Approved` and becomes live in Customer App & Booking Website. | P0 |

---

## 6. Module 5 — Bookings, Customer Comments & Slide-to-Accept

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-BK-01** | View Customer Comments / Notes | Customer created a booking with comments | 1. View **Home → Recent Bookings**.<br>2. View **Bookings** tab.<br>3. Tap card to open **Booking Details** modal. | Customer's note appears inside a highlighted **Customer Note** box on cards and under **Customer Comments & Requirements** in the modal. | P0 |
| **EXP-BK-02** | Booking Details Modal Layout & Actions | Tap any booking card on Home | Inspect top header, status pill, schedule/location/amount rows, and bottom action buttons. | Modal renders cleanly above the Android gesture bar with top-right `X` button, full-height visible buttons (no collapsed/blank green pill), and contextual actions for the booking's status. | P0 |
| **EXP-BK-03** | Slide to Accept — Partial Drag Cancels | Booking in `Awaiting Provider Response` (`Pending Reply`) | Drag the dark green arrow thumb halfway (~40%) and release. | Thumb smoothly springs back to the start; booking remains `Pending Reply`. | P0 |
| **EXP-BK-04** | Slide to Accept — Full Drag Confirms | Booking in `Awaiting Provider Response` (`Pending Reply`) | Slide the thumb past 75% to the right end (test on both Bookings card and Booking Details modal). | Thumb snaps to end with checkmark (`Accepted!`), calls `PATCH /api/v1/bookings/:id`, updates status to `Confirmed` across Expertise App, Customer App, and Admin Panel. | P0 |
| **EXP-BK-05** | Reject Request with Mandatory Reason | Booking in `Awaiting Provider Response` | 1. Tap **Reject Request**.<br>2. Leave reason blank and tap **Confirm Reject**.<br>3. Enter a reason and tap **Confirm Reject**. | Blank reason is blocked; with reason provided, status updates to `Rejected` and syncs to Customer App & Admin Panel. | P1 |
| **EXP-BK-06** | Submit Quotation for Quote Request | Booking in `Quotation Request` (`New Request`) | 1. Open Booking Details (or Bookings tab) → tap **Submit Quotation**.<br>2. Enter quoted amount (`₹3,400`), breakdown, and validity date → tap **Send Quote to Customer**. | Quote status changes to `Quote Received`; Customer App shows **Accept & Pay ₹3,400** option. | P0 |
| **EXP-BK-07** | Session Execution Lifecycle | Booking in `Confirmed` status | 1. Tap **Start Session**.<br>2. Tap **Complete Service / Session** (or **Mark Completed** in modal). | Status transitions `Confirmed` → `In Progress` → `Completed`; Customer App then prompts customer to rate (1–5★) & add comments/complaints to finalize. | P0 |

---

## 7. Module 6 — Availability Management

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-AVAIL-01** | Configure Valid IANA Timezone | On **Profile → Availability & Blocked Dates** | 1. Select `Asia/Kolkata` (or `Asia/Dubai`) → tap **Save & Sync Availability**.<br>2. Enter invalid timezone `Mars/Base` → tap Save. | Valid timezone saves & shows in Customer App checkout; invalid timezone is rejected by backend with `400` error alert. | P0 |
| **EXP-AVAIL-02** | Working Hours & Service Duration Fit | On Availability screen | 1. Set Working Hours to `10:00 AM – 04:00 PM`, Slot `45`, Buffer `15` → Save.<br>2. Open Customer App → **Book Now** on a 45-min service. | Only valid slots where `slotStart + 45m <= 04:00 PM` appear; slots outside hours are excluded and rejected (`409`) by backend. | P0 |
| **EXP-AVAIL-03** | Unavailable / Blocked Dates | On Availability screen | 1. Set **Unavailable / Blocked Dates** to `12 Dec 2026, 15 Dec 2026` → Save.<br>2. Open Customer App → **Book Now**. | Both dates appear disabled with **(Unavailable Date)**; direct booking attempts on those dates return `409 Conflict`. | P0 |
| **EXP-AVAIL-04** | Custom Bookable Slots | On Availability screen | 1. Enter `10:00 AM, 02:00 PM, 04:00 PM` in **Custom Bookable Slots** → Save.<br>2. Open Customer App → **Book Now**. | Only those 3 exact slots appear for open working days. Clearing the field restores auto-generated slots. | P1 |
| **EXP-AVAIL-05** | Double-Booking & Overlap Guard | Open slot `11 Dec 2026 • 10:00 AM` | 1. Book `11 Dec 2026 • 10:00 AM` from Customer App.<br>2. Re-open **Book Now** for the same date. | `10:00 AM` is disabled and marked **`(Booked)`**; backend rejects any overlapping booking with `409 Conflict`. | P0 |
| **EXP-AVAIL-06** | Temporarily Unavailable (Leave Mode) | On Availability screen | 1. Toggle **Temporarily Unavailable (Leave)** ON → Save.<br>2. Check Customer App checkout. | All dates show **(On Leave)** and cannot be booked until Leave is toggled OFF. | P1 |

---

## 8. Module 7 — Earnings, Commission Split & Instant Withdrawals

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-EARN-01** | Automatic Commission Split on Payment | Customer pays `₹2,300` for a Legal Services booking (`15%` comm) | 1. Complete payment in Customer App.<br>2. Refresh **Earnings** tab in Expertise App.<br>3. Check **Admin Panel → Transactions**. | Admin Commission Wallet increases by `₹345` (`15%`); Expert **Available Wallet Balance** & **Total Earned** increase by `₹1,955`; **Earnings → Bookings** displays exact split. | P0 |
| **EXP-EARN-02** | Withdraw Money — Bank Transfer | Expert `walletBalance > ₹0` | 1. On **Earnings** tab, tap **Withdraw Money Now**.<br>2. Tap **50%** quick chip (or enter custom amount).<br>3. Select **Bank Transfer**, verify account details, tap **Withdraw ₹... Now**. | Transfer succeeds with reference `WDR-CHN-...`; wallet balance decreases immediately; withdrawn total increases; payout record appears in **Earnings → Payouts** and **Admin Panel → Provider Payouts**. | P0 |
| **EXP-EARN-03** | Withdraw Money — UPI | Expert `walletBalance > ₹0` | 1. Open **Withdraw Funds** modal.<br>2. Select **UPI**, enter UPI ID (e.g., `ramesh@okhdfcbank`), enter valid amount, tap **Withdraw Now**. | Withdrawal processes immediately via UPI and logs `Processed` payout record. | P0 |
| **EXP-EARN-04** | Withdrawal Validation (Insufficient / Zero) | Expert `walletBalance = ₹500` | 1. Enter `0` → tap Withdraw.<br>2. Enter `1000` (> available) → tap Withdraw. | Both attempts are blocked with clear validation alerts; balance remains unchanged. | P1 |
| **EXP-EARN-05** | Zero Balance State | Expert `walletBalance = ₹0` | Open **Earnings** tab. | Hero button is disabled and reads **No Balance to Withdraw**. | P2 |

---

## 9. Module 8 — Profile, Reviews, Support & Android Back Navigation

| ID | Title | Preconditions | Test Steps | Expected Result | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **EXP-NAV-01** | Android Back Button — Modals | Android device, any modal open (Booking Details, Withdraw, Add Service, Reject, Quote) | Press the Android hardware/gesture Back button. | Closes the open modal cleanly without exiting the app. | P0 |
| **EXP-NAV-02** | Android Back Button — Sub-Screens & Tabs | Android device | 1. Open **Profile → Availability** → press Back.<br>2. On **Profile** tab → press Back.<br>3. On **Home** tab → press Back. | 1. Returns to Profile tab.<br>2. Returns to Home tab.<br>3. Exits/minimizes app normally. | P0 |
| **EXP-NAV-03** | Android Back Button — Registration Screen | Android device on **Register & Verify** tab | Press Android Back button. | Navigates back to **Expert Sign In** tab instead of exiting. | P1 |
| **EXP-PROF-01** | Sync & Notifications | Logged in on any tab | 1. Tap top-right **Sync** icon.<br>2. Tap **Bell** icon (check red dot when unread > 0). | Fetches latest state from `:8080`; Notifications screen lists booking, wallet credit, and withdrawal alerts. | P1 |
| **EXP-PROF-02** | Ratings & Reviews Sync | Customer rated a completed service | Open **Profile → Ratings & Customer Reviews**. | Displays updated average star rating and customer's review comment. | P1 |
| **EXP-PROF-03** | Raise Support Ticket & About RPM | Logged in | 1. Open **Profile → Help & Support**, submit a ticket.<br>2. Open **Profile → About RPM & Contact Us**. | Ticket is created and synced to Admin Panel (**Support Tickets**); About RPM shows live company/contact info with Lucide icons. | P2 |

---

## 10. Sign-Off Summary Template

| Module | Total Cases | Passed | Failed | Blocked | Tester Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| 1. Auth & Session | 4 | | | | |
| 2. Registration, Pricing & KYC | 6 | | | | |
| 3. Home & Editorial UI/UX | 5 | | | | |
| 4. Services Management | 3 | | | | |
| 5. Bookings & Slide-to-Accept | 7 | | | | |
| 6. Availability Management | 6 | | | | |
| 7. Earnings & Withdrawals | 5 | | | | |
| 8. Profile & Android Back Nav | 6 | | | | |
| **Total** | **42** | | | | |
