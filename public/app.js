// public/app.js - MessMate Zomato & Swiggy Style Campus Dining Engine
(function () {
  'use strict';

  // State
  let messes = [];
  let stats = null;
  let selectedMessId = null;
  let currentView = window.location.hash === '#owner' ? 'owner' : 'student';
  let activeStoryDish = 'all';

  // Bookmarks saved in localStorage
  let bookmarks = new Set(JSON.parse(localStorage.getItem('messmate_bookmarks') || '[]'));

  // Filter State
  const filters = {
    search: '',
    campus: 'all',     // 'all', 'lohgaon', 'fcroad', 'kothrud'
    category: 'all',   // 'all', 'mess', 'restaurant'
    diet: 'all',       // 'all', 'veg', 'nonveg'
    meal: 'all',       // 'all', 'lunch', 'dinner'
    sort: 'default',   // 'default', 'rating', 'price_asc', 'price_desc', 'updated'
    minRating45: false,
    maxPrice80: false,
    onlyLiveToday: false,
    onlyBookmarks: false
  };

  // Campus Labels
  const CAMPUS_NAMES = {
    all: 'All Pune Campuses & Areas',
    lohgaon: 'D.Y. Patil Lohgaon, Pune',
    fcroad: 'FC Road & Fergusson, Pune',
    kothrud: 'Karve Nagar & Cummins / MIT'
  };

  // DOM Elements
  const appView = document.getElementById('app-view');
  const mainSearchInput = document.getElementById('main-search-input');
  const searchClearBtn = document.getElementById('search-clear-btn');
  const campusDropdownTrigger = document.getElementById('campus-dropdown-trigger');
  const campusPopover = document.getElementById('campus-popover');
  const currentCampusLabel = document.getElementById('current-campus-label');
  const btnToggleFavorites = document.getElementById('btn-toggle-favorites');
  const favCountBadge = document.getElementById('fav-count-badge');
  const btnNavBrowse = document.getElementById('btn-nav-browse');
  const btnNavOwner = document.getElementById('btn-nav-owner');
  const themeBtn = document.getElementById('theme-btn');
  const detailsModal = document.getElementById('details-modal');
  const modalClose = document.getElementById('modal-close');
  const modalHeaderInfo = document.getElementById('modal-header-info');
  const modalBodyContent = document.getElementById('modal-body-content');
  const toastContainer = document.getElementById('toast-container');

  // Update Fav Badge Count
  function updateFavBadge() {
    if (!favCountBadge) return;
    if (bookmarks.size > 0) {
      favCountBadge.textContent = bookmarks.size;
      favCountBadge.style.display = 'block';
    } else {
      favCountBadge.style.display = 'none';
    }
  }
  updateFavBadge();

  // Theme Management
  const savedTheme = localStorage.getItem('messmate_theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', savedTheme);
  themeBtn.textContent = savedTheme === 'dark' ? '☀️' : '🌓';

  themeBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('messmate_theme', next);
    themeBtn.textContent = next === 'dark' ? '☀️' : '🌓';
  });

  // Toast Helper
  function showToast(msg, duration = 3000) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>💬</span> <span>${escapeHtml(msg)}</span>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // Utility: HTML Escaper
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  // Format Time
  function formatTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  // Dynamic Cycling Placeholder (Swiggy / Zomato style)
  const PLACEHOLDER_QUERIES = [
    'Search for "Unlimited Chapati"...',
    'Search for "Paneer Butter Masala"...',
    'Search for "Kolhapuri Chicken Thali"...',
    'Search for "Pithla Bhakri & Thecha"...',
    'Search for "Shree Sai Mess Lohgaon"...',
    'Search for "Desi Ghee Phulkas"...',
    'Search for "Messes near D.Y. Patil"...'
  ];
  let placeholderIndex = 0;
  setInterval(() => {
    if (!filters.search && document.activeElement !== mainSearchInput) {
      placeholderIndex = (placeholderIndex + 1) % PLACEHOLDER_QUERIES.length;
      mainSearchInput.setAttribute('placeholder', PLACEHOLDER_QUERIES[placeholderIndex]);
    }
  }, 3200);

  // Campus Popover Toggle
  campusDropdownTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isShown = campusPopover.style.display === 'block';
    campusPopover.style.display = isShown ? 'none' : 'block';
  });

  document.addEventListener('click', (e) => {
    if (!campusPopover.contains(e.target) && e.target !== campusDropdownTrigger) {
      campusPopover.style.display = 'none';
    }
  });

  // Campus Option Selection
  campusPopover.querySelectorAll('.campus-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      const camp = opt.dataset.campus;
      filters.campus = camp;
      currentCampusLabel.textContent = CAMPUS_NAMES[camp] || 'Select Campus';
      campusPopover.querySelectorAll('.campus-opt').forEach(b => b.classList.toggle('active', b === opt));
      campusPopover.style.display = 'none';
      refreshStudentGrid();
    });
  });

  // Favorites Toggle in Nav
  btnToggleFavorites.addEventListener('click', () => {
    filters.onlyBookmarks = !filters.onlyBookmarks;
    btnToggleFavorites.style.borderColor = filters.onlyBookmarks ? 'var(--zomato-red)' : 'var(--border-card)';
    btnToggleFavorites.style.background = filters.onlyBookmarks ? 'var(--zomato-red-light)' : 'var(--surface-card)';
    if (filters.onlyBookmarks) {
      showToast(`Showing ${bookmarks.size} bookmarked messes`);
    }
    refreshStudentGrid();
  });

  // Global Search Input
  let debounceSearchTimer;
  mainSearchInput.addEventListener('input', (e) => {
    clearTimeout(debounceSearchTimer);
    const val = e.target.value.trim();
    searchClearBtn.style.display = val ? 'grid' : 'none';
    debounceSearchTimer = setTimeout(() => {
      filters.search = val;
      if (currentView !== 'student') {
        window.location.hash = '#student';
      } else {
        refreshStudentGrid();
      }
    }, 200);
  });

  searchClearBtn.addEventListener('click', () => {
    mainSearchInput.value = '';
    searchClearBtn.style.display = 'none';
    filters.search = '';
    refreshStudentGrid();
  });

  // API Call Helpers
  async function fetchStats() {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        stats = await res.json();
      }
    } catch (e) {
      console.warn('Could not load stats:', e);
    }
  }

  async function fetchMesses() {
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set('search', filters.search);
      if (filters.category && filters.category !== 'all') params.set('category', filters.category);
      if (filters.diet && filters.diet !== 'all') params.set('diet', filters.diet);
      if (filters.sort) params.set('sort', filters.sort);

      const res = await fetch(`/api/messes?${params.toString()}`);
      if (res.ok) {
        let data = await res.json();

        // Campus Area filtering
        if (filters.campus === 'lohgaon') {
          data = data.filter(m => (m.area + ' ' + m.name).toLowerCase().includes('lohgaon') || (m.area + ' ' + m.name).toLowerCase().includes('d.y. patil') || (m.area + ' ' + m.name).toLowerCase().includes('dy patil'));
        } else if (filters.campus === 'fcroad') {
          data = data.filter(m => (m.area + ' ' + m.name).toLowerCase().includes('fc road') || (m.area + ' ' + m.name).toLowerCase().includes('deccan') || (m.area + ' ' + m.name).toLowerCase().includes('shivajinagar'));
        } else if (filters.campus === 'kothrud') {
          data = data.filter(m => (m.area + ' ' + m.name).toLowerCase().includes('kothrud') || (m.area + ' ' + m.name).toLowerCase().includes('karve'));
        }

        // Swiggy Dish Circle filter
        if (activeStoryDish !== 'all') {
          data = data.filter(m => {
            const hay = `${m.name} ${m.area} ${m.description} ${m.cuisine || ''} ${m.menu ? (m.menu.lunch + ' ' + m.menu.dinner + ' ' + m.menu.special_item) : ''}`.toLowerCase();
            if (activeStoryDish === 'thali') return hay.includes('thali') || hay.includes('meals');
            if (activeStoryDish === 'veg') return m.type === 'veg';
            if (activeStoryDish === 'chicken') return hay.includes('chicken') || hay.includes('mutton') || hay.includes('nonveg') || hay.includes('rassa');
            if (activeStoryDish === 'chapati') return hay.includes('chapati') || hay.includes('roti') || hay.includes('phulka');
            if (activeStoryDish === 'pithla') return hay.includes('pithla') || hay.includes('bhakri') || hay.includes('thecha');
            if (activeStoryDish === 'paneer') return hay.includes('paneer');
            if (activeStoryDish === 'homely') return hay.includes('homely') || hay.includes('maa') || hay.includes('zero soda');
            if (activeStoryDish === 'chaas') return hay.includes('chaas') || hay.includes('buttermilk') || hay.includes('shrikhand') || hay.includes('jamun');
            if (activeStoryDish === 'egg') return hay.includes('egg') || hay.includes('bhurji');
            if (activeStoryDish === 'tiffin') return hay.includes('tiffin') || hay.includes('idli') || hay.includes('dosa') || hay.includes('sambar');
            return true;
          });
        }

        // Quick pill filters
        if (filters.minRating45) {
          data = data.filter(m => (m.google_rating || m.rating) >= 4.7);
        }
        if (filters.maxPrice80) {
          data = data.filter(m => m.price <= 75);
        }
        if (filters.onlyLiveToday) {
          data = data.filter(m => m.menu && m.menu.is_updated_today);
        }
        if (filters.onlyBookmarks) {
          data = data.filter(m => bookmarks.has(m.id));
        }

        messes = data;
      }
    } catch (err) {
      console.error('Failed to fetch messes:', err);
      showToast('Could not reach backend server');
    }
  }

  // Router / View Switcher
  function handleRoute() {
    currentView = window.location.hash === '#owner' ? 'owner' : 'student';
    btnNavBrowse.classList.toggle('active', currentView === 'student');
    btnNavOwner.classList.toggle('active', currentView === 'owner');

    if (currentView === 'student') {
      renderStudentView();
    } else {
      renderOwnerView();
    }
  }

  window.addEventListener('hashchange', handleRoute);

  // ==========================================
  // STUDENT VIEW: SWIGGY & ZOMATO EXPERIENCE
  // ==========================================
  async function renderStudentView() {
    await fetchMesses();
    if (!stats) await fetchStats();

    let html = `
      <!-- "What's on your mind?" (Swiggy Signature Circular Food Carousel) -->
      <section class="food-story-carousel-section">
        <div class="carousel-container">
          <div class="carousel-title-row">
            <div>
              <h2 class="carousel-heading">What's on your mind?</h2>
              <span class="carousel-sub">Tap any dish to discover campus messes cooking it right now</span>
            </div>
            ${activeStoryDish !== 'all' ? `
              <button type="button" class="preset-btn active" id="btn-clear-story" style="font-size:12px; padding:4px 10px;">
                ✕ Clear (${activeStoryDish})
              </button>
            ` : ''}
          </div>

          <div class="story-circles-strip" id="story-strip">
            <div class="story-circle-item ${activeStoryDish === 'all' ? 'active' : ''}" data-story="all">
              <div class="circle-avatar">✨</div>
              <span class="circle-label">All Dishes</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'thali' ? 'active' : ''}" data-story="thali">
              <div class="circle-avatar">🍛</div>
              <span class="circle-label">Daily Thali</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'veg' ? 'active' : ''}" data-story="veg">
              <div class="circle-avatar">🥗</div>
              <span class="circle-label">Pure Veg</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'chicken' ? 'active' : ''}" data-story="chicken">
              <div class="circle-avatar">🍗</div>
              <span class="circle-label">Chicken Thali</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'chapati' ? 'active' : ''}" data-story="chapati">
              <div class="circle-avatar">🫓</div>
              <span class="circle-label">Garam Chapati</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'pithla' ? 'active' : ''}" data-story="pithla">
              <div class="circle-avatar">🥣</div>
              <span class="circle-label">Pithla Bhakri</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'paneer' ? 'active' : ''}" data-story="paneer">
              <div class="circle-avatar">🧀</div>
              <span class="circle-label">Paneer Special</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'homely' ? 'active' : ''}" data-story="homely">
              <div class="circle-avatar">🍲</div>
              <span class="circle-label">Homely Meals</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'chaas' ? 'active' : ''}" data-story="chaas">
              <div class="circle-avatar">🥛</div>
              <span class="circle-label">Chilled Chaas</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'egg' ? 'active' : ''}" data-story="egg">
              <div class="circle-avatar">🍳</div>
              <span class="circle-label">Egg Bhurji</span>
            </div>
            <div class="story-circle-item ${activeStoryDish === 'tiffin' ? 'active' : ''}" data-story="tiffin">
              <div class="circle-avatar">☕</div>
              <span class="circle-label">Tiffin Meals</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Filter Toolbar & Category Chips (Swiggy / Zomato Dineout) -->
      <div class="swiggy-filter-toolbar">
        <div class="top-pills-row">
          <div class="pills-group">
            <button class="filter-pill ${filters.category === 'all' && filters.diet === 'all' ? 'active' : ''}" data-cat="all">
              All Dining (${messes.length})
            </button>
            <button class="filter-pill ${filters.category === 'mess' ? 'active' : ''}" data-cat="mess">
              🏠 Student Messes
            </button>
            <button class="filter-pill ${filters.category === 'restaurant' ? 'active' : ''}" data-cat="restaurant">
              🍽️ Hotels &amp; Restaurants
            </button>
            <button class="filter-pill ${filters.diet === 'veg' ? 'active' : ''}" data-diet="veg">
              🥗 Pure Veg
            </button>
            <button class="filter-pill ${filters.diet === 'nonveg' ? 'active' : ''}" data-diet="nonveg">
              🍗 Non-Veg &amp; Dual
            </button>
          </div>

          <select id="sort-select" class="sort-select-box" aria-label="Sort options">
            <option value="default" ${filters.sort === 'default' ? 'selected' : ''}>Recommended (Live First)</option>
            <option value="rating" ${filters.sort === 'rating' ? 'selected' : ''}>⭐ Rating: High to Low</option>
            <option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>💰 Price: Low to High</option>
            <option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>💎 Price: High to Low</option>
            <option value="updated" ${filters.sort === 'updated' ? 'selected' : ''}>🕒 Recently Updated</option>
          </select>
        </div>

        <div class="secondary-chips-row">
          <div class="quick-chips-group">
            <button class="chip-tag ${filters.minRating45 ? 'active' : ''}" id="chip-rating-45">
              ⭐ Rating 4.7+
            </button>
            <button class="chip-tag ${filters.onlyLiveToday ? 'active' : ''}" id="chip-live-today">
              🟢 Live Menu Today
            </button>
            <button class="chip-tag ${filters.maxPrice80 ? 'active' : ''}" id="chip-price-80">
              💰 Under ₹75
            </button>
            <button class="chip-tag ${filters.meal === 'lunch' ? 'active' : ''}" data-meal="lunch">
              ☀️ Lunch Menu
            </button>
            <button class="chip-tag ${filters.meal === 'dinner' ? 'active' : ''}" data-meal="dinner">
              🌙 Dinner Menu
            </button>
          </div>

          ${filters.search ? `<span style="font-size:13px; color:var(--text-muted);">Results for "<b>${escapeHtml(filters.search)}</b>"</span>` : ''}
        </div>
      </div>

      <!-- Main Content Area: Cards Grid (Zomato Dineout Style) -->
      <section class="discovery-main-area">
        <div class="results-count-bar">
          <span>Showing <b>${messes.length}</b> verified campus messes &amp; restaurants</span>
          <span>⚡ Live menus updated directly by mess owners</span>
        </div>

        <div class="zomato-cards-grid" id="cards-grid-container">
          ${messes.length === 0 ? `
            <div class="empty-results-box" style="grid-column: 1 / -1;">
              <div class="empty-icon">🍽️</div>
              <h3 style="font-size: 20px; font-weight: 800;">No dining places match your filters</h3>
              <p style="color: var(--text-muted); font-size: 14px;">Try searching for another dish or reset filters to see all options.</p>
              <button class="btn-card-action primary-menu-action" id="btn-reset-filters" style="margin-top: 10px; padding: 10px 20px;">
                Reset All Filters
              </button>
            </div>
          ` : messes.map(m => renderZomatoDineoutCard(m)).join('')}
        </div>
      </section>
    `;

    appView.innerHTML = html;
    setupStudentListeners();
  }

  function renderZomatoDineoutCard(m) {
    const isUpdatedToday = m.menu && m.menu.is_updated_today;
    const isRestaurant = m.category === 'restaurant';
    const isBookmarked = bookmarks.has(m.id);
    const isLunchActive = filters.meal !== 'dinner';
    const isDinnerActive = filters.meal !== 'lunch';

    return `
      <article class="zomato-card" id="card-${m.id}" data-id="${m.id}">
        <!-- Card Media / Cover Photo Header with Overlays -->
        <div class="card-media-wrap">
          <img 
            src="${escapeHtml(m.image_url)}" 
            alt="${escapeHtml(m.name)}" 
            class="card-food-img" 
            loading="lazy" 
            onerror="this.src='https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80'" 
          />

          <!-- Category Badge Overlay -->
          <div class="category-overlay-pill ${isRestaurant ? 'restaurant' : 'mess'}">
            ${isRestaurant ? '🍽️ RESTAURANT' : '🏠 STUDENT MESS'}
          </div>

          <!-- Heart Bookmark Button -->
          <button type="button" class="fav-heart-btn ${isBookmarked ? 'bookmarked' : ''}" data-id="${m.id}" title="${isBookmarked ? 'Remove Bookmark' : 'Bookmark this Mess'}">
            ${isBookmarked ? '❤️' : '🤍'}
          </button>

          <!-- Bottom Photo Strip with Offer & Walking Distance -->
          <div class="offer-banner-strip">
            <span class="offer-text">
              🔥 ${escapeHtml(m.discount_tag || 'UNLIMITED HOT ROTIS')}
            </span>
            <span class="walk-time-badge">
              ${escapeHtml(m.distance_text || '🚶 4 mins • 300m')}
            </span>
          </div>
        </div>

        <!-- Card Content Body -->
        <div class="card-details-box">
          <!-- Title Row with Zomato Green Rating Badge -->
          <div class="card-title-row">
            <h3 class="establishment-name">${escapeHtml(m.name)}</h3>
            
            <a class="zomato-rating-badge" target="_blank" rel="noopener" href="${escapeHtml(m.maps_url)}" title="View on Google Maps">
              <span>${m.google_rating ? m.google_rating.toFixed(1) : '4.6'}</span>
              <span class="star-icon">★</span>
            </a>
          </div>

          <!-- Cuisine & Food Type Line -->
          <div class="cuisine-and-type">
            <span class="food-type-dot ${m.type}" title="${m.type === 'veg' ? 'Pure Veg' : m.type === 'both' ? 'Veg & Non-Veg' : 'Non-Veg'}"></span>
            <span>${escapeHtml(m.cuisine || (m.type === 'veg' ? 'Maharashtrian • Homely Thali' : 'Kolhapuri • Chicken Special'))}</span>
          </div>

          <!-- Area Location Link -->
          <a class="location-address-link" target="_blank" rel="noopener" href="${escapeHtml(m.maps_url)}" title="Open in Google Maps">
            <span>📍</span> <span>${escapeHtml(m.area)}</span>
          </a>

          <!-- Pricing Overview Row -->
          <div class="pricing-overview-row">
            <div class="thali-rate-col">
              <span class="price-val">₹${escapeHtml(m.price)}</span>
              <span class="price-label">/ thali</span>
            </div>
            <div class="monthly-pass-col">
              Monthly: <b>₹${escapeHtml(m.monthly_price || m.price * 35)}</b>
            </div>
          </div>

          <!-- Live Status Badge -->
          <div class="live-status-pill ${isUpdatedToday ? 'live' : 'stale'}">
            ${isUpdatedToday ? `
              🟢 LIVE TODAY · Updated ${formatTime(m.menu.updated_at)}
            ` : `
              ⚠️ Yesterday's Menu · Tap to request update
            `}
          </div>

          <!-- Chef's Special Dish Ribbon -->
          ${m.menu && m.menu.special_item ? `
            <div class="chef-special-ribbon">
              <span>✨ Special:</span>
              <b>${escapeHtml(m.menu.special_item)}</b>
            </div>
          ` : ''}

          <!-- Digital Menu Snippet Box -->
          <div class="menu-preview-card-box">
            ${isLunchActive ? `
              <div class="slot-item">
                <span class="slot-header">☀️ Lunch Menu</span>
                <p class="slot-food-desc">${escapeHtml(m.menu && m.menu.lunch ? m.menu.lunch : 'Lunch not posted yet')}</p>
              </div>
            ` : ''}

            ${isDinnerActive ? `
              <div class="slot-item" style="${isLunchActive ? 'border-top:1px dashed var(--border-card); padding-top:6px;' : ''}">
                <span class="slot-header dinner">🌙 Dinner Menu</span>
                <p class="slot-food-desc">${escapeHtml(m.menu && m.menu.dinner ? m.menu.dinner : 'Dinner not posted yet')}</p>
              </div>
            ` : ''}
          </div>

          <!-- Action Buttons Bar -->
          <div class="card-buttons-bar">
            <a class="btn-card-action maps-action" target="_blank" rel="noopener" href="${escapeHtml(m.maps_url)}" title="Open in Google Maps">
              <span>🗺️</span> View on Maps
            </a>

            <button type="button" class="btn-card-action primary-menu-action btn-open-modal" data-id="${m.id}">
              <span>📋</span> Digital Menu Card
            </button>

            <button type="button" class="btn-whatsapp-strip btn-share-wa" data-id="${m.id}">
              <span>💬</span> Share Menu on WhatsApp
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function setupStudentListeners() {
    // "What's on your mind?" circular carousel clicks
    appView.querySelectorAll('.story-circle-item').forEach(item => {
      item.addEventListener('click', () => {
        const dish = item.dataset.story;
        activeStoryDish = dish;
        appView.querySelectorAll('.story-circle-item').forEach(i => i.classList.toggle('active', i === item));
        refreshStudentGrid();
      });
    });

    const btnClearStory = document.getElementById('btn-clear-story');
    if (btnClearStory) {
      btnClearStory.addEventListener('click', () => {
        activeStoryDish = 'all';
        refreshStudentGrid();
      });
    }

    // Category pills
    appView.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        filters.category = btn.dataset.cat;
        filters.diet = 'all';
        refreshStudentGrid();
      });
    });

    // Diet pills
    appView.querySelectorAll('[data-diet]').forEach(btn => {
      btn.addEventListener('click', () => {
        filters.diet = btn.dataset.diet;
        filters.category = 'all';
        refreshStudentGrid();
      });
    });

    // Meal chips
    appView.querySelectorAll('[data-meal]').forEach(btn => {
      btn.addEventListener('click', () => {
        filters.meal = filters.meal === btn.dataset.meal ? 'all' : btn.dataset.meal;
        refreshStudentGrid();
      });
    });

    // Secondary Quick Chips
    const chipRating45 = document.getElementById('chip-rating-45');
    if (chipRating45) {
      chipRating45.addEventListener('click', () => {
        filters.minRating45 = !filters.minRating45;
        chipRating45.classList.toggle('active', filters.minRating45);
        refreshStudentGrid();
      });
    }

    const chipLiveToday = document.getElementById('chip-live-today');
    if (chipLiveToday) {
      chipLiveToday.addEventListener('click', () => {
        filters.onlyLiveToday = !filters.onlyLiveToday;
        chipLiveToday.classList.toggle('active', filters.onlyLiveToday);
        refreshStudentGrid();
      });
    }

    const chipPrice80 = document.getElementById('chip-price-80');
    if (chipPrice80) {
      chipPrice80.addEventListener('click', () => {
        filters.maxPrice80 = !filters.maxPrice80;
        chipPrice80.classList.toggle('active', filters.maxPrice80);
        refreshStudentGrid();
      });
    }

    // Sort selector
    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        filters.sort = e.target.value;
        refreshStudentGrid();
      });
    }

    // Reset filters
    const btnReset = document.getElementById('btn-reset-filters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        filters.search = '';
        filters.campus = 'all';
        filters.category = 'all';
        filters.diet = 'all';
        filters.meal = 'all';
        filters.minRating45 = false;
        filters.maxPrice80 = false;
        filters.onlyLiveToday = false;
        filters.onlyBookmarks = false;
        activeStoryDish = 'all';
        mainSearchInput.value = '';
        searchClearBtn.style.display = 'none';
        currentCampusLabel.textContent = CAMPUS_NAMES.all;
        renderStudentView();
      });
    }

    // Bookmark Heart Button Toggle
    appView.querySelectorAll('.fav-heart-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id, 10);
        if (bookmarks.has(id)) {
          bookmarks.delete(id);
          btn.classList.remove('bookmarked');
          btn.textContent = '🤍';
          showToast('Removed from bookmarks');
        } else {
          bookmarks.add(id);
          btn.classList.add('bookmarked');
          btn.textContent = '❤️';
          showToast('❤️ Saved to your bookmarks!');
        }
        localStorage.setItem('messmate_bookmarks', JSON.stringify([...bookmarks]));
        updateFavBadge();
        if (filters.onlyBookmarks) refreshStudentGrid();
      });
    });

    // Digital Menu Modal Openers
    appView.querySelectorAll('.btn-open-modal').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openZomatoDigitalMenuModal(parseInt(btn.dataset.id, 10));
      });
    });

    // WhatsApp Share Button
    appView.querySelectorAll('.btn-share-wa').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        shareOnWhatsApp(parseInt(btn.dataset.id, 10));
      });
    });
  }

  async function refreshStudentGrid() {
    await fetchMesses();

    const container = document.getElementById('cards-grid-container');
    if (!container) return;

    if (messes.length === 0) {
      container.innerHTML = `
        <div class="empty-results-box" style="grid-column: 1 / -1;">
          <div class="empty-icon">🍽️</div>
          <h3 style="font-size: 20px; font-weight: 800;">No dining places match your filters</h3>
          <p style="color: var(--text-muted); font-size: 14px;">Try searching for another dish or reset filters to see all options.</p>
          <button class="btn-card-action primary-menu-action" id="btn-reset-filters" style="margin-top: 10px; padding: 10px 20px;">
            Reset All Filters
          </button>
        </div>
      `;
      const btnReset = document.getElementById('btn-reset-filters');
      if (btnReset) {
        btnReset.addEventListener('click', () => {
          filters.search = '';
          filters.campus = 'all';
          filters.category = 'all';
          filters.diet = 'all';
          filters.meal = 'all';
          filters.minRating45 = false;
          filters.maxPrice80 = false;
          filters.onlyLiveToday = false;
          filters.onlyBookmarks = false;
          activeStoryDish = 'all';
          mainSearchInput.value = '';
          searchClearBtn.style.display = 'none';
          currentCampusLabel.textContent = CAMPUS_NAMES.all;
          renderStudentView();
        });
      }
    } else {
      container.innerHTML = messes.map(m => renderZomatoDineoutCard(m)).join('');

      // Re-attach card handlers
      container.querySelectorAll('.fav-heart-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = parseInt(btn.dataset.id, 10);
          if (bookmarks.has(id)) {
            bookmarks.delete(id);
            btn.classList.remove('bookmarked');
            btn.textContent = '🤍';
            showToast('Removed from bookmarks');
          } else {
            bookmarks.add(id);
            btn.classList.add('bookmarked');
            btn.textContent = '❤️';
            showToast('❤️ Saved to your bookmarks!');
          }
          localStorage.setItem('messmate_bookmarks', JSON.stringify([...bookmarks]));
          updateFavBadge();
          if (filters.onlyBookmarks) refreshStudentGrid();
        });
      });

      container.querySelectorAll('.btn-open-modal').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openZomatoDigitalMenuModal(parseInt(btn.dataset.id, 10));
        });
      });

      container.querySelectorAll('.btn-share-wa').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          shareOnWhatsApp(parseInt(btn.dataset.id, 10));
        });
      });
    }
  }

  // ==========================================
  // ZOMATO DINING MENU MODAL (Full Menu & Reviews)
  // ==========================================
  async function openZomatoDigitalMenuModal(id) {
    try {
      const res = await fetch(`/api/messes/${id}`);
      if (!res.ok) throw new Error('Could not fetch mess');
      const m = await res.json();

      const isUpdatedToday = m.menu && m.menu.is_updated_today;
      const isRestaurant = m.category === 'restaurant';

      modalHeaderInfo.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
          <span class="category-overlay-pill ${isRestaurant ? 'restaurant' : 'mess'}" style="position:static;">
            ${isRestaurant ? '🍽️ Hotel / Restaurant' : '🏠 Student Mess'}
          </span>
          <span class="food-type-dot ${m.type}"></span>
          <span class="zomato-rating-badge">
            <span>${m.google_rating ? m.google_rating.toFixed(1) : '4.6'}</span>
            <span class="star-icon">★</span>
          </span>
          <span style="font-size:12px; color:var(--text-muted); font-weight:700;">(${m.google_reviews_count || 120} Google Reviews)</span>
        </div>
        <h2 style="font-size: 24px; font-weight: 800; color: var(--text-primary); line-height: 1.2;">
          ${escapeHtml(m.name)}
        </h2>
        <a href="${escapeHtml(m.maps_url)}" target="_blank" rel="noopener" style="font-size: 13.5px; color: var(--blue-main); margin-top: 4px; display:inline-flex; align-items:center; gap:4px; font-weight:700;">
          📍 ${escapeHtml(m.address || m.area)} ↗
        </a>
      `;

      let bodyHtml = `
        <!-- Hero Cover Banner -->
        <div style="width:100%; height:200px; border-radius:14px; overflow:hidden; position:relative; box-shadow:0 4px 14px rgba(0,0,0,0.1);">
          <img src="${escapeHtml(m.image_url)}" alt="${escapeHtml(m.name)}" style="width:100%; height:100%; object-fit:cover;" onerror="this.src='https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80'" />
          <div style="position:absolute; bottom:0; left:0; right:0; padding:10px 16px; background:linear-gradient(180deg, transparent 0%, rgba(15,23,42,0.9) 100%); display:flex; justify-content:space-between; align-items:center;">
            <span style="color:#FBBF24; font-size:12px; font-weight:800; text-transform:uppercase;">🔥 ${escapeHtml(m.discount_tag || 'UNLIMITED ROTIS')}</span>
            <span style="background:#FFFFFF; color:#0F172A; font-size:11px; font-weight:800; padding:2px 8px; border-radius:4px;">${escapeHtml(m.distance_text || '350m • 4 mins walk')}</span>
          </div>
        </div>

        <!-- Navigation Tabs -->
        <div class="modal-nav-tabs">
          <button type="button" class="modal-tab-btn active" data-modtab="menu">🍽️ Today's Live Menu</button>
          <button type="button" class="modal-tab-btn" data-modtab="plans">💰 Monthly Pass &amp; Plans</button>
          <button type="button" class="modal-tab-btn" data-modtab="reviews">⭐ Student Reviews (${m.reviews ? m.reviews.length : 0})</button>
        </div>

        <!-- Tab 1: Live Menu -->
        <div id="modal-tab-menu" class="modal-tab-pane">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <span class="live-status-pill ${isUpdatedToday ? 'live' : 'stale'}">
              ${isUpdatedToday ? `🟢 LIVE TODAY · Updated ${formatTime(m.menu.updated_at)}` : `⚠️ Yesterday's Menu`}
            </span>
            <span style="font-size:13px; color:var(--text-muted); font-weight:700;">Timings: ${escapeHtml(m.opening_time)} - ${escapeHtml(m.closing_time)}</span>
          </div>

          ${m.menu && m.menu.special_item ? `
            <div class="chef-special-ribbon" style="font-size:13.5px; padding:10px 14px; margin-bottom:16px;">
              <span>🌟 Chef's Daily Special:</span>
              <b>${escapeHtml(m.menu.special_item)}</b>
            </div>
          ` : ''}

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
            <div style="background:var(--surface-subtle); padding:16px; border-radius:12px; border-left:4px solid var(--emerald-main);">
              <b style="font-size:13px; color:var(--emerald-dark); display:block; margin-bottom:6px; letter-spacing:0.5px;">☀️ LUNCH MENU</b>
              <p style="font-size:14px; color:var(--text-primary); line-height:1.5;">${escapeHtml(m.menu && m.menu.lunch ? m.menu.lunch : 'Lunch not posted yet')}</p>
            </div>
            <div style="background:var(--surface-subtle); padding:16px; border-radius:12px; border-left:4px solid var(--amber-main);">
              <b style="font-size:13px; color:var(--amber-dark); display:block; margin-bottom:6px; letter-spacing:0.5px;">🌙 DINNER MENU</b>
              <p style="font-size:14px; color:var(--text-primary); line-height:1.5;">${escapeHtml(m.menu && m.menu.dinner ? m.menu.dinner : 'Dinner not posted yet')}</p>
            </div>
          </div>
        </div>

        <!-- Tab 2: Pricing & Plans -->
        <div id="modal-tab-plans" class="modal-tab-pane" style="display:none;">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
            <div style="background:var(--surface-subtle); padding:18px; border-radius:12px; border:1px solid var(--border-card);">
              <span style="font-size:12px; font-weight:800; color:var(--text-muted); text-transform:uppercase;">Single Thali Meal</span>
              <div style="font-size:28px; font-weight:800; color:var(--emerald-dark); margin:4px 0;">₹${m.price}</div>
              <ul style="font-size:13px; color:var(--text-secondary); padding-left:18px; line-height:1.6;">
                <li>Unlimited Garam Chapatis / Bhakris</li>
                <li>Unlimited Dal, Rice &amp; Koshimbir</li>
                <li>Daily Sabzi &amp; Special Usal</li>
                <li>No advance token needed</li>
              </ul>
            </div>

            <div style="background:var(--swiggy-orange-light); padding:18px; border-radius:12px; border:1px solid #FED7AA;">
              <span style="font-size:12px; font-weight:800; color:var(--swiggy-orange); text-transform:uppercase;">Monthly Student Pass</span>
              <div style="font-size:28px; font-weight:800; color:#C2410C; margin:4px 0;">₹${m.monthly_price || m.price * 35}</div>
              <ul style="font-size:13px; color:var(--text-secondary); padding-left:18px; line-height:1.6;">
                <li>Full 30-day Lunch + Dinner coupon pack</li>
                <li>Carry-forward unused leaves up to 4 days</li>
                <li>Sunday Special Sweet / Non-Veg included</li>
                <li>Special student discount rate</li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Tab 3: Reviews -->
        <div id="modal-tab-reviews" class="modal-tab-pane" style="display:none;">
          <form id="review-form" style="background:var(--surface-subtle); padding:16px; border-radius:12px; border:1px solid var(--border-card); display:flex; flex-direction:column; gap:10px; margin-bottom:16px;">
            <div style="font-weight:800; font-size:13.5px;">Write a Student Review for ${escapeHtml(m.name)}</div>
            <div class="grid-cols-2">
              <input type="text" id="rev-name" class="form-ctrl-input" placeholder="Your Name or College" required />
              <select id="rev-rating" class="form-ctrl-select" required>
                <option value="5">⭐⭐⭐⭐⭐ (5/5) Superb Taste</option>
                <option value="4">⭐⭐⭐⭐ (4/5) Very Good</option>
                <option value="3">⭐⭐⭐ (3/5) Average</option>
                <option value="2">⭐⭐ (2/5) Needs Improvement</option>
                <option value="1">⭐ (1/5) Poor</option>
              </select>
            </div>
            <input type="text" id="rev-tag" class="form-ctrl-input" placeholder="Quick highlight (e.g. Hot Rotis, Homely Taste, Value for Money)" value="Hot Rotis" />
            <textarea id="rev-comment" class="form-ctrl-textarea" placeholder="How was the meal taste and hygiene today?" rows="2"></textarea>
            <button type="submit" class="btn-card-action primary-menu-action" style="align-self:flex-start;">Submit Review</button>
          </form>

          <div style="display:flex; flex-direction:column; gap:10px; max-height:240px; overflow-y:auto;">
            ${m.reviews && m.reviews.length > 0 ? m.reviews.map(r => `
              <div style="background:var(--surface-card); border:1px solid var(--border-card); padding:12px 14px; border-radius:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px;">
                  <b>${escapeHtml(r.author_name)}</b>
                  <span style="color:var(--amber-dark); font-weight:800;">${'⭐'.repeat(r.rating)}</span>
                </div>
                ${r.tag ? `<span class="live-status-pill live" style="font-size:11px; padding:2px 8px; margin:4px 0;">${escapeHtml(r.tag)}</span>` : ''}
                <p style="font-size:13.5px; color:var(--text-secondary); margin-top:4px;">${escapeHtml(r.comment || 'Great meal')}</p>
              </div>
            `).join('') : '<div style="text-align:center; padding:16px; color:var(--text-muted);">No reviews yet. Be the first student to review!</div>'}
          </div>
        </div>

        <!-- Sticky Bottom Actions -->
        <div style="display:flex; gap:12px; margin-top:10px; border-top:1px solid var(--border-card); padding-top:16px;">
          <a class="btn-card-action maps-action" target="_blank" rel="noopener" href="${escapeHtml(m.maps_url)}" style="flex:1; justify-content:center; padding:12px;">
            <span>🗺️</span> Open Google Maps Navigation
          </a>
          ${m.phone ? `
            <a class="btn-card-action" href="tel:${escapeHtml(m.phone)}" style="padding:12px 18px;">
              <span>📞</span> Call Owner
            </a>
          ` : ''}
          <button type="button" class="btn-whatsapp-strip" id="modal-share-wa" style="padding:12px 18px;">
            <span>💬</span> Share WhatsApp
          </button>
        </div>
      `;

      modalBodyContent.innerHTML = bodyHtml;
      detailsModal.classList.add('active');

      // Modal Tab Switching
      modalBodyContent.querySelectorAll('.modal-tab-btn').forEach(tbtn => {
        tbtn.addEventListener('click', () => {
          const tab = tbtn.dataset.modtab;
          modalBodyContent.querySelectorAll('.modal-tab-btn').forEach(b => b.classList.toggle('active', b === tbtn));
          document.getElementById('modal-tab-menu').style.display = tab === 'menu' ? 'block' : 'none';
          document.getElementById('modal-tab-plans').style.display = tab === 'plans' ? 'block' : 'none';
          document.getElementById('modal-tab-reviews').style.display = tab === 'reviews' ? 'block' : 'none';
        });
      });

      // WhatsApp Handler
      document.getElementById('modal-share-wa').onclick = () => shareOnWhatsApp(m.id);

      // Review Form Submission Handler
      const reviewForm = document.getElementById('review-form');
      if (reviewForm) {
        reviewForm.onsubmit = async (e) => {
          e.preventDefault();
          const author_name = document.getElementById('rev-name').value;
          const rating = parseInt(document.getElementById('rev-rating').value, 10);
          const tag = document.getElementById('rev-tag').value;
          const comment = document.getElementById('rev-comment').value;

          try {
            const revRes = await fetch(`/api/messes/${m.id}/reviews`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ author_name, rating, tag, comment })
            });
            if (revRes.ok) {
              showToast('✅ Review submitted! Thank you.');
              openZomatoDigitalMenuModal(m.id);
              fetchMesses();
            }
          } catch (err) {
            showToast('Failed to submit review');
          }
        };
      }

    } catch (err) {
      console.error(err);
      showToast('Could not load dining details');
    }
  }

  // Close Modal Handler
  modalClose.addEventListener('click', () => {
    detailsModal.classList.remove('active');
  });

  detailsModal.addEventListener('click', (e) => {
    if (e.target === detailsModal) detailsModal.classList.remove('active');
  });

  // WhatsApp Share Helper
  function shareOnWhatsApp(id) {
    const m = messes.find(x => x.id === id);
    if (!m) return;

    const todayStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
    const mapsLink = m.maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.name + ' ' + m.area)}`;

    let text = `🍛 *${m.name}* (${m.area})\n`;
    text += `⭐ *Google Rating:* ${m.google_rating ? m.google_rating.toFixed(1) : '4.6'} / 5\n`;
    text += `📅 *Today's Live Menu (${todayStr})*\n\n`;
    if (m.menu && m.menu.lunch) text += `☀️ *LUNCH:* ${m.menu.lunch}\n`;
    if (m.menu && m.menu.dinner) text += `🌙 *DINNER:* ${m.menu.dinner}\n`;
    if (m.menu && m.menu.special_item) text += `✨ *TODAY'S SPECIAL:* ${m.menu.special_item}\n`;
    text += `\n💰 *Price:* ₹${m.price} per thali`;
    if (m.monthly_price) text += ` | Monthly Pass: ₹${m.monthly_price}`;
    text += `\n📍 *Google Maps Directions:* ${mapsLink}\n`;
    text += `\n_Live menu on MessMate: http://${window.location.host}/_`;

    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  }

  // ==========================================
  // OWNER / PARTNER PORTAL (SWIGGY PARTNER STYLE)
  // ==========================================
  async function renderOwnerView() {
    await fetchMesses();

    if (!selectedMessId && messes.length > 0) {
      selectedMessId = messes[0].id;
    }

    const currentMess = messes.find(m => m.id === selectedMessId) || null;
    const isNew = selectedMessId === 'new' || !currentMess;

    let html = `
      <div class="owner-view-wrap">
        <div class="partner-hero-banner">
          <div>
            <h1 class="partner-hero-title">Partner with MessMate</h1>
            <p class="partner-hero-sub">
              Connect directly with 5,000+ students near D.Y. Patil Lohgaon, FC Road, and Karve Nagar. Post today's menu in 30 seconds.
            </p>
          </div>
          <span style="font-size:42px;">🤝</span>
        </div>

        <div class="owner-panel-card">
          <!-- Establishment Selector -->
          <div class="form-section-heading">
            <span>🏪</span> Select Establishment
          </div>
          <div class="form-field-group">
            <select id="owner-mess-select" class="form-ctrl-select">
              ${messes.map(x => `<option value="${x.id}" ${x.id === selectedMessId ? 'selected' : ''}>${escapeHtml(x.name)} (${escapeHtml(x.area)}) - ${x.category === 'restaurant' ? 'Hotel/Restaurant' : 'Mess'}</option>`).join('')}
              <option value="new" ${isNew ? 'selected' : ''}>➕ Register New Mess or Hotel/Restaurant</option>
            </select>
          </div>

          <!-- Profile Details -->
          <div class="form-section-heading">
            <span>📋</span> Profile &amp; Cover Image
          </div>

          <div class="grid-cols-2">
            <div class="form-field-group">
              <label for="owner-name">Establishment Name *</label>
              <input type="text" id="owner-name" class="form-ctrl-input" placeholder="e.g. Shree Sai Mess / Brothers Foods Special" value="${escapeHtml(currentMess ? currentMess.name : '')}" required />
            </div>
            <div class="form-field-group">
              <label for="owner-category">Category *</label>
              <select id="owner-category" class="form-ctrl-select">
                <option value="mess" ${currentMess && currentMess.category === 'mess' ? 'selected' : ''}>🏠 Student Mess / Khanaval</option>
                <option value="restaurant" ${currentMess && currentMess.category === 'restaurant' ? 'selected' : ''}>🍽️ Hotel / Restaurant</option>
              </select>
            </div>
          </div>

          <div class="grid-cols-2">
            <div class="form-field-group">
              <label for="owner-area">Area or Landmark *</label>
              <input type="text" id="owner-area" class="form-ctrl-input" placeholder="e.g. D.Y. Patil University Road, Lohgaon, Pune" value="${escapeHtml(currentMess ? currentMess.area : '')}" required />
            </div>
            <div class="form-field-group">
              <label for="owner-phone">Owner Phone (WhatsApp orders &amp; inquiries)</label>
              <input type="tel" id="owner-phone" class="form-ctrl-input" placeholder="+91 98220 00000" value="${escapeHtml(currentMess ? currentMess.phone : '')}" />
            </div>
          </div>

          <div class="form-field-group">
            <label for="owner-cuisine">Cuisine Specialties Tagline</label>
            <input type="text" id="owner-cuisine" class="form-ctrl-input" placeholder="e.g. Maharashtrian • Authentic Thali • Unlimited Rotis" value="${escapeHtml(currentMess ? currentMess.cuisine : 'Maharashtrian • Authentic Thali')}" />
          </div>

          <div class="grid-cols-3">
            <div class="form-field-group">
              <label for="owner-type">Food Type *</label>
              <select id="owner-type" class="form-ctrl-select">
                <option value="veg" ${currentMess && currentMess.type === 'veg' ? 'selected' : ''}>🥗 Pure Veg</option>
                <option value="both" ${currentMess && currentMess.type === 'both' ? 'selected' : ''}>🍲 Veg &amp; Non-Veg</option>
                <option value="nonveg" ${currentMess && currentMess.type === 'nonveg' ? 'selected' : ''}>🍗 Non-Veg Specialist</option>
              </select>
            </div>
            <div class="form-field-group">
              <label for="owner-price">Price Per Thali (₹) *</label>
              <input type="number" id="owner-price" class="form-ctrl-input" placeholder="70" value="${currentMess ? currentMess.price : '70'}" required />
            </div>
            <div class="form-field-group">
              <label for="owner-monthly">Monthly Pass (₹)</label>
              <input type="number" id="owner-monthly" class="form-ctrl-input" placeholder="2600" value="${currentMess ? currentMess.monthly_price : '2600'}" />
            </div>
          </div>

          <!-- Google Maps Link & Rating Integration -->
          <div class="form-section-heading">
            <span>🗺️</span> Google Maps Link &amp; Rating Integration
          </div>

          <div class="maps-link-input-box">
            <div class="form-field-group">
              <label for="owner-maps-url">Direct Google Maps Location Link *</label>
              <p class="helper-text">
                Paste your exact Google Maps Share URL (e.g. <code>https://maps.app.goo.gl/...</code> or full <code>google.com/maps/...</code> link). Students tap this to navigate to your mess.
              </p>
              <input 
                type="url" 
                id="owner-maps-url" 
                class="form-ctrl-input" 
                placeholder="https://maps.app.goo.gl/..." 
                value="${escapeHtml(currentMess ? currentMess.maps_url : '')}" 
                required 
              />
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center;">
              <button type="button" class="btn-card-action maps-action" id="btn-test-maps-url" style="padding:6px 14px;">
                ↗ Test &amp; Verify Link
              </button>
              <span style="font-size:12px; color:var(--text-muted);">Ensure link starts with https://</span>
            </div>
          </div>

          <div class="grid-cols-2">
            <div class="form-field-group">
              <label for="owner-google-rating">Google Rating (1.0 to 5.0) *</label>
              <input 
                type="number" 
                id="owner-google-rating" 
                class="form-ctrl-input" 
                step="0.1" 
                min="1.0" 
                max="5.0" 
                placeholder="e.g. 4.7" 
                value="${currentMess ? (currentMess.google_rating || currentMess.rating || 4.6) : '4.6'}" 
                required 
              />
            </div>
            <div class="form-field-group">
              <label for="owner-discount-tag">Promotional Ribbon (Overlay on Photo)</label>
              <input type="text" id="owner-discount-tag" class="form-ctrl-input" placeholder="e.g. UNLIMITED HOT ROTIS & THECHA" value="${escapeHtml(currentMess ? currentMess.discount_tag : 'UNLIMITED HOT ROTIS')}" />
            </div>
          </div>

          <!-- Today's Live Menu Section -->
          <div class="form-section-heading">
            <span>🍲</span> Today's Live Menu (${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })})
          </div>

          <div class="form-field-group">
            <label for="owner-lunch">Today's Lunch Menu</label>
            <textarea id="owner-lunch" class="form-ctrl-textarea" placeholder="e.g. Unlimited Garam Chapati, Shev Bhaji, Matar Usal, Varan Bhat, Ghee, Thecha">${escapeHtml(currentMess && currentMess.menu ? currentMess.menu.lunch : '')}</textarea>
            
            <!-- Quick Insert Tags -->
            <div class="dish-tags-cloud">
              <span style="font-size:11.5px; color:var(--text-muted); margin-right:4px;">+ Quick insert:</span>
              <button type="button" class="dish-insert-chip" data-tag="Garam Chapati (unlimited)">+ Chapati</button>
              <button type="button" class="dish-insert-chip" data-tag="Dal Tadka & Steamed Rice">+ Dal Rice</button>
              <button type="button" class="dish-insert-chip" data-tag="Pithla Bhakri & Thecha">+ Pithla Bhakri</button>
              <button type="button" class="dish-insert-chip" data-tag="Paneer Butter Masala">+ Paneer</button>
              <button type="button" class="dish-insert-chip" data-tag="Chicken Sukka Thali">+ Chicken</button>
              <button type="button" class="dish-insert-chip" data-tag="Chilled Chaas (Buttermilk)">+ Chaas</button>
              <button type="button" class="dish-insert-chip" data-tag="Gulab Jamun">+ Gulab Jamun</button>
            </div>
          </div>

          <div class="form-field-group">
            <label for="owner-dinner">Today's Dinner Menu</label>
            <textarea id="owner-dinner" class="form-ctrl-textarea" placeholder="e.g. Dal Fry, Jeera Rice, 4 Soft Phulka, Paneer Bhurji Sabzi, Gulab Jamun">${escapeHtml(currentMess && currentMess.menu ? currentMess.menu.dinner : '')}</textarea>
          </div>

          <div class="grid-cols-2">
            <div class="form-field-group">
              <label for="owner-special">✨ Today's Special Dish (Optional)</label>
              <input type="text" id="owner-special" class="form-ctrl-input" placeholder="e.g. Garam Gulab Jamun / Solkadhi / Dal Baati" value="${escapeHtml(currentMess && currentMess.menu ? currentMess.menu.special_item : '')}" />
            </div>
            <div class="form-field-group">
              <label for="owner-price-override">Special Price for Today (₹) (Optional)</label>
              <input type="number" id="owner-price-override" class="form-ctrl-input" placeholder="Leave empty for regular rate" value="${currentMess && currentMess.menu && currentMess.menu.price_override ? currentMess.menu.price_override : ''}" />
            </div>
          </div>

          <!-- Actions -->
          <div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:14px; border-top:1px solid var(--border-card); padding-top:20px;">
            <button type="button" class="nav-partner-btn" id="btn-save-menu" style="font-size:15px; padding:12px 28px;">
              💾 Save &amp; Publish Today's Menu
            </button>
            <button type="button" class="btn-card-action" id="btn-copy-wa-broadcast" style="padding:12px 18px;">
              📋 Copy WhatsApp Group Broadcast
            </button>
            <a href="#student" class="btn-card-action" style="padding:12px 18px;">
              👀 View as Student
            </a>
          </div>
        </div>
      </div>
    `;

    appView.innerHTML = html;
    setupOwnerListeners(currentMess);
  }

  function setupOwnerListeners(currentMess) {
    const select = document.getElementById('owner-mess-select');
    select.addEventListener('change', (e) => {
      selectedMessId = e.target.value === 'new' ? 'new' : parseInt(e.target.value, 10);
      renderOwnerView();
    });

    // Test Google Maps link button
    const testMapsBtn = document.getElementById('btn-test-maps-url');
    const mapsUrlInput = document.getElementById('owner-maps-url');
    testMapsBtn.addEventListener('click', () => {
      const url = mapsUrlInput.value.trim();
      if (!url) {
        showToast('⚠️ Please enter a Google Maps URL first');
        return;
      }
      try {
        new URL(url);
        window.open(url, '_blank');
      } catch (e) {
        showToast('⚠️ Please enter a valid URL starting with https://');
      }
    });

    // Quick tag insert buttons
    document.querySelectorAll('.dish-insert-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        const lunchArea = document.getElementById('owner-lunch');
        if (lunchArea) {
          lunchArea.value = lunchArea.value ? `${lunchArea.value.trim()}, ${tag}` : tag;
        }
      });
    });

    // Save Menu Handler
    document.getElementById('btn-save-menu').addEventListener('click', handleSaveMenu);

    // Copy WhatsApp Broadcast Handler
    document.getElementById('btn-copy-wa-broadcast').addEventListener('click', handleCopyWhatsAppBroadcast);
  }

  async function handleSaveMenu() {
    const name = document.getElementById('owner-name').value.trim();
    const category = document.getElementById('owner-category').value;
    const phone = document.getElementById('owner-phone').value.trim();
    const area = document.getElementById('owner-area').value.trim();
    const cuisine = document.getElementById('owner-cuisine').value.trim();
    const discount_tag = document.getElementById('owner-discount-tag').value.trim();
    const type = document.getElementById('owner-type').value;
    const price = parseInt(document.getElementById('owner-price').value, 10);
    const monthly_price = parseInt(document.getElementById('owner-monthly').value, 10) || (price * 35);
    const maps_url = document.getElementById('owner-maps-url').value.trim();
    const google_rating = parseFloat(document.getElementById('owner-google-rating').value) || 4.6;
    const lunch = document.getElementById('owner-lunch').value.trim();
    const dinner = document.getElementById('owner-dinner').value.trim();
    const special_item = document.getElementById('owner-special').value.trim();
    const price_override = document.getElementById('owner-price-override').value ? parseInt(document.getElementById('owner-price-override').value, 10) : null;

    if (!name) {
      showToast('⚠️ Please enter the establishment name');
      return;
    }
    if (!area) {
      showToast('⚠️ Please enter the area / landmark');
      return;
    }

    try {
      let messId = selectedMessId;

      if (selectedMessId === 'new') {
        const res = await fetch('/api/messes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            category,
            phone,
            area,
            cuisine,
            discount_tag,
            maps_url,
            google_rating,
            type,
            price,
            monthly_price,
            lunch,
            dinner,
            special_item
          })
        });
        if (!res.ok) throw new Error('Could not create mess');
        const created = await res.json();
        messId = created.id;
        selectedMessId = messId;
        showToast('🎉 Registered successfully & today’s menu published!');
      } else {
        await fetch(`/api/messes/${messId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            category,
            phone,
            area,
            cuisine,
            discount_tag,
            maps_url,
            google_rating,
            type,
            price,
            monthly_price
          })
        });

        const menuRes = await fetch(`/api/messes/${messId}/menu`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lunch,
            dinner,
            special_item,
            price_override
          })
        });
        if (!menuRes.ok) throw new Error('Could not update menu');
        showToast('✅ Today’s menu saved! Students can now see it live.');
      }

      await fetchStats();
      await fetchMesses();
      renderOwnerView();

    } catch (err) {
      console.error(err);
      showToast('❌ Failed to save menu. Please check server.');
    }
  }

  function handleCopyWhatsAppBroadcast() {
    const name = document.getElementById('owner-name').value.trim() || 'Our Dining Hall';
    const area = document.getElementById('owner-area').value.trim() || 'Nearby';
    const price = document.getElementById('owner-price').value || '70';
    const lunch = document.getElementById('owner-lunch').value.trim() || 'Fresh homestyle meal';
    const dinner = document.getElementById('owner-dinner').value.trim() || 'Nutritious dinner';
    const special = document.getElementById('owner-special').value.trim();
    const mapsUrl = document.getElementById('owner-maps-url').value.trim();
    const rating = document.getElementById('owner-google-rating').value || '4.7';
    const todayStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

    let msg = `🍛 *${name}* - Today's Live Menu (${todayStr})\n`;
    msg += `⭐ *Google Rating:* ${rating} / 5\n`;
    msg += `📍 ${area}\n\n`;
    msg += `☀️ *LUNCH:*\n${lunch}\n\n`;
    msg += `🌙 *DINNER:*\n${dinner}\n\n`;
    if (special) msg += `✨ *TODAY'S SPECIAL:* ${special}\n\n`;
    msg += `💰 *Thali Rate:* ₹${price} per meal (Unlimited Chapatis)\n`;
    if (mapsUrl) msg += `🗺️ *Google Maps:* ${mapsUrl}\n`;
    msg += `\n_Live menu on MessMate: http://${window.location.host}/_`;

    navigator.clipboard.writeText(msg).then(() => {
      showToast('📋 WhatsApp broadcast copied to clipboard!');
    }).catch(() => {
      showToast('Could not copy automatically. Please select text manually.');
    });
  }

  // App Initialization
  async function init() {
    await fetchStats();
    handleRoute();
  }

  init();

})();
