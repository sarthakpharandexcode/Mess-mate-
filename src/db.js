// src/db.js - Persistent SQLite Database using Node 22/24 native node:sqlite
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'messmate.db');
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode for high concurrency & performance, and enable foreign keys
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

// Curated High-Resolution Food Photography for Authentic Indian Messes & Dining
const DEFAULT_IMAGES = {
  thali: "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80",
  veg_pure: "https://images.unsplash.com/photo-1613292443284-c77ff53fa8fd?auto=format&fit=crop&w=800&q=80",
  chicken_kolhapuri: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=800&q=80",
  homely: "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80",
  chulha: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=800&q=80",
  punjabi: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=800&q=80",
  south_indian: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80",
  egg_bhurji: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=80",
  maratha: "https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=800&q=80",
  thecha_pithla: "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=800&q=80"
};

function getDefaultImageForMess(m) {
  const hay = `${m.name || ''} ${m.description || ''} ${m.area || ''}`.toLowerCase();
  if (hay.includes('chulha') || hay.includes('wood-fired')) return DEFAULT_IMAGES.chulha;
  if (hay.includes('brother') || hay.includes('chicken') || hay.includes('mutton') || hay.includes('tadka')) return DEFAULT_IMAGES.chicken_kolhapuri;
  if (hay.includes('udupi') || hay.includes('south indian') || hay.includes('dosa') || hay.includes('sambar')) return DEFAULT_IMAGES.south_indian;
  if (hay.includes('punjab') || hay.includes('makhani') || hay.includes('naan')) return DEFAULT_IMAGES.punjabi;
  if (hay.includes('maratha') || hay.includes('indrayani')) return DEFAULT_IMAGES.maratha;
  if (hay.includes('pithla') || hay.includes('thecha') || hay.includes('annapurna')) return DEFAULT_IMAGES.thecha_pithla;
  if (hay.includes('egg') || hay.includes('bhurji')) return DEFAULT_IMAGES.egg_bhurji;
  if (m.type === 'veg') return DEFAULT_IMAGES.veg_pure;
  return DEFAULT_IMAGES.thali;
}

// Initialize Database Schema
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS messes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE,
      category TEXT NOT NULL DEFAULT 'mess',
      phone TEXT,
      area TEXT NOT NULL,
      address TEXT,
      maps_url TEXT,
      google_rating REAL DEFAULT 4.6,
      google_reviews_count INTEGER DEFAULT 120,
      image_url TEXT,
      cuisine TEXT DEFAULT 'Maharashtrian • Homely Thali',
      discount_tag TEXT DEFAULT 'UNLIMITED HOT ROTIS',
      distance_text TEXT DEFAULT '350m • 4 mins walk',
      featured INTEGER DEFAULT 0,
      lat REAL DEFAULT 18.5204,
      lng REAL DEFAULT 73.8415,
      type TEXT NOT NULL CHECK(type IN ('veg', 'nonveg', 'both')),
      price INTEGER NOT NULL DEFAULT 70,
      monthly_price INTEGER DEFAULT 2500,
      description TEXT,
      opening_time TEXT DEFAULT '11:30 AM',
      closing_time TEXT DEFAULT '10:30 PM',
      rating REAL DEFAULT 4.6,
      reviews_count INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  // Auto-migrate schema columns if missing
  try {
    const tableInfo = db.prepare(`PRAGMA table_info(messes)`).all();
    const cols = tableInfo.map(c => c.name);
    if (!cols.includes('category')) db.exec(`ALTER TABLE messes ADD COLUMN category TEXT DEFAULT 'mess';`);
    if (!cols.includes('maps_url')) db.exec(`ALTER TABLE messes ADD COLUMN maps_url TEXT;`);
    if (!cols.includes('google_rating')) db.exec(`ALTER TABLE messes ADD COLUMN google_rating REAL DEFAULT 4.6;`);
    if (!cols.includes('google_reviews_count')) db.exec(`ALTER TABLE messes ADD COLUMN google_reviews_count INTEGER DEFAULT 120;`);
    if (!cols.includes('image_url')) db.exec(`ALTER TABLE messes ADD COLUMN image_url TEXT;`);
    if (!cols.includes('cuisine')) db.exec(`ALTER TABLE messes ADD COLUMN cuisine TEXT DEFAULT 'Maharashtrian • Homely Thali';`);
    if (!cols.includes('discount_tag')) db.exec(`ALTER TABLE messes ADD COLUMN discount_tag TEXT DEFAULT 'UNLIMITED HOT ROTIS';`);
    if (!cols.includes('distance_text')) db.exec(`ALTER TABLE messes ADD COLUMN distance_text TEXT DEFAULT '350m • 4 mins walk';`);
    if (!cols.includes('featured')) db.exec(`ALTER TABLE messes ADD COLUMN featured INTEGER DEFAULT 0;`);
  } catch (e) {
    console.warn('[DB Migration Warning]', e.message);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mess_id INTEGER NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      lunch TEXT,
      dinner TEXT,
      special_item TEXT,
      price_override INTEGER,
      is_open INTEGER DEFAULT 1,
      updated_at INTEGER NOT NULL,
      UNIQUE(mess_id, date)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mess_id INTEGER NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT,
      tag TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messes_type ON messes(type);
    CREATE INDEX IF NOT EXISTS idx_messes_category ON messes(category);
    CREATE INDEX IF NOT EXISTS idx_menus_mess_date ON menus(mess_id, date);
    CREATE INDEX IF NOT EXISTS idx_reviews_mess ON reviews(mess_id);
  `);
}

// Distance helper (Haversine formula)
function calculateDistance(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const km = R * c;
  return Math.round(km * 100) / 100;
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Seed authentic student mess & dining data including D.Y. Patil University Road, Lohgaon
function seedIfEmpty(force = false) {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM messes').get();
  
  // Check if D.Y. Patil messes are already present
  const dyPatilCheck = db.prepare("SELECT COUNT(*) as count FROM messes WHERE name LIKE '%Sai%' AND area LIKE '%Lohgaon%'").get();
  if (countRow.count > 0 && dyPatilCheck.count > 0 && !force) {
    // If today is a new calendar day, advance active menus to today so live data is fresh
    const today = getTodayDateStr();
    const hasTodayMenu = db.prepare('SELECT COUNT(*) as count FROM menus WHERE date = ?').get(today);
    if (hasTodayMenu.count === 0) {
      try {
        const latestMenus = db.prepare(`
          SELECT m1.id FROM menus m1
          JOIN (SELECT mess_id, MAX(date) as max_date FROM menus GROUP BY mess_id) m2
          ON m1.mess_id = m2.mess_id AND m1.date = m2.max_date
          WHERE m1.mess_id NOT IN (SELECT id FROM messes WHERE slug = 'apna-adda-mess')
        `).all();

        for (const row of latestMenus) {
          db.prepare('UPDATE OR IGNORE menus SET date = ? WHERE id = ?').run(today, row.id);
        }
      } catch (err) {
        console.warn('[DB Date Refresh]', err.message);
      }
    }
    return;
  }

  const now = Date.now();
  const today = getTodayDateStr();

  // Create date string for yesterday for some stale samples
  const yesterdayObj = new Date(Date.now() - 24 * 3600 * 1000);
  const yesterday = `${yesterdayObj.getFullYear()}-${String(yesterdayObj.getMonth() + 1).padStart(2, '0')}-${String(yesterdayObj.getDate()).padStart(2, '0')}`;

  const sampleMesses = [
    // --- 1. D.Y. Patil University Road, Lohgaon entries ---
    {
      name: "Shree Sai Mess",
      slug: "shree-sai-mess-lohgaon",
      category: "mess",
      phone: "+91 98224 55120",
      area: "D.Y. Patil University Road, Lohgaon, Pune",
      address: "Shop 2, Near D.Y. Patil College Main Gate, Lohgaon, Pune, Maharashtra 411047",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Shree+Sai+Mess+DY+Patil+University+Road+Lohgaon+Pune",
      google_rating: 4.6,
      google_reviews_count: 154,
      image_url: DEFAULT_IMAGES.thali,
      cuisine: "Maharashtrian • Authentic Thali • Pure Veg",
      discount_tag: "UNLIMITED HOT ROTIS & THECHA",
      distance_text: "250m • 3 mins from DY Patil Gate",
      featured: 1,
      lat: 18.6015,
      lng: 73.9038,
      type: "veg",
      price: 70,
      monthly_price: 2600,
      description: "Top-rated student mess right on D.Y. Patil University Road. Piping hot unlimited chapatis served directly from the tawa, daily fresh dal fry, jeera rice, and homemade Maharashtrian usal.",
      opening_time: "11:30 AM",
      closing_time: "10:30 PM",
      rating: 4.7,
      reviews_count: 86,
      menu: {
        date: today,
        lunch: "Unlimited Garam Chapati, Shev Bhaji, Matar Usal, Varan Bhat with Desi Ghee, Homemade Thecha, Lemon & Fresh Koshimbir",
        dinner: "Dal Fry, Jeera Rice, 4 Soft Phulka, Paneer Bhurji Sabzi, Gulab Jamun, Roasted Papad",
        special_item: "Garam Gulab Jamun & Spicy Peanut Thecha",
        price_override: null,
        is_open: 1,
        updated_at: now - 1 * 3600 * 1000
      },
      reviews: [
        { author_name: "Karan Shedge (DY Patil)", rating: 5, comment: "Best mess on DY Patil road! Unlimited hot rotis come super fast. Homely taste and very clean.", tag: "Hot Rotis" },
        { author_name: "Vaibhav More", rating: 5, comment: "Zero soda, zero bloating. Monthly pass is very affordable for college students.", tag: "Homely Taste" }
      ]
    },
    {
      name: "Shraddha Mess",
      slug: "shraddha-mess-lohgaon",
      category: "mess",
      phone: "+91 97632 88410",
      area: "Near D.Y. Patil College of Engineering, Lohgaon, Pune",
      address: "Lane 3, Opposite D.Y. Patil Engineering Hostel, Lohgaon, Pune, Maharashtra 411047",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Shraddha+Mess+DY+Patil+College+Lohgaon+Pune",
      google_rating: 4.7,
      google_reviews_count: 198,
      image_url: DEFAULT_IMAGES.veg_pure,
      cuisine: "North Indian • Gujarati Dal • Pure Veg",
      discount_tag: "FREE CHILLED CHAAS INCLUDED",
      distance_text: "350m • 4 mins walk from Hostel",
      featured: 1,
      lat: 18.6022,
      lng: 73.9045,
      type: "veg",
      price: 75,
      monthly_price: 2700,
      description: "Hygienic vegetarian dining hall adjacent to D.Y. Patil engineering hostels. Low oil cooking, unlimited fresh buttermilk (chaas), and fresh wheat rotis every afternoon and night.",
      opening_time: "11:00 AM",
      closing_time: "10:30 PM",
      rating: 4.8,
      reviews_count: 112,
      menu: {
        date: today,
        lunch: "Garam Phulka (unlimited), Chole Masala, Aloo Jeera, Gujarati Dal, Steamed Rice, Chilled Masala Buttermilk (Chaas), Pickle",
        dinner: "Paneer Butter Masala, Dal Makhani, 4 Butter Chapati, Jeera Rice, Roasted Papad",
        special_item: "Chilled Masala Chaas & Amritsari Chole",
        price_override: null,
        is_open: 1,
        updated_at: now - 2 * 3600 * 1000
      },
      reviews: [
        { author_name: "Aditya Patil", rating: 5, comment: "The Chole and unlimited Chaas are incredible. Highly hygienic kitchen.", tag: "Clean & Hygienic" }
      ]
    },
    {
      name: "Brothers Foods Special",
      slug: "brothers-foods-special-lohgaon",
      category: "restaurant",
      phone: "+91 99220 77331",
      area: "Opp. D.Y. Patil University Main Gate, Lohgaon, Pune",
      address: "Shop 4-5, D.Y. Patil Campus Road, Lohgaon, Pune, Maharashtra 411047",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Brothers+Foods+Special+DY+Patil+Lohgaon+Pune",
      google_rating: 4.8,
      google_reviews_count: 285,
      image_url: DEFAULT_IMAGES.chicken_kolhapuri,
      cuisine: "Kolhapuri • Chicken Thali • Late Night",
      discount_tag: "UNLIMITED TAMBDA-PANDHRA RASSA",
      distance_text: "100m • 1 min walk from Main Gate",
      featured: 1,
      lat: 18.6010,
      lng: 73.9032,
      type: "both",
      price: 110,
      monthly_price: 3500,
      description: "Iconic student food joint & hotel right across the DY Patil gate. Famous for generous Kolhapuri Chicken Thali, Double Egg Bhurji, Paneer Kadhai, and late-night study meals.",
      opening_time: "11:30 AM",
      closing_time: "11:30 PM",
      rating: 4.9,
      reviews_count: 145,
      menu: {
        date: today,
        lunch: "Special Kolhapuri Chicken Thali: Chicken Sukka (3 pcs), Unlimited Tambda Rassa, 2 Jowar Bhakri, Fragrant Indrayani Rice, Solkadhi (Veg option: Kadhai Paneer Thali)",
        dinner: "Egg Curry Thali (2 eggs) / Kadhai Paneer, Dal Tadka, 3 Butter Paratha, Biryani Rice, Raita",
        special_item: "Brothers Signature Chicken Sukka & Tambda Rassa",
        price_override: null,
        is_open: 1,
        updated_at: now - 40 * 60 * 1000
      },
      reviews: [
        { author_name: "Pranav Jagtap (DY Patil CS)", rating: 5, comment: "Chicken sukka with jowar bhakri is out of this world! Massive quantity for students.", tag: "Spicy & Authentic" },
        { author_name: "Saurabh Nair", rating: 5, comment: "Best dining spot near campus. Service is rapid and staff is very polite.", tag: "Value for Money" }
      ]
    },
    {
      name: "Maa Ki Rasoi Student Dining",
      slug: "maa-ki-rasoi-lohgaon",
      category: "mess",
      phone: "+91 94230 11984",
      area: "Lohgaon Road, near D.Y. Patil Hostels, Pune",
      address: "Lane 2, Near D.Y. Patil International School, Lohgaon, Pune, Maharashtra 411047",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Maa+Ki+Rasoi+Lohgaon+DY+Patil+Pune",
      google_rating: 4.5,
      google_reviews_count: 118,
      image_url: DEFAULT_IMAGES.homely,
      cuisine: "Homely • Zero Soda • Light Meals",
      discount_tag: "DESI GHEE ROTIS • ZERO SODA",
      distance_text: "500m • 6 mins walk",
      featured: 0,
      lat: 18.6030,
      lng: 73.9060,
      type: "veg",
      price: 65,
      monthly_price: 2400,
      description: "Authentic homely food with zero soda and minimal oil. Feels just like home-cooked food by mom. Extremely light on student health for continuous 365-day dining.",
      opening_time: "11:30 AM",
      closing_time: "10:00 PM",
      rating: 4.6,
      reviews_count: 64,
      menu: {
        date: today,
        lunch: "Rajma Masala, Aloo Shimla Mirch, Dal Fry, Rice, 3 Soft Phulka with Pure Ghee, Green Salad & Mango Pickle",
        dinner: "Dal Khichdi Kadhi, Sev Tamatar Sabzi, 3 Chapati, Roasted Papad",
        special_item: "Desi Ghee Phulkas & Khichdi Kadhi",
        price_override: null,
        is_open: 1,
        updated_at: now - 1.5 * 3600 * 1000
      },
      reviews: [
        { author_name: "Pooja Sharma", rating: 5, comment: "Literally maa ke haath ka khana. Zero stomach issues after eating here for 6 months.", tag: "Homely Taste" }
      ]
    },
    {
      name: "Hotel Kolhapuri Chulha",
      slug: "hotel-kolhapuri-chulha-lohgaon",
      category: "restaurant",
      phone: "+91 98810 44299",
      area: "D.Y. Patil University Road, Lohgaon, Pune",
      address: "Main Lohgaon Road, Near DY Patil Sports Complex, Pune, Maharashtra 411047",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Hotel+Kolhapuri+Chulha+DY+Patil+Road+Lohgaon+Pune",
      google_rating: 4.7,
      google_reviews_count: 342,
      image_url: DEFAULT_IMAGES.chulha,
      cuisine: "Wood-Fired Chulha • Mutton & Chicken Thali",
      discount_tag: "TRADITIONAL SMOKY RASSA",
      distance_text: "650m • 8 mins walk",
      featured: 1,
      lat: 18.5998,
      lng: 73.9015,
      type: "both",
      price: 120,
      monthly_price: 3800,
      description: "Authentic wood-fired chulha cooking. Signature Mutton & Chicken rassa thalis, hot jowar and bajra bhakri served directly from the clay tawa, unlimited solkadhi.",
      opening_time: "12:00 PM",
      closing_time: "11:00 PM",
      rating: 4.8,
      reviews_count: 168,
      menu: {
        date: today,
        lunch: "Chulha Chicken Thali: Spiced Chicken Masala, Unlimited Pandhra & Tambda Rassa, 2 Bajra Bhakri, Steamed Rice, Solkadhi, Onion-Lemon (Veg: Baingan Masala Thali)",
        dinner: "Special Mutton Curry / Veg Kolhapuri, Dal Fry, Steamed Rice, 3 Chapati, Solkadhi",
        special_item: "Traditional Wood-Fired Rassa & Solkadhi",
        price_override: null,
        is_open: 1,
        updated_at: now - 3 * 3600 * 1000
      },
      reviews: [
        { author_name: "Digvijay Jadhav", rating: 5, comment: "Genuine smoky chulha flavor! The pandhra rassa is rich and smooth.", tag: "Spicy & Authentic" }
      ]
    },

    // --- 2. Central Pune student hub favorites ---
    {
      name: "Annapurna Maharashtrian Mess",
      slug: "annapurna-mess",
      category: "mess",
      phone: "+91 98220 14589",
      area: "FC Road, Lane 4 · Opp. Fergusson College Gate",
      address: "Lane 4, Fergusson College Road, Shivajinagar, Pune, Maharashtra 411004",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Annapurna+Mess+FC+Road+Pune",
      google_rating: 4.8,
      google_reviews_count: 240,
      image_url: DEFAULT_IMAGES.thecha_pithla,
      cuisine: "Maharashtrian • Pithla Bhakri • Thecha",
      discount_tag: "LEGENDARY PEANUT THECHA",
      distance_text: "150m • 2 mins from FC Gate",
      featured: 1,
      lat: 18.5204,
      lng: 73.8415,
      type: "veg",
      price: 70,
      monthly_price: 2600,
      description: "Beloved student mess running since 2008. Famous for hot unlimited chapatis, pure peanut oil thecha, and homely pitla bhakri. Clean student dining hall.",
      opening_time: "11:30 AM",
      closing_time: "10:30 PM",
      rating: 4.8,
      reviews_count: 84,
      menu: {
        date: today,
        lunch: "Garam Chapati (unlimited), Shev Bhaji, Pithla-Bhakri, Varan Bhat with pure Ghee, Thecha, Lemon & Koshimbir",
        dinner: "Matar Paneer, Dal Fry, Jeera Rice, 4 Phulka, Gulab Jamun, Papad",
        special_item: "Garam Gulab Jamun & Thecha",
        price_override: null,
        is_open: 1,
        updated_at: now - 1.5 * 3600 * 1000
      },
      reviews: [
        { author_name: "Rohan Patil", rating: 5, comment: "Best pitla-bhakri near FC college. The thecha is legendary! Real homely taste.", tag: "Homely Taste" },
        { author_name: "Sneha Kulkarni", rating: 5, comment: "Very hygienic and fast service. Unlimited rotis are served piping hot right to your table.", tag: "Hot Rotis" }
      ]
    },
    {
      name: "Shree Ganesh Pure Veg Dining Hall",
      slug: "shree-ganesh-dining",
      category: "mess",
      phone: "+91 98500 78210",
      area: "Deccan Gymkhana · behind Bus Terminus",
      address: "Deccan Gymkhana, Near Garware Bridge, Pune, Maharashtra 411004",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Shree+Ganesh+Dining+Hall+Deccan+Pune",
      google_rating: 4.7,
      google_reviews_count: 185,
      image_url: DEFAULT_IMAGES.veg_pure,
      cuisine: "Rajasthani • Gujarati • Unlimited Thali",
      discount_tag: "UNLIMITED SHRIKHAND & CHAAS",
      distance_text: "300m • 4 mins from Deccan Bus Stop",
      featured: 1,
      lat: 18.5168,
      lng: 73.8418,
      type: "veg",
      price: 85,
      monthly_price: 3000,
      description: "Grand vegetarian thali with Rajasthani & Gujarati specials. Unlimited buttermilk (chaas), 2 types of dal, sweet dish included every Sunday and Wednesday.",
      opening_time: "11:00 AM",
      closing_time: "10:30 PM",
      rating: 4.7,
      reviews_count: 62,
      menu: {
        date: today,
        lunch: "Paneer Butter Masala, Aloo Shimla Mirch, Gujarati Sweet Dal, Basmati Rice, 4 Butter Roti, Shrikhand, Chilled Chaas",
        dinner: "Dal Baati Churma, Mix Kathol Usal, Chapati, Pulao, Kadhi, Chaas",
        special_item: "Unlimited Chilled Chaas & Shrikhand",
        price_override: null,
        is_open: 1,
        updated_at: now - 2 * 3600 * 1000
      },
      reviews: [
        { author_name: "Amit Joshi", rating: 5, comment: "The Shrikhand and Chaas alone make this worth every rupee. Super clean environment.", tag: "Clean & Hygienic" }
      ]
    },
    {
      name: "Kolhapuri Tadka Mess",
      slug: "kolhapuri-tadka",
      category: "mess",
      phone: "+91 97631 89402",
      area: "Karve Nagar · 3 min from Cummins College",
      address: "Dnyaneshwar Society, Cummins College Road, Karve Nagar, Pune, Maharashtra 411052",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Kolhapuri+Tadka+Karve+Nagar+Pune",
      google_rating: 4.9,
      google_reviews_count: 210,
      image_url: DEFAULT_IMAGES.chicken_kolhapuri,
      cuisine: "Authentic Kolhapuri • Sukka Chicken • Bhakri",
      discount_tag: "TOP RATED 4.9 BY 200+ STUDENTS",
      distance_text: "200m • 3 mins from Cummins College",
      featured: 1,
      lat: 18.4912,
      lng: 73.8185,
      type: "both",
      price: 110,
      monthly_price: 3600,
      description: "Authentic Kolhapuri spice blend. Unlimited Tambda Rassa (red curry) & Pandhra Rassa (white coconut mutton soup), authentic Jowar bhakris made fresh on chulha.",
      opening_time: "12:00 PM",
      closing_time: "11:00 PM",
      rating: 4.9,
      reviews_count: 110,
      menu: {
        date: today,
        lunch: "Authentic Kolhapuri Chicken Thali: Tambda Rassa, Pandhra Rassa, Sukka Chicken (3 pcs), 2 Jowar Bhakri, Steamed Rice, Solkadhi",
        dinner: "Egg Curry (2 eggs) / Paneer Kolhapuri, Dal Tadka, Jeera Rice, 3 Chapati",
        special_item: "Famous Unlimited Tambda & Pandhra Rassa",
        price_override: null,
        is_open: 1,
        updated_at: now - 3 * 3600 * 1000
      },
      reviews: [
        { author_name: "Pratik Gaikwad", rating: 5, comment: "Authentic Kolhapur taste in Pune! The pandhra rassa is soothing and flavorful.", tag: "Spicy & Authentic" }
      ]
    },
    {
      name: "Sai Sagar Homely Tiffin",
      slug: "sai-sagar-tiffin",
      category: "mess",
      phone: "+91 94223 66102",
      area: "Shivajinagar · 2 min from Modern College",
      address: "Modern College Road, Shivajinagar, Pune, Maharashtra 411005",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Sai+Sagar+Homely+Tiffin+Shivajinagar+Pune",
      google_rating: 4.6,
      google_reviews_count: 130,
      image_url: DEFAULT_IMAGES.homely,
      cuisine: "Homely Tiffin • Phulkas • Dal Tadka",
      discount_tag: "₹2,300 MONTHLY STUDENT PASS",
      distance_text: "180m • 2 mins from Modern College",
      featured: 0,
      lat: 18.5312,
      lng: 73.8445,
      type: "veg",
      price: 65,
      monthly_price: 2300,
      description: "Simple, light, zero-soda homely meals like maa ke haath ka khana. Low oil, fresh greens, whole wheat phulkas. Ideal for daily lunch and dinner without stomach issues.",
      opening_time: "11:30 AM",
      closing_time: "10:00 PM",
      rating: 4.6,
      reviews_count: 45,
      menu: {
        date: today,
        lunch: "Rajma Masala, Aloo Jeera, Dal Tadka, Steamed Rice, 3 Soft Phulkas, Fresh Salad & Lemon Pickle",
        dinner: "Khichdi Kadhi, Sev Tamatar Sabzi, 3 Chapati, Roasted Papad",
        special_item: "Homely zero-soda phulkas & Masala Buttermilk",
        price_override: null,
        is_open: 1,
        updated_at: now - 45 * 60 * 1000
      },
      reviews: [
        { author_name: "Pooja Deshmukh", rating: 5, comment: "Zero soda, zero stomach upset. Have been eating here for 2 semesters straight.", tag: "Homely Taste" }
      ]
    },
    {
      name: "Maratha Khanaval",
      slug: "maratha-khanaval",
      category: "restaurant",
      phone: "+91 98902 44719",
      area: "Sadashiv Peth · near Alka Talkies Chowk",
      address: "Tilak Road, Sadashiv Peth, Pune, Maharashtra 411030",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Maratha+Khanaval+Sadashiv+Peth+Pune",
      google_rating: 4.8,
      google_reviews_count: 310,
      image_url: DEFAULT_IMAGES.maratha,
      cuisine: "Maratha Kitchen • Mutton Sukka • Indrayani",
      discount_tag: "FRAGRANT INDRAYANI GHEE RICE",
      distance_text: "400m • 5 mins from Alka Chowk",
      featured: 1,
      lat: 18.5135,
      lng: 73.8492,
      type: "both",
      price: 120,
      monthly_price: 3800,
      description: "Traditional Maratha kitchen. Famous for tender Mutton Sukka, Chicken Rassa, Indrayani fragrance rice, and Solkadhi. Also serves pure veg thali.",
      opening_time: "12:00 PM",
      closing_time: "10:45 PM",
      rating: 4.8,
      reviews_count: 98,
      menu: {
        date: today,
        lunch: "Special Mutton Sukka Masala Thali, Indrayani Bhat with Ghee, 2 Jowar Bhakri, Solkadhi, Kanda-Limbu (Veg: Baingan Masala Thali)",
        dinner: "Chicken Masala / Veg Malai Kofta, Dal Fry, Rice, 3 Chapati",
        special_item: "Sunday Special Mutton & Fragrant Indrayani Rice",
        price_override: null,
        is_open: 1,
        updated_at: now - 4 * 3600 * 1000
      },
      reviews: [
        { author_name: "Tanmay Bhosale", rating: 5, comment: "The aroma of Indrayani rice with Mutton sukka is unbeatable.", tag: "Spicy & Authentic" }
      ]
    },
    {
      name: "Punjab Mail Student Rasoi",
      slug: "punjab-mail-rasoi",
      category: "restaurant",
      phone: "+91 99231 55674",
      area: "Model Colony · 5 min from Symbiosis",
      address: "Deep Bungalow Chowk, Model Colony, Shivajinagar, Pune, Maharashtra 411016",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Punjab+Mail+Rasoi+Model+Colony+Pune",
      google_rating: 4.7,
      google_reviews_count: 220,
      image_url: DEFAULT_IMAGES.punjabi,
      cuisine: "Punjabi Rasoi • Dal Makhani • Parathe",
      discount_tag: "SLOW-COOKED DAL MAKHANI & LASSI",
      distance_text: "350m • 4 mins from Symbiosis",
      featured: 1,
      lat: 18.5358,
      lng: 73.8340,
      type: "both",
      price: 90,
      monthly_price: 3200,
      description: "North Indian student heaven. Rich Dal Makhani slow-cooked for 8 hours, soft tawa parathas, Butter Chicken, Amritsari Chole, and creamy lassi.",
      opening_time: "12:00 PM",
      closing_time: "11:00 PM",
      rating: 4.7,
      reviews_count: 73,
      menu: {
        date: today,
        lunch: "Amritsari Chole, Jeera Aloo, Punjabi Kadhi Pakora, Basmati Rice, 3 Tawa Parathe with butter, Onion & Green Chilly salad",
        dinner: "Butter Chicken (or Shahi Paneer), Dal Makhani, Pulao, 3 Butter Rotis, Rice Kheer",
        special_item: "Slow-Cooked Dal Makhani & Punjabi Sweet Lassi",
        price_override: null,
        is_open: 1,
        updated_at: now - 30 * 60 * 1000
      },
      reviews: [
        { author_name: "Harpreet Singh", rating: 5, comment: "Feels like eating back home in Punjab. Dal makhani is truly rich and thick.", tag: "Value for Money" }
      ]
    },
    {
      name: "Udupi Swad Tiffin Center",
      slug: "udupi-swad-tiffin",
      category: "mess",
      phone: "+91 97300 23114",
      area: "JM Road · near Sambhaji Park",
      address: "Jangali Maharaj Road, Shivajinagar, Pune, Maharashtra 411005",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Udupi+Swad+Tiffin+JM+Road+Pune",
      google_rating: 4.6,
      google_reviews_count: 140,
      image_url: DEFAULT_IMAGES.south_indian,
      cuisine: "South Indian • Filter Coffee • Meals",
      discount_tag: "₹60 COMPLETE AFTERNOON MEAL",
      distance_text: "250m • 3 mins from JM Road",
      featured: 0,
      lat: 18.5225,
      lng: 73.8468,
      type: "veg",
      price: 60,
      monthly_price: 2200,
      description: "South Indian filter coffee, breakfast tiffin & complete afternoon meals with piping hot sambar, pepper rasam, curd rice, and papad. Budget friendly.",
      opening_time: "07:30 AM",
      closing_time: "10:00 PM",
      rating: 4.6,
      reviews_count: 51,
      menu: {
        date: today,
        lunch: "South Indian Meals: Boiled / Raw Rice, Drumstick Sambar, Tomato Pepper Rasam, Cabbage Poriyal, Appalam, Curd Rice, Semi-dry Sabzi, Payasam",
        dinner: "Mysore Masala Dosa or Veg Biryani with Mirchi ka Salan, Boondi Raita, Medu Vada",
        special_item: "Authentic Kumbakonam Degree Filter Coffee & Rasam",
        price_override: null,
        is_open: 1,
        updated_at: now - 5 * 3600 * 1000
      },
      reviews: [
        { author_name: "Karthik Raja", rating: 5, comment: "Super authentic rasam and sambar. Very light on pocket for college students.", tag: "Clean & Hygienic" }
      ]
    },
    {
      name: "Apna Adda Student Mess",
      slug: "apna-adda-mess",
      category: "mess",
      phone: "+91 96041 33290",
      area: "Kothrud · 2 min from MIT Campus",
      address: "Paud Road, Ideal Colony, Kothrud, Pune, Maharashtra 411038",
      maps_url: "https://www.google.com/maps/search/?api=1&query=Apna+Adda+Student+Mess+Kothrud+Pune",
      google_rating: 4.5,
      google_reviews_count: 95,
      image_url: DEFAULT_IMAGES.egg_bhurji,
      cuisine: "Late Night • Double Egg Bhurji • Phulka",
      discount_tag: "DOUBLE EGG THALI & PAPAD",
      distance_text: "200m • 2 mins from MIT Campus",
      featured: 0,
      lat: 18.5085,
      lng: 73.8095,
      type: "both",
      price: 75,
      monthly_price: 2500,
      description: "Quick, tasty meals for engineering students. Daily double egg bhurji option, crunchy papad, unlimited rice and dal.",
      opening_time: "11:30 AM",
      closing_time: "11:00 PM",
      rating: 4.5,
      reviews_count: 39,
      menu: {
        date: yesterday, // Intentionally yesterday to demonstrate stale warning
        lunch: "Soyabean Wadi Bhaji, Dal Tadka, Steamed Rice, 4 Phulka, Green Salad",
        dinner: "Egg Bhurji Thali (2 eggs), Dal Fry, Rice, 3 Chapati (Veg: Veg Korma)",
        special_item: "Double Egg Bhurji & Crispy Papad",
        price_override: null,
        is_open: 1,
        updated_at: now - 26 * 3600 * 1000
      },
      reviews: [
        { author_name: "Akash Verma", rating: 4, comment: "Great for late night engineering study sessions. Egg thali is quick and filling.", tag: "Value for Money" }
      ]
    }
  ];

  // If force or updating, clear and re-insert cleanly
  if (force) {
    db.exec(`DELETE FROM reviews; DELETE FROM menus; DELETE FROM messes; DELETE FROM sqlite_sequence;`);
  }

  const insertMess = db.prepare(`
    INSERT INTO messes (name, slug, category, phone, area, address, maps_url, google_rating, google_reviews_count, image_url, cuisine, discount_tag, distance_text, featured, lat, lng, type, price, monthly_price, description, opening_time, closing_time, rating, reviews_count, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const insertMenu = db.prepare(`
    INSERT INTO menus (mess_id, date, lunch, dinner, special_item, price_override, is_open, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertReview = db.prepare(`
    INSERT INTO reviews (mess_id, author_name, rating, comment, tag, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const m of sampleMesses) {
    const exists = db.prepare('SELECT id FROM messes WHERE slug = ?').get(m.slug);
    if (exists) continue;

    const res = insertMess.run(
      m.name,
      m.slug,
      m.category || 'mess',
      m.phone,
      m.area,
      m.address,
      m.maps_url,
      m.google_rating || 4.6,
      m.google_reviews_count || 120,
      m.image_url || getDefaultImageForMess(m),
      m.cuisine || 'Maharashtrian • Homely Thali',
      m.discount_tag || 'UNLIMITED HOT ROTIS',
      m.distance_text || '350m • 4 mins walk',
      m.featured || 0,
      m.lat || 18.5204,
      m.lng || 73.8415,
      m.type,
      m.price,
      m.monthly_price,
      m.description,
      m.opening_time,
      m.closing_time,
      m.rating || 4.6,
      m.reviews_count || 0,
      now,
      now
    );
    const messId = Number(res.lastInsertRowid);

    if (m.menu) {
      insertMenu.run(
        messId,
        m.menu.date,
        m.menu.lunch,
        m.menu.dinner,
        m.menu.special_item,
        m.menu.price_override,
        m.menu.is_open,
        m.menu.updated_at
      );
    }

    if (m.reviews) {
      for (const r of m.reviews) {
        insertReview.run(messId, r.author_name, r.rating, r.comment, r.tag, now - 3600 * 1000 * 12);
      }
    }
  }

  console.log(`[MessMate DB] Seeded dining places successfully.`);
}

// Queries
function getAllMesses(filters = {}) {
  const { search, category, diet, meal, lat, lng, radius, sort, status } = filters;
  const today = getTodayDateStr();

  let query = `
    SELECT 
      m.*,
      mn.date as menu_date,
      mn.lunch as menu_lunch,
      mn.dinner as menu_dinner,
      mn.special_item as menu_special,
      mn.price_override as menu_price_override,
      mn.is_open as menu_is_open,
      mn.updated_at as menu_updated_at
    FROM messes m
    LEFT JOIN (
      SELECT m1.* FROM menus m1
      JOIN (SELECT mess_id, MAX(date) as max_date FROM menus GROUP BY mess_id) m2
      ON m1.mess_id = m2.mess_id AND m1.date = m2.max_date
    ) mn ON mn.mess_id = m.id
    WHERE m.is_active = 1
  `;
  const params = [];

  if (category && category !== 'all') {
    query += ` AND m.category = ?`;
    params.push(category);
  }

  if (diet && diet !== 'all') {
    if (diet === 'veg') {
      query += ` AND m.type = 'veg'`;
    } else if (diet === 'nonveg') {
      query += ` AND m.type IN ('nonveg', 'both')`;
    } else if (diet === 'both') {
      query += ` AND m.type = 'both'`;
    }
  }

  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    query += ` AND (
      LOWER(m.name) LIKE ? OR 
      LOWER(m.area) LIKE ? OR 
      LOWER(m.address) LIKE ? OR 
      LOWER(IFNULL(m.cuisine, '')) LIKE ? OR 
      LOWER(IFNULL(mn.lunch, '')) LIKE ? OR 
      LOWER(IFNULL(mn.dinner, '')) LIKE ? OR 
      LOWER(IFNULL(mn.special_item, '')) LIKE ?
    )`;
    params.push(term, term, term, term, term, term, term);
  }

  const rows = db.prepare(query).all(...params);

  // If today's menu wasn't found, load the latest menu for this mess
  const findLatestMenu = db.prepare(`SELECT * FROM menus WHERE mess_id = ? ORDER BY date DESC, updated_at DESC LIMIT 1`);

  const results = rows.map(r => {
    let menuDate = r.menu_date;
    let lunch = r.menu_lunch;
    let dinner = r.menu_dinner;
    let special = r.menu_special;
    let priceOverride = r.menu_price_override;
    let isOpen = r.menu_is_open;
    let updatedAt = r.menu_updated_at;
    let isUpdatedToday = (menuDate === today);

    if (!menuDate) {
      const latest = findLatestMenu.get(r.id);
      if (latest) {
        menuDate = latest.date;
        lunch = latest.lunch;
        dinner = latest.dinner;
        special = latest.special_item;
        priceOverride = latest.price_override;
        isOpen = latest.is_open;
        updatedAt = latest.updated_at;
        isUpdatedToday = (latest.date === today);
      }
    }

    let distKm = null;
    let walkTimeMin = null;
    if (lat != null && lng != null && r.lat != null && r.lng != null) {
      distKm = calculateDistance(Number(lat), Number(lng), r.lat, r.lng);
      if (distKm !== null) {
        walkTimeMin = Math.max(1, Math.round(distKm * 12.5));
      }
    }

    // Default maps_url if not set
    const mapsUrl = r.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.name + ' ' + r.area)}`;

    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      category: r.category || 'mess',
      phone: r.phone,
      area: r.area,
      address: r.address,
      maps_url: mapsUrl,
      google_rating: r.google_rating != null ? r.google_rating : (r.rating || 4.6),
      google_reviews_count: r.google_reviews_count || 120,
      image_url: r.image_url || getDefaultImageForMess(r),
      cuisine: r.cuisine || (r.type === 'veg' ? 'Maharashtrian • Homely Thali' : 'Kolhapuri • Non-Veg & Veg Thali'),
      discount_tag: r.discount_tag || (r.monthly_price ? `MONTHLY PASS ₹${r.monthly_price}` : 'UNLIMITED HOT ROTIS'),
      distance_text: r.distance_text || (r.area.toLowerCase().includes('lohgaon') ? '350m • 4 mins walk from DY Patil' : '500m • 6 mins walk'),
      featured: r.featured || 0,
      lat: r.lat,
      lng: r.lng,
      type: r.type,
      price: priceOverride || r.price,
      base_price: r.price,
      monthly_price: r.monthly_price,
      description: r.description,
      opening_time: r.opening_time,
      closing_time: r.closing_time,
      rating: r.rating,
      reviews_count: r.reviews_count,
      created_at: r.created_at,
      updated_at: r.updated_at,
      menu: {
        date: menuDate || null,
        lunch: lunch || "",
        dinner: dinner || "",
        special_item: special || "",
        is_open: isOpen == null ? 1 : isOpen,
        is_updated_today: !!isUpdatedToday,
        updated_at: updatedAt || null
      },
      distance_km: distKm,
      walk_time_min: walkTimeMin
    };
  });

  // Filter radius if requested
  let filtered = results;
  if (radius && !isNaN(Number(radius)) && lat != null && lng != null) {
    const radKm = Number(radius);
    filtered = filtered.filter(m => m.distance_km !== null && m.distance_km <= radKm);
  }

  // Filter updated today
  if (status === 'updated_today') {
    filtered = filtered.filter(m => m.menu.is_updated_today);
  }

  // Sorting
  if (sort === 'rating') {
    filtered.sort((a, b) => (b.google_rating || b.rating) - (a.google_rating || a.rating));
  } else if (sort === 'price_asc') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (sort === 'price_desc') {
    filtered.sort((a, b) => b.price - a.price);
  } else if (sort === 'updated') {
    filtered.sort((a, b) => (b.menu.updated_at || 0) - (a.menu.updated_at || 0));
  } else if (sort === 'distance' && lat != null && lng != null) {
    filtered.sort((a, b) => (a.distance_km || 99999) - (b.distance_km || 99999));
  } else {
    // Default sort: Freshness first, then Google rating
    filtered.sort((a, b) => {
      const aFresh = a.menu.is_updated_today ? 1 : 0;
      const bFresh = b.menu.is_updated_today ? 1 : 0;
      if (bFresh !== aFresh) return bFresh - aFresh;
      return (b.google_rating || b.rating) - (a.google_rating || a.rating);
    });
  }

  return filtered;
}

function getMessById(id, userLat = null, userLng = null) {
  const mess = db.prepare('SELECT * FROM messes WHERE id = ?').get(id);
  if (!mess) return null;

  const today = getTodayDateStr();
  let todayMenu = db.prepare('SELECT * FROM menus WHERE mess_id = ? AND date = ?').get(id, today);
  if (!todayMenu) {
    todayMenu = db.prepare('SELECT * FROM menus WHERE mess_id = ? ORDER BY date DESC, updated_at DESC LIMIT 1').get(id);
  }

  const pastMenus = db.prepare('SELECT * FROM menus WHERE mess_id = ? ORDER BY date DESC LIMIT 7').all(id);
  const reviews = db.prepare('SELECT * FROM reviews WHERE mess_id = ? ORDER BY created_at DESC LIMIT 30').all(id);

  let distKm = null;
  let walkTimeMin = null;
  if (userLat != null && userLng != null && mess.lat != null && mess.lng != null) {
    distKm = calculateDistance(Number(userLat), Number(userLng), mess.lat, mess.lng);
    if (distKm !== null) walkTimeMin = Math.max(1, Math.round(distKm * 12.5));
  }

  const mapsUrl = mess.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mess.name + ' ' + mess.area)}`;

  return {
    ...mess,
    category: mess.category || 'mess',
    maps_url: mapsUrl,
    google_rating: mess.google_rating != null ? mess.google_rating : (mess.rating || 4.6),
    google_reviews_count: mess.google_reviews_count || 120,
    image_url: mess.image_url || getDefaultImageForMess(mess),
    cuisine: mess.cuisine || (mess.type === 'veg' ? 'Maharashtrian • Homely Thali' : 'Kolhapuri • Non-Veg & Veg Thali'),
    discount_tag: mess.discount_tag || (mess.monthly_price ? `MONTHLY PASS ₹${mess.monthly_price}` : 'UNLIMITED HOT ROTIS'),
    distance_text: mess.distance_text || '350m • 4 mins walk',
    featured: mess.featured || 0,
    distance_km: distKm,
    walk_time_min: walkTimeMin,
    menu: todayMenu ? {
      date: todayMenu.date,
      lunch: todayMenu.lunch,
      dinner: todayMenu.dinner,
      special_item: todayMenu.special_item,
      is_open: todayMenu.is_open,
      is_updated_today: todayMenu.date === today,
      updated_at: todayMenu.updated_at
    } : null,
    past_menus: pastMenus,
    reviews: reviews
  };
}

function createMess(data) {
  const now = Date.now();
  const slug = (data.name || 'mess')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') + '-' + Math.floor(Math.random() * 1000);

  const mapsUrl = (data.maps_url && data.maps_url.trim()) ? data.maps_url.trim() :
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.name + ' ' + (data.area || 'Pune'))}`;

  const googleRating = data.google_rating != null && !isNaN(Number(data.google_rating)) ?
    Math.min(5, Math.max(1, parseFloat(data.google_rating))) : 4.6;

  const lat = data.lat != null && !isNaN(Number(data.lat)) ? Number(data.lat) : 18.5204;
  const lng = data.lng != null && !isNaN(Number(data.lng)) ? Number(data.lng) : 73.8415;

  const imageUrl = data.image_url || getDefaultImageForMess({ name: data.name, type: data.type, area: data.area });

  const stmt = db.prepare(`
    INSERT INTO messes (name, slug, category, phone, area, address, maps_url, google_rating, google_reviews_count, image_url, cuisine, discount_tag, distance_text, featured, lat, lng, type, price, monthly_price, description, opening_time, closing_time, rating, reviews_count, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 120, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
  `);

  const res = stmt.run(
    data.name.trim(),
    slug,
    data.category || 'mess',
    data.phone || '',
    data.area ? data.area.trim() : 'Pune',
    data.address || '',
    mapsUrl,
    googleRating,
    imageUrl,
    data.cuisine || 'Maharashtrian • Homely Thali',
    data.discount_tag || 'UNLIMITED HOT ROTIS',
    data.distance_text || '350m • 4 mins walk',
    lat,
    lng,
    data.type || 'veg',
    Number(data.price) || 70,
    Number(data.monthly_price) || (Number(data.price || 70) * 35),
    data.description || '',
    data.opening_time || '11:30 AM',
    data.closing_time || '10:30 PM',
    googleRating,
    now,
    now
  );

  const newId = Number(res.lastInsertRowid);

  // If initial menu provided, insert it
  if (data.lunch || data.dinner) {
    saveDailyMenu(newId, {
      lunch: data.lunch,
      dinner: data.dinner,
      special_item: data.special_item || ''
    });
  }

  return getMessById(newId);
}

function updateMess(id, data) {
  const now = Date.now();
  const current = db.prepare('SELECT * FROM messes WHERE id = ?').get(id);
  if (!current) return null;

  const mapsUrl = data.maps_url !== undefined ? data.maps_url : current.maps_url;
  const googleRating = data.google_rating !== undefined ? Number(data.google_rating) : current.google_rating;

  const stmt = db.prepare(`
    UPDATE messes SET
      name = ?,
      category = ?,
      phone = ?,
      area = ?,
      address = ?,
      maps_url = ?,
      google_rating = ?,
      image_url = ?,
      cuisine = ?,
      discount_tag = ?,
      distance_text = ?,
      lat = ?,
      lng = ?,
      type = ?,
      price = ?,
      monthly_price = ?,
      description = ?,
      opening_time = ?,
      closing_time = ?,
      updated_at = ?
    WHERE id = ?
  `);

  stmt.run(
    data.name !== undefined ? data.name : current.name,
    data.category !== undefined ? data.category : (current.category || 'mess'),
    data.phone !== undefined ? data.phone : current.phone,
    data.area !== undefined ? data.area : current.area,
    data.address !== undefined ? data.address : current.address,
    mapsUrl,
    googleRating,
    data.image_url !== undefined ? data.image_url : current.image_url,
    data.cuisine !== undefined ? data.cuisine : current.cuisine,
    data.discount_tag !== undefined ? data.discount_tag : current.discount_tag,
    data.distance_text !== undefined ? data.distance_text : current.distance_text,
    data.lat !== undefined ? Number(data.lat) : current.lat,
    data.lng !== undefined ? Number(data.lng) : current.lng,
    data.type !== undefined ? data.type : current.type,
    data.price !== undefined ? Number(data.price) : current.price,
    data.monthly_price !== undefined ? Number(data.monthly_price) : current.monthly_price,
    data.description !== undefined ? data.description : current.description,
    data.opening_time !== undefined ? data.opening_time : current.opening_time,
    data.closing_time !== undefined ? data.closing_time : current.closing_time,
    now,
    id
  );

  return getMessById(id);
}

function saveDailyMenu(messId, data) {
  const now = Date.now();
  const today = data.date || getTodayDateStr();

  const stmt = db.prepare(`
    INSERT INTO menus (mess_id, date, lunch, dinner, special_item, price_override, is_open, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(mess_id, date) DO UPDATE SET
      lunch = excluded.lunch,
      dinner = excluded.dinner,
      special_item = excluded.special_item,
      price_override = excluded.price_override,
      is_open = excluded.is_open,
      updated_at = excluded.updated_at
  `);

  stmt.run(
    messId,
    today,
    data.lunch != null ? data.lunch.trim() : '',
    data.dinner != null ? data.dinner.trim() : '',
    data.special_item != null ? data.special_item.trim() : '',
    data.price_override ? Number(data.price_override) : null,
    data.is_open === false || data.is_open === 0 ? 0 : 1,
    now
  );

  // Update mess updated_at
  db.prepare('UPDATE messes SET updated_at = ? WHERE id = ?').run(now, messId);

  return db.prepare('SELECT * FROM menus WHERE mess_id = ? AND date = ?').get(messId, today);
}

function addReview(messId, data) {
  const now = Date.now();
  const rating = Math.min(5, Math.max(1, Math.round(Number(data.rating) || 5)));
  const stmt = db.prepare(`
    INSERT INTO reviews (mess_id, author_name, rating, comment, tag, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    messId,
    (data.author_name || 'Anonymous Student').trim(),
    rating,
    (data.comment || '').trim(),
    (data.tag || 'Student Review').trim(),
    now
  );

  // Recalculate mess rating & count
  const stats = db.prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as cnt FROM reviews WHERE mess_id = ?').get(messId);
  const avg = Math.round((stats.avg_rating || 5) * 10) / 10;
  db.prepare('UPDATE messes SET rating = ?, reviews_count = ?, updated_at = ? WHERE id = ?').run(avg, stats.cnt, now, messId);

  return { average_rating: avg, reviews_count: stats.cnt };
}

function getStats() {
  const today = getTodayDateStr();
  const totalMesses = db.prepare('SELECT COUNT(*) as count FROM messes WHERE is_active = 1').get().count;
  const postedToday = db.prepare('SELECT COUNT(DISTINCT mess_id) as count FROM menus WHERE date = ?').get(today).count;
  const vegCount = db.prepare("SELECT COUNT(*) as count FROM messes WHERE type = 'veg' AND is_active = 1").get().count;
  const nonvegCount = db.prepare("SELECT COUNT(*) as count FROM messes WHERE type IN ('nonveg', 'both') AND is_active = 1").get().count;
  const avgPrice = db.prepare('SELECT AVG(price) as avg FROM messes WHERE is_active = 1').get().avg;

  return {
    total_messes: totalMesses,
    posted_today: postedToday,
    veg_messes: vegCount,
    nonveg_messes: nonvegCount,
    avg_price: Math.round(avgPrice || 75),
    today_date: today
  };
}

// Initialize on module load
initSchema();
seedIfEmpty();

module.exports = {
  db,
  getAllMesses,
  getMessById,
  createMess,
  updateMess,
  saveDailyMenu,
  addReview,
  getStats,
  seedIfEmpty,
  calculateDistance,
  getTodayDateStr,
  DEFAULT_IMAGES,
  getDefaultImageForMess
};
