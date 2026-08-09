import { dataStore } from '../data/dataStore.js';
import { rigManager } from '../data/rigManager.js';

export class Sidebar {
  constructor(sidebarContainer) {
    this.container = sidebarContainer;
    this.initDom();
    this.bindEvents();

    dataStore.subscribe(() => this.onDataStoreChange());
    rigManager.subscribe(() => this.renderRigManager());
  }

  initDom() {
    this.container.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-title">
          <span>⚡ Data Filters & Rigs</span>
        </div>
        <button id="sidebar-close-btn" class="btn btn-sm">✕</button>
      </div>
      <div class="sidebar-content">
        <!-- Target Filter -->
        <div class="control-group">
          <div class="control-label">
            <span>Targets</span>
            <span id="target-count-badge" class="logo-subtitle">All</span>
          </div>
          <input type="text" id="target-search-input" class="input-text" placeholder="Search targets..." />
          <div id="target-checkbox-group" class="checkbox-group"></div>
        </div>

        <!-- Filter Name Filter -->
        <div class="control-group">
          <div class="control-label">Filter Types</div>
          <div id="filter-checkbox-group" class="checkbox-group"></div>
        </div>

        <!-- Rig Filter & Manager -->
        <div class="control-group">
          <div class="control-label">
            <span>Rig Groupings</span>
            <button id="add-rig-btn" class="btn btn-sm" style="padding:1px 6px;">+ New Rig</button>
          </div>
          <div id="rig-manager-container" style="display:flex; flex-direction:column; gap:10px;"></div>
        </div>

        <!-- Exposure Duration & Autofocus -->
        <div class="control-group">
          <div class="control-label">Exposure & Quality</div>
          <label class="checkbox-item">
            <input type="checkbox" id="exclude-af-checkbox" />
            <span>Exclude Autofocus frames (&lt; 5s)</span>
          </label>
        </div>

        <!-- Date Range -->
        <div class="control-group">
          <div class="control-label">Date Range</div>
          <div style="display:flex; gap:8px;">
            <input type="date" id="start-date-input" class="input-text" />
            <input type="date" id="end-date-input" class="input-text" />
          </div>
        </div>

        <!-- Reset Button -->
        <div style="margin-top:auto; padding-top:16px;">
          <button id="reset-filters-btn" class="btn btn-primary" style="width:100%; justify-center;">
            🔄 Reset All Filters
          </button>
        </div>
      </div>
    `;

    this.targetSearch = this.container.querySelector('#target-search-input');
    this.targetGroup = this.container.querySelector('#target-checkbox-group');
    this.filterGroup = this.container.querySelector('#filter-checkbox-group');
    this.rigContainer = this.container.querySelector('#rig-manager-container');
    this.excludeAfCheckbox = this.container.querySelector('#exclude-af-checkbox');
    this.startDateInput = this.container.querySelector('#start-date-input');
    this.endDateInput = this.container.querySelector('#end-date-input');
    this.resetBtn = this.container.querySelector('#reset-filters-btn');
    this.addRigBtn = this.container.querySelector('#add-rig-btn');
    this.closeBtn = this.container.querySelector('#sidebar-close-btn');

    this.selectedTargets = new Set();
    this.selectedFilters = new Set();
    this.selectedRigs = new Set();
  }

  bindEvents() {
    this.targetSearch.addEventListener('input', () => this.renderTargetsList());

    this.excludeAfCheckbox.addEventListener('change', (e) => {
      dataStore.updateFilters({ excludeAutofocus: e.target.checked });
    });

    const onDateChange = () => {
      dataStore.updateFilters({
        startDate: this.startDateInput.value || null,
        endDate: this.endDateInput.value || null
      });
    };
    this.startDateInput.addEventListener('change', onDateChange);
    this.endDateInput.addEventListener('change', onDateChange);

    this.resetBtn.addEventListener('click', () => {
      this.selectedTargets.clear();
      this.selectedFilters.clear();
      this.selectedRigs.clear();
      this.targetSearch.value = '';
      this.startDateInput.value = '';
      this.endDateInput.value = '';
      this.excludeAfCheckbox.checked = false;
      dataStore.updateFilters({
        targets: [],
        filterNames: [],
        rigs: [],
        startDate: null,
        endDate: null,
        searchQuery: '',
        excludeAutofocus: false
      });
      this.onDataStoreChange();
    });

    this.addRigBtn.addEventListener('click', () => {
      const name = prompt('Enter new Rig name (e.g. Dual-Head Rig):');
      if (name) {
        rigManager.addRig(name);
      }
    });

    this.closeBtn.addEventListener('click', () => {
      this.container.classList.add('collapsed');
    });
  }

  onDataStoreChange() {
    this.renderTargetsList();
    this.renderFiltersList();
    this.renderRigManager();

    const bounds = dataStore.getDateBounds();
    if (bounds.min && !this.startDateInput.value) {
      this.startDateInput.min = bounds.min;
      this.endDateInput.max = bounds.max;
    }
  }

  renderTargetsList() {
    const targets = dataStore.getDiscoveredTargets();
    const query = this.targetSearch.value.toLowerCase();
    const filtered = targets.filter(t => t.toLowerCase().includes(query));

    this.targetGroup.innerHTML = filtered.map(t => `
      <label class="checkbox-item">
        <input type="checkbox" value="${t}" ${this.selectedTargets.has(t) ? 'checked' : ''} />
        <span>${t}</span>
      </label>
    `).join('');

    this.targetGroup.querySelectorAll('input').forEach(chk => {
      chk.addEventListener('change', (e) => {
        if (e.target.checked) this.selectedTargets.add(e.target.value);
        else this.selectedTargets.delete(e.target.value);

        dataStore.updateFilters({ targets: Array.from(this.selectedTargets) });
      });
    });
  }

  renderFiltersList() {
    const filters = dataStore.getDiscoveredFilters();
    this.filterGroup.innerHTML = filters.map(f => `
      <label class="checkbox-item">
        <input type="checkbox" value="${f}" ${this.selectedFilters.has(f) ? 'checked' : ''} />
        <span>${f}</span>
      </label>
    `).join('');

    this.filterGroup.querySelectorAll('input').forEach(chk => {
      chk.addEventListener('change', (e) => {
        if (e.target.checked) this.selectedFilters.add(e.target.value);
        else this.selectedFilters.delete(e.target.value);

        dataStore.updateFilters({ filterNames: Array.from(this.selectedFilters) });
      });
    });
  }

  renderRigManager() {
    const rigs = rigManager.rigs;
    const allFilters = dataStore.getDiscoveredFilters();

    this.rigContainer.innerHTML = Object.entries(rigs).map(([rigName, filterList]) => `
      <div class="rig-card">
        <div class="rig-title-row">
          <input type="text" class="rig-name-input" value="${rigName}" data-old-name="${rigName}" />
          <button class="btn btn-sm delete-rig-btn" data-rig="${rigName}" style="padding:0 4px; color:var(--accent-pink); border:none; background:none;">✕</button>
        </div>
        <div class="filter-chips">
          ${filterList.map(f => `
            <span class="chip">
              ${f}
              <span class="remove-chip" data-filter="${f}" data-rig="${rigName}">×</span>
            </span>
          `).join('')}
        </div>
        <select class="select-input add-filter-to-rig-select" data-rig="${rigName}" style="font-size:0.75rem; padding:4px;">
          <option value="">+ Assign filter to this rig...</option>
          ${allFilters.filter(f => !filterList.includes(f)).map(f => `
            <option value="${f}">${f}</option>
          `).join('')}
        </select>
      </div>
    `).join('');

    // Wire up Rig interactions
    this.rigContainer.querySelectorAll('.rig-name-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const oldName = e.target.getAttribute('data-old-name');
        const newName = e.target.value.trim();
        if (newName && oldName !== newName) {
          rigManager.renameRig(oldName, newName);
        }
      });
    });

    this.rigContainer.querySelectorAll('.delete-rig-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const rigName = e.target.getAttribute('data-rig');
        if (confirm(`Delete rig '${rigName}'?`)) {
          rigManager.deleteRig(rigName);
        }
      });
    });

    this.rigContainer.querySelectorAll('.remove-chip').forEach(chip => {
      chip.addEventListener('click', (e) => {
        const filterName = e.target.getAttribute('data-filter');
        rigManager.assignFilterToRig(filterName, null);
      });
    });

    this.rigContainer.querySelectorAll('.add-filter-to-rig-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const filterName = e.target.value;
        const rigName = e.target.getAttribute('data-rig');
        if (filterName && rigName) {
          rigManager.assignFilterToRig(filterName, rigName);
        }
      });
    });
  }
}
