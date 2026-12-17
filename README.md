# Prescripto

Prescripto is a full-stack doctor appointment booking and clinic management platform with a **Patient Web App**, an **Admin & Doctor Portal**, and an **Express / MongoDB API**.

## Features

### Clinic Day
- **Front Desk** (`/front-desk`): today's patients for every doctor. Book walk-ins and phone calls, check patients in with a token number, call the next one and mark missed visits
- **Doctor's Today page** (`/today`): call the next token, open the patient file, then prescribe and finish
- **Patient file**: allergies, past visits, uploaded reports, home readings and medicines. A doctor can only open it for a patient booked with them, and it warns when the visit was booked from someone else's account
- **Live token** for patients in **My Appointments**: how many people are ahead of them
- **Medical records** (`/records`): patients upload lab reports and scans (PDF or photo, up to 10 MB)
- **Doctor leave**: set by the doctor or the admin. Those days can't be booked, and visits already booked on them are counted so staff can move them
- **Missed visits** have their own status, separate from cancelled
- **Family members** (`/family`): one account books for children or parents, and each person keeps their own details and history
- **Waiting-room screen** (`/waiting-room`): token numbers for a TV, with optional voice. It never shows patient names
- **Follow-up reminders**: patients are told 3 days before the follow-up date on their prescription
- **Clinic Performance** (`/performance`): waiting times, missed visits, busy hours and results by doctor

- **Readings at check-in**: a nurse records blood pressure, temperature, oxygen, weight and more. The doctor sees them, with a warning when they need attention now

### Prescribing & Letters
- **Allergy check**: a warning when a medicine may clash with the patient's allergies, for the doctor and again for the pharmacist. It knows common drug families only, so it supports their judgement and does not replace it
- **Prescription templates**: doctors save the prescriptions they write often
- **Letters**: sick leave, fitness and referral letters that patients can print. Anyone can check one at `/verify`, and the doctor can withdraw it

### Pharmacy
- **Pharmacy** (`/pharmacy`): prescriptions waiting to be given out. What is given joins the patient's bill and leaves the stock in one step, and can be undone until it is paid
- **Medicine Stock** (`/medicine-stock`): batches and expiry dates, with lists of what is running low, expiring or expired. The batch that expires first is used first, and expired stock is never given out

### Lab
- Doctors order tests from **Today**; the lab (`/lab`) records the sample, then enters a result or attaches a report
- The price joins the patient's bill when the sample is taken
- Patients see results under **Medical records**, and the doctor marks each one as reviewed in **Lab Results** (`/lab-results`)

### Security & Privacy
- **Two-step sign-in** for the admin, staff and doctors, using an authenticator app and 8 one-time recovery codes
- **Download my data**: patients can save their profile, family, visits, prescriptions, lab results and payments as one file from **My Profile**

### Payments & Billing
- **Cash Desk** (`/cash-desk`): find a visit, take cash, card-machine, Easypaisa, JazzCash, bank or insurance payments, see the change to give, accept part payments and print a numbered receipt
- **Itemised bills** and a **Price List** (`/price-list`): add services such as a dressing or an injection to a visit
- **Cash drawer shifts**: each person opens a drawer with a float, records cash in/out, and closes it with a count. The difference is saved
- **Pay from home**: patients pay by card (Stripe Checkout) or report an Easypaisa / JazzCash / bank transfer with an optional screenshot, which staff approve or reject
- **Billing page** (`/billing`): what the patient owes, payment history and printable receipts
- **Refunds, discounts and voids**: each needs a reason. Card refunds go back through Stripe, and paid visits that are cancelled appear under **Refunds due**
- **Expenses** (`/expenses`): rent, salaries, supplies and other spending
- **Income Report** (`/income`): collected, refunded, spent and what is left, by day, method and doctor, money still owed, drawer history and CSV export
- **Staff accounts**: *Cashier* (collect and run a drawer), *Receptionist* (also book and check in), *Nurse* (book, check in and record readings, no money), *Pharmacist* (prescriptions and stock), *Lab technician* (lab orders and results) and *Manager* (desk work, plus approve, refund, discount, expenses and reports). Each sees only what their work needs; no staff account can open a patient's full file
- **Activity Log**: who took, refunded, voided or changed what
- **Doctor earnings** (`/doctor-earnings`) by month

How it stays correct: every movement of money is a row in an append-only ledger; balances and drawers change with single atomic updates; repeated clicks and repeated Stripe webhooks are recorded once.

### Patient Web App (`frontend/`)
- **Aurora glass interface**: slowly drifting gradient backdrop, translucent cards with a light that follows the pointer, frosted navbar and dialogs, an animated heartbeat hero, scroll reveals and count-up statistics. All motion stops for people who prefer reduced motion
- **Live slot-hold countdown**: a ring timer shows how long your chosen time is reserved; switching time or leaving the page frees it for others immediately
- **Self-refreshing alerts**: the notification bell checks for news in the background, so a waitlist opening shows up without reloading
- **Forgot / Reset Password by Email**: secure single-use reset links (30-minute expiry, only a hash stored, token scrubbed from the address bar) that sign you straight back in
- **Live Password Strength Meter & Shared Rules**: same checks on sign-up, password change and reset (8+ chars, a letter and a number, not your name/email, not a common password)
- **Session Security**: changing or resetting your password signs out every other device; **Sign out of all other devices** button in My Profile; expired sessions sign out gracefully with a clear message, and sign-in state stays in sync across browser tabs
- **Automatic 24-Hour Appointment Reminders**: in-app notification + email the day before each visit, with no staff action needed
- **Smart Waitlist**: when a doctor's day is fully booked, join a waitlist (Any time / Morning / Afternoon). The moment any patient, doctor, or admin cancels or reschedules a matching slot, everyone waiting gets an instant in-app alert with a one-click **Book now** link. Manage waitlists from **My Appointments**
- **Tamper-Proof Document Verification (`/verify`)**: every receipt, PNG receipt export, and Digital Rx carries an 8-character verification code. Pharmacists, employers, and insurers can confirm a document is genuine without seeing any medical details (patient initials only)
- **Verified-Visit Reviews**: only patients with a completed visit can rate a doctor, and each review shows a ✓ Verified visit badge
- **Official White-Paper Appointment Confirmation Receipt & Digital Rx Letterhead**: Crisp printable white stationery receipts (stays crisp white paper even in Dark Mode) with Prescripto Healthcare letterhead crest, tilted green rubber-stamp seal, watermark, verification barcode, **one-click PNG Receipt Image Download**, **Print / Save PDF**, and structured 3-section **WhatsApp Confirmation Letter**
- **Midnight Aurora Dark Theme**: deep navy with indigo, violet and teal light, faint stars, glass surfaces and readable status colours across the Patient and Admin/Doctor portals. Follows your device setting on first visit, never flashes white on load, and spreads out from the switch when you change it. Receipts and prescriptions stay crisp white paper
- **Live Clinic Statistics Strip & Countdown Banner**: Homepage real-time clinic metrics (`GET /api/doctor/clinic-stats`) and live countdown timer in the Next Visit Banner
- **Karvonen Target Heart Rate Zone Calculator**: Added alongside BMI, Daily Hydration, BP Reference Guide, and persisted MongoDB Vitals Log with SVG Trend Chart
- **Accessibility & Offline Resilience**: Keyboard-accessible Skip-to-Content link, floating Scroll-to-Top button, Web Share API Doctor Profile sharing, instant Booking Ref search, and automatic Offline Network Status banner
- **Live Schedule Syncing & Temporary Slot Locks**: Real-time 15-second availability sync + 3-minute soft slot holds during checkout so patients never face double bookings or stale slots
- **Smart Triage Urgency Scoring & Priority Routing (`/symptom-checker`)**: Calculates a 0–100 urgency score (`routine`, `priority`, `urgent`), highlights earliest priority/same-day slots, and lets clinics sort queues by **Urgent / Priority First**
- **Dual-Phase Visit Timing**: Splits every appointment into Pre-Visit Intake/Prep time and Doctor Consultation time so clinics stay on schedule
- **Flexible Provider Coverage**: Admin **Coverage / Call-Out** workflow automatically reassigns each upcoming visit to a same-speciality colleague who is working and free at that exact time, or flags it when a doctor covers hospital rounds
- **Seamless Care Handoffs**: Patients can switch upcoming visits between **Video Call** and **In-Clinic** in 1 click without losing their slot, plus exchange **Follow-Up Chat** messages directly with their doctor
- **Pre-Visit Intake & Express Check-In**: Captures current medications, allergies, and payment/insurance preference before the visit. Choosing express is a preference only: a visit shows as paid once the clinic records the payment
- **Quick Command Palette (`Ctrl + K` / `⌘ + K`)**: Keyboard-first search across all live doctors, specialities, and pages
- **Visual SVG Vitals Trend Chart** inside **Health Tools (`/health-tools`)**: interactive multi-line Blood Pressure (Systolic/Diastolic) and Heart Rate chart over your logged readings
- **Personal Health Hub (`/dashboard`)**: Health Profile Readiness score, KPI summary cards, printable & WhatsApp-shareable **Emergency Medical ID Card** (blood group, allergies, chronic conditions, ICE contact), **Daily Medication Adherence Tracker** (with one-click import from prescriptions), and a **Unified Medical Timeline**
- **Side-by-Side Doctor Comparison**: Compare up to 3 specialists simultaneously on fees (highlighting lowest), experience, ratings (highlighting top rated), and availability
- **Live Clinic Announcement Banner**: Dismissible top notice bar powered by Admin broadcasts
- Patient registration, sign-in, password change, and editable profile with photo upload + **Medical Information** (blood group, allergies, chronic conditions, emergency contact)
- Hero quick search bar + Doctor directory with **real-time search**, **speciality filter**, **availability filter**, **saved-only filter**, and **sorting** (rating, fee, experience)
- **Saved / Favorite Doctors** bookmarking with a dedicated `/saved-doctors` page
- Appointment booking with **In-Clinic vs Video Teleconsultation** mode (auto-generated Jitsi video room link), live 7-day dynamic slot availability based on each doctor's custom schedule, optional **reason / symptoms** note, and **one-click WhatsApp booking confirmation**
- **Persisted Health & Vitals Log** (`/health-tools`): log Blood Pressure, Heart Rate, Blood Sugar, and Weight in MongoDB alongside BMI & Daily Hydration calculators and a BP reference guide
- **Sun / Moon Theme Switch** (accessible `role="switch"`, keyboard focus ring) with the choice remembered in `localStorage`; responsive navbar switches to the slide-out menu below 1280 px so links never wrap
- **In-App Notifications Center** (bell dropdown in navbar with unread badge and mark-all-read for bookings, reschedules, cancellations, reminders, and issued prescriptions)
- Full **Appointment History** with status & **Prescriptions** tabs (`Upcoming`, `Completed`, `Prescriptions`, `Cancelled`, `All`)
- **One-click Rescheduling** with live slot availability and cancellation
- **Digital Prescription & Visit Summary** viewer with print and **WhatsApp share** support
- **WhatsApp Messaging & Calendar Sync**: non-intrusive floating WhatsApp Support widget (with Escape/outside-click close & copy-number fallback), smart phone normalization, one-click appointment & prescription sharing via WhatsApp or clipboard copy, plus **Add to Google Calendar** and **`.ics` calendar file download**
- **Smart Next-Visit Banner** on Home (for signed-in patients with upcoming bookings), **Booking Summary** confirmation bar, **Symptom-to-Specialist Helper**, **Health Tools** (`/health-tools` BMI & Daily Hydration calculators), **How It Works** guide, interactive **FAQ accordion**, skeleton loaders, and calm non-intrusive notifications
- **Doctor Reviews & Star Ratings** on doctor profiles and completed visits
- **Contact & Support Inquiry Form** with direct WhatsApp chat, connected to the Admin Messages inbox

### Admin & Doctor Portal (`admin/`)
- Role-based login switching between **Admin Portal** and **Doctor Portal** with sticky frosted-glass navbar and **Midnight Indigo Dark Mode** switch
- **Admin Analytics Dashboard** with live **System Health & Channel Status Bar** (DB state, uptime, memory, Email SMTP, WhatsApp mode), clinic revenue, speciality demand breakdown, top doctors leaderboard, and recent bookings
- **Admin Appointment Management** with Booking Ref / phone search, **Consultation Mode filter** (`In-Clinic` / `Video`), status filters, **Front-Desk White-Paper Receipt Slip Modal**, Mark Completed, inline Cancel confirmation, Take Payment / Refund shortcuts to the Cash Desk, **WhatsApp & Email Patient Reminders**, and **CSV Export**
- **Clinic Broadcast Announcements** (`/announcements`) to publish, pause, or delete live notices, health camps, and alerts to the patient website banner
- **Email & WhatsApp Communications Panel** (`/communications`) to verify live SMTP status, send a **Test Email**, and test WhatsApp phone normalization & links
- **Patients Directory** with search, blood group / allergy badges, emergency contacts, and visit counts
- **Support Inquiries Inbox** to view and resolve messages submitted from the patient Contact Us page
- **Doctor Management** (add, edit, search, delete, toggle availability, set a new password for a doctor who forgot theirs)
- **Doctor Portal**: personal dashboard (earnings, visits, unique patients, average rating), appointment list with **patient blood-group & allergy alerts**, **Join Video** teleconsultation links, **WhatsApp & Email Patient Reminders**, **Complete & Issue Digital Prescription** workflow, **Weekly Schedule & Slot Duration Editor** (working days, start/end hours, 15/20/30/60 min slots), editable doctor profile, and password change

### Backend API (`backend/`)
- Express + MongoDB (Mongoose) REST API with **role-scoped JWT authentication** (`authUser`, `authAdmin`, `authDoctor`): each token carries its portal role and HS256 is pinned, so a doctor or admin token can never be used on patient routes (and vice versa)
- **Hardened by default**: constant-time admin credential checks, rate-limited patient/doctor/admin logins, configurable CORS allowlist (`CORS_ORIGINS`), 1 MB body limit, random server-side upload filenames with a strict image MIME allowlist, and generic 500 responses that never leak internals
- **Smart Waitlist API** (`GET/POST /api/user/waitlist`, `DELETE /api/user/waitlist/:id`, `GET /api/doctor/:id/waitlist-count`) wired into every cancellation and reschedule path
- **Account security API**: `POST /api/user/forgot-password`, `POST /api/user/reset-password` (rate-limited, no account enumeration), `POST /api/user/logout-all`; per-account `tokenVersion` revokes old sessions on password change/reset
- **Automatic reminder scheduler**: runs every 15 minutes, claims each reminder atomically (no duplicates across restarts or multiple instances), skips just-booked visits, and re-arms on reschedule (`REMINDERS_ENABLED`, `TZ`)
- **Safe doctor removal**: deleting a doctor cancels their upcoming visits, notifies each patient (in-app + email) and closes their waitlists
- **Slot-hold privacy**: the public availability endpoint never exposes other patients' account IDs
- **Public Document Verification** (`GET /api/verify/:bookingRef?code=…`): HMAC-derived codes that can't be forged without the server secret, rate-limited and privacy-preserving
- Recursive **NoSQL-injection & prototype-pollution request sanitizer**, security headers (`Permissions-Policy`, `X-Response-Time`), sliding-window rate limiting on auth/contact routes, and graceful MongoDB shutdown (`SIGINT`/`SIGTERM`)
- Atomic slot booking, cancellation, and rescheduling to prevent double-booking, plus **Booking Reference Receipt Lookup (`GET /api/user/appointment-receipt/:bookingRef`)** and **Live Clinic Stats (`GET /api/doctor/clinic-stats`)**
- Structured health & channel telemetry endpoints (`GET /health` and `GET /api/health`)
- Environment templates (`.env.example`) for `backend/`, `frontend/`, and `admin/`

## Automated Tests

Run the built-in Node test suites in each package:

```powershell
cd backend && npm test
cd frontend && npm test
cd admin && npm test
```

## Requirements

- Node.js 20 or newer
- MongoDB connection string
- Optional: SMTP credentials (`EMAIL_USER`, `EMAIL_PASS`) for doctor welcome emails

### End-to-end tests (payments and front desk)

These start the real API against a throwaway database and a local stand-in for Stripe. They need a MongoDB server you can create test databases on:

```powershell
cd backend
$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"
npm run test:integration
```

GitHub Actions (`.github/workflows/ci.yml`) runs every test, lint and build on each push and pull request.

## Set Up Payments

1. Sign in as admin, open **Payment Methods**, and enter the clinic's Easypaisa, JazzCash or bank details.
2. Open **Staff Accounts** and create a sign-in for each cashier, receptionist or manager. They use the **Admin** tab of the login page.
3. Optional, for online cards: set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `backend/.env`. Register `https://<your-api>/api/payments/webhook` in Stripe for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`. For local testing run `stripe listen --forward-to localhost:4000/api/payments/webhook`.

Stripe accounts are not available to businesses in every country (Pakistan is not on its list), so check this before relying on online cards. Everything else works without Stripe.

Payment screenshots and patients' medical records are stored in `backend/private/`, which is never served publicly. Include it in your backups, and use a host with a permanent disk: on a host that wipes its disk on each deploy these files are lost.

## Set Up the Lab, Pharmacy and Two-Step Sign-In

1. Open **Price List** and add your lab tests and services. Doctors can only order tests that are on the list.
2. Open **Medicine Stock**, add your medicines and receive their first batches.
3. Create **Lab technician**, **Pharmacist** and **Nurse** sign-ins under **Staff Accounts**. The admin can do all three jobs too.
4. Set `PATIENT_APP_URL` in `backend/.env` to your real website address. It is printed on letters so others can check them.
5. Turn on two-step sign-in under **Sign-in Security** (doctors: **My Profile**), and keep the recovery codes somewhere safe.

If staff or a doctor lose their phone and codes, the admin can reset them in **Staff Accounts** or **Doctors List**. If the admin is locked out, run this on the server:

```powershell
cd backend
npm run reset-two-factor
```

Changing `JWT_SECRET` makes saved authenticator setups unreadable, so everyone who uses two-step sign-in must be reset and set it up again.

## Configure & Run the API

Create `backend/.env`:

```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/prescripto
JWT_SECRET=replace-with-a-long-random-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-password
# Browser origins allowed to call the API (blank = allow all, for local dev only)
CORS_ORIGINS=http://localhost:5173,http://localhost:5174
# Reverse proxies in front of the API (e.g. 1 on Render/Nginx) so rate limits see real client IPs
TRUST_PROXY_HOPS=0
# Patient app URL used in emailed links, automatic reminders, and clinic timezone
PATIENT_APP_URL=http://localhost:5173
REMINDERS_ENABLED=true
TZ=Asia/Karachi
# Optional: separate secret for document verification codes (defaults to one derived from JWT_SECRET)
# VERIFICATION_SECRET=
# Optional SMTP credentials (supports Gmail or custom SMTP_HOST / SMTP_PORT / SMTP_SECURE)
EMAIL_USER=
EMAIL_PASS=
# Optional online card payments (see Set Up Payments)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CURRENCY=pkr
# SMTP_HOST=smtp.example.com
# SMTP_PORT=587
# SMTP_SECURE=false

# Optional Meta WhatsApp Cloud API (if omitted, verified wa.me deep links are used automatically)
# WHATSAPP_PHONE_NUMBER_ID=
# WHATSAPP_ACCESS_TOKEN=
# DEFAULT_COUNTRY_CODE=92
```

Install dependencies and start the API:

```powershell
cd backend
npm install
npm run server
```

`npm run server` restarts on every code change. In production use `npm start`.

Changing `ADMIN_PASSWORD` signs out every admin session.

## Run the Web Apps

Create `frontend/.env` and `admin/.env` with:

```env
VITE_BACKEND_URL=http://localhost:4000
# Optional (frontend/.env): Clinic WhatsApp number in international format (digits only)
VITE_CLINIC_WHATSAPP=923456745678
```

In separate terminals:

```powershell
cd frontend
npm install
npm run dev
```

```powershell
cd admin
npm install
npm run dev
```

## Production Build Checks

```powershell
cd frontend && npm run build
cd admin && npm run build
```
