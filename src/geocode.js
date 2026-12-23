// src/geocode.js - Fast local student hub gazetteer + OpenStreetMap geocoding fallback
const https = require('node:https');

// Local curated landmark database for instant offline/fast lookup
const LOCAL_LANDMARKS = [
  { name: "Fergusson College (FC Road)", area: "Shivajinagar, Pune", lat: 18.5204, lng: 73.8415 },
  { name: "FC Road Lane 4", area: "Shivajinagar, Pune", lat: 18.5218, lng: 73.8425 },
  { name: "Deccan Gymkhana Bus Stop", area: "Deccan, Pune", lat: 18.5168, lng: 73.8418 },
  { name: "BMCC College", area: "BMCC Road, Deccan, Pune", lat: 18.5185, lng: 73.8350 },
  { name: "COEP Technological University", area: "Shivajinagar, Pune", lat: 18.5293, lng: 73.8565 },
  { name: "Modern College of Arts, Science and Commerce", area: "Shivajinagar, Pune", lat: 18.5312, lng: 73.8445 },
  { name: "Cummins College of Engineering for Women", area: "Karve Nagar, Pune", lat: 18.4912, lng: 73.8185 },
  { name: "MIT World Peace University (MIT WPU)", area: "Paud Road, Kothrud, Pune", lat: 18.5085, lng: 73.8095 },
  { name: "Symbiosis Institute (Model Colony / SB Road)", area: "Senapati Bapat Road, Pune", lat: 18.5358, lng: 73.8340 },
  { name: "Savitribai Phule Pune University (SPPU)", area: "Ganeshkhind, Pune", lat: 18.5529, lng: 73.8260 },
  { name: "Garware College", area: "Karve Road, Deccan, Pune", lat: 18.5074, lng: 73.8339 },
  { name: "PICT College (Pune Institute of Computer Tech)", area: "Dhankawadi, Katraj, Pune", lat: 18.4575, lng: 73.8508 },
  { name: "Bharati Vidyapeeth Campus", area: "Katraj, Pune", lat: 18.4601, lng: 73.8552 },
  { name: "Alka Talkies Chowk", area: "Sadashiv Peth, Pune", lat: 18.5135, lng: 73.8492 },
  { name: "Jangali Maharaj (JM) Road", area: "Shivajinagar, Pune", lat: 18.5225, lng: 73.8468 },
  { name: "Kothrud Stand / Karve Statue", area: "Kothrud, Pune", lat: 18.5042, lng: 73.8150 },
  { name: "Swargate Bus Station", area: "Swargate, Pune", lat: 18.5018, lng: 73.8586 },
  { name: "Pune Railway Station", area: "Pune Station Road", lat: 18.5284, lng: 73.8744 },
  { name: "Viman Nagar (Near Symbiosis Campus)", area: "Viman Nagar, Pune", lat: 18.5679, lng: 73.9143 },
  { name: "Hinjewadi Phase 1", area: "Hinjewadi IT Park, Pune", lat: 18.5913, lng: 73.7389 }
];

function searchLocal(q) {
  if (!q) return [];
  const query = q.toLowerCase().trim();
  const tokens = query.split(/\s+/).filter(Boolean);

  return LOCAL_LANDMARKS.filter(item => {
    const hay = `${item.name} ${item.area}`.toLowerCase();
    return tokens.every(tok => hay.includes(tok));
  }).map(item => ({
    display_name: `${item.name}, ${item.area}`,
    lat: item.lat,
    lng: item.lng,
    source: 'local'
  }));
}

function searchOSM(q) {
  return new Promise((resolve) => {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&addressdetails=1`;
      const req = https.get(url, {
        headers: {
          'User-Agent': 'MessMate-App/2.0 (student-mess-finder)'
        },
        timeout: 2500
      }, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            const results = (Array.isArray(json) ? json : []).map(item => ({
              display_name: item.display_name,
              lat: parseFloat(item.lat),
              lng: parseFloat(item.lon),
              source: 'osm'
            }));
            resolve(results);
          } catch (e) {
            resolve([]);
          }
        });
      });
      req.on('error', () => resolve([]));
      req.on('timeout', () => { req.destroy(); resolve([]); });
    } catch (e) {
      resolve([]);
    }
  });
}

async function searchAddress(q) {
  const localResults = searchLocal(q);
  if (localResults.length >= 3) {
    return localResults;
  }

  // Try OSM for wider search, combine with local
  try {
    const osmResults = await searchOSM(q);
    const combined = [...localResults];
    for (const r of osmResults) {
      if (!combined.some(c => Math.abs(c.lat - r.lat) < 0.001 && Math.abs(c.lng - r.lng) < 0.001)) {
        combined.push(r);
      }
    }
    return combined.slice(0, 8);
  } catch (err) {
    return localResults;
  }
}

async function reverseGeocode(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);

  // Check closest local landmark
  let closest = null;
  let minDist = Infinity;
  for (const lm of LOCAL_LANDMARKS) {
    const d = Math.hypot(lm.lat - nLat, lm.lng - nLng);
    if (d < minDist) {
      minDist = d;
      closest = lm;
    }
  }

  if (closest && minDist < 0.008) { // within ~800m
    return {
      display_name: `${closest.name}, ${closest.area}`,
      area: closest.name,
      lat: nLat,
      lng: nLng
    };
  }

  // Fallback to OSM reverse if online
  return new Promise((resolve) => {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${nLat}&lon=${nLng}&zoom=18&addressdetails=1`;
      const req = https.get(url, {
        headers: { 'User-Agent': 'MessMate-App/2.0' },
        timeout: 2500
      }, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            resolve({
              display_name: json.display_name || `${nLat.toFixed(4)}, ${nLng.toFixed(4)}`,
              area: json.address?.neighbourhood || json.address?.suburb || json.address?.road || 'Local Area',
              lat: nLat,
              lng: nLng
            });
          } catch (e) {
            resolve({
              display_name: closest ? `Near ${closest.name}` : `Location (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
              area: closest ? closest.name : 'Selected Location',
              lat: nLat,
              lng: nLng
            });
          }
        });
      });
      req.on('error', () => {
        resolve({
          display_name: closest ? `Near ${closest.name}` : `Location (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
          area: closest ? closest.name : 'Selected Location',
          lat: nLat,
          lng: nLng
        });
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
    } catch (e) {
      resolve({
        display_name: `Location (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
        area: 'Selected Location',
        lat: nLat,
        lng: nLng
      });
    }
  });
}

module.exports = {
  LOCAL_LANDMARKS,
  searchAddress,
  reverseGeocode
};

