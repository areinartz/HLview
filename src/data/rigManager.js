// Rig Manager: assigns filter names to custom named rig groups

const STORAGE_KEY = 'hlview_rig_mappings';

const DEFAULT_RIGS = {
  'Narrowband Rig': ['H', 'O', 'S', 'HA', 'OIII', 'SII', 'Ha', 'O3', 'S2'],
  'Widefield Rig': ['SV220_3nm', 'SV220', 'Dualband', 'L-eNhance', 'L-Extreme'],
  'RGB Rig': ['R', 'G', 'B', 'L', 'Red', 'Green', 'Blue', 'Lum']
};

class RigManager {
  constructor() {
    this.rigs = this.loadRigs();
    this.listeners = new Set();
  }

  loadRigs() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Failed to load rig mappings from localStorage', e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_RIGS));
  }

  saveRigs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.rigs));
    } catch (e) {
      console.warn('Failed to save rig mappings', e);
    }
    this.notify();
  }

  getRigForFilter(filterName) {
    const filter = (filterName || '').trim();
    if (!filter) return 'Unfiltered';
    
    for (const [rigName, filterList] of Object.entries(this.rigs)) {
      if (filterList.some(f => f.toLowerCase() === filter.toLowerCase())) {
        return rigName;
      }
    }
    return 'Other Rig';
  }

  addRig(rigName) {
    if (!rigName || this.rigs[rigName]) return;
    this.rigs[rigName] = [];
    this.saveRigs();
  }

  renameRig(oldName, newName) {
    if (!newName || oldName === newName || !this.rigs[oldName]) return;
    this.rigs[newName] = this.rigs[oldName];
    delete this.rigs[oldName];
    this.saveRigs();
  }

  deleteRig(rigName) {
    if (!this.rigs[rigName]) return;
    delete this.rigs[rigName];
    this.saveRigs();
  }

  assignFilterToRig(filterName, rigName) {
    // Remove filter from all existing rigs first
    for (const rName in this.rigs) {
      this.rigs[rName] = this.rigs[rName].filter(f => f.toLowerCase() !== filterName.toLowerCase());
    }
    if (rigName && this.rigs[rigName]) {
      this.rigs[rigName].push(filterName);
    }
    this.saveRigs();
  }

  autoDiscoverFilters(discoveredFilters) {
    let changed = false;
    for (const f of discoveredFilters) {
      if (!f) continue;
      const existingRig = this.getRigForFilter(f);
      if (existingRig === 'Other Rig') {
        // Find best match or put in default rig
        const lower = f.toLowerCase();
        if (['h', 'o', 's', 'ha', 'oiii', 'sii'].includes(lower)) {
          if (!this.rigs['Narrowband Rig']) this.rigs['Narrowband Rig'] = [];
          this.rigs['Narrowband Rig'].push(f);
          changed = true;
        } else if (['r', 'g', 'b', 'l'].includes(lower)) {
          if (!this.rigs['RGB Rig']) this.rigs['RGB Rig'] = [];
          this.rigs['RGB Rig'].push(f);
          changed = true;
        }
      }
    }
    if (changed) this.saveRigs();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    this.listeners.forEach(fn => fn(this.rigs));
  }
}

export const rigManager = new RigManager();
