# Prescripto

Prescripto is a full-stack doctor appointment booking and clinic management platform with a **Patient Web App**, an **Admin & Doctor Portal**, and an **Express / MongoDB API**.

## Features

### Patient Web App (`frontend/`)
- Patient registration, sign-in, password change, and editable profile with photo upload + **Medical Information** (blood group, allergies, chronic conditions, emergency contact)
- Hero quick search bar + Doctor directory with **real-time search**, **speciality filter**, **availability filter**, **saved-only filter**, and **sorting** (rating, fee, experience)
- **Saved / Favorite Doctors** bookmarking with a dedicated `/saved-doctors` page
- Appointment booking with live 7-day slot availability and optional **reason / symptoms** note
- Full **Appointment History** with status tabs (`Upcoming`, `Completed`, `Cancelled`, `All`)
- **One-click Rescheduling** with live slot availability and cancellation
- **Digital Prescription & Visit Summary** viewer with print support
- **Doctor Reviews & Star Ratings** on doctor profiles and completed visits
- **Contact & Support Inquiry Form** connected to the Admin Messages inbox

### Admin & Doctor Portal (`admin/`)
- Role-based login switching between **Admin Portal** and **Doctor Portal**
- **Admin Analytics Dashboard** with clinic revenue, speciality demand breakdown, top doctors leaderboard, and recent bookings
- **Admin Appointment Management** with search, status filters, Mark Completed, Cancel, Mark Paid (clinic payments), and **CSV Export**
- **Patients Directory** with search, blood group / allergy badges, emergency contacts, and visit counts
- **Support Inquiries Inbox** to view and resolve messages submitted from the patient Contact Us page
- **Doctor Management** (add, edit, search, delete, toggle availability)
- **Doctor Portal**: personal dashboard (earnings, visits, unique patients, average rating), appointment list with **patient blood-group & allergy alerts**, **Complete & Issue Digital Prescription** workflow, editable doctor profile, and password change

### Backend API (`backend/`)
- Express + MongoDB (Mongoose) REST API with JWT authentication (`authUser`, `authAdmin`, `authDoctor`)
- Atomic slot booking, cancellation, and rescheduling to prevent double-booking
- Health check endpoint (`GET /health`)
- Optional SMTP welcome emails for newly created doctor accounts

## Requirements

- Node.js 18 or newer
- MongoDB connection string
- Optional: SMTP credentials (`EMAIL_USER`, `EMAIL_PASS`) for doctor welcome emails

## Configure & Run the API

Create `backend/.env`:

```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/prescripto
JWT_SECRET=replace-with-a-long-random-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-password
# Optional SMTP credentials for welcome emails
EMAIL_USER=
EMAIL_PASS=
```

Install dependencies and start the API:

```powershell
cd backend
npm install
npm run server
```

## Run the Web Apps

Create `frontend/.env` and `admin/.env` with:

```env
VITE_BACKEND_URL=http://localhost:4000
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
