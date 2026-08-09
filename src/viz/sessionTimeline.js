import * as d3 from 'd3';

export default {
  id: 'session-timeline',
  name: 'Session Timeline & Trends',
  icon: '📅',

  init(container, dataStore) {
    this.container = container;
    this.dataStore = dataStore;
    this.subView = 'calendar'; // 'calendar', 'timeline', 'hfr'
    this.colorBy = 'filter';   // 'filter', 'rig', 'target'

    this.createDomStructure();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
  },

  createDomStructure() {
    this.container.innerHTML = `
      <div class="floating-controls">
        <div class="floating-control-item">
          <label>View Mode:</label>
          <div class="tabs-container" style="padding: 2px;">
            <button id="tl-btn-calendar" class="tab-btn btn-sm active">🗓 Calendar Heatmap</button>
            <button id="tl-btn-timeline" class="tab-btn btn-sm">⏱ Exposure Timeline</button>
            <button id="tl-btn-hfr" class="tab-btn btn-sm">📈 Quality Trends</button>
          </div>
        </div>
        <div class="floating-control-item">
          <label>Color By:</label>
          <select id="tl-color-by" class="select-input" style="width: 100px;">
            <option value="filter" selected>Filter</option>
            <option value="rig">Rig</option>
            <option value="target">Target</option>
          </select>
        </div>
      </div>
      <div id="timeline-chart-container" style="width:100%; height:100%; padding-top: 70px; padding-left: 20px; padding-right: 20px; box-sizing: border-box; overflow-y: auto;"></div>
      <div id="tl-tooltip" class="viz-tooltip"></div>
    `;

    this.chartContainer = this.container.querySelector('#timeline-chart-container');
    this.tooltip = this.container.querySelector('#tl-tooltip');

    // Button event listeners
    const btnCal = this.container.querySelector('#tl-btn-calendar');
    const btnTime = this.container.querySelector('#tl-btn-timeline');
    const btnHfr = this.container.querySelector('#tl-btn-hfr');

    const updateActiveSubView = (newView, activeBtn) => {
      this.subView = newView;
      [btnCal, btnTime, btnHfr].forEach(b => b.classList.remove('active'));
      activeBtn.classList.add('active');
      this.renderCurrentSubView();
    };

    btnCal.addEventListener('click', () => updateActiveSubView('calendar', btnCal));
    btnTime.addEventListener('click', () => updateActiveSubView('timeline', btnTime));
    btnHfr.addEventListener('click', () => updateActiveSubView('hfr', btnHfr));

    this.container.querySelector('#tl-color-by').addEventListener('change', (e) => {
      this.colorBy = e.target.value;
      this.renderCurrentSubView();
    });
  },

  update(filteredRows) {
    this.currentRows = filteredRows || [];
    this.renderCurrentSubView();
  },

  renderCurrentSubView() {
    this.chartContainer.innerHTML = '';
    if (!this.currentRows || !this.currentRows.length) {
      this.chartContainer.innerHTML = `
        <div style="display:flex; justify-content:center; align-items:center; height:60%; color: var(--text-muted);">
          No session data available for current filters.
        </div>
      `;
      return;
    }

    if (this.subView === 'calendar') {
      this.renderCalendarHeatmap();
    } else if (this.subView === 'timeline') {
      this.renderExposureTimeline();
    } else if (this.subView === 'hfr') {
      this.renderQualityTrends();
    }
  },

  renderCalendarHeatmap() {
    const width = this.chartContainer.clientWidth - 40;
    const height = Math.max(400, this.chartContainer.clientHeight - 80);

    // Group rows by Date
    const dailyMap = new Map();
    for (const r of this.currentRows) {
      if (!dailyMap.has(r.dateOnly)) {
        dailyMap.set(r.dateOnly, {
          dateOnly: r.dateOnly,
          dateObj: new Date(r.dateOnly),
          duration: 0,
          frames: 0,
          targets: new Set(),
          filters: new Set(),
          hfrSum: 0,
          hfrCount: 0
        });
      }
      const day = dailyMap.get(r.dateOnly);
      day.duration += r.duration;
      day.frames++;
      day.targets.add(r.targetName);
      day.filters.add(r.filter);
      if (r.hfr > 0) {
        day.hfrSum += r.hfr;
        day.hfrCount++;
      }
    }

    const daysData = Array.from(dailyMap.values());
    if (!daysData.length) return;

    // Years present
    const years = Array.from(new Set(daysData.map(d => d.dateObj.getFullYear()))).sort();

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', width)
      .attr('height', years.length * 160 + 60);

    const cellSize = 15;
    const maxHours = d3.max(daysData, d => d.duration / 3600) || 1;

    // Color Scale: Deep Space Blue to Vibrant Cyan
    const colorScale = d3.scaleSequential()
      .domain([0, maxHours])
      .interpolator(d3.interpolateRgb('#162238', '#00f0ff'));

    years.forEach((year, yIdx) => {
      const gYear = svg.append('g')
        .attr('transform', `translate(40, ${yIdx * 160 + 40})`);

      // Year Label
      gYear.append('text')
        .attr('x', -10)
        .attr('y', -10)
        .attr('fill', '#00f0ff')
        .attr('font-size', '14px')
        .attr('font-weight', 'bold')
        .text(year);

      // Month Labels
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      monthNames.forEach((month, mIdx) => {
        const firstDayOfMonth = new Date(year, mIdx, 1);
        const weekIdx = d3.timeWeek.count(d3.timeYear(firstDayOfMonth), firstDayOfMonth);
        gYear.append('text')
          .attr('x', weekIdx * (cellSize + 3))
          .attr('y', -8)
          .attr('fill', '#64748b')
          .attr('font-size', '10px')
          .text(month);
      });

      // Filter days for this year
      const yearDays = daysData.filter(d => d.dateObj.getFullYear() === year);

      gYear.selectAll('.day-rect')
        .data(yearDays)
        .enter()
        .append('rect')
        .attr('class', 'day-rect')
        .attr('width', cellSize)
        .attr('height', cellSize)
        .attr('x', d => d3.timeWeek.count(d3.timeYear(d.dateObj), d.dateObj) * (cellSize + 3))
        .attr('y', d => d.dateObj.getDay() * (cellSize + 3))
        .attr('rx', 3)
        .attr('fill', d => colorScale(d.duration / 3600))
        .attr('stroke', 'rgba(255,255,255,0.05)')
        .attr('cursor', 'pointer')
        .on('pointermove', (event, d) => {
          const hours = (d.duration / 3600).toFixed(1);
          const targetsStr = Array.from(d.targets).join(', ');
          const filtersStr = Array.from(d.filters).join(', ');
          const avgHfr = d.hfrCount ? (d.hfrSum / d.hfrCount).toFixed(2) : 'N/A';

          this.tooltip.innerHTML = `
            <div class="tooltip-title">${d.dateOnly}</div>
            <div class="tooltip-row"><span>Integration:</span> <span class="tooltip-value">${hours} hrs (${d.frames} frames)</span></div>
            <div class="tooltip-row"><span>Targets:</span> <span class="tooltip-value">${targetsStr}</span></div>
            <div class="tooltip-row"><span>Filters:</span> <span class="tooltip-value">${filtersStr}</span></div>
            <div class="tooltip-row"><span>Avg HFR:</span> <span class="tooltip-value">${avgHfr}</span></div>
          `;
          this.tooltip.style.left = `${event.clientX}px`;
          this.tooltip.style.top = `${event.clientY}px`;
          this.tooltip.classList.add('active');
        })
        .on('pointerleave', () => {
          this.tooltip.classList.remove('active');
        });
    });
  },

  renderExposureTimeline() {
    const width = this.chartContainer.clientWidth - 40;
    
    // Group rows by Session Date
    const sessionMap = new Map();
    for (const r of this.currentRows) {
      if (!sessionMap.has(r.dateOnly)) {
        sessionMap.set(r.dateOnly, []);
      }
      sessionMap.get(r.dateOnly).push(r);
    }

    const sessions = Array.from(sessionMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0])) // latest date top
      .slice(0, 30); // show top 30 sessions for clean timeline rendering

    const rowHeight = 24;
    const height = sessions.length * rowHeight + 80;

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', width)
      .attr('height', height);

    const margin = { top: 30, right: 30, bottom: 30, left: 100 };
    const chartWidth = width - margin.left - margin.right;

    // Time scale across night (18:00 to 06:00 next day normalized to 0..12 hours)
    const xScale = d3.scaleLinear()
      .domain([18, 30]) // 18:00 (6 PM) to 30:00 (6 AM)
      .range([0, chartWidth]);

    const xAxis = d3.axisBottom(xScale)
      .tickFormat(h => {
        const normalizedH = Math.floor(h % 24);
        return `${normalizedH}:00`;
      });

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    g.append('g')
      .attr('transform', `translate(0, ${sessions.length * rowHeight})`)
      .call(xAxis)
      .attr('color', '#64748b');

    sessions.forEach(([dateStr, frames], idx) => {
      const yPos = idx * rowHeight;

      // Session date label
      g.append('text')
        .attr('x', -10)
        .attr('y', yPos + 15)
        .attr('text-anchor', 'end')
        .attr('fill', '#94a3b8')
        .attr('font-size', '11px')
        .attr('font-family', 'var(--font-mono)')
        .text(dateStr);

      // Render each exposure block
      frames.forEach(r => {
        let hour = r.hourOfNight;
        if (hour < 12) hour += 24; // shift after midnight hours (e.g. 1 AM -> 25)

        const x = xScale(hour);
        const w = Math.max(2, xScale(hour + r.duration / 3600) - x);

        let color = '#00f0ff';
        if (this.colorBy === 'filter') {
          color = this.getFilterHex(r.filter);
        } else if (this.colorBy === 'rig') {
          color = this.getRigHex(r.rig);
        } else {
          color = this.stringToHex(r.targetName);
        }

        g.append('rect')
          .attr('x', x)
          .attr('y', yPos + 3)
          .attr('width', w)
          .attr('height', rowHeight - 6)
          .attr('rx', 2)
          .attr('fill', color)
          .attr('opacity', 0.85)
          .attr('cursor', 'pointer')
          .on('pointermove', (event) => {
            this.tooltip.innerHTML = `
              <div class="tooltip-title">${r.targetName}</div>
              <div class="tooltip-row"><span>Time:</span> <span class="tooltip-value">${r.dateTime.toLocaleTimeString()}</span></div>
              <div class="tooltip-row"><span>Filter / Rig:</span> <span class="tooltip-value">${r.filter} (${r.rig})</span></div>
              <div class="tooltip-row"><span>Exposure:</span> <span class="tooltip-value">${r.duration}s</span></div>
              <div class="tooltip-row"><span>HFR:</span> <span class="tooltip-value">${r.hfr.toFixed(2)}</span></div>
            `;
            this.tooltip.style.left = `${event.clientX}px`;
            this.tooltip.style.top = `${event.clientY}px`;
            this.tooltip.classList.add('active');
          })
          .on('pointerleave', () => {
            this.tooltip.classList.remove('active');
          });
      });
    });
  },

  renderQualityTrends() {
    const width = this.chartContainer.clientWidth - 40;
    const height = Math.max(400, this.chartContainer.clientHeight - 80);

    const margin = { top: 30, right: 30, bottom: 50, left: 60 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;

    // Filter out 0 HFR rows
    const validRows = this.currentRows.filter(r => r.hfr > 0 && r.hfr < 10)
      .sort((a, b) => a.dateTime - b.dateTime);

    if (!validRows.length) return;

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', width)
      .attr('height', height);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const xScale = d3.scaleTime()
      .domain(d3.extent(validRows, d => d.dateTime))
      .range([0, chartWidth]);

    const yScale = d3.scaleLinear()
      .domain([0, d3.max(validRows, d => d.hfr) * 1.1])
      .range([chartHeight, 0]);

    // Axes
    g.append('g')
      .attr('transform', `translate(0, ${chartHeight})`)
      .call(d3.axisBottom(xScale))
      .attr('color', '#64748b');

    g.append('g')
      .call(d3.axisLeft(yScale))
      .attr('color', '#64748b');

    // Y Axis Label
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -45)
      .attr('x', -chartHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94a3b8')
      .attr('font-size', '12px')
      .text('Half-Flux Radius (HFR)');

    // Scatter points
    g.selectAll('.hfr-dot')
      .data(validRows)
      .enter()
      .append('circle')
      .attr('class', 'hfr-dot')
      .attr('cx', d => xScale(d.dateTime))
      .attr('cy', d => yScale(d.hfr))
      .attr('r', 3)
      .attr('fill', d => {
        if (this.colorBy === 'filter') return this.getFilterHex(d.filter);
        if (this.colorBy === 'rig') return this.getRigHex(d.rig);
        return this.stringToHex(d.targetName);
      })
      .attr('opacity', 0.6)
      .attr('cursor', 'pointer')
      .on('pointermove', (event, d) => {
        this.tooltip.innerHTML = `
          <div class="tooltip-title">${d.targetName} (${d.filter})</div>
          <div class="tooltip-row"><span>Date:</span> <span class="tooltip-value">${d.dateOnly}</span></div>
          <div class="tooltip-row"><span>HFR:</span> <span class="tooltip-value">${d.hfr.toFixed(2)}</span></div>
          <div class="tooltip-row"><span>Stars:</span> <span class="tooltip-value">${d.stars}</span></div>
        `;
        this.tooltip.style.left = `${event.clientX}px`;
        this.tooltip.style.top = `${event.clientY}px`;
        this.tooltip.classList.add('active');
      })
      .on('pointerleave', () => {
        this.tooltip.classList.remove('active');
      });
  },

  getFilterHex(filterName) {
    const f = (filterName || '').toUpperCase();
    if (f.startsWith('H')) return '#ff3b5c';
    if (f.startsWith('O')) return '#00f0ff';
    if (f.startsWith('S')) return '#d0006f';
    if (f.startsWith('R')) return '#ff5252';
    if (f.startsWith('G')) return '#4caf50';
    if (f.startsWith('B')) return '#2196f3';
    if (f.startsWith('L')) return '#e0f7fa';
    if (f.includes('SV220')) return '#9d4edd';
    return '#7c4dff';
  },

  getRigHex(rigName) {
    const r = (rigName || '').toLowerCase();
    if (r.includes('narrowband')) return '#ff007f';
    if (r.includes('widefield')) return '#9d4edd';
    if (r.includes('rgb')) return '#00f0ff';
    return '#ffb703';
  },

  stringToHex(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const c = (hash & 0x00ffffff).toString(16).toUpperCase();
    return '#' + '00000'.substring(0, 6 - c.length) + c;
  },

  resize() {
    this.renderCurrentSubView();
  },

  destroy() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
  }
};
