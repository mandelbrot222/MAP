// ════════════════════════════════════════════════════════════
// GLOBAL STATE (hoisted early so getStatus etc. can reference them safely)
// ════════════════════════════════════════════════════════════

var holdsData = {};   // populated by loadHoldsData() after fetch

// ════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════

var CONFIG = {
  sheetId: '17Wd6PeZnK_tur-Qv5E0UxMaVhWDRd1vuXIzeyQP_UGY',
  sheetGid: '2049600109',
  // New "Current Inventory" sheet columns (A=0 through Q=16)
  columns: {
    notes: 0,        // A: Note
    spaceId: 1,      // B: Space ID
    spaceType: 2,    // C: Space Type
    tenant: 3,       // D: Customer Name ("V" = vacant)
    boatWN: 4,       // E: Boat WN Number
    summerPrice: 5,  // F: Jun-Sept M2M
    winterPrice: 6,  // G: Oct-May M2M
    annualPrice: 7,  // H: Annual Price
    discountPrice: 8,// I: Discount Price
    interiorL: 9,    // J: Interior L
    interiorW: 10,   // K: Interior W
    openH: 11,       // L: Open H
    waterDepth: 12,  // M: Water Depth at 0
    // N (13) is blank spacer
    exteriorL: 14,   // O: Exterior L
    exteriorW: 15,   // P: Exterior W
    sqft: 16,        // Q: SQ FT
  },
  headerRow: 5,      // Row 6 in sheet = index 5 (0-based). Data starts at row 7 = index 6.

  // Marina bounds — lock the map to this area
  // Generous padding around the entire marina property
  maxBounds: [[47.2395, -122.5650], [47.2460, -122.5540]],

  // Initial view centered on DE dock (first mapped section)
  center: [47.2429, -122.5583],
  zoom: 18,

  colors: {
    occupied:   { fill: '#22c55e', stroke: '#16a34a', fillOpacity: 0.35 },
    vacant:     { fill: '#ef4444', stroke: '#dc2626', fillOpacity: 0.5 },
    held:       { fill: '#facc15', stroke: '#eab308', fillOpacity: 0.55 },
    unknown:    { fill: '#6b7280', stroke: '#4b5563', fillOpacity: 0.15 },
    commercial: { fill: '#94a3b8', stroke: '#64748b', fillOpacity: 0.08 },
  },
  refreshInterval: 5 * 60 * 1000,

  // ── Holds (soft reservations) ──
  holdsGid: '1770394780',
  holdsPostUrl: 'https://script.google.com/macros/s/AKfycbzWP2rqCJ-6UIuV8oZlMtNqpgrVpbzTYdYPJ50bNGU6YUngvlBU1moSWLkXH_Es6uJN3g/exec',
  holdDays: 3,

  // ── Fuel prices (gas/diesel) ──
  // Paste the deployed fuel Apps Script /exec URL here once it's set up.
  // Until then the panel shows the default prices below and editing is disabled.
  fuelApiUrl: 'https://script.google.com/macros/s/AKfycbwMCWXlEw6cMvcDj5VXH734U-5e0XA7TUVPGgndXW9-Y03BBS8onFYBmCqxWkpfj_50/exec',
  fuelDefaults: { gas: '6.89', diesel: '6.29' },
};

// Section definitions
var SECTIONS = [
  { id: 'da', name: 'DA Dock', prefix: 'DA', sectionName: 'DA Dock', count: 24, hasPolygons: true },
  { id: 'db', name: 'DB Dock', prefix: 'DB', sectionName: 'DB Dock', count: 7, hasPolygons: true },
  { id: 'dc', name: 'DC Dock', prefix: 'DC', sectionName: 'DC Dock', count: 14, hasPolygons: true },
  { id: 'dd', name: 'DD Dock', prefix: 'DD', sectionName: 'DD Dock', count: 18, hasPolygons: true },
  { id: 'de', name: 'DE Dock', prefix: 'DE', count: 49, hasPolygons: true },
  { id: 'na', name: 'NA Dock', prefix: 'NA', sectionName: 'NA Dock', count: 15, hasPolygons: true },
  { id: 'nc', name: 'NC Dock', prefix: 'NC', sectionName: 'NC Dock', count: 2, hasPolygons: true },
  { id: 'wn1', name: 'WN1 Dock', prefix: 'WN1', sectionName: 'WN1 Dock', count: 21, hasPolygons: true },
  { id: 'wn2', name: 'WN2 Dock', prefix: 'WN2', sectionName: 'WN2 Dock', count: 22, hasPolygons: true },
  { id: 'wn3', name: 'WN3 Dock', prefix: 'WN3', sectionName: 'WN3 Dock', count: 21, hasPolygons: true },
  { id: 'ss7', name: 'SS7', prefix: 'SS7', sectionName: 'Surfside 7', count: 8, hasPolygons: true },
  { id: 'micc', name: 'MICC', prefix: 'MICC', count: 2, hasPolygons: true },
  { id: 'm', name: 'M', prefix: 'M', sectionName: 'Building M', count: 45, hasPolygons: true },
  { id: 'di', name: 'DI', prefix: 'DI', sectionName: 'DI Garages', count: 91, hasPolygons: true },
  { id: 'nml', name: 'NM Large', prefix: 'NM', sectionName: 'NM Large', count: 74, hasPolygons: true },
  { id: 'nms', name: 'NM Small', prefix: 'NM', sectionName: 'NM Small', count: 73, hasPolygons: true },
  { id: 'ocs', name: 'OCS', prefix: 'OCS', sectionName: 'OCS', count: 8, hasPolygons: true },
  { id: 'os', name: 'OS', prefix: 'OS', sectionName: 'Outside Storage', count: 27, hasPolygons: true },
];

// ════════════════════════════════════════════════════════════
// INVENTORY INDEX
// ════════════════════════════════════════════════════════════

var inventoryIndex = {};
INVENTORY.forEach(function(item) {
  var key = item.a.replace(/\s*\(.*?\)/, '').replace(/-/g, ' ').trim().toUpperCase();
  inventoryIndex[key] = item;
  var noZero = key.replace(/(\D)(0+)(\d)/g, '$1$3');
  if (noZero !== key) inventoryIndex[noZero] = item;
});

function getInventory(spaceName) {
  var key = spaceName.replace(/-/g, ' ').trim().toUpperCase();
  return inventoryIndex[key] || inventoryIndex[key.replace(/(\D)(0+)(\d)/g, '$1$3')] || null;
}

// ════════════════════════════════════════════════════════════
// MAP INIT — locked to marina bounds
// ════════════════════════════════════════════════════════════

var map = L.map('map', {
  center: CONFIG.center,
  zoom: CONFIG.zoom,
  zoomControl: false,
  maxZoom: 22,
  minZoom: 15,
  maxBounds: L.latLngBounds(CONFIG.maxBounds),
  maxBoundsViscosity: 1.0,  // hard lock — can't pan outside at all
  // ── Rotation (Leaflet.Rotate plugin) ──
  // bearing: 90 = N→right, E→bottom, S→left, W→top
  rotate: true,
  bearing: 90,
  rotateControl: false,
});

L.control.zoom({ position: 'bottomright' }).addTo(map);

// Esri satellite - base layer (used outside the marina property and as fallback)
var satelliteLayer = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  { maxZoom: 22, maxNativeZoom: 19, attribution: '' }
).addTo(map);

// Drone orthomosaic - high-res overlay limited to marina property.
// Tiles built from June 2025 DroneDeploy export, z17-z21 native; z22 upscales.
var droneLayer = L.tileLayer(
  'tiles-new/{z}/{x}/{y}.png',
  {
    maxZoom: 22,
    maxNativeZoom: 21,
    minNativeZoom: 17,
    minZoom: 15,
    bounds: L.latLngBounds([47.240217, -122.560943], [47.245374, -122.555647]),
    opacity: 1.0,
    attribution: 'Drone imagery (c) Narrows Marina / DroneDeploy',
    errorTileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
  }
).addTo(map);

// GeoJSON layers
var spacesLayer = null;
var labelsLayer = L.layerGroup().addTo(map);
var allSpaceLayers = {};
var spaceData = {};
var geoFeatures = (ALL_GEOJSON.features || []).filter(function (f) { return !(f.properties && f.properties.Exclude); });

// ─── Landmark road labels (19th St) ───
// Road outline corners (lat, lon)
var ROAD_19TH_CORNERS = {
  NW: [47.242739, -122.557871],
  NE: [47.242714, -122.554023],
  SE: [47.242643, -122.554023],
  SW: [47.242677, -122.557976]
};
// Centerline endpoints = midpoints of W and E edges
var ROAD_19TH_W = [
  (ROAD_19TH_CORNERS.NW[0] + ROAD_19TH_CORNERS.SW[0]) / 2,
  (ROAD_19TH_CORNERS.NW[1] + ROAD_19TH_CORNERS.SW[1]) / 2
];
var ROAD_19TH_E = [
  (ROAD_19TH_CORNERS.NE[0] + ROAD_19TH_CORNERS.SE[0]) / 2,
  (ROAD_19TH_CORNERS.NE[1] + ROAD_19TH_CORNERS.SE[1]) / 2
];
var ROAD_19TH_MIN_ZOOM = 18;
var road19thLabels = L.layerGroup();
var road19thAdded = false;

function placeRoad19thLabels() {
  road19thLabels.clearLayers();
  // Screen-pixel angle for the road direction (west -> east)
  var ws = map.latLngToContainerPoint(ROAD_19TH_W);
  var es = map.latLngToContainerPoint(ROAD_19TH_E);
  var angleDeg = Math.atan2(es.y - ws.y, es.x - ws.x) * 180 / Math.PI;
  // Place 3 labels at 20%, 50%, 80% of the centerline
  [0.20, 0.50, 0.80].forEach(function(f) {
    var lat = ROAD_19TH_W[0] + f * (ROAD_19TH_E[0] - ROAD_19TH_W[0]);
    var lon = ROAD_19TH_W[1] + f * (ROAD_19TH_E[1] - ROAD_19TH_W[1]);
    var html =
      '<div style="color:#fff;font-size:14px;font-weight:700;letter-spacing:1.5px;' +
      'text-shadow:0 0 4px #000,0 0 2px #000,0 0 6px #000;' +
      'white-space:nowrap;text-align:center;pointer-events:none;' +
      'transform:rotate(' + angleDeg.toFixed(2) + 'deg);transform-origin:center;">' +
      'S 19TH ST</div>';
    var marker = L.marker([lat, lon], {
      icon: L.divIcon({
        className: 'road-label-19th',
        html: html,
        iconSize: [140, 18],
        iconAnchor: [70, 9]
      }),
      interactive: false,
      keyboard: false
    });
    road19thLabels.addLayer(marker);
  });
}

function updateRoad19thLabels() {
  if (map.getZoom() >= ROAD_19TH_MIN_ZOOM) {
    if (!road19thAdded) {
      road19thLabels.addTo(map);
      road19thAdded = true;
    }
    placeRoad19thLabels();
  } else if (road19thAdded) {
    map.removeLayer(road19thLabels);
    road19thAdded = false;
  }
}

map.on('zoomend', updateRoad19thLabels);
map.on('moveend', function() { if (road19thAdded) placeRoad19thLabels(); });
// Initial placement
updateRoad19thLabels();

// ─── Landmark road labels (91st Ave) ───
// Polyline points along the road (lat, lon). The road is curved, so we use a
// segmented polyline rather than two endpoints.
var ROAD_91ST_POINTS = [
  [47.242681, -122.557842],
  [47.241566, -122.558727],
  [47.241352, -122.558827],
  [47.241203, -122.558874],
  [47.241062, -122.558942],
  [47.240893, -122.559038],
  [47.240743, -122.559134],
  [47.240478, -122.559292]
];
var ROAD_91ST_MIN_ZOOM = 18;
var road91stLabels = L.layerGroup();
var road91stAdded = false;

// Given t in [0,1], find the position along the polyline (by cumulative
// SCREEN-PIXEL distance, so labels stay visually evenly spaced as you zoom)
// and the local segment direction.
function findRoad91stPositionAt(t) {
  var screen = ROAD_91ST_POINTS.map(function(p) { return map.latLngToContainerPoint(p); });
  var dists = [0];
  for (var i = 1; i < screen.length; i++) {
    var dx = screen[i].x - screen[i-1].x;
    var dy = screen[i].y - screen[i-1].y;
    dists.push(dists[i-1] + Math.sqrt(dx*dx + dy*dy));
  }
  var total = dists[dists.length - 1];
  if (total === 0) return null;
  var target = t * total;
  for (var j = 1; j < dists.length; j++) {
    if (dists[j] >= target) {
      var segT = (dists[j] === dists[j-1]) ? 0 : (target - dists[j-1]) / (dists[j] - dists[j-1]);
      var p0 = ROAD_91ST_POINTS[j-1], p1 = ROAD_91ST_POINTS[j];
      var lat = p0[0] + segT * (p1[0] - p0[0]);
      var lon = p0[1] + segT * (p1[1] - p0[1]);
      var dx = screen[j].x - screen[j-1].x;
      var dy = screen[j].y - screen[j-1].y;
      var angle = Math.atan2(dy, dx) * 180 / Math.PI;
      // Flip 180 to keep text right-side up
      if (angle > 90) angle -= 180;
      else if (angle < -90) angle += 180;
      return { lat: lat, lon: lon, angle: angle };
    }
  }
  return null;
}

function placeRoad91stLabels() {
  road91stLabels.clearLayers();
  [0.20, 0.50, 0.80].forEach(function(t) {
    var pos = findRoad91stPositionAt(t);
    if (!pos) return;
    var html =
      '<div style="color:#fff;font-size:14px;font-weight:700;letter-spacing:1.5px;' +
      'text-shadow:0 0 4px #000,0 0 2px #000,0 0 6px #000;' +
      'white-space:nowrap;text-align:center;pointer-events:none;' +
      'transform:rotate(' + pos.angle.toFixed(2) + 'deg);transform-origin:center;">' +
      '91ST AVE</div>';
    var marker = L.marker([pos.lat, pos.lon], {
      icon: L.divIcon({
        className: 'road-label-91st',
        html: html,
        iconSize: [120, 18],
        iconAnchor: [60, 9]
      }),
      interactive: false,
      keyboard: false
    });
    road91stLabels.addLayer(marker);
  });
}

function updateRoad91stLabels() {
  if (map.getZoom() >= ROAD_91ST_MIN_ZOOM) {
    if (!road91stAdded) {
      road91stLabels.addTo(map);
      road91stAdded = true;
    }
    placeRoad91stLabels();
  } else if (road91stAdded) {
    map.removeLayer(road91stLabels);
    road91stAdded = false;
  }
}

map.on('zoomend', updateRoad91stLabels);
map.on('moveend', function() { if (road91stAdded) placeRoad91stLabels(); });
updateRoad91stLabels();

// ─── Area label: Winter Storage ───
var WINTER_STORAGE_POINTS = [
  [47.242583, -122.557234],  // Point 1
  [47.241559, -122.558017]   // Point 2
];
var WINTER_STORAGE_MIN_ZOOM = 18;
var winterStorageLabel = L.layerGroup();
var winterStorageAdded = false;

function placeWinterStorageLabel() {
  winterStorageLabel.clearLayers();
  var p1 = WINTER_STORAGE_POINTS[0];
  var p2 = WINTER_STORAGE_POINTS[1];
  var midLat = (p1[0] + p2[0]) / 2;
  var midLon = (p1[1] + p2[1]) / 2;
  var s1 = map.latLngToContainerPoint(p1);
  var s2 = map.latLngToContainerPoint(p2);
  var angle = Math.atan2(s2.y - s1.y, s2.x - s1.x) * 180 / Math.PI;
  if (angle > 90) angle -= 180;
  else if (angle < -90) angle += 180;
  var html =
    '<div style="color:#fff;font-size:16px;font-weight:600;font-style:italic;letter-spacing:1px;' +
    'text-shadow:0 0 4px #000,0 0 2px #000,0 0 6px #000;' +
    'white-space:nowrap;text-align:center;pointer-events:none;' +
    'transform:rotate(' + angle.toFixed(2) + 'deg);transform-origin:center;">' +
    'Winter Storage</div>';
  var marker = L.marker([midLat, midLon], {
    icon: L.divIcon({
      className: 'area-label-winter-storage',
      html: html,
      iconSize: [180, 20],
      iconAnchor: [90, 10]
    }),
    interactive: false,
    keyboard: false
  });
  winterStorageLabel.addLayer(marker);
}

function updateWinterStorageLabel() {
  if (map.getZoom() >= WINTER_STORAGE_MIN_ZOOM) {
    if (!winterStorageAdded) {
      winterStorageLabel.addTo(map);
      winterStorageAdded = true;
    }
    placeWinterStorageLabel();
  } else if (winterStorageAdded) {
    map.removeLayer(winterStorageLabel);
    winterStorageAdded = false;
  }
}

map.on('zoomend', updateWinterStorageLabel);
map.on('moveend', function() { if (winterStorageAdded) placeWinterStorageLabel(); });
updateWinterStorageLabel();

// ─── Building label: BH 19 (Boathouse 19 Restaurant) ───
var BH19_CORNERS = {
  NW: [47.244016, -122.556380],
  SW: [47.243830, -122.556503],
  SE: [47.243764, -122.556316],
  NE: [47.243948, -122.556171]
};
var BH19_MIN_ZOOM = 18;
var bh19Label = L.layerGroup();
var bh19Added = false;

function placeBH19Label() {
  bh19Label.clearLayers();
  var c = BH19_CORNERS;
  var centerLat = (c.NW[0] + c.SW[0] + c.SE[0] + c.NE[0]) / 4;
  var centerLon = (c.NW[1] + c.SW[1] + c.SE[1] + c.NE[1]) / 4;
  // Short axis: midpoint of W edge (NW-SW) to midpoint of E edge (NE-SE).
  // Building is taller than wide, so short axis runs roughly east-west.
  var wMid = [(c.NW[0] + c.SW[0]) / 2, (c.NW[1] + c.SW[1]) / 2];
  var eMid = [(c.NE[0] + c.SE[0]) / 2, (c.NE[1] + c.SE[1]) / 2];
  var s1 = map.latLngToContainerPoint(wMid);
  var s2 = map.latLngToContainerPoint(eMid);
  var angle = Math.atan2(s2.y - s1.y, s2.x - s1.x) * 180 / Math.PI;
  if (angle > 90) angle -= 180;
  else if (angle < -90) angle += 180;
  var html =
    '<div style="color:#fff;font-size:13px;font-weight:700;letter-spacing:1px;' +
    'text-shadow:0 0 4px #000,0 0 2px #000,0 0 6px #000;' +
    'white-space:nowrap;text-align:center;pointer-events:none;' +
    'transform:rotate(' + angle.toFixed(2) + 'deg);transform-origin:center;">' +
    'BH 19</div>';
  var marker = L.marker([centerLat, centerLon], {
    icon: L.divIcon({
      className: 'building-label-bh19',
      html: html,
      iconSize: [100, 18],
      iconAnchor: [50, 9]
    }),
    interactive: false,
    keyboard: false
  });
  bh19Label.addLayer(marker);
}

function updateBH19Label() {
  if (map.getZoom() >= BH19_MIN_ZOOM) {
    if (!bh19Added) {
      bh19Label.addTo(map);
      bh19Added = true;
    }
    placeBH19Label();
  } else if (bh19Added) {
    map.removeLayer(bh19Label);
    bh19Added = false;
  }
}

map.on('zoomend', updateBH19Label);
map.on('moveend', function() { if (bh19Added) placeBH19Label(); });
updateBH19Label();

// ─── Shared helper: place an italic 2-point area label with dynamic fit check ───
// Estimates text width as chars * (0.55*fontSize + letterSpacing). If the
// screen-pixel distance between the two points is less than the text width,
// the label is omitted (so it doesn't render outside its area).
function estimateLabelWidth(text, fontSizePx, letterSpacingPx) {
  return text.length * (fontSizePx * 0.55 + letterSpacingPx);
}

function placeAreaLabel(layerGroup, p1, p2, text, fontSize, letterSpacing) {
  layerGroup.clearLayers();
  var s1 = map.latLngToContainerPoint(p1);
  var s2 = map.latLngToContainerPoint(p2);
  var lineLength = Math.sqrt(Math.pow(s2.x - s1.x, 2) + Math.pow(s2.y - s1.y, 2));
  var textWidth = estimateLabelWidth(text, fontSize, letterSpacing);
  // Need at least ~85% of text width on screen between the points (small overflow OK).
  if (lineLength < textWidth * 0.85) return;
  var midLat = (p1[0] + p2[0]) / 2;
  var midLon = (p1[1] + p2[1]) / 2;
  var angle = Math.atan2(s2.y - s1.y, s2.x - s1.x) * 180 / Math.PI;
  if (angle > 90) angle -= 180;
  else if (angle < -90) angle += 180;
  var iconW = Math.max(80, Math.ceil(textWidth + 30));
  var iconH = Math.ceil(fontSize + 6);
  var html =
    '<div style="color:#fff;font-size:' + fontSize + 'px;font-weight:600;font-style:italic;' +
    'letter-spacing:' + letterSpacing + 'px;' +
    'text-shadow:0 0 4px #000,0 0 2px #000,0 0 6px #000;' +
    'white-space:nowrap;text-align:center;pointer-events:none;' +
    'transform:rotate(' + angle.toFixed(2) + 'deg);transform-origin:center;">' +
    text + '</div>';
  var marker = L.marker([midLat, midLon], {
    icon: L.divIcon({
      className: 'area-label',
      html: html,
      iconSize: [iconW, iconH],
      iconAnchor: [iconW / 2, iconH / 2]
    }),
    interactive: false,
    keyboard: false
  });
  layerGroup.addLayer(marker);
}

// ─── Area label: Waterfront Venue ───
var WATERFRONT_VENUE_POINTS = [
  [47.243257, -122.557361],  // Point 1
  [47.243301, -122.556876]   // Point 2
];
var WATERFRONT_VENUE_MIN_ZOOM = 18;
var waterfrontVenueLabel = L.layerGroup();
var waterfrontVenueAdded = false;

function placeWaterfrontVenueLabel() {
  placeAreaLabel(waterfrontVenueLabel, WATERFRONT_VENUE_POINTS[0], WATERFRONT_VENUE_POINTS[1],
                 'Waterfront Venue', 16, 1);
}
function updateWaterfrontVenueLabel() {
  if (map.getZoom() >= WATERFRONT_VENUE_MIN_ZOOM) {
    if (!waterfrontVenueAdded) { waterfrontVenueLabel.addTo(map); waterfrontVenueAdded = true; }
    placeWaterfrontVenueLabel();
  } else if (waterfrontVenueAdded) {
    map.removeLayer(waterfrontVenueLabel);
    waterfrontVenueAdded = false;
  }
}
map.on('zoomend', updateWaterfrontVenueLabel);
map.on('moveend', function() { if (waterfrontVenueAdded) placeWaterfrontVenueLabel(); });
updateWaterfrontVenueLabel();

// ─── Area label: Bait and Tackle ───
var BAIT_TACKLE_POINTS = [
  [47.243721, -122.556690],  // Point 4
  [47.243705, -122.556451]   // Point 5
];
var BAIT_TACKLE_MIN_ZOOM = 18;
var baitTackleLabel = L.layerGroup();
var baitTackleAdded = false;

function placeBaitTackleLabel() {
  placeAreaLabel(baitTackleLabel, BAIT_TACKLE_POINTS[0], BAIT_TACKLE_POINTS[1],
                 'Bait and Tackle', 14, 1);
}
function updateBaitTackleLabel() {
  if (map.getZoom() >= BAIT_TACKLE_MIN_ZOOM) {
    if (!baitTackleAdded) { baitTackleLabel.addTo(map); baitTackleAdded = true; }
    placeBaitTackleLabel();
  } else if (baitTackleAdded) {
    map.removeLayer(baitTackleLabel);
    baitTackleAdded = false;
  }
}
map.on('zoomend', updateBaitTackleLabel);
map.on('moveend', function() { if (baitTackleAdded) placeBaitTackleLabel(); });
updateBaitTackleLabel();


// ════════════════════════════════════════════════════════════
// GOOGLE SHEET DATA
// ════════════════════════════════════════════════════════════

function loadSheetData() {
  document.getElementById('last-updated').textContent = 'Refreshing...';
  var url = 'https://docs.google.com/spreadsheets/d/' + CONFIG.sheetId + '/export?format=csv&gid=' + CONFIG.sheetGid;
  fetch(url).then(function(resp) {
    if (!resp.ok) throw new Error(resp.status);
    return resp.text();
  }).then(function(csv) {
    parseCSV(csv);
    renderSpaces();
    updateCounts();
    document.getElementById('last-updated').textContent = 'Updated ' + new Date().toLocaleTimeString();
  }).catch(function(e) {
    console.warn('Sheet fetch failed:', e);
    document.getElementById('last-updated').textContent = 'Sheet unavailable';
    renderSpaces();
    updateCounts();
  });
}

function parseCSV(csv) {
  var rows = csv.split('\n').map(function(row) {
    var fields = [], cur = '', inQ = false;
    for (var i = 0; i < row.length; i++) {
      var ch = row[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { fields.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    fields.push(cur.trim());
    return fields;
  });
  spaceData = {};
  var c = CONFIG.columns;
  // Skip rows before data (rows 1-5 are notes, row 6 is headers, data starts row 7 = index 6)
  var startRow = (CONFIG.headerRow || 0) + 1;
  for (var i = startRow; i < rows.length; i++) {
    var r = rows[i];
    var spaceId = (r[c.spaceId] || '').trim();
    if (!spaceId) continue;
    // Skip any row that doesn't look like a valid space ID
    // Valid IDs: DA-1, DI-01, NM-001, M12, OS 0, OCS 3, SS7-1, WN1-1, MICC-1, NC-1
    if (!spaceId.match(/^[A-Z]{1,4}\d?[\s-]\d/i) && !spaceId.match(/^M\d+$/i)) continue;

    var id = normalizeId(spaceId);
    var tenant = (r[c.tenant] || '').trim();
    // "V" in customer name means vacant
    var isVacant = (tenant === 'V' || tenant === 'v');
    var status = isVacant ? 'vacant' : (tenant ? 'occupied' : '');

    spaceData[id] = {
      status: status,
      tenant: isVacant ? '' : tenant,
      notes: (r[c.notes] || '').trim(),
      spaceType: (r[c.spaceType] || '').trim(),
      boatWN: (r[c.boatWN] || '').trim(),
      summerPrice: (r[c.summerPrice] || '').replace(/[$,]/g, '').trim(),
      winterPrice: (r[c.winterPrice] || '').replace(/[$,]/g, '').trim(),
      annualPrice: (r[c.annualPrice] || '').replace(/[$,]/g, '').trim(),
      discountPrice: (r[c.discountPrice] || '').replace(/[$,]/g, '').trim(),
      interiorL: (r[c.interiorL] || '').trim(),
      interiorW: (r[c.interiorW] || '').trim(),
      openH: (r[c.openH] || '').trim(),
      waterDepth: (r[c.waterDepth] || '').trim(),
      sqft: (r[c.sqft] || '').trim(),
    };
  }
}

function normalizeId(id) {
  // Normalize space IDs so sheet format (DA-1, DI-01, M12) matches GeoJSON format (DA 01, DI 01, M 12)
  var n = id.toUpperCase().replace(/\s+/g, ' ').trim();
  // Replace dashes with spaces: DA-1 -> DA 1
  n = n.replace(/-/g, ' ');
  // Pad single digits: DA 1 -> DA 01 (but not already-padded ones like DI 01 or 3-digit NM 001)
  n = n.replace(/^([A-Z]+\d*)\s+(\d)$/, '$1 0$2');
  return n;
}

// ════════════════════════════════════════════════════════════
// RENDERING
// ════════════════════════════════════════════════════════════

function getStatus(spaceName) {
  var id = normalizeId(spaceName);
  var d = spaceData[id];
  // Occupied wins over held — if a lease was signed, the hold is moot.
  if (d && d.status === 'occupied') return 'occupied';
  // Held overrides vacant.
  if (holdsData[id]) return 'held';
  if (d && d.status === 'vacant') return 'vacant';
  return null;
}

// ─── Visibility state ───
// Default: nothing visible. Polygons show only when:
//   (a) the user toggles a section in the left nav (multi-select), or
//   (b) the user types a variant of "vacant" in the search bar (all vacant), or
//   (c) the user clicks a specific space in the search dropdown.
// Search modes override section toggles.
var activeSections = {};
var searchMode = null;       // null | 'vacant' | 'specific'
var specificSpaceId = null;

function featureInSection(feature, section) {
  var name = (feature.properties['Space Name'] || '').toUpperCase();
  var sectionProp = (feature.properties.Section || '').trim();
  if (section.sectionName) return sectionProp === section.sectionName;
  return name.indexOf(section.prefix) === 0;
}

function isVisible(feature) {
  var name = feature.properties['Space Name'] || '';
  var id = normalizeId(name);
  // Never show landmarks/commercial via this system.
  if (feature.properties.Commercial || feature.properties.Section === 'Landmark') return false;
  // Manager View shows everything except landmarks/commercial.
  if (typeof managerViewActive !== 'undefined' && managerViewActive) return true;
  if (searchMode === 'specific') return id === specificSpaceId;
  if (searchMode === 'vacant') { var s = getStatus(name); return s === 'vacant' || s === 'held'; }
  for (var sid in activeSections) {
    if (!activeSections[sid]) continue;
    var section = null;
    for (var k = 0; k < SECTIONS.length; k++) { if (SECTIONS[k].id === sid) { section = SECTIONS[k]; break; } }
    if (section && featureInSection(feature, section)) return true;
  }
  return false;
}

function refreshVisibility() {
  if (!spacesLayer) return;
  spacesLayer.setStyle(getStyle);
  // Disable interactivity for hidden polygons so they don't catch mouse events.
  spacesLayer.eachLayer(function(layer) {
    var vis = isVisible(layer.feature);
    if (layer._path) layer._path.style.pointerEvents = vis ? '' : 'none';
  });
  // Rebuild labels — only for visible polygons.
  labelsLayer.clearLayers();
  geoFeatures.forEach(function(feature) {
    if (!isVisible(feature)) return;
    var name = feature.properties['Space Name'] || '';
    if (!name || name.indexOf('Sign') >= 0) return;
    var id = normalizeId(name);
    var layer = allSpaceLayers[id];
    if (!layer || !layer.getBounds) return;
    var center = layer.getBounds().getCenter();
    var label = L.marker(center, {
      icon: L.divIcon({
        className: '',
        html: '<div style="color:#fff;font-size:9px;font-weight:700;text-shadow:0 0 4px #000,0 0 2px #000;white-space:nowrap;text-align:center;pointer-events:none;">' + name + '</div>',
        iconSize: [70, 14], iconAnchor: [35, 7],
      }),
      interactive: false,
    });
    labelsLayer.addLayer(label);
  });
}

function getStyle(feature) {
  if (!isVisible(feature)) {
    // Fully invisible; pointer-events disabled in refreshVisibility().
    return { fillColor: 'transparent', color: 'transparent', weight: 0, fillOpacity: 0, opacity: 0 };
  }
  // Commercial / landmark would have been excluded by isVisible, but keep
  // the styling branch for safety in case isVisible is bypassed.
  if (feature.properties.Commercial || feature.properties.Section === 'Commercial' || feature.properties.Section === 'Landmark') {
    var cc = CONFIG.colors.commercial;
    return { fillColor: cc.fill, color: cc.stroke, weight: 1.5, fillOpacity: cc.fillOpacity, opacity: 0.6 };
  }
  // Status comes from the live sheet; missing -> unknown.
  var status = getStatus(feature.properties['Space Name'] || '') || 'unknown';
  var c = CONFIG.colors[status] || CONFIG.colors.unknown;
  return { fillColor: c.fill, color: c.stroke, weight: 2, fillOpacity: c.fillOpacity, opacity: 0.8 };
}

function buildPopup(feature) {
  var props = feature.properties;
  var name = props['Space Name'] || 'Unknown';
  var id = normalizeId(name);
  var sheet = spaceData[id] || {};
  var inv = getInventory(name);

  // Status comes ONLY from the live sheet. If the sheet fetch fails or this
  // space isn't in the sheet, render as unknown (NO DATA).
  var status = getStatus(name) || 'unknown';

  // Commercial buildings show COMMERCIAL label instead of occupancy
  var isCommercial = feature.properties.Commercial || feature.properties.Section === 'Commercial' || feature.properties.Section === 'Landmark';
  var statusLabel;
  if (isCommercial) statusLabel = 'COMMERCIAL';
  else if (status === 'occupied') statusLabel = 'OCCUPIED';
  else if (status === 'held') statusLabel = 'ON HOLD';
  else if (status === 'vacant') statusLabel = 'VACANT';
  else statusLabel = 'NO DATA';
  if (isCommercial) status = 'commercial';
  var html = '<div class="popup-content"><h3>' + name + '</h3>';
  // Show space type from sheet (e.g., BH, Uncovered, Covered, Locker)
  if (sheet.spaceType) html += '<div class="popup-section">' + sheet.spaceType + '</div>';
  else if (inv) html += '<div class="popup-section">' + inv.s + '</div>';
  html += '<span class="popup-status ' + status + '">' + statusLabel + '</span><table>';

  // Tenant — ONLY from the live sheet. If the sheet fetch fails, no tenant shown.
  var tenant = sheet.tenant || '';
  if (tenant) html += '<tr><td>Tenant</td><td>' + tenant + '</td></tr>';

  // Boat WN from sheet
  if (sheet.boatWN) html += '<tr><td>Boat WN</td><td>' + sheet.boatWN + '</td></tr>';

  // Dimensions — prefer sheet data, fall back to GeoJSON props, then INVENTORY
  var len = sheet.interiorL || (inv && inv.rl) || props.Length;
  var wid = sheet.interiorW || (inv && inv.rw) || props.Width;
  var hgt = sheet.openH || (inv && inv.oh) || props.Height;
  var dep = sheet.waterDepth || (inv && inv.d) || props.Depth;
  var sqft = sheet.sqft || (inv && inv.sf);

  if (len) html += '<tr><td>Length</td><td>' + len + (len.indexOf("'") < 0 ? "'" : '') + '</td></tr>';
  if (wid) html += '<tr><td>Width</td><td>' + wid + (wid.indexOf("'") < 0 ? "'" : '') + '</td></tr>';
  if (hgt) html += '<tr><td>Height</td><td>' + hgt + (hgt.indexOf("'") < 0 && hgt !== 'Open' ? "'" : '') + '</td></tr>';
  if (dep) html += '<tr><td>Depth</td><td>' + dep + (dep.indexOf("'") < 0 ? "'" : '') + '</td></tr>';
  if (sqft) html += '<tr><td>Sq Ft</td><td>' + sqft + '</td></tr>';

  // Pricing — prefer sheet data, fall back to INVENTORY
  var annual = sheet.annualPrice || (inv && inv.ap);
  var discount = sheet.discountPrice;
  var summer = sheet.summerPrice || (inv && inv.sp);
  var winter = sheet.winterPrice || (inv && inv.wp);

  if (annual) html += '<tr><td>Annual</td><td>$' + parseFloat(annual).toFixed(2) + '/mo</td></tr>';
  if (discount) html += '<tr><td>Discount</td><td>$' + parseFloat(discount).toFixed(2) + '/mo</td></tr>';
  if (!annual && summer) html += '<tr><td>Summer</td><td>$' + parseFloat(summer).toFixed(2) + '/mo</td></tr>';
  if (!annual && winter) html += '<tr><td>Winter</td><td>$' + parseFloat(winter).toFixed(2) + '/mo</td></tr>';

  // Notes from sheet
  if (sheet.notes) html += '<tr><td>Note</td><td style="font-size:11px">' + sheet.notes + '</td></tr>';
  if (inv && inv.l && !sheet.notes) html += '<tr><td>Note</td><td style="font-size:11px">' + inv.l + '</td></tr>';

  // Hold details (when this space is currently held)
  var hold = holdsData[id];
  if (status === 'held' && hold) {
    html += '<tr><td>Held by</td><td>' + escapeHtml_(hold.name) + '</td></tr>';
    if (hold.phone) html += '<tr><td>Phone</td><td>' + escapeHtml_(hold.phone) + '</td></tr>';
    if (hold.boat) html += '<tr><td>Boat</td><td>' + escapeHtml_(hold.boat) + '</td></tr>';
    html += '<tr><td>Days left</td><td><strong style="color:#facc15">' + hold.daysLeft + '</strong></td></tr>';
  }
  html += '</table>';

  // Action buttons — only on non-commercial spaces
  if (!isCommercial) {
    if (status === 'vacant') {
      html += '<div class="popup-action-row">'
        + '<button class="popup-action-btn hold" onclick="openPlaceHoldModal(\'' + escapeJs_(name) + '\')">📌 Place Hold</button>'
        + '</div>';
    } else if (status === 'held') {
      html += '<div class="popup-action-row">'
        + '<button class="popup-action-btn release" onclick="releaseHold(\'' + escapeJs_(name) + '\')">Release Hold</button>'
        + '</div>';
    }
  }
  html += '</div>';
  return html;
}

function renderSpaces() {
  if (spacesLayer) map.removeLayer(spacesLayer);
  labelsLayer.clearLayers();
  allSpaceLayers = {};

  spacesLayer = L.geoJSON(geoFeatures, {
    style: getStyle,
    onEachFeature: function(feature, layer) {
      var name = feature.properties['Space Name'] || '';
      if (name) allSpaceLayers[normalizeId(name)] = layer;
      layer.bindPopup(buildPopup(feature), { maxWidth: 300 });
      layer.on('mouseover', function() {
        if (!isVisible(this.feature)) return;
        this.setStyle({ weight: 3, fillOpacity: 0.65 });
      });
      layer.on('mouseout', function() {
        spacesLayer.resetStyle(this);
      });
    }
  }).addTo(map);
  // Apply initial visibility (hides everything by default) and rebuild labels.
  refreshVisibility();
  // Keep the left-sidebar Available Spaces list in sync with whatever data
  // renderSpaces() was just called with. This runs after parseCSV() inside
  // loadSheetData(), so the sidebar reflects live sheet data (not stale
  // GeoJSON 'Vacant?' props baked in when the polygons were drawn).
  if (typeof populateSpacesSidebar === 'function') populateSpacesSidebar();
}

function updateCounts() {
  var o = 0, v = 0, h = 0, u = 0;
  geoFeatures.forEach(function(f) {
    var name = f.properties['Space Name'] || '';
    var st = getStatus(name);
    if (!st) {
      var val = (f.properties['Vacant?'] || '').toUpperCase();
      st = (val === 'YES' || val === 'Y') ? 'vacant' : (val === 'NO' || val === 'N') ? 'occupied' : 'unknown';
    }
    if (st === 'occupied') o++;
    else if (st === 'held') h++;
    else if (st === 'vacant') v++;
    else u++;
  });
  document.getElementById('count-occupied').textContent = o;
  document.getElementById('count-vacant').textContent = v;
  var heldEl = document.getElementById('count-held');
  if (heldEl) heldEl.textContent = h;
  var unkEl = document.getElementById('count-unknown');
  if (unkEl) unkEl.textContent = u;
  // Refresh section nav so per-dock vacancy counts and yellow highlighting stay live
  if (typeof buildSectionNav === 'function') buildSectionNav();
}

// ════════════════════════════════════════════════════════════
// SEARCH
// ════════════════════════════════════════════════════════════

var searchInput = document.getElementById('search-input');
var searchResultsEl = document.getElementById('search-results');
var searchIndex = [];

function buildSearchIndex() {
  var index = [];
  var seen = {};
  // Add all spaces from sheet data
  Object.keys(spaceData).forEach(function(id) {
    var d = spaceData[id];
    index.push({ name: id, section: d.spaceType || '', tenant: d.tenant || '', hasPolygon: !!allSpaceLayers[id] });
    seen[id] = true;
  });
  // Add spaces from INVENTORY not already in sheet
  INVENTORY.forEach(function(item) {
    var addr = item.a.replace(/\s*\(.*?\)/, '').trim();
    var nid = normalizeId(addr);
    if (!seen[nid]) {
      index.push({ name: addr, section: item.s || '', tenant: item.n || '', hasPolygon: !!allSpaceLayers[nid] });
      seen[nid] = true;
    }
  });
  // Add GeoJSON features not already indexed
  geoFeatures.forEach(function(f) {
    var name = f.properties['Space Name'] || '';
    var nid = normalizeId(name);
    if (name && !seen[nid]) {
      index.push({ name: name, section: f.properties.Section || '', tenant: '', hasPolygon: true });
      seen[nid] = true;
    }
  });
  return index;
}

function isVacantQuery(q) {
  if (q.length < 3) return false;
  var lower = q.toLowerCase();
  var targets = ['vacant', 'vacancy', 'vacancies', 'vacante'];
  for (var i = 0; i < targets.length; i++) {
    if (targets[i].indexOf(lower) === 0) return true;
  }
  return false;
}

searchInput.addEventListener('input', function() {
  var q = this.value.trim().toLowerCase();
  if (q.length < 1) {
    searchResultsEl.style.display = 'none';
    searchMode = null;
    specificSpaceId = null;
    refreshVisibility();
    return;
  }

  // Variants of "vacant" -> show all vacant polygons (red), no dropdown.
  if (isVacantQuery(q)) {
    searchResultsEl.style.display = 'none';
    searchMode = 'vacant';
    specificSpaceId = null;
    refreshVisibility();
    return;
  }

  var matches = searchIndex.filter(function(item) {
    var norm = item.name.toLowerCase().replace(/-/g, ' ');
    var qNorm = q.replace(/-/g, ' ');
    return norm.indexOf(qNorm) >= 0 || (item.tenant && item.tenant.toLowerCase().indexOf(q) >= 0);
  }).slice(0, 20);

  if (matches.length === 0) { searchResultsEl.style.display = 'none'; return; }

  searchResultsEl.innerHTML = matches.map(function(m) {
    var id = normalizeId(m.name);
    var sheet = spaceData[id] || {};
    var st = '';
    if (sheet.status) {
      if (sheet.status.indexOf('vacant') >= 0 || sheet.status === 'yes') st = '<span class="search-status vacant">Vacant</span>';
      else if (sheet.status.indexOf('occupied') >= 0 || sheet.status === 'no') st = '<span class="search-status occupied">Occupied</span>';
    }
    var pin = m.hasPolygon ? '' : ' <span style="color:#555;font-size:10px">(unmapped)</span>';
    return '<div class="search-item" onclick="zoomToSpace(\'' + id + '\')">' +
      '<div><span class="search-name">' + m.name + pin + '</span><br><span class="search-section">' + m.section + (m.tenant ? ' - ' + m.tenant : '') + '</span></div>' +
      st + '</div>';
  }).join('');
  searchResultsEl.style.display = 'block';
});

searchInput.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') { searchResultsEl.style.display = 'none'; this.blur(); }
  if (e.key === 'Enter') {
    var first = searchResultsEl.querySelector('.search-item');
    if (first) first.click();
  }
});

document.addEventListener('click', function(e) {
  if (!e.target.closest('#search-container')) searchResultsEl.style.display = 'none';
});

function zoomToSpace(id) {
  searchResultsEl.style.display = 'none';
  searchInput.value = '';
  searchMode = 'specific';
  specificSpaceId = id;
  refreshVisibility();
  var layer = allSpaceLayers[id];
  if (layer) {
    map.fitBounds(layer.getBounds(), { padding: [100, 100], maxZoom: 20 });
    layer.openPopup();
  }
}

// ════════════════════════════════════════════════════════════
// SECTION NAVIGATION
// ════════════════════════════════════════════════════════════

function getSectionVacantCount(section) {
  if (!section.hasPolygons) return 0;
  var count = 0;
  for (var i = 0; i < geoFeatures.length; i++) {
    var f = geoFeatures[i];
    if (!featureInSection(f, section)) continue;
    var name = f.properties['Space Name'] || '';
    var st = getStatus(name);
    if (!st) {
      var val = (f.properties['Vacant?'] || '').toUpperCase();
      st = (val === 'YES' || val === 'Y') ? 'vacant' : (val === 'NO' || val === 'N') ? 'occupied' : 'unknown';
    }
    if (st === 'vacant') count++;
  }
  return count;
}

function buildSectionNav() {
  var container = document.getElementById('nav-items');
  if (!container) return;
  container.innerHTML = SECTIONS.map(function(s) {
    var vac = getSectionVacantCount(s);
    var cls = s.hasPolygons ? 'nav-item has-polygons' : 'nav-item no-polygons';
    if (vac > 0) cls += ' has-vacant';
    if (activeSections[s.id]) cls += ' active';
    return '<div class="' + cls + '" data-section-id="' + s.id + '" onclick="toggleSection(\'' + s.id + '\')">' +
      '<span>' + s.name + '</span><span class="nav-count">' + vac + '</span></div>';
  }).join('');
}

function toggleSection(id) {
  var wasOn = !!activeSections[id];
  activeSections[id] = !wasOn;
  // If a search is active, clear it -- toggling a section is a clean reset of search.
  if (searchMode !== null) {
    searchMode = null;
    specificSpaceId = null;
    if (searchInput) searchInput.value = '';
    if (searchResultsEl) searchResultsEl.style.display = 'none';
  }
  refreshVisibility();
  var el = document.querySelector('.nav-item[data-section-id="' + id + '"]');
  if (el) el.classList.toggle('active', !!activeSections[id]);
  // Zoom to the section only when turning it ON.
  if (!wasOn) zoomToSection(id);
}

function zoomToSection(id) {
  var section = null;
  for (var i = 0; i < SECTIONS.length; i++) { if (SECTIONS[i].id === id) { section = SECTIONS[i]; break; } }
  if (!section) return;
  var matching = geoFeatures.filter(function(f) { return featureInSection(f, section); });
  if (matching.length > 0) {
    var group = L.geoJSON(matching);
    map.fitBounds(group.getBounds(), { padding: [80, 80], maxZoom: 19 });
  }
}

// ════════════════════════════════════════════════════════════
// CONTROLS
// ════════════════════════════════════════════════════════════

var satelliteVisible = true, droneVisible = true, labelsVisible = true, polygonsVisible = true;

function toggleSatellite() {
  satelliteVisible = !satelliteVisible;
  satelliteVisible ? satelliteLayer.addTo(map) : map.removeLayer(satelliteLayer);
  document.getElementById('btn-satellite').classList.toggle('active', satelliteVisible);
  if (droneVisible) droneLayer.bringToFront();
}
function toggleDrone() {
  droneVisible = !droneVisible;
  droneVisible ? droneLayer.addTo(map) : map.removeLayer(droneLayer);
  document.getElementById('btn-drone').classList.toggle('active', droneVisible);
  if (droneVisible) droneLayer.bringToFront();
}
function toggleLabels() {
  labelsVisible = !labelsVisible;
  labelsVisible ? labelsLayer.addTo(map) : map.removeLayer(labelsLayer);
  document.getElementById('btn-labels').classList.toggle('active', labelsVisible);
}
function togglePolygons() {
  polygonsVisible = !polygonsVisible;
  if (spacesLayer) polygonsVisible ? spacesLayer.addTo(map) : map.removeLayer(spacesLayer);
  document.getElementById('btn-polygons').classList.toggle('active', polygonsVisible);
}
function fitAll() {
  if (spacesLayer && spacesLayer.getBounds().isValid()) {
    map.fitBounds(spacesLayer.getBounds(), { padding: [60, 60] });
  } else {
    map.setView(CONFIG.center, CONFIG.zoom);
  }
}

// ════════════════════════════════════════════════════════════
// POLYGON EDITOR
// ════════════════════════════════════════════════════════════

var editorMode = false;
var drawControl = null;
var drawnItems = new L.FeatureGroup();
map.addLayer(drawnItems);
var newFeatures = [];

function toggleEditor() {
  editorMode = !editorMode;
  document.getElementById('editor-panel').style.display = editorMode ? 'block' : 'none';
  document.getElementById('btn-editor').classList.toggle('active', editorMode);

  if (editorMode) {
    drawControl = new L.Control.Draw({
      position: 'topleft',
      draw: {
        polygon: { shapeOptions: { color: '#fbbf24', weight: 2, fillOpacity: 0.3 } },
        rectangle: { shapeOptions: { color: '#fbbf24', weight: 2, fillOpacity: 0.3 } },
        polyline: false, circle: false, marker: false, circlemarker: false,
      },
      edit: { featureGroup: drawnItems }
    });
    map.addControl(drawControl);
    map.on(L.Draw.Event.CREATED, function(e) {
      drawnItems.addLayer(e.layer);
      document.getElementById('editor-status').textContent = 'Polygon drawn. Fill in details and click Save.';
    });
  } else {
    if (drawControl) { map.removeControl(drawControl); drawControl = null; }
  }
}

function saveDrawnPolygon() {
  var name = document.getElementById('edit-name').value.trim();
  var section = document.getElementById('edit-section').value;
  var vacant = document.getElementById('edit-vacant').value;
  if (!name) { document.getElementById('editor-status').textContent = 'Enter a space name!'; return; }

  drawnItems.eachLayer(function(layer) {
    var geojson = layer.toGeoJSON();
    geojson.properties = { 'Space Name': name, 'Section': section, 'Vacant?': vacant || null };
    newFeatures.push(geojson);
    geoFeatures.push(geojson);
  });
  drawnItems.clearLayers();
  renderSpaces();
  updateCounts();
  searchIndex = buildSearchIndex();
  document.getElementById('edit-name').value = '';
  document.getElementById('editor-status').textContent = 'Saved "' + name + '". Total new: ' + newFeatures.length;
}

function clearDrawn() {
  drawnItems.clearLayers();
  document.getElementById('editor-status').textContent = 'Cleared.';
}

function exportGeoJSON() {
  if (newFeatures.length === 0) { document.getElementById('editor-status').textContent = 'No new polygons to export.'; return; }
  var collection = { type: 'FeatureCollection', features: newFeatures };
  var blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = 'new_polygons.geojson'; a.click();
  URL.revokeObjectURL(url);
  document.getElementById('editor-status').textContent = 'Exported ' + newFeatures.length + ' polygons.';
}

// ════════════════════════════════════════════════════════════
// MANAGER VIEW
// ════════════════════════════════════════════════════════════

var managerViewActive = false;

function toggleManagerView() {
  managerViewActive = !managerViewActive;
  var btn = document.getElementById('btn-manager');
  if (btn) btn.classList.toggle('active', managerViewActive);
  var panel = document.getElementById('manager-panel');
  if (panel) panel.classList.toggle('open', managerViewActive);
  if (managerViewActive) {
    // Clear any active search/section selections so view is clean
    if (typeof searchMode !== 'undefined') searchMode = null;
    if (typeof specificSpaceId !== 'undefined') specificSpaceId = null;
    if (typeof searchInput !== 'undefined' && searchInput) searchInput.value = '';
    if (typeof searchResultsEl !== 'undefined' && searchResultsEl) searchResultsEl.style.display = 'none';
    populateManagerPanel();
  }
  refreshVisibility();
}

function _mvFmtDim(v) {
  if (v === null || v === undefined || v === '') return '';
  var s = String(v).trim();
  if (s === '') return '';
  // Add foot mark if value is a plain number
  return /['"]|ft|FT/.test(s) ? s : s + "'";
}

function _mvFmtPrice(v) {
  if (v === null || v === undefined || v === '') return '—';
  var s = String(v).trim();
  if (s === '') return '—';
  var num = parseFloat(s.replace(/[$,]/g, ''));
  if (isNaN(num)) return s;
  return '$' + num.toLocaleString();
}

function populateManagerPanel() {
  // Build vacant list from geoFeatures (so we only list spaces with polygons),
  // using spaceData for live status + dimensions + price, and INVENTORY as fallback.
  var vacants = [];
  geoFeatures.forEach(function(f) {
    var props = f.properties || {};
    var name = props['Space Name'] || '';
    if (!name) return;
    if (props.Commercial || props.Section === 'Landmark') return;
    var id = normalizeId(name);
    var sheet = spaceData[id] || {};
    var status = getStatus(name);
    var isVacant = status === 'vacant';
    if (!status) {
      var v = (props['Vacant?'] || '').toUpperCase();
      isVacant = (v === 'YES' || v === 'Y');
    }
    if (!isVacant) return;
    var inv = (typeof getInventory === 'function') ? getInventory(name) : null;
    // Prefer live sheet dims, then GeoJSON props, then inventory.
    var len = sheet.interiorL || (props.Length != null ? props.Length : '') || (inv ? inv.rl : '');
    var width = sheet.interiorW || (props.Width != null ? props.Width : '') || (inv ? inv.rw : '');
    // Price preference: annual, then summer, then inventory.ap
    var price = sheet.annualPrice || sheet.summerPrice || (inv ? inv.ap : '');
    var section = props.Section || sheet.spaceType || (inv ? inv.s : '');
    vacants.push({
      name: name,
      id: id,
      section: section,
      length: len,
      width: width,
      price: price
    });
  });
  // Sort: by section, then by name
  vacants.sort(function(a, b) {
    var sa = (a.section || '').toLowerCase();
    var sb = (b.section || '').toLowerCase();
    if (sa !== sb) return sa < sb ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
  document.getElementById('mv-count').textContent = vacants.length + ' vacant';
  var body = document.getElementById('mv-body');
  if (vacants.length === 0) {
    body.innerHTML = '<div class="mv-empty">No vacant spaces found. Sheet may still be loading.</div>';
    return;
  }
  var html = '';
  var lastSection = null;
  vacants.forEach(function(v) {
    if (v.section !== lastSection) {
      html += '<div class="mv-section">' + (v.section || '(no section)') + '</div>';
      lastSection = v.section;
    }
    var dims = '';
    if (v.length && v.width) dims = _mvFmtDim(v.length) + ' × ' + _mvFmtDim(v.width);
    else if (v.length) dims = _mvFmtDim(v.length);
    else if (v.width) dims = _mvFmtDim(v.width);
    html += '<div class="mv-row" onclick="zoomToSpace(\'' + v.id.replace(/'/g, "\\'") + '\')">' +
      '<span class="mv-name">' + v.name + '</span>' +
      '<span class="mv-dims">' + (dims || '—') + '</span>' +
      '<span class="mv-price">' + _mvFmtPrice(v.price) + '</span>' +
      '</div>';
  });
  body.innerHTML = html;
}

// Refresh panel contents whenever the sheet reloads (count + statuses may change).
// Wrap loadSheetData to call populateManagerPanel after data refresh, if active.
var _origLoadSheetData = typeof loadSheetData === 'function' ? loadSheetData : null;
if (_origLoadSheetData) {
  loadSheetData = function() {
    var rv = _origLoadSheetData.apply(this, arguments);
    // _origLoadSheetData returns undefined and triggers async fetch; populate on next event loop.
    // NOTE: populateSpacesSidebar() is NOT called here — that ran before the
    // fetch resolved and produced a stale list (e.g. OS 00 appeared as vacant
    // because of a baked-in GeoJSON 'Vacant?: YES' from when the polygon was
    // drawn). The sidebar is now refreshed at the end of renderSpaces() instead,
    // which runs after parseCSV() inside the fetch's .then() callback.
    setTimeout(function() {
      if (managerViewActive) populateManagerPanel();
    }, 0);
    return rv;
  };
}

// ════════════════════════════════════════════════════════════
// LEFT SIDEBAR WIDGETS: Weather / Tides / Available Spaces
// ════════════════════════════════════════════════════════════

var MARINA_LAT = 47.2429;
var MARINA_LON = -122.5583;
var NOAA_TIDE_STATION = '9446486'; // Tacoma Narrows Bridge (subordinate, ref Seattle 9447130)
// NOTE: Do NOT use 9446482 — that's a *currents* station (no water-level predictions).

// ── Weather (Open-Meteo, no key needed) ──
function _weatherIcon(code, isDay) {
  // WMO weather code → emoji
  if (code === 0) return isDay ? '☀️' : '🌙';
  if (code >= 1 && code <= 2) return isDay ? '🌤️' : '🌙';
  if (code === 3) return '☁️';
  if (code >= 45 && code <= 48) return '🌫️';
  if (code >= 51 && code <= 57) return '🌦️';
  if (code >= 61 && code <= 67) return '🌧️';
  if (code >= 71 && code <= 77) return '🌨️';
  if (code >= 80 && code <= 82) return '🌧️';
  if (code >= 85 && code <= 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '🌡️';
}
function _weatherDesc(code) {
  var map = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
    56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Rain showers', 81: 'Rain showers', 82: 'Heavy showers',
    85: 'Snow showers', 86: 'Snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm w/ hail', 99: 'Thunderstorm w/ hail'
  };
  return map[code] || 'Conditions';
}
function _windDir(deg) {
  if (deg == null || isNaN(deg)) return '';
  var dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}
function loadWeather() {
  var url = 'https://api.open-meteo.com/v1/forecast'
    + '?latitude=' + MARINA_LAT + '&longitude=' + MARINA_LON
    + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
    + '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch'
    + '&timezone=America%2FLos_Angeles';
  fetch(url).then(function(r) {
    if (!r.ok) throw new Error('weather ' + r.status);
    return r.json();
  }).then(function(data) {
    var c = data && data.current; if (!c) throw new Error('no current');
    var temp = Math.round(c.temperature_2m);
    var feels = Math.round(c.apparent_temperature);
    var icon = _weatherIcon(c.weather_code, c.is_day);
    var desc = _weatherDesc(c.weather_code);
    var windStr = Math.round(c.wind_speed_10m) + ' mph ' + _windDir(c.wind_direction_10m);
    var html = ''
      + '<div class="w-row">'
      +   '<div class="w-icon">' + icon + '</div>'
      +   '<div>'
      +     '<div><span class="w-temp">' + temp + '</span><span class="w-unit">°F</span></div>'
      +     '<div class="w-cond">' + desc + ' · feels like ' + feels + '°</div>'
      +   '</div>'
      + '</div>'
      + '<div class="w-extras">'
      +   '<div><div class="lbl">Wind</div><div class="val">' + windStr + '</div></div>'
      +   '<div><div class="lbl">Gusts</div><div class="val">' + Math.round(c.wind_gusts_10m) + ' mph</div></div>'
      + '</div>';
    document.getElementById('weather-content').innerHTML = html;
    var u = document.getElementById('weather-updated');
    if (u) u.textContent = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  }).catch(function(e) {
    console.warn('Weather fetch failed:', e);
    document.getElementById('weather-content').innerHTML =
      '<div style="color:#94a3b8;font-size:13px;">Weather unavailable</div>';
  });
}

// ── Tides (NOAA CO-OPS) ──
function _ymd(d) {
  var y = d.getFullYear();
  var m = String(d.getMonth()+1).padStart(2,'0');
  var dd = String(d.getDate()).padStart(2,'0');
  return y + m + dd;
}
function _fmtTideTime(s) {
  // s = "2026-05-18 03:45"
  var parts = s.split(' ');
  if (parts.length < 2) return s;
  var hm = parts[1].split(':');
  var h = parseInt(hm[0], 10); var m = hm[1];
  var ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12; if (h === 0) h = 12;
  return h + ':' + m + ' ' + ampm;
}
// Cached hi/lo points for yesterday+today+tomorrow.
// Each item: { tMs, tStr, v, type }
var _tidePoints = [];

function loadTides() {
  // Fetch 3-day window so 'now' is always bracketed by two hi/lo events,
  // even at midnight or early morning before today's first event.
  var today = new Date();
  var yesterday = new Date(today.getTime() - 86400 * 1000);
  var tomorrow  = new Date(today.getTime() + 86400 * 1000);
  var url = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter'
    + '?product=predictions&application=NarrowsMarina'
    + '&begin_date=' + _ymd(yesterday) + '&end_date=' + _ymd(tomorrow)
    + '&datum=MLLW&station=' + NOAA_TIDE_STATION
    + '&time_zone=lst_ldt&units=english&interval=hilo&format=json';
  fetch(url).then(function(r) {
    if (!r.ok) throw new Error('tides ' + r.status);
    return r.json();
  }).then(function(data) {
    var preds = (data && data.predictions) || [];
    if (!preds.length) throw new Error('no predictions');
    _tidePoints = preds.map(function(p) {
      return {
        tMs: new Date(p.t.replace(' ', 'T')).getTime(),
        tStr: p.t,
        v: parseFloat(p.v),
        type: p.type
      };
    });
    _renderTides();
  }).catch(function(e) {
    console.warn('Tides fetch failed:', e);
    _tidePoints = [];
    document.getElementById('tides-content').innerHTML =
      '<div style="color:#94a3b8;font-size:13px;">Tides unavailable</div>';
  });
}

// Find the two hi/lo points that bracket the given timestamp.
function _findTideBracket(nowMs) {
  if (!_tidePoints || _tidePoints.length < 2) return null;
  for (var i = 0; i < _tidePoints.length - 1; i++) {
    if (_tidePoints[i].tMs <= nowMs && nowMs < _tidePoints[i + 1].tMs) {
      return { prev: _tidePoints[i], next: _tidePoints[i + 1] };
    }
  }
  return null;
}

// Cosine interpolation between two adjacent hi/lo points — matches the
// near-sinusoidal shape of an actual tide curve much better than linear.
function _interpolateTide(prev, next, nowMs) {
  var t = (nowMs - prev.tMs) / (next.tMs - prev.tMs);
  if (t < 0) t = 0; if (t > 1) t = 1;
  var smooth = (1 - Math.cos(Math.PI * t)) / 2;
  return prev.v + (next.v - prev.v) * smooth;
}

// Re-render the tides widget from _tidePoints. Cheap — no API call.
function _renderTides() {
  var el = document.getElementById('tides-content');
  var dEl = document.getElementById('tides-date');
  if (!el) return;
  if (!_tidePoints.length) {
    el.innerHTML = '<div style="color:#94a3b8;font-size:13px;">Tides unavailable</div>';
    return;
  }
  var today = new Date();
  var startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  var endOfDay = startOfDay + 86400 * 1000;
  var todayEvents = _tidePoints.filter(function(p) { return p.tMs >= startOfDay && p.tMs < endOfDay; });
  var nowMs = Date.now();

  // ── NOW row ──
  var nowRowHtml = '';
  var bracket = _findTideBracket(nowMs);
  if (bracket) {
    var level = _interpolateTide(bracket.prev, bracket.next, nowMs);
    var rising = bracket.next.type === 'H';
    var arrow = rising ? '↑' : '↓';
    var dirLabel = rising ? 'Rising' : 'Falling';
    var dirClass = rising ? 'rising' : 'falling';
    nowRowHtml = '<div class="tide-now-row ' + dirClass + '">'
      +   '<span class="tide-tag now">NOW</span>'
      +   '<span class="tide-now-dir">' + arrow + ' ' + dirLabel + '</span>'
      +   '<span class="tide-height">' + level.toFixed(1) + ' ft</span>'
      + '</div>';
  }

  // ── Today's hi/lo list ──
  var listHtml = '<div class="tide-list">';
  todayEvents.forEach(function(p) {
    var isHigh = (p.type === 'H');
    listHtml += '<div class="tide-row">'
          +   '<span class="tide-tag ' + (isHigh ? 'high' : 'low') + '">' + (isHigh ? 'HIGH' : 'LOW') + '</span>'
          +   '<span class="tide-time">' + _fmtTideTime(p.tStr) + '</span>'
          +   '<span class="tide-height">' + p.v.toFixed(1) + ' ft</span>'
          + '</div>';
  });
  listHtml += '</div>';

  // ── Progress bar across the day ──
  var barHtml = '';
  if (todayEvents.length >= 2) {
    var firstMs = todayEvents[0].tMs;
    var lastMs  = todayEvents[todayEvents.length - 1].tMs;
    var pct = Math.max(0, Math.min(100, ((nowMs - firstMs) / (lastMs - firstMs)) * 100));
    barHtml = '<div class="tide-now-bar"><div class="tide-now-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>';
  }

  el.innerHTML = nowRowHtml + listHtml + barHtml;
  if (dEl) dEl.textContent = today.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// Cheap re-render of the NOW row + progress bar (no API call).
function updateTideNow() {
  if (_tidePoints.length) _renderTides();
}

// ── Available Spaces sidebar (reuses data pipeline) ──
function populateSpacesSidebar() {
  var el = document.getElementById('spaces-content');
  var countEl = document.getElementById('spaces-count');
  if (!el) return;
  var spaces = [];
  geoFeatures.forEach(function(f) {
    var props = f.properties || {};
    var name = props['Space Name'] || '';
    if (!name) return;
    if (props.Commercial || props.Section === 'Landmark') return;
    var id = normalizeId(name);
    var sheet = spaceData[id] || {};
    var status = getStatus(name);  // 'occupied' | 'vacant' | 'held' | null
    // Include vacant OR held in this list
    var include = (status === 'vacant' || status === 'held');
    if (!status) {
      var v = (props['Vacant?'] || '').toUpperCase();
      include = (v === 'YES' || v === 'Y');
      if (include) status = 'vacant';
    }
    if (!include) return;
    var inv = (typeof getInventory === 'function') ? getInventory(name) : null;
    var len = sheet.interiorL || (props.Length != null ? props.Length : '') || (inv ? inv.rl : '');
    var width = sheet.interiorW || (props.Width != null ? props.Width : '') || (inv ? inv.rw : '');
    var price = sheet.annualPrice || sheet.summerPrice || (inv ? inv.ap : '');
    spaces.push({ name: name, id: id, length: len, width: width, price: price, status: status });
  });
  // Sort: held first (so they're prominent), then by price DESC, name as tiebreaker
  spaces.sort(function(a, b) {
    if (a.status !== b.status) {
      if (a.status === 'held') return -1;
      if (b.status === 'held') return 1;
    }
    var pa = parseFloat(String(a.price).replace(/[^0-9.\-]/g, ''));
    var pb = parseFloat(String(b.price).replace(/[^0-9.\-]/g, ''));
    var aHas = !isNaN(pa), bHas = !isNaN(pb);
    if (aHas && bHas && pa !== pb) return pb - pa;
    if (aHas !== bHas) return aHas ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
  if (countEl) countEl.textContent = spaces.length;
  if (spaces.length === 0) {
    el.innerHTML = '<div class="spaces-empty">No vacant spaces.</div>';
    return;
  }
  // Flat list, no dock-section headers
  el.innerHTML = spaces.map(function(s) {
    var dims = '';
    if (s.length && s.width) dims = _mvFmtDim(s.length) + ' \u00d7 ' + _mvFmtDim(s.width);
    else if (s.length) dims = _mvFmtDim(s.length);
    else if (s.width) dims = _mvFmtDim(s.width);
    var priceTxt = _mvFmtPrice(s.price);
    var safeId = s.id.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    var heldHint = '';
    var rowCls = 'space-row';
    if (s.status === 'held') {
      rowCls += ' held';
      var hold = holdsData[s.id];
      if (hold) heldHint = 'Held by ' + hold.name + ' (' + hold.daysLeft + 'd)';
    }
    return '<div class="' + rowCls + '" onclick="zoomToSpace(\'' + safeId + '\')">' +
      '<div>' +
        '<div class="sp-name">' + s.name + '</div>' +
        '<div class="sp-dim">' + (heldHint || dims || '\u2014') + '</div>' +
      '</div>' +
      '<div class="sp-price">' + priceTxt + '</div>' +
    '</div>';
  }).join('');
}

// ════════════════════════════════════════════════════════════
// FUEL PRICES — gas/diesel, read + click-to-edit (Google Sheet)
// ════════════════════════════════════════════════════════════
// Reads current prices from the fuel Apps Script (doGet) and lets staff
// click a price to edit it inline; saving POSTs back to the same script.
// If CONFIG.fuelApiUrl is blank or the fetch fails, the panel keeps the
// default prices baked into the HTML and clicking does nothing.

var fuelPrices = { gas: null, diesel: null };
var _fuelEditing = false;   // guards against the refresh timer clobbering an open edit

function renderFuelPrice(type) {
  var el = document.getElementById('fuel-' + type);
  if (!el) return;
  var val = fuelPrices[type] || CONFIG.fuelDefaults[type];
  if (val == null || val === '') return;
  el.textContent = '$' + val;
}

function loadFuelData() {
  if (!CONFIG.fuelApiUrl) return Promise.resolve();   // not configured yet
  return fetch(CONFIG.fuelApiUrl)
    .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function(d) {
      if (_fuelEditing) return;   // don't overwrite a price the user is editing
      if (d && d.gas != null)    { fuelPrices.gas = String(d.gas);    renderFuelPrice('gas'); }
      if (d && d.diesel != null) { fuelPrices.diesel = String(d.diesel); renderFuelPrice('diesel'); }
    })
    .catch(function(e) { console.warn('Fuel fetch failed:', e); });
}

function editFuelPrice(type) {
  if (!CONFIG.fuelApiUrl) {
    alert('Fuel editing is not set up yet. Add the fuel Apps Script URL to CONFIG.fuelApiUrl first.');
    return;
  }
  var el = document.getElementById('fuel-' + type);
  if (!el || el.querySelector('input')) return;   // already editing
  _fuelEditing = true;
  var current = (fuelPrices[type] || CONFIG.fuelDefaults[type] || '').toString().replace(/[^0-9.]/g, '');
  var input = document.createElement('input');
  input.type = 'number'; input.step = '0.01'; input.min = '0';
  input.className = 'fuel-edit'; input.value = current;
  el.textContent = '';
  el.appendChild(input);
  input.focus(); input.select();

  var done = false;
  function cancel() {
    if (done) return; done = true; _fuelEditing = false;
    renderFuelPrice(type);
  }
  function commit() {
    if (done) return;
    var raw = parseFloat(input.value);
    if (isNaN(raw) || raw < 0) { cancel(); return; }
    done = true;
    var price = raw.toFixed(2);
    el.classList.add('saving');
    saveFuelPrice(type, price).then(function(ok) {
      el.classList.remove('saving');
      _fuelEditing = false;
      if (ok) { fuelPrices[type] = price; }
      renderFuelPrice(type);
      if (!ok) alert('Could not save the new price. Check the connection and try again.');
    });
  }
  input.addEventListener('keydown', function(ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); cancel(); }
  });
  input.addEventListener('blur', commit);
}

function saveFuelPrice(type, price) {
  return fetch(CONFIG.fuelApiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'setFuel', fuel: type, price: price })
  })
  .then(function(r) { return r.json(); })
  .then(function(resp) { return !!(resp && resp.ok); })
  .catch(function(e) { console.warn('Fuel save failed:', e); return false; });
}

// Initial widget load + refresh schedule
(function initWidgets() {
  // Defer to next tick so the rest of the page (map, data) finishes initializing.
  setTimeout(function() {
    loadWeather();
    loadTides();
    loadFuelData();
    loadHoldsData().then(function() {
      // After holds fetched, refresh visuals
      if (typeof renderSpaces === 'function') renderSpaces();
      if (typeof updateCounts === 'function') updateCounts();
      populateOnHoldWidget();
      populateSpacesSidebar();
    });
    populateSpacesSidebar();
    if (typeof buildSectionNav === 'function') buildSectionNav();
    // Map width changed due to sidebar — recompute Leaflet's internal size.
    try { if (typeof map !== 'undefined' && map && map.invalidateSize) map.invalidateSize(); } catch(e) {}
  }, 100);
  // Refresh weather every 10 minutes, tides (full refetch) every hour,
  // and re-render the tide NOW row + progress bar in-place every minute.
  setInterval(loadWeather,   10 * 60 * 1000);
  setInterval(loadTides,     60 * 60 * 1000);
  setInterval(updateTideNow,      60 * 1000);
  setInterval(loadFuelData,   5 * 60 * 1000);
})();

// ════════════════════════════════════════════════════════════
// COORDINATE PICKER
// ════════════════════════════════════════════════════════════

var pickerMode = false;
var pickerPins = [];
var pickerMarkers = L.layerGroup().addTo(map);

function togglePicker() {
  pickerMode = !pickerMode;
  document.getElementById('picker-panel').style.display = pickerMode ? 'block' : 'none';
  document.getElementById('btn-picker').classList.toggle('active', pickerMode);
  document.getElementById('map').style.cursor = pickerMode ? 'crosshair' : '';
}

map.on('click', function(e) {
  if (!pickerMode) return;
  var label = document.getElementById('picker-label').value.trim() || ('Point ' + (pickerPins.length + 1));
  var lat = e.latlng.lat;
  var lng = e.latlng.lng;

  var pin = { label: label, lat: lat, lng: lng };
  pickerPins.push(pin);

  // Add marker with label
  var marker = L.marker([lat, lng], {
    icon: L.divIcon({
      className: '',
      html: '<div style="background:#2563eb;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.5);">' + label + '</div>',
      iconSize: [100, 20], iconAnchor: [50, 10],
    })
  });
  pickerMarkers.addLayer(marker);

  // Update UI
  document.getElementById('pin-count').textContent = pickerPins.length + ' pins placed';
  var listEl = document.getElementById('pin-list');
  listEl.innerHTML += '<div style="margin-bottom:3px;"><strong>' + label + '</strong>: (' + lat.toFixed(6) + ', ' + lng.toFixed(6) + ')</div>';

  // Auto-increment label if it's numbered
  var match = label.match(/^(.+?)(\d+)$/);
  if (match) {
    document.getElementById('picker-label').value = match[1] + (parseInt(match[2]) + 1);
  }
});

function undoLastPin() {
  if (pickerPins.length === 0) return;
  pickerPins.pop();
  // Rebuild markers
  pickerMarkers.clearLayers();
  var listEl = document.getElementById('pin-list');
  listEl.innerHTML = '';
  pickerPins.forEach(function(pin) {
    var marker = L.marker([pin.lat, pin.lng], {
      icon: L.divIcon({
        className: '',
        html: '<div style="background:#2563eb;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.5);">' + pin.label + '</div>',
        iconSize: [100, 20], iconAnchor: [50, 10],
      })
    });
    pickerMarkers.addLayer(marker);
    listEl.innerHTML += '<div style="margin-bottom:3px;"><strong>' + pin.label + '</strong>: (' + pin.lat.toFixed(6) + ', ' + pin.lng.toFixed(6) + ')</div>';
  });
  document.getElementById('pin-count').textContent = pickerPins.length + ' pins placed';
}

function clearAllPins() {
  pickerPins = [];
  pickerMarkers.clearLayers();
  document.getElementById('pin-list').innerHTML = '';
  document.getElementById('pin-count').textContent = '0 pins placed';
}

function exportPins() {
  if (pickerPins.length === 0) return;
  var text = 'COORDINATE REFERENCE POINTS\\n';
  text += '========================\\n\\n';
  pickerPins.forEach(function(pin) {
    text += pin.label + ': (' + pin.lat.toFixed(6) + ', ' + pin.lng.toFixed(6) + ')\\n';
  });

  // Copy to clipboard
  navigator.clipboard.writeText(text).then(function() {
    document.getElementById('pin-count').textContent = 'Copied ' + pickerPins.length + ' pins to clipboard!';
  }).catch(function() {
    // Fallback: download as file
    var blob = new Blob([text], {type: 'text/plain'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'map_reference_points.txt'; a.click();
    URL.revokeObjectURL(url);
    document.getElementById('pin-count').textContent = 'Downloaded ' + pickerPins.length + ' pins as file.';
  });
}

// ════════════════════════════════════════════════════════════
// KEYBOARD SHORTCUTS
// ════════════════════════════════════════════════════════════

document.addEventListener('keydown', function(e) {
  if (document.activeElement === searchInput) return;
  if (e.key === '/') { e.preventDefault(); searchInput.focus(); }
  if (e.key === 'Escape') { searchResultsEl.style.display = 'none'; searchInput.blur(); }
});

// ════════════════════════════════════════════════════════════
// STARTUP
// ════════════════════════════════════════════════════════════

(function init() {
  renderSpaces();
  updateCounts();
  searchIndex = buildSearchIndex();
  buildSectionNav();
  loadSheetData();
  document.getElementById('loading').style.display = 'none';

  // Fit to all known features on load (polygons start hidden, but we still
  // want the camera to cover the marina area).
  var allGroup = L.geoJSON(geoFeatures);
  if (allGroup.getBounds().isValid()) {
    map.fitBounds(allGroup.getBounds(), { padding: [60, 60] });
  }

  if (CONFIG.refreshInterval > 0) {
    setInterval(loadSheetData, CONFIG.refreshInterval);
  }
})();

// ════════════════════════════════════════════════════════════
// v8 ADDITIONS — restored after v7 corruption (split into js/ files)
// ════════════════════════════════════════════════════════════

// ── Holds data (soft reservations) — `holdsData` is hoisted at the top of the file ──

function loadHoldsData() {
  var url = 'https://docs.google.com/spreadsheets/d/' + CONFIG.sheetId + '/export?format=csv&gid=' + CONFIG.holdsGid;
  return fetch(url).then(function(resp) {
    if (!resp.ok) throw new Error(resp.status);
    return resp.text();
  }).then(function(csv) {
    parseHoldsCSV(csv);
  }).catch(function(e) {
    console.warn('Holds fetch failed:', e);
  });
}

function parseHoldsCSV(csv) {
  var rows = csv.split('\n').map(function(row) {
    var fields = [], cur = '', inQ = false;
    for (var i = 0; i < row.length; i++) {
      var ch = row[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { fields.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    fields.push(cur.trim());
    return fields;
  });
  // Columns: Space | Name | Phone | Boat Size | Start Date | Released
  var newHolds = {};
  var todayMs = Date.now();
  var holdMs = CONFIG.holdDays * 86400000;
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var space = (r[0] || '').trim();
    if (!space) continue;
    var released = (r[5] || '').trim().toLowerCase();
    if (released === 'true' || released === 'yes' || released === '1') continue;
    var startStr = (r[4] || '').trim();
    var startDate = startStr ? new Date(startStr) : null;
    if (!startDate || isNaN(startDate.getTime())) startDate = new Date();
    var elapsed = todayMs - startDate.getTime();
    if (elapsed > holdMs) continue;
    var daysLeft = Math.max(0, Math.ceil((holdMs - elapsed) / 86400000));
    var id = normalizeId(space);
    newHolds[id] = {
      space: space,
      name: (r[1] || '').trim(),
      phone: (r[2] || '').trim(),
      boat: (r[3] || '').trim(),
      startDate: startDate,
      daysLeft: daysLeft
    };
  }
  holdsData = newHolds;
}

// ── HTML/JS escape helpers ──
function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escapeJs_(s) {
  return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// ── Sidebar collapse toggle ──
function toggleSidebar() {
  var collapsed = document.body.classList.toggle('sidebar-collapsed');
  var btn = document.getElementById('sidebar-toggle');
  if (btn) {
    btn.textContent = collapsed ? '\u25b6' : '\u25c0';
    btn.title = collapsed ? 'Show sidebar' : 'Hide sidebar';
  }
  setTimeout(function() { if (typeof map !== 'undefined' && map) map.invalidateSize(); }, 280);
}

// ── Section nav collapsible toggle ──
function toggleSectionNav() {
  var nav = document.getElementById('section-nav');
  if (nav) nav.classList.toggle('collapsed');
}

// ── Rental Agreement picker ──
var RENTAL_AGREEMENTS = [
  '26.27 Moorage Rental Agreement - Annual.doc',
  '26.27 Moorage Rental Agreement - M2M.doc',
  '26.27 Outside Storage Rental Agreement.doc',
  '26.27 Rental Agreement - Locker & Bldg M.doc',
  '26.27 Trailer Agreement.doc',
  '26.27 Winter Storage Agreement.doc',
  'Rules And Policies 26.27.docx'
];

function openRentalPicker() {
  var list = document.getElementById('rental-list');
  if (list && !list.dataset.built) {
    list.innerHTML = RENTAL_AGREEMENTS.map(function(filename) {
      var href = 'rental%20agreements/' + encodeURIComponent(filename);
      return '<a class="rental-item" href="' + href + '" target="_blank" rel="noopener" onclick="closeRentalPicker()">' +
        '<span class="rental-icon">📄</span>' + filename + '</a>';
    }).join('');
    list.dataset.built = '1';
  }
  document.getElementById('rental-modal-backdrop').style.display = 'block';
  document.getElementById('rental-modal').style.display = 'block';
}

function closeRentalPicker() {
  document.getElementById('rental-modal-backdrop').style.display = 'none';
  document.getElementById('rental-modal').style.display = 'none';
}

// ── Small Locker Training module ──
// Each slide is an object with an html() builder. Add more slides to the array
// as locker / elevator photos and videos become available.
var TRAINING_SLIDES = [
  {
    html: function () {
      return '' +
        '<div class="tr-slide">' +
          '<div class="tr-banner">No Trailers In This Area — Must Be On A Dolly</div>' +
          '<p class="tr-sub">This is the recommended dolly style that we know works well. ' +
            'You may rent or purchase one from us.</p>' +
          '<div class="tr-photos">' +
            '<img src="assets/training/dolly-front.jpg" alt="Recommended dolly — front view">' +
            '<img src="assets/training/dolly-top.jpg" alt="Recommended dolly — top view">' +
          '</div>' +
        '</div>';
    }
  },
  {
    html: function () {
      return '' +
        '<div class="tr-slide tr-textslide">' +
          '<h2>You must push your boat from your locker to the elevator</h2>' +
          '<p class="tr-sub">Depending on the weight of the boat, you may need to bring a friend ' +
            'to help — or bring a motorized way to move it.</p>' +
          '<div class="tr-note">' +
            'Some renters keep an electric pallet jack, a small riding lawnmower with a hitch, ' +
            'or other equipment inside their locker to help with moving.' +
          '</div>' +
        '</div>';
    }
  },
  {
    html: function () {
      return '' +
        '<div class="tr-slide tr-stepslide">' +
          '<div class="tr-step-text">' +
            '<div class="tr-step-num">Step 1</div>' +
            '<h2>Push your boat to the elevator</h2>' +
            '<p class="tr-sub">Make sure the elevator deck is raised, then open the gate.</p>' +
          '</div>' +
          '<div class="tr-step-photo">' +
            '<img src="assets/training/elevator-step1.jpg" alt="Elevator landing with the safety gate closed">' +
          '</div>' +
        '</div>';
    }
  },
  {
    html: function () {
      return '' +
        '<div class="tr-slide tr-mediaslide">' +
          '<div class="tr-step-num">Step 2</div>' +
          '<h2>Push your boat onto the elevator deck</h2>' +
          '<p class="tr-sub">Position the back of the boat over the yellow pads at the back.</p>' +
          '<div class="tr-media-row">' +
            '<img src="assets/training/elevator-step2.jpg" alt="Boat being pushed onto the elevator deck">' +
            '<video src="assets/training/elevator-step2.mp4" poster="assets/training/elevator-step2-poster.jpg" controls playsinline preload="metadata"></video>' +
          '</div>' +
        '</div>';
    }
  }
];
var trainingIndex = 0;

function openTraining() {
  trainingIndex = 0;
  renderTraining();
  document.getElementById('training-backdrop').style.display = 'block';
  document.getElementById('training-modal').classList.add('open');
  document.addEventListener('keydown', trainingKeyHandler);
}

function closeTraining() {
  document.getElementById('training-backdrop').style.display = 'none';
  document.getElementById('training-modal').classList.remove('open');
  document.removeEventListener('keydown', trainingKeyHandler);
}

function renderTraining() {
  var n = TRAINING_SLIDES.length;
  if (trainingIndex < 0) trainingIndex = 0;
  if (trainingIndex > n - 1) trainingIndex = n - 1;
  document.getElementById('training-stage').innerHTML = TRAINING_SLIDES[trainingIndex].html();

  var dots = '';
  for (var i = 0; i < n; i++) {
    dots += '<div class="tr-dot' + (i === trainingIndex ? ' active' : '') + '"></div>';
  }
  document.getElementById('training-dots').innerHTML = dots;

  document.getElementById('training-prev').disabled = (trainingIndex === 0);
  var next = document.getElementById('training-next');
  next.disabled = (trainingIndex === n - 1);
  // Hide single-slide nav clutter when there's only one slide
  var footerNav = (n <= 1);
  document.getElementById('training-prev').style.visibility = footerNav ? 'hidden' : 'visible';
  next.style.visibility = footerNav ? 'hidden' : 'visible';
}

function trainingNext() { trainingIndex++; renderTraining(); }
function trainingPrev() { trainingIndex--; renderTraining(); }

function trainingKeyHandler(e) {
  if (e.key === 'Escape') closeTraining();
  else if (e.key === 'ArrowRight') trainingNext();
  else if (e.key === 'ArrowLeft') trainingPrev();
}

// ── Waitlist picker ──
var WAITLISTS = [
  { name: 'BLDG M',                    url: 'https://docs.google.com/spreadsheets/d/11qydV9AHdrmmClRqwyx1vo_wCJ1l7MSHC_vZVz_zXs4/edit?usp=drive_link' },
  { name: 'Covered Moorage',           url: 'https://docs.google.com/spreadsheets/d/1b2fK_Nfs5jSvS7LXasDbJ31pQlRxRVsx7CePlDeAVyg/edit?usp=drive_link' },
  { name: 'DI Locker',                 url: 'https://docs.google.com/spreadsheets/d/1WQhS__WD-csPZMs9xzPmERvXiiUOLUg-68paQt5j_G0/edit?usp=drive_link' },
  { name: 'New Waitlist',              url: 'https://docs.google.com/spreadsheets/d/1qSspeKB_dlzjEsofgfmmmpYDPAkrI61qRFvTHQ4NKvw/edit?usp=drive_link' },
  { name: 'NM Large',                  url: 'https://docs.google.com/spreadsheets/d/1ojkbvY8sR2GQT3f-U9u06sAjlvJIFvGAwUjdQ3z8lLk/edit?usp=drive_link' },
  { name: 'NM Small',                  url: 'https://docs.google.com/spreadsheets/d/1wUTJoW4afAMuIGtaE5ZDCva-l858WgIyX-g9fc4xyW0/edit?usp=drive_link' },
  { name: 'Outside Covered Storage',   url: 'https://docs.google.com/spreadsheets/d/1AyurGGTxzaoR7NOkOw-_7n64JQ7p89OtXkgPk9MpWXk/edit?usp=drive_link' },
  { name: 'Outside Uncovered Storage', url: 'https://docs.google.com/spreadsheets/d/1IQwg_6sQWgacj5KdNtpxYgX-afu4hyZW0TLYYbuv-KI/edit?usp=drive_link' },
  { name: 'Uncovered Moorage',         url: 'https://docs.google.com/spreadsheets/d/1c4uGcouIOclozOwOxVMcIKzybEsArJvaxuv3aTEA748/edit?usp=drive_link' }
];

function openWaitlistPicker() {
  var list = document.getElementById('waitlist-list');
  if (list && !list.dataset.built) {
    list.innerHTML = WAITLISTS.map(function(w) {
      return '<a class="waitlist-item" href="' + w.url + '" target="_blank" rel="noopener" onclick="closeWaitlistPicker()">' +
        '<span class="waitlist-icon">📝</span>' + w.name + '</a>';
    }).join('');
    list.dataset.built = '1';
  }
  document.getElementById('waitlist-modal-backdrop').style.display = 'block';
  document.getElementById('waitlist-modal').style.display = 'block';
}

function closeWaitlistPicker() {
  document.getElementById('waitlist-modal-backdrop').style.display = 'none';
  document.getElementById('waitlist-modal').style.display = 'none';
}

// ── Place Hold modal ──
var _pendingHoldSpace = null;

function openPlaceHoldModal(spaceName) {
  _pendingHoldSpace = spaceName || '';
  document.getElementById('ph-space-label').textContent = 'Space: ' + _pendingHoldSpace;
  document.getElementById('ph-name').value = '';
  document.getElementById('ph-phone').value = '';
  document.getElementById('ph-boat').value = '';
  document.getElementById('ph-msg').textContent = '';
  document.getElementById('ph-msg').className = 'ph-msg';
  document.getElementById('ph-submit').disabled = false;
  document.getElementById('ph-submit').textContent = 'Place Hold';
  document.getElementById('placehold-modal-backdrop').style.display = 'block';
  document.getElementById('placehold-modal').style.display = 'block';
  if (typeof map !== 'undefined' && map.closePopup) map.closePopup();
  setTimeout(function() { document.getElementById('ph-name').focus(); }, 50);
}

function closePlaceHoldModal() {
  document.getElementById('placehold-modal-backdrop').style.display = 'none';
  document.getElementById('placehold-modal').style.display = 'none';
  _pendingHoldSpace = null;
}

function submitPlaceHold() {
  var msg = document.getElementById('ph-msg');
  var btn = document.getElementById('ph-submit');
  var space = _pendingHoldSpace || '';
  var name  = document.getElementById('ph-name').value.trim();
  var phone = document.getElementById('ph-phone').value.trim();
  var boat  = document.getElementById('ph-boat').value.trim();
  if (!space) { msg.textContent = 'No space selected.'; msg.className = 'ph-msg error'; return; }
  if (!name)  { msg.textContent = 'Customer name is required.'; msg.className = 'ph-msg error'; return; }
  if (!phone) { msg.textContent = 'Phone is required.'; msg.className = 'ph-msg error'; return; }
  btn.disabled = true; btn.textContent = 'Saving\u2026';
  msg.textContent = ''; msg.className = 'ph-msg';
  fetch(CONFIG.holdsPostUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'add', space: space, name: name, phone: phone, boat: boat })
  }).then(function(r) { return r.json(); }).then(function(resp) {
    if (resp && resp.ok) {
      msg.textContent = '\u2713 Hold placed. Refreshing\u2026'; msg.className = 'ph-msg ok';
      loadHoldsData().then(function() {
        renderSpaces();
        updateCounts();
        populateOnHoldWidget();
        populateSpacesSidebar();
        setTimeout(closePlaceHoldModal, 700);
      });
    } else {
      var err = (resp && resp.error) || 'Submit failed';
      msg.textContent = 'Error: ' + err; msg.className = 'ph-msg error';
      btn.disabled = false; btn.textContent = 'Place Hold';
    }
  }).catch(function(e) {
    console.warn('Hold submit failed:', e);
    msg.textContent = 'Network error \u2014 try again.'; msg.className = 'ph-msg error';
    btn.disabled = false; btn.textContent = 'Place Hold';
  });
}

function releaseHold(spaceName) {
  if (!spaceName) return;
  if (!confirm('Release the hold on ' + spaceName + '?')) return;
  if (typeof map !== 'undefined' && map.closePopup) map.closePopup();
  fetch(CONFIG.holdsPostUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'release', space: spaceName })
  }).then(function(r) { return r.json(); }).then(function(resp) {
    if (resp && resp.ok) {
      loadHoldsData().then(function() {
        renderSpaces();
        updateCounts();
        populateOnHoldWidget();
        populateSpacesSidebar();
      });
    } else {
      alert('Release failed: ' + ((resp && resp.error) || 'unknown error'));
    }
  }).catch(function(e) {
    console.warn('Hold release failed:', e);
    alert('Network error — try again.');
  });
}

// ── On Hold sidebar widget ──
function populateOnHoldWidget() {
  var el = document.getElementById('onhold-content');
  var countEl = document.getElementById('onhold-count');
  if (!el) return;
  var ids = Object.keys(holdsData);
  if (countEl) countEl.textContent = ids.length;
  if (ids.length === 0) {
    el.innerHTML = '<div class="onhold-empty">No spaces on hold.</div>';
    return;
  }
  ids.sort(function(a, b) {
    var da = holdsData[a].daysLeft, db = holdsData[b].daysLeft;
    if (da !== db) return da - db;
    return holdsData[a].space.localeCompare(holdsData[b].space, undefined, { numeric: true });
  });
  el.innerHTML = ids.map(function(id) {
    var h = holdsData[id];
    var safeId = id.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return '<div class="onhold-row" onclick="zoomToSpace(\'' + safeId + '\')">' +
           '<div><div class="oh-name">' + escapeHtml_(h.space) + '</div>' +
           '<div class="oh-by">' + escapeHtml_(h.name) + '</div></div>' +
           '<div class="oh-days">' + h.daysLeft + 'd</div>' +
           '</div>';
  }).join('');
}


// ── Show All Vacant + Held button (toggles visibility filter) ──
function toggleShowVacant() {
  var btn = document.getElementById('btn-show-vacant');
  if (searchMode === 'vacant') {
    // Turn off — clear filter
    searchMode = null;
    specificSpaceId = null;
    if (btn) btn.classList.remove('active');
  } else {
    // Turn on — show all vacant + held across the marina
    searchMode = 'vacant';
    specificSpaceId = null;
    // Clear any section toggles so it's truly "all"
    for (var k in activeSections) { activeSections[k] = false; }
    if (btn) btn.classList.add('active');
    // Hide search bar dropdown if visible
    if (typeof searchResultsEl !== 'undefined' && searchResultsEl) searchResultsEl.style.display = 'none';
    // Fit map to all visible (vacant + held) features
    setTimeout(function() {
      try {
        var visible = [];
        geoFeatures.forEach(function(f) {
          if (isVisible(f)) visible.push(f);
        });
        if (visible.length > 0) {
          var grp = L.geoJSON({type:'FeatureCollection', features: visible});
          if (grp.getBounds().isValid()) map.fitBounds(grp.getBounds(), { padding: [60, 60], maxZoom: 20 });
        }
      } catch(e) { console.warn('fit-vacant failed', e); }
    }, 50);
  }
  refreshVisibility();
}

// ── Keyboard: Esc closes any open modal ──
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape') return;
  var rm = document.getElementById('rental-modal');
  if (rm && rm.style.display === 'block') closeRentalPicker();
  var wm = document.getElementById('waitlist-modal');
  if (wm && wm.style.display === 'block') closeWaitlistPicker();
  var pm = document.getElementById('placehold-modal');
  if (pm && pm.style.display === 'block') closePlaceHoldModal();
});
