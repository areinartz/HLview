import { parseCSVFiles, parseCSVString, deduplicateRows } from './csvParser.js';
import { filterEngine } from './filterEngine.js';
import { rigManager } from './rigManager.js';

class DataStore {
  constructor() {
    this.rawRows = [];
    this.filteredRows = [];
    this.listeners = new Set();
    this.isLoading = false;
    this.loadProgress = { loaded: 0, total: 0 };

    // Auto update when rig mappings change
    rigManager.subscribe(() => {
      this.reapplyFilters();
    });
  }

  async loadFiles(fileList) {
    this.setLoading(true, 0, fileList.length);
    try {
      const newRows = await parseCSVFiles(fileList);
      this.rawRows = deduplicateRows([...this.rawRows, ...newRows]);
      this.reapplyFilters();
    } catch (err) {
      console.error('Failed to load CSV files:', err);
    } finally {
      this.setLoading(false);
    }
  }

  async loadCSVText(csvText, name = 'log.csv') {
    this.setLoading(true);
    try {
      const rows = await parseCSVString(csvText, name);
      this.rawRows = deduplicateRows([...this.rawRows, ...rows]);
      this.reapplyFilters();
    } catch (err) {
      console.error('Failed to load CSV text:', err);
    } finally {
      this.setLoading(false);
    }
  }

  clear() {
    this.rawRows = [];
    this.filteredRows = [];
    filterEngine.reset();
    this.notify();
  }

  reapplyFilters() {
    this.filteredRows = filterEngine.apply(this.rawRows);
    this.notify();
  }

  updateFilters(newFilters) {
    filterEngine.setFilters(newFilters);
    this.reapplyFilters();
  }

  setLoading(isLoading, loaded = 0, total = 0) {
    this.isLoading = isLoading;
    this.loadProgress = { loaded, total };
    this.notify();
  }

  getDiscoveredTargets() {
    const set = new Set();
    this.rawRows.forEach(r => r.targetName && set.add(r.targetName));
    return Array.from(set).sort();
  }

  getDiscoveredFilters() {
    const set = new Set();
    this.rawRows.forEach(r => r.filter && set.add(r.filter));
    return Array.from(set).sort();
  }

  getDiscoveredRigs() {
    const set = new Set();
    this.rawRows.forEach(r => {
      const rig = rigManager.getRigForFilter(r.filter);
      set.add(rig);
    });
    return Array.from(set).sort();
  }

  getDateBounds() {
    if (!this.rawRows.length) return { min: '', max: '' };
    let min = this.rawRows[0].dateOnly;
    let max = this.rawRows[0].dateOnly;
    for (const r of this.rawRows) {
      if (r.dateOnly < min) min = r.dateOnly;
      if (r.dateOnly > max) max = r.dateOnly;
    }
    return { min, max };
  }

  getStats() {
    const rows = this.filteredRows;
    if (!rows.length) {
      return {
        totalHours: 0,
        totalFrames: 0,
        uniqueTargets: 0,
        uniqueNights: 0,
        avgHfr: 0,
        avgStars: 0,
        avgRms: 0
      };
    }

    let totalDuration = 0;
    let sumHfr = 0;
    let hfrCount = 0;
    let sumStars = 0;
    let sumRms = 0;
    let rmsCount = 0;
    const targets = new Set();
    const nights = new Set();

    for (const r of rows) {
      totalDuration += r.duration;
      targets.add(r.targetName);
      nights.add(r.dateOnly);
      if (r.hfr > 0) {
        sumHfr += r.hfr;
        hfrCount++;
      }
      sumStars += r.stars;
      if (r.rmsTotal > 0) {
        sumRms += r.rmsTotal;
        rmsCount++;
      }
    }

    return {
      totalHours: (totalDuration / 3600).toFixed(1),
      totalSeconds: totalDuration,
      totalFrames: rows.length,
      uniqueTargets: targets.size,
      uniqueNights: nights.size,
      avgHfr: hfrCount ? (sumHfr / hfrCount).toFixed(2) : 'N/A',
      avgStars: Math.round(sumStars / rows.length),
      avgRms: rmsCount ? (sumRms / rmsCount).toFixed(2) : 'N/A'
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    this.listeners.forEach(fn => fn(this));
  }
}

export const dataStore = new DataStore();
