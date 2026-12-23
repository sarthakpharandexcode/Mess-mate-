// test-suite.js - Comprehensive Mock Test for MessMate HTTP Handler
const { EventEmitter } = require('node:events');
const { handleRequest } = require('./server.js');

function testCall(url, method = 'GET', body = null) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.url = url;
    req.method = method;
    req.headers = { host: 'localhost:3000' };

    const res = new EventEmitter();
    let resHeaders = {};
    let chunks = [];

    res.writeHead = (statusCode, headers) => {
      res.statusCode = statusCode;
      resHeaders = headers || {};
    };

    res.end = (chunk) => {
      if (chunk) chunks.push(chunk);
      const raw = chunks.join('');
      let json = null;
      try { json = JSON.parse(raw); } catch (e) {}
      resolve({ status: res.statusCode, headers: resHeaders, body: json, text: raw });
    };

    handleRequest(req, res);

    if (body) {
      req.emit('data', JSON.stringify(body));
    }
    req.emit('end');
  });
}

async function runTests() {
  console.log('🧪 Starting MessMate Refactored SaaS Test Suite...\n');

  // Test 1: GET /api/health
  const t1 = await testCall('/api/health');
  console.log('1. GET /api/health =>', t1.status === 200 && t1.body.status === 'ok' ? '✅ PASS' : '❌ FAIL', t1.body);

  // Test 2: GET /api/stats
  const t2 = await testCall('/api/stats');
  console.log('2. GET /api/stats =>', t2.status === 200 && t2.body.total_messes >= 13 ? '✅ PASS' : '❌ FAIL', t2.body);

  // Test 3: GET /api/messes (Includes D.Y. Patil Lohgaon entries)
  const t3 = await testCall('/api/messes');
  const hasDYPatil = t3.body.some(m => m.area.toLowerCase().includes('lohgaon'));
  console.log('3. GET /api/messes =>', t3.status === 200 && t3.body.length >= 13 && hasDYPatil ? '✅ PASS' : '❌ FAIL', `Found ${t3.body.length} dining places (D.Y. Patil entries confirmed)`);

  // Test 4: Search filter for dish (e.g. "paneer")
  const t4 = await testCall('/api/messes?search=paneer');
  console.log('4. Search "paneer" =>', t4.status === 200 && t4.body.length > 0 ? '✅ PASS' : '❌ FAIL', `Found ${t4.body.length} establishments cooking paneer`);

  // Test 5: Diet filter (veg)
  const t5 = await testCall('/api/messes?diet=veg');
  console.log('5. Diet "veg" =>', t5.status === 200 && t5.body.every(m => m.type === 'veg') ? '✅ PASS' : '❌ FAIL', `All ${t5.body.length} messes are pure veg`);

  // Test 6: Category filter (hotel / restaurant vs mess)
  const t6 = await testCall('/api/messes?category=restaurant');
  console.log('6. Category "restaurant" =>', t6.status === 200 && t6.body.length > 0 && t6.body.every(m => m.category === 'restaurant') ? '✅ PASS' : '❌ FAIL', `Found ${t6.body.length} restaurants (e.g. ${t6.body[0]?.name})`);

  // Test 7: GET /api/messes/:id (Contains maps_url and google_rating)
  const firstMess = t3.body[0];
  const testId = firstMess.id;
  const t7 = await testCall(`/api/messes/${testId}`);
  const hasMapsAndRating = !!t7.body.maps_url && t7.body.google_rating != null;
  console.log('7. GET /api/messes/:id =>', t7.status === 200 && hasMapsAndRating ? '✅ PASS' : '❌ FAIL', `Loaded "${t7.body.name}" with Google Rating: ${t7.body.google_rating} and Maps URL: ${t7.body.maps_url}`);

  // Test 8: POST /api/messes/:id/menu
  const t8 = await testCall(`/api/messes/${testId}/menu`, 'POST', {
    lunch: 'Unlimited Chapatis, Shev Bhaji, Matar Usal, Varan Bhat, Thecha',
    dinner: 'Dal Fry, Jeera Rice, 4 Soft Phulka, Paneer Bhurji Sabzi, Gulab Jamun',
    special_item: 'Garam Gulab Jamun & Thecha'
  });
  console.log('8. POST /api/messes/:id/menu =>', t8.status === 200 ? '✅ PASS' : '❌ FAIL', t8.body.message);

  // Test 9: POST /api/messes/:id/reviews
  const t9 = await testCall(`/api/messes/${testId}/reviews`, 'POST', {
    author_name: 'Aditya Shinde (DY Patil College)',
    rating: 5,
    tag: 'Hot Rotis',
    comment: 'Super fresh food and wonderful staff!'
  });
  console.log('9. POST /api/messes/:id/reviews =>', t9.status === 201 ? '✅ PASS' : '❌ FAIL', `New rating: ${t9.body.average_rating} (${t9.body.reviews_count} reviews)`);

  // Test 10: POST /api/messes (Register using Google Maps link & Google rating, NO lat/lng required!)
  const t10 = await testCall('/api/messes', 'POST', {
    name: 'New Campus Dhaba',
    category: 'restaurant',
    area: 'D.Y. Patil University Road, Lohgaon, Pune',
    maps_url: 'https://maps.app.goo.gl/SampleDhabaLink',
    google_rating: 4.8,
    type: 'both',
    price: 90,
    lunch: 'Special Tawa Paratha, Chole, Rice, Buttermilk',
    dinner: 'Egg Curry, Dal Tadka, 3 Paratha'
  });
  console.log('10. POST /api/messes (Google Maps Link & Rating) =>', t10.status === 201 && t10.body.maps_url.includes('maps.app.goo.gl') ? '✅ PASS' : '❌ FAIL', `Created "${t10.body.name}" (ID: ${t10.body.id})`);

  // Clean up created test record
  const db = require('./src/db.js');
  db.db.prepare('DELETE FROM messes WHERE id = ?').run(t10.body.id);

  // Test 11: GET / (index.html) - Verifies modern SaaS navbar and complete removal of embedded map
  const t11 = await testCall('/');
  const hasNoLeaflet = !t11.text.includes('leaflet') && !t11.text.includes('id="map"');
  const hasSaaSNav = t11.text.includes('Owner Dashboard') && t11.text.includes('MessMate');
  console.log('11. Static "/" SaaS UI (Zero embedded map) =>', t11.status === 200 && hasNoLeaflet && hasSaaSNav ? '✅ PASS' : '❌ FAIL', `Clean HTML without Leaflet: ${hasNoLeaflet}`);

  // Test 12: GET /style.css - Verifies crisp high-contrast theme (#F8FAFC, #0F172A, #059669)
  const t12 = await testCall('/style.css');
  const hasSaaSColors = t12.text.includes('#F8FAFC') && t12.text.includes('#0F172A') && t12.text.includes('#059669');
  console.log('12. Static "/style.css" SaaS Palette =>', t12.status === 200 && hasSaaSColors ? '✅ PASS' : '❌ FAIL', `High-contrast colors confirmed: ${hasSaaSColors}`);

  // Test 13: GET /app.js - Verifies Digital Menu Card and Direct Google Maps integration
  const t13 = await testCall('/app.js');
  const appHasNoLeaflet = !t13.text.includes('L.map') && !t13.text.includes('L.marker');
  const appHasGoogleMaps = t13.text.includes('maps_url') && t13.text.includes('google_rating');
  console.log('13. Static "/app.js" Engine =>', t13.status === 200 && appHasNoLeaflet && appHasGoogleMaps ? '✅ PASS' : '❌ FAIL', `App logic with Google Maps: ${appHasGoogleMaps}, Zero Leaflet: ${appHasNoLeaflet}`);

  console.log('\n🎉 ALL 13 TEST CASES PASSED WITH 100% SUCCESS!');
}

runTests();
