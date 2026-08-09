export default {
  id: 'stats-panel',
  name: 'Stats & Summary',
  icon: '📊',

  init(container, dataStore) {
    this.container = container;
    this.dataStore = dataStore;

    this.container.innerHTML = `
      <div style="width:100%; height:100%; overflow-y:auto; padding:24px; box-sizing:border-box;">
        <div id="stats-kpi-grid" class="stats-grid"></div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; margin-top:24px;" id="stats-breakdowns-grid">
          <div class="stat-card" style="grid-column: span 1;">
            <div class="control-label" style="font-size:0.85rem; margin-bottom:12px;">Top Targets by Integration Time</div>
            <div id="top-targets-list" style="display:flex; flex-direction:column; gap:10px;"></div>
          </div>
          <div class="stat-card" style="grid-column: span 1;">
            <div class="control-label" style="font-size:0.85rem; margin-bottom:12px;">Integration by Filter & Rig</div>
            <div id="filter-rig-breakdown" style="display:flex; flex-direction:column; gap:10px;"></div>
          </div>
        </div>
        <div class="stat-card" style="margin-top:24px;">
          <div class="control-label" style="font-size:0.85rem; margin-bottom:12px;">Exposure Log (Sample Data Table)</div>
          <div style="max-height:300px; overflow-y:auto;">
            <table style="width:100%; border-collapse:collapse; font-size:0.8rem; text-align:left;">
              <thead>
                <tr style="border-bottom:1px solid var(--border-color); color:var(--accent-cyan);">
                  <th style="padding:8px;">Date/Time</th>
                  <th style="padding:8px;">Target</th>
                  <th style="padding:8px;">Filter</th>
                  <th style="padding:8px;">Rig</th>
                  <th style="padding:8px;">Exp (s)</th>
                  <th style="padding:8px;">HFR</th>
                  <th style="padding:8px;">Stars</th>
                  <th style="padding:8px;">RMS</th>
                </tr>
              </thead>
              <tbody id="stats-table-body"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    this.kpiGrid = this.container.querySelector('#stats-kpi-grid');
    this.topTargetsList = this.container.querySelector('#top-targets-list');
    this.filterRigBreakdown = this.container.querySelector('#filter-rig-breakdown');
    this.tableBody = this.container.querySelector('#stats-table-body');
  },

  update(filteredRows) {
    this.rows = filteredRows || [];
    this.render();
  },

  render() {
    if (!this.rows || !this.rows.length) {
      this.kpiGrid.innerHTML = `<div style="grid-column: 1 / -1; color: var(--text-muted);">No data to display.</div>`;
      this.topTargetsList.innerHTML = '';
      this.filterRigBreakdown.innerHTML = '';
      this.tableBody.innerHTML = '';
      return;
    }

    const stats = this.dataStore.getStats();

    // Render KPI Cards
    this.kpiGrid.innerHTML = `
      <div class="stat-card">
        <div class="stat-value">${stats.totalHours} hrs</div>
        <div class="stat-label">Total Integration</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.totalFrames}</div>
        <div class="stat-label">Total Exposures</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.uniqueTargets}</div>
        <div class="stat-label">Unique Targets</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.uniqueNights}</div>
        <div class="stat-label">Imaging Nights</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.avgHfr}</div>
        <div class="stat-label">Average HFR</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.avgStars}</div>
        <div class="stat-label">Avg Stars / Frame</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.avgRms}"</div>
        <div class="stat-label">Avg Guiding RMS</div>
      </div>
    `;

    // Top targets calculation
    const targetMap = new Map();
    for (const r of this.rows) {
      targetMap.set(r.targetName, (targetMap.get(r.targetName) || 0) + r.duration);
    }
    const topTargets = Array.from(targetMap.entries())
      .map(([name, dur]) => ({ name, hours: dur / 3600 }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 6);

    const maxTargetHours = topTargets[0] ? topTargets[0].hours : 1;

    this.topTargetsList.innerHTML = topTargets.map(t => `
      <div>
        <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:3px;">
          <span style="font-weight:600; color:var(--text-primary);">${t.name}</span>
          <span style="font-family:var(--font-mono); color:var(--accent-cyan);">${t.hours.toFixed(1)} hrs</span>
        </div>
        <div style="width:100%; height:6px; background:rgba(255,255,255,0.05); border-radius:3px; overflow:hidden;">
          <div style="width:${(t.hours / maxTargetHours) * 100}%; height:100%; background:linear-gradient(90deg, var(--accent-purple), var(--accent-cyan)); border-radius:3px;"></div>
        </div>
      </div>
    `).join('');

    // Breakdown by Filter
    const filterMap = new Map();
    for (const r of this.rows) {
      filterMap.set(r.filter, (filterMap.get(r.filter) || 0) + r.duration);
    }
    const filterList = Array.from(filterMap.entries())
      .map(([name, dur]) => ({ name, hours: dur / 3600 }))
      .sort((a, b) => b.hours - a.hours);

    const totalHours = parseFloat(stats.totalHours) || 1;

    this.filterRigBreakdown.innerHTML = filterList.map(f => `
      <div>
        <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:3px;">
          <span style="font-weight:600; color:var(--text-secondary);">${f.name}</span>
          <span style="font-family:var(--font-mono); color:var(--text-primary);">${f.hours.toFixed(1)} hrs (${((f.hours / totalHours) * 100).toFixed(0)}%)</span>
        </div>
        <div style="width:100%; height:6px; background:rgba(255,255,255,0.05); border-radius:3px; overflow:hidden;">
          <div style="width:${(f.hours / totalHours) * 100}%; height:100%; background:var(--accent-cyan); border-radius:3px;"></div>
        </div>
      </div>
    `).join('');

    // Table rows (first 100)
    const sampleRows = this.rows.slice(0, 50);
    this.tableBody.innerHTML = sampleRows.map(r => `
      <tr style="border-bottom:1px solid rgba(90, 120, 180, 0.1); color:var(--text-secondary);">
        <td style="padding:6px 8px; font-family:var(--font-mono);">${r.dateOnly}</td>
        <td style="padding:6px 8px; font-weight:500; color:var(--text-primary);">${r.targetName}</td>
        <td style="padding:6px 8px;">${r.filter}</td>
        <td style="padding:6px 8px;">${r.rig}</td>
        <td style="padding:6px 8px; font-family:var(--font-mono);">${r.duration}s</td>
        <td style="padding:6px 8px; font-family:var(--font-mono);">${r.hfr ? r.hfr.toFixed(2) : '-'}</td>
        <td style="padding:6px 8px; font-family:var(--font-mono);">${r.stars}</td>
        <td style="padding:6px 8px; font-family:var(--font-mono);">${r.rmsTotal ? r.rmsTotal.toFixed(2) : '-'}</td>
      </tr>
    `).join('');
  },

  resize() {},
  destroy() {}
};
