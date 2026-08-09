import Papa from 'papaparse';
import { rigManager } from './rigManager.js';

export function parseCSVString(csvText, fileName = 'uploaded.csv') {
  return new Promise((resolve, reject) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (results) => {
        try {
          const parsedRows = processRows(results.data, fileName);
          resolve(parsedRows);
        } catch (err) {
          reject(err);
        }
      },
      error: (error) => reject(error)
    });
  });
}

export function parseCSVFiles(fileList) {
  const promises = Array.from(fileList).map(file => {
    return new Promise((resolve) => {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: true,
        complete: (results) => {
          const rows = processRows(results.data, file.name);
          resolve(rows);
        },
        error: (err) => {
          console.warn(`Failed to parse file ${file.name}:`, err);
          resolve([]);
        }
      });
    });
  });

  return Promise.all(promises).then(fileRowArrays => {
    const allRows = fileRowArrays.flat();
    return deduplicateRows(allRows);
  });
}

function processRows(rawData, fileName) {
  const validRows = [];
  const filtersDiscovered = new Set();

  for (let i = 0; i < rawData.length; i++) {
    const row = rawData[i];
    if (!row || typeof row !== 'object') continue;

    // Standardize column names
    const targetName = row['Target Name'] ? String(row['Target Name']).trim() : 'Unknown Target';
    const targetRa = parseFloat(row['Target Ra']) || 0;
    const targetDec = parseFloat(row['Target Dec']) || 0;
    const positionAngle = parseFloat(row['Target PositionAngle'] ?? row['Target Rotation']) || 0;
    const filename = row['Filename'] ? String(row['Filename']).trim() : `row_${i}_${fileName}`;
    const rawFilter = row['Filter'] ? String(row['Filter']).trim() : '';
    const filter = rawFilter || 'Unfiltered';
    
    if (rawFilter) filtersDiscovered.add(rawFilter);

    const duration = parseFloat(row['Duration']) || 0;
    const hfr = parseFloat(row['HFR']) || 0;
    const stars = parseInt(row['Stars']) || 0;
    const temperature = parseFloat(row['Temperature']) || 0;
    const focuserPosition = parseInt(row['Focuser Position']) || 0;
    
    // RMS total parsing (can be float or string like "Tot: 0.18 (0.68"")")
    let rmsTotal = 0;
    if (row['Rms Total'] !== undefined && row['Rms Total'] !== null) {
      rmsTotal = parseFloat(row['Rms Total']) || 0;
    } else if (row['Rms'] && typeof row['Rms'] === 'string') {
      const match = row['Rms'].match(/Tot:\s*([\d.]+)/);
      if (match) rmsTotal = parseFloat(match[1]) || 0;
    }

    // Parse date
    let dateObj = null;
    if (row['dateTime']) {
      dateObj = new Date(row['dateTime']);
    }
    if (!dateObj || isNaN(dateObj.getTime())) {
      // Fallback try filename date prefix e.g. 2026-05-27
      const fnMatch = filename.match(/^(\d{4}-\d{2}-\d{2})/);
      if (fnMatch) dateObj = new Date(fnMatch[1]);
      else dateObj = new Date();
    }

    const dateOnly = dateObj.toISOString().split('T')[0]; // YYYY-MM-DD
    const hourOfNight = dateObj.getHours() + dateObj.getMinutes() / 60;
    const rig = rigManager.getRigForFilter(filter);

    validRows.push({
      id: row['Id'] ?? i,
      targetName,
      targetRa,
      targetDec,
      positionAngle,
      filename,
      dateTime: dateObj,
      dateOnly,
      hourOfNight,
      temperature,
      duration, // exposure duration in seconds
      durationHours: duration / 3600,
      filter,
      rig,
      hfr,
      stars,
      temperature,
      focuserPosition,
      rmsTotal,
      sourceFile: fileName
    });
  }

  rigManager.autoDiscoverFilters(filtersDiscovered);
  return validRows;
}

export function deduplicateRows(rows) {
  const seen = new Map();
  for (const r of rows) {
    if (!seen.has(r.filename)) {
      seen.set(r.filename, r);
    }
  }
  return Array.from(seen.values());
}
