// Reads this app's own backup file (Settings > Full backup).
export async function readBackup(file) {
  let j;
  try { j = JSON.parse(await file.text()); } catch { throw { code: 'not-backup' }; }
  if (j?.app !== 'finance-tracker' || !j.books) throw { code: 'not-backup' };
  return j.books;
}
