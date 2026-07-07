/****************************************************************
 * Narrows Marina — Fuel Price web app
 *
 * Lets the interactive map READ the current gas/diesel prices and
 * WRITE a new price when a store employee clicks a price on the map.
 *
 * Prices live in a tab called "Fuel" in the marina spreadsheet:
 *
 *      A         B
 *   1  Type      Price
 *   2  Gas       6.89
 *   3  Diesel    6.29
 *
 * The script creates that tab automatically the first time it runs
 * if it doesn't already exist.
 *
 * ── SETUP ──────────────────────────────────────────────────────
 * 1. Open the marina spreadsheet → Extensions → Apps Script.
 *    (Or script.google.com → New project — either works, this script
 *     opens the sheet by ID below.)
 * 2. Delete whatever is in the editor and paste this whole file.
 * 3. Press Save.
 * 4. Deploy → New deployment → type "Web app".
 *       Execute as:  Me
 *       Who has access:  Anyone
 *    Click Deploy, authorize when prompted, and COPY the
 *    "/exec" Web app URL it gives you.
 * 5. In js/app.js, paste that URL into CONFIG.fuelApiUrl.
 * ───────────────────────────────────────────────────────────────
 ****************************************************************/

// Same spreadsheet the map already reads from.
var SHEET_ID = '17Wd6PeZnK_tur-Qv5E0UxMaVhWDRd1vuXIzeyQP_UGY';
var TAB_NAME = 'Fuel';
var DEFAULTS = { gas: '6.89', diesel: '6.29' };

function getFuelSheet_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sh = ss.getSheetByName(TAB_NAME);
  if (!sh) {
    sh = ss.insertSheet(TAB_NAME);
    sh.getRange('A1:B3').setValues([
      ['Type', 'Price'],
      ['Gas', DEFAULTS.gas],
      ['Diesel', DEFAULTS.diesel]
    ]);
  }
  return sh;
}

// Returns the row number (1-based) whose column A matches "Gas"/"Diesel".
function findRow_(sh, label) {
  var values = sh.getRange('A1:A10').getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim().toLowerCase() === label.toLowerCase()) {
      return i + 1;
    }
  }
  return null;
}

function readPrices_() {
  var sh = getFuelSheet_();
  var out = {};
  ['Gas', 'Diesel'].forEach(function(label) {
    var row = findRow_(sh, label);
    var v = row ? sh.getRange(row, 2).getValue() : '';
    out[label.toLowerCase()] = (v === '' || v == null) ? DEFAULTS[label.toLowerCase()] : String(v);
  });
  return out; // { gas: "6.89", diesel: "6.29" }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// READ — the map calls this on load and every few minutes.
function doGet(e) {
  try {
    return json_(readPrices_());
  } catch (err) {
    return json_({ error: String(err) });
  }
}

// WRITE — the map calls this when an employee saves a new price.
// Body: {"action":"setFuel","fuel":"gas"|"diesel","price":"6.99"}
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.action !== 'setFuel') return json_({ error: 'unknown action' });

    var fuel = String(data.fuel || '').toLowerCase();
    if (fuel !== 'gas' && fuel !== 'diesel') return json_({ error: 'bad fuel type' });

    var price = parseFloat(data.price);
    if (isNaN(price) || price < 0) return json_({ error: 'bad price' });

    var sh = getFuelSheet_();
    var label = fuel === 'gas' ? 'Gas' : 'Diesel';
    var row = findRow_(sh, label);
    if (!row) { sh.appendRow([label, price.toFixed(2)]); }
    else { sh.getRange(row, 2).setValue(price.toFixed(2)); }

    return json_({ ok: true, fuel: fuel, price: price.toFixed(2) });
  } catch (err) {
    return json_({ error: String(err) });
  }
}
