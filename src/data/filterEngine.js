import { rigManager } from './rigManager.js';

export class FilterEngine {
  constructor() {
    this.filters = {
      targets: [],
      filterNames: [],
      rigs: [],
      startDate: null,
      endDate: null,
      minDuration: 0,
      maxHfr: null,
      searchQuery: '',
      excludeAutofocus: false // exclude frames under 5s by default if checked
    };
  }

  setFilters(newFilters) {
    this.filters = { ...this.filters, ...newFilters };
  }

  reset() {
    this.filters = {
      targets: [],
      filterNames: [],
      rigs: [],
      startDate: null,
      endDate: null,
      minDuration: 0,
      maxHfr: null,
      searchQuery: '',
      excludeAutofocus: false
    };
  }

  apply(rows) {
    if (!rows || !rows.length) return [];

    const {
      targets,
      filterNames,
      rigs,
      startDate,
      endDate,
      minDuration,
      maxHfr,
      searchQuery,
      excludeAutofocus
    } = this.filters;

    const query = searchQuery ? searchQuery.toLowerCase() : '';

    return rows.filter(row => {
      // Re-evaluate rig dynamically from rigManager in case mappings changed
      const currentRig = rigManager.getRigForFilter(row.filter);
      row.rig = currentRig;

      // Search query
      if (query && !row.targetName.toLowerCase().includes(query)) {
        return false;
      }

      // Target filter
      if (targets.length > 0 && !targets.includes(row.targetName)) {
        return false;
      }

      // Filter name
      if (filterNames.length > 0 && !filterNames.includes(row.filter)) {
        return false;
      }

      // Rig
      if (rigs.length > 0 && !rigs.includes(row.rig)) {
        return false;
      }

      // Date range
      if (startDate && row.dateOnly < startDate) return false;
      if (endDate && row.dateOnly > endDate) return false;

      // Duration & Autofocus
      if (minDuration > 0 && row.duration < minDuration) return false;
      if (excludeAutofocus && row.duration < 5) return false;

      // Max HFR
      if (maxHfr !== null && maxHfr > 0 && row.hfr > maxHfr) return false;

      return true;
    });
  }
}

export const filterEngine = new FilterEngine();
