/**
 * Racquetball Tracker: how the page reads and changes the sheet.
 *
 * Install: open the sheet > Extensions > Apps Script, replace Code.gs with this file, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Put the /exec URL
 * in API_URL in index.html. After a later change to this file, use Deploy > Manage deployments >
 * Edit > Version: New version, so the URL stays the same.
 *
 * GET   { rev, heads: { Players: [...], ... }, Players: [[...]], Matches: [[...]], ... } with every tab of
 *       the sheet, by its name. `heads` has each tab's header row, and the tab has its rows under it, as
 *       the text the cells show. The page finds a column by its header, so columns can move. `rev` names
 *       that content. A new tab or column is sent as soon as it is added, with no change to this file.
 * POST  { rev, set: { Players: [[...]], Matches: [[...]] } } replaces the rows of those tabs and
 *       answers like GET. When the sheet no longer matches `rev`, because another phone or a
 *       person changed it first, nothing is written and the answer has `stale: true`.
 */

/**
 * Ask Google for this one sheet only, not every sheet the account can open.
 * @OnlyCurrentDoc
 */

const WRITE = ['Players', 'Matches'];

function doGet() {
  return json_(read_());
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const { rev, set } = JSON.parse(e.postData.contents);
    const now = read_();
    if (rev !== now.rev) return json_({ ...now, stale: true });
    WRITE.filter((tab) => set[tab]).forEach((tab) => write_(tab, set[tab]));
    return json_(read_());
  } finally {
    lock.releaseLock();
  }
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function tab_(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

/** Every tab's header row, and its rows under the header. A row with every cell empty is skipped. */
function read_() {
  const data = { heads: {} };
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach((tab) => {
    const [head, ...rows] = tab.getDataRange().getDisplayValues();
    data.heads[tab.getName()] = head;
    data[tab.getName()] = rows.filter((row) => row.some((cell) => cell.trim()));
  });
  data.rev = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(data)),
  );
  return data;
}

/** Replace the rows under the header. Cells are written as text, so a date or a time stays as typed. */
function write_(name, rows) {
  const tab = tab_(name);
  const last = tab.getLastRow();
  if (last > 1) tab.getRange(2, 1, last - 1, tab.getLastColumn()).clearContent();
  if (!rows.length) return;
  const width = Math.max(tab.getLastColumn(), ...rows.map((row) => row.length));
  const missing = rows.length + 1 - tab.getMaxRows();
  if (missing > 0) tab.insertRowsAfter(tab.getMaxRows(), missing);
  const cells = rows.map((row) => [...row, ...Array(width).fill('')].slice(0, width));
  tab.getRange(2, 1, rows.length, width).setNumberFormat('@').setValues(cells);
}
