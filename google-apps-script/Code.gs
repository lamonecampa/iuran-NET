/** Iuran NET Drive uploader. Deploy as Web App (execute as owner).
 * Create Script Properties: ROOT_FOLDER_ID and UPLOAD_SHARED_SECRET.
 * For production, call from a trusted Edge Function, not directly from an untrusted browser.
 */
function doPost(e) {
  try {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    const props = PropertiesService.getScriptProperties();
    const expected = props.getProperty('UPLOAD_SHARED_SECRET');
    if (!expected || body.secret !== expected) return json_({ ok: false, error: 'Unauthorized' });
    if (!body.base64 || !body.fileName || !body.month) return json_({ ok: false, error: 'Missing file data' });
    const bytes = Utilities.base64Decode(body.base64);
    if (bytes.length > 5 * 1024 * 1024) return json_({ ok: false, error: 'File exceeds 5 MB' });
    const mime = body.mimeType || 'application/octet-stream';
    if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(mime)) return json_({ ok: false, error: 'Unsupported file type' });
    const rootId = props.getProperty('ROOT_FOLDER_ID');
    if (!rootId) throw new Error('ROOT_FOLDER_ID Script Property is missing');
    const root = DriveApp.getFolderById(rootId);
    const monthName = String(body.month).slice(0, 7);
    const folder = getOrCreateFolder_(root, monthName);
    const safeKavling = String(body.kavling || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = Utilities.newBlob(bytes, mime, safeKavling + '_' + monthName + '_' + Date.now() + '_' + sanitize_(body.fileName));
    const file = folder.createFile(blob);
    file.setDescription('Iuran NET | Kavling ' + safeKavling + ' | ' + monthName + ' | receipt ' + (body.receiptCode || '-'));
    return json_({ ok: true, fileId: file.getId(), fileName: file.getName(), webViewLink: file.getUrl() });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}
function getOrCreateFolder_(parent, name) {
  const folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}
function sanitize_(value) { return String(value).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80); }
function json_(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
