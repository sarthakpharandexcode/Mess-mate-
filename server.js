// server.js - Full-featured REST API & Static Server for MessMate
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const db = require('./src/db.js');
const geocode = require('./src/geocode.js');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// MIME types for static files
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

// Helper: send JSON response
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-cache'
  });
  res.end(JSON.stringify(data));
}

// Helper: parse incoming JSON request body
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) { // 1MB limit
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(body);
        resolve(parsed);
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

// Helper: serve static files
function serveStaticFile(req, res, pathname) {
  let safePath = pathname === '/' ? '/index.html' : pathname;
  // Prevent directory traversal
  const resolvedPath = path.join(PUBLIC_DIR, path.normalize(safePath));
  if (!resolvedPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for SPA hash routes or 404
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (readErr, content) => {
        if (readErr) {
          sendJson(res, 404, { error: 'Not Found' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache'
        });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(resolvedPath, (readErr, content) => {
      if (readErr) {
        sendJson(res, 500, { error: 'Error reading file' });
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.length,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
      });
      res.end(content);
    });
  });
}

// Main Request Handler
async function handleRequest(req, res) {
  const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost:3000'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }

  // API Routes
  if (pathname.startsWith('/api/')) {
    try {
      // Health check
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          status: 'ok',
          uptime: process.uptime(),
          version: '2.0.0',
          time: new Date().toISOString()
        });
      }

      // Stats
      if (pathname === '/api/stats' && method === 'GET') {
        const stats = db.getStats();
        return sendJson(res, 200, stats);
      }

      // Geocode address search
      if (pathname === '/api/geocode/search' && method === 'GET') {
        const q = parsedUrl.searchParams.get('q') || '';
        const results = await geocode.searchAddress(q);
        return sendJson(res, 200, results);
      }

      // Reverse geocode
      if (pathname === '/api/geocode/reverse' && method === 'GET') {
        const lat = parsedUrl.searchParams.get('lat');
        const lng = parsedUrl.searchParams.get('lng');
        if (!lat || !lng) {
          return sendJson(res, 400, { error: 'lat and lng parameters are required' });
        }
        const result = await geocode.reverseGeocode(lat, lng);
        return sendJson(res, 200, result);
      }

      // GET /api/messes - List messes with filters
      if (pathname === '/api/messes' && method === 'GET') {
        const filters = {
          search: parsedUrl.searchParams.get('search') || parsedUrl.searchParams.get('q') || '',
          category: parsedUrl.searchParams.get('category') || 'all',
          diet: parsedUrl.searchParams.get('diet') || 'all',
          meal: parsedUrl.searchParams.get('meal') || 'all',
          lat: parsedUrl.searchParams.get('lat') ? parseFloat(parsedUrl.searchParams.get('lat')) : null,
          lng: parsedUrl.searchParams.get('lng') ? parseFloat(parsedUrl.searchParams.get('lng')) : null,
          radius: parsedUrl.searchParams.get('radius') ? parseFloat(parsedUrl.searchParams.get('radius')) : null,
          sort: parsedUrl.searchParams.get('sort') || 'default',
          status: parsedUrl.searchParams.get('status') || 'all'
        };
        const messes = db.getAllMesses(filters);
        return sendJson(res, 200, messes);
      }

      // POST /api/messes - Create new mess / hotel
      if (pathname === '/api/messes' && method === 'POST') {
        const data = await parseJsonBody(req);
        if (!data.name || !data.name.trim()) {
          return sendJson(res, 400, { error: 'Dining / Mess name is required' });
        }
        const created = db.createMess(data);
        return sendJson(res, 201, created);
      }

      // Matches /api/messes/:id pattern
      const messIdMatch = pathname.match(/^\/api\/messes\/(\d+)(?:\/(menu|reviews))?$/);
      if (messIdMatch) {
        const id = parseInt(messIdMatch[1], 10);
        const subAction = messIdMatch[2]; // 'menu', 'reviews', or undefined

        // GET /api/messes/:id
        if (!subAction && method === 'GET') {
          const userLat = parsedUrl.searchParams.get('lat') ? parseFloat(parsedUrl.searchParams.get('lat')) : null;
          const userLng = parsedUrl.searchParams.get('lng') ? parseFloat(parsedUrl.searchParams.get('lng')) : null;
          const mess = db.getMessById(id, userLat, userLng);
          if (!mess) {
            return sendJson(res, 404, { error: 'Mess not found' });
          }
          return sendJson(res, 200, mess);
        }

        // PUT /api/messes/:id - Update profile
        if (!subAction && method === 'PUT') {
          const data = await parseJsonBody(req);
          const updated = db.updateMess(id, data);
          if (!updated) {
            return sendJson(res, 404, { error: 'Mess not found' });
          }
          return sendJson(res, 200, updated);
        }

        // POST /api/messes/:id/menu - Post or update today's menu
        if (subAction === 'menu' && method === 'POST') {
          const data = await parseJsonBody(req);
          const savedMenu = db.saveDailyMenu(id, data);
          const fullMess = db.getMessById(id);
          return sendJson(res, 200, {
            message: "Menu saved successfully",
            menu: savedMenu,
            mess: fullMess
          });
        }

        // GET /api/messes/:id/reviews
        if (subAction === 'reviews' && method === 'GET') {
          const mess = db.getMessById(id);
          if (!mess) return sendJson(res, 404, { error: 'Mess not found' });
          return sendJson(res, 200, mess.reviews || []);
        }

        // POST /api/messes/:id/reviews - Add review
        if (subAction === 'reviews' && method === 'POST') {
          const data = await parseJsonBody(req);
          if (!data.rating || data.rating < 1 || data.rating > 5) {
            return sendJson(res, 400, { error: 'Rating must be between 1 and 5' });
          }
          const reviewResult = db.addReview(id, data);
          return sendJson(res, 201, {
            message: 'Review added successfully',
            ...reviewResult
          });
        }
      }

      // Unmatched API route
      return sendJson(res, 404, { error: `Endpoint not found: ${method} ${pathname}` });

    } catch (err) {
      console.error(`[API Error] ${method} ${pathname}:`, err);
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }

  // Serve static files from public/
  serveStaticFile(req, res, pathname);
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`🍛 MessMate Server running at http://localhost:${PORT}`);
    console.log(`📡 REST API ready at http://localhost:${PORT}/api/messes`);
    console.log(`✨ Commercial Dining & Mess Discovery Platform active`);
    console.log(`====================================================`);
  });

  // Process handlers
  process.on('SIGINT', () => {
    console.log('\nShutting down MessMate server...');
    server.close(() => process.exit(0));
  });
}

module.exports = {
  server,
  handleRequest
};
