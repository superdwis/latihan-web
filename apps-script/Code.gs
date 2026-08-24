const SHEETS = {
  ecommerce: '19ylZcJTH-kGgLYRfMXMdz2HfWTXgUahjZ-W_qmhaybY',
  sales: '1926dVCKH3W_lRba15E_rJ_Qn3ZVer0Do4p-8azQXPdE'
};

function doPost(event) { return handleWrite_(event, 'create'); }
function handleWrite_(event) {
  try {
    const body = JSON.parse(event.postData.contents || '{}');
    const action = body.action || 'create';
    const sheet = SpreadsheetApp.openById(SHEETS[body.source || 'ecommerce']).getSheets()[0];
    const values = sheet.getDataRange().getValues();
    const headers = values.shift().map(String);
    const idIndex = headers.indexOf('order_id');
    if (action === 'create') sheet.appendRow(headers.map(header => body.row[header] || ''));
    if (action === 'update' || action === 'delete') {
      const rowIndex = values.findIndex(row => String(row[idIndex]) === String(body.orderId));
      if (rowIndex < 0) throw new Error('order_id tidak ditemukan');
      if (action === 'delete') sheet.deleteRow(rowIndex + 2);
      else sheet.getRange(rowIndex + 2, 1, 1, headers.length).setValues([headers.map(header => body.row[header] || '')]);
    }
    return json_({ ok: true, action });
  } catch (error) { return json_({ ok: false, error: String(error) }); }
}

function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }