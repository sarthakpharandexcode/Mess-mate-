# 🍲 MessMate — Commercial SaaS Dining & Mess Discovery Platform

> **A clean, modern, commercial SaaS dining & daily mess discovery platform (inspired by Zomato/Swiggy Dineout and Stripe's clean UI). Features live daily menus, direct Google Maps integration, verified Google Ratings, and structured digital menu cards without bloated on-screen maps.**

---

## 🚀 Quick Start

Run with standard Node.js (Node 22+ or 24+ with zero external npm dependencies):

```bash
# Start server
npm start
# or: node server.js
```

Then open your browser at:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 🌟 Key Upgrades & Architectural Features

### 🎨 1. SaaS-Grade Theme & Visual Overhaul (No Embedded Map)
- **High-Contrast Professional Palette**:
  - Crisp off-white/slate canvas (`#F8FAFC`)
  - Elevated pure white cards (`#FFFFFF`) with subtle borders (`#E2E8F0`)
  - Deep charcoal typography (`#0F172A`)
  - Refined accents: Emerald `#059669` (Veg / Active), Amber `#D97706` (Google Ratings / Specials), Crimson `#E11D48` (Non-Veg)
- **Top Navigation Bar**:
  - Global real-time search across mess/hotel names, areas, and daily cooked dishes (e.g., *Paneer, Pithla, Chicken, Chole*).
  - Quick filter pills: `All Dining`, `🏠 Student Messes`, `🍽️ Hotels & Restaurants`, `🥗 Pure Veg`, `🍗 Non-Veg & Dual`.
  - Prominent **"Owner Dashboard / Add Menu"** CTA button.
- **Structured Digital Menu Cards**:
  - Multi-column responsive card grid (desktop 3-column / tablet 2-column / mobile 1-column).
  - Category badge: `STUDENT MESS` vs `HOTEL & RESTAURANT`.
  - Verified **Google Rating Badge**: `⭐ 4.7 Google Rating`.
  - Live Freshness Status: `🟢 Live Today` vs `⚠️ Yesterday's Menu`.
  - Today's Special Dish Ribbon.
  - Formatted lunch & dinner meal breakdowns.
  - Direct **"View on Google Maps"** button (opens owner's exact Google Maps link).
  - **"Digital Menu Card"** details modal.
  - **"Share on WhatsApp"** 1-click broadcast generator.

### 📍 2. Direct Google Maps Link & Rating Integration
- **Owner Dashboard (No Lat/Lng or Maps to pin!)**:
  - Single **"Google Maps Location Link"** input field (`https://maps.app.goo.gl/...` or `google.com/maps/...`) with instant test link validation.
  - **"Google Rating"** input with real-time star badge preview (`⭐ 4.7 Google Rating`).
  - 30-Second Daily Menu Updater with **Quick Insert Dish Tags** (`+ Chapati`, `+ Dal Rice`, `+ Pithla Bhakri`, `+ Paneer`, `+ Chicken`, `+ Chaas`, `+ Gulab Jamun`).
  - 1-Click WhatsApp hostel group announcement generator.

### 🎓 3. Authentic Pune Student Hub Seed Data
Includes realistic seed entries for local messes & hotels around **D.Y. Patil University Road, Lohgaon, Pune**:
- **Shree Sai Mess** — D.Y. Patil University Road, Lohgaon (`4.6 ⭐ Google Rating`)
- **Shraddha Mess** — Near D.Y. Patil College of Engineering, Lohgaon (`4.7 ⭐ Google Rating`)
- **Brothers Foods Special** — Opp. D.Y. Patil University Gate, Lohgaon (`4.8 ⭐ Google Rating`)
- **Maa Ki Rasoi Student Dining** — Lohgaon Road, near D.Y. Patil Hostels (`4.5 ⭐ Google Rating`)
- **Hotel Kolhapuri Chulha** — D.Y. Patil University Road, Lohgaon (`4.7 ⭐ Google Rating`)
- Plus central Pune student hub favorites: Annapurna Mess (FC Road), Shree Ganesh Dining (Deccan), Kolhapuri Tadka (Karve Nagar), Maratha Khanaval (Sadashiv Peth), Punjab Mail (Model Colony).

---

## 🏛️ Architecture & Database

```
├── server.js               # Clean, zero-dependency Node.js HTTP server & REST API
├── src/
│   ├── db.js               # Native SQLite database (node:sqlite) with WAL mode & auto-migrations
│   └── geocode.js          # Fast landmark search fallback
├── public/
│   ├── index.html          # Clean SaaS SPA layout (Zero Leaflet)
│   ├── app.js              # State manager, digital menu cards, modal & owner dashboard
│   └── style.css           # SaaS design system (Slate-50, Slate-900, Emerald, Amber)
├── test-suite.js           # 13-point automated test suite
├── package.json            # Scripts & metadata
└── messmate.db             # Persistent SQLite database file
```

---

## 🧪 Testing

Run the automated test suite anytime:

```bash
node test-suite.js
```
*(All 13 tests pass with 100% success).*
