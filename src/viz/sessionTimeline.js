import * as d3 from 'd3';

export default {
  id: 'session-timeline',
  name: 'Timeline & Metric Trends',
  icon: '📅',

  init(container, dataStore) {
    this.container = container;
    this.dataStore = dataStore;
    this.subView = 'calendar';   // 'calendar', 'timeline', 'metric'
    this.colorBy = 'filter';     // 'filter', 'rig', 'target'
    this.selectedMetric = 'hfr'; // 'hfr', 'stars', 'rmsTotal', 'temperature', 'focuserPosition'
    this.includeEmptyDays = false;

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
            <button id="tl-btn-timeline" class="tab-btn btn-sm">📊 Timeline</button>
            <button id="tl-btn-metric" class="tab-btn btn-sm">📈 Metric Trends</button>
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
        <div class="floating-control-item" id="empty-days-select-item" style="display: none;">
          <label class="checkbox-item" style="font-size:0.8rem; cursor:pointer;">
            <input type="checkbox" id="tl-include-empty-days" />
            <span>Include all calendar days</span>
          </label>
        </div>
        <div class="floating-control-item" id="metric-select-item" style="display: none;">
          <label>Metric:</label>
          <select id="tl-metric-select" class="select-input" style="width: 140px;">
            <option value="hfr" selected>HFR</option>
            <option value="stars">Stars Count</option>
            <option value="rmsTotal">Guiding RMS</option>
            <option value="temperature">Sensor Temp</option>
            <option value="focuserPosition">Focuser Pos</option>
            <option value="duration">Exposure Time</option>
          </select>
        </div>
      </div>
      <div id="timeline-chart-container" style="width:100%; height:100%; padding-top: 70px; padding-left: 20px; padding-right: 20px; box-sizing: border-box; overflow-y: auto;"></div>
      <div id="tl-legend" class="viz-legend"></div>
      <div id="tl-tooltip" class="viz-tooltip"></div>
    `;

    this.chartContainer = this.container.querySelector('#timeline-chart-container');
    this.legendContainer = this.container.querySelector('#tl-legend');
    this.tooltip = this.container.querySelector('#tl-tooltip');
    this.metricSelectItem = this.container.querySelector('#metric-select-item');
    this.emptyDaysSelectItem = this.container.querySelector('#empty-days-select-item');

    const btnCal = this.container.querySelector('#tl-btn-calendar');
    const btnTime = this.container.querySelector('#tl-btn-timeline');
    const btnMetric = this.container.querySelector('#tl-btn-metric');

    const updateActiveSubView = (newView, activeBtn) => {
      this.subView = newView;
      [btnCal, btnTime, btnMetric].forEach(b => b.classList.remove('active'));
      activeBtn.classList.add('active');

      if (newView === 'metric') {
        this.metricSelectItem.style.display = 'flex';
        this.emptyDaysSelectItem.style.display = 'none';
      } else if (newView === 'timeline') {
        this.metricSelectItem.style.display = 'none';
        this.emptyDaysSelectItem.style.display = 'flex';
      } else {
        this.metricSelectItem.style.display = 'none';
        this.emptyDaysSelectItem.style.display = 'none';
      }

      this.renderCurrentSubView();
    };

    btnCal.addEventListener('click', () => updateActiveSubView('calendar', btnCal));
    btnTime.addEventListener('click', () => updateActiveSubView('timeline', btnTime));
    btnMetric.addEventListener('click', () => updateActiveSubView('metric', btnMetric));

    this.container.querySelector('#tl-color-by').addEventListener('change', (e) => {
      this.colorBy = e.target.value;
      this.renderCurrentSubView();
    });

    this.container.querySelector('#tl-metric-select').addEventListener('change', (e) => {
      this.selectedMetric = e.target.value;
      this.renderCurrentSubView();
    });

    this.container.querySelector('#tl-include-empty-days').addEventListener('change', (e) => {
      this.includeEmptyDays = e.target.checked;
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
      if (this.legendContainer) this.legendContainer.innerHTML = '';
      return;
    }

    if (this.subView === 'calendar') {
      this.renderCalendarHeatmap();
    } else if (this.subView === 'timeline') {
      this.renderStackedBarTimeline();
    } else if (this.subView === 'metric') {
      this.renderMetricTrends();
    }
  },

  /* ----------------------------------------------------
     1. CALENDAR HEATMAP
  ---------------------------------------------------- */
  renderCalendarHeatmap() {
    const width = this.chartContainer.clientWidth - 40;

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

    const years = Array.from(new Set(daysData.map(d => d.dateObj.getFullYear()))).sort();
    const cellSize = 15;
    const maxHours = d3.max(daysData, d => d.duration / 3600) || 1;

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', width)
      .attr('height', years.length * 160 + 60);

    const colorScale = d3.scaleSequential()
      .domain([0, maxHours])
      .interpolator(d3.interpolateRgb('#162238', '#00f0ff'));

    years.forEach((year, yIdx) => {
      const gYear = svg.append('g')
        .attr('transform', `translate(40, ${yIdx * 160 + 40})`);

      gYear.append('text')
        .attr('x', -10)
        .attr('y', -10)
        .attr('fill', '#00f0ff')
        .attr('font-size', '14px')
        .attr('font-weight', 'bold')
        .text(year);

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

    this.renderCalendarLegend(maxHours);
  },

  /* ----------------------------------------------------
     2. STACKED BAR CHART TIMELINE
  ---------------------------------------------------- */
  renderStackedBarTimeline() {
    const containerWidth = this.chartContainer.clientWidth - 40;
    const containerHeight = Math.max(450, this.chartContainer.clientHeight - 80);

    const margin = { top: 30, right: 30, bottom: 80, left: 60 };
    const chartWidth = containerWidth - margin.left - margin.right;
    const chartHeight = containerHeight - margin.top - margin.bottom;

    // Group data by Date and Sub-category (Filter, Rig, or Target)
    const datesMap = new Map();
    const categoriesSet = new Set();

    for (const r of this.currentRows) {
      const category = this.getCategoryValue(r);
      categoriesSet.add(category);

      if (!datesMap.has(r.dateOnly)) {
        datesMap.set(r.dateOnly, { dateOnly: r.dateOnly, totalHours: 0 });
      }
      const dayObj = datesMap.get(r.dateOnly);
      dayObj[category] = (dayObj[category] || 0) + r.duration / 3600;
      dayObj.totalHours += r.duration / 3600;
    }

    let datesData = [];
    const rawDates = Array.from(datesMap.keys()).sort();

    if (this.includeEmptyDays && rawDates.length > 0) {
      // Continuous date range from minDate to maxDate
      const minDateStr = rawDates[0];
      const maxDateStr = rawDates[rawDates.length - 1];

      const cur = new Date(minDateStr);
      const end = new Date(maxDateStr);

      while (cur <= end) {
        const dateStr = cur.toISOString().split('T')[0];
        if (datesMap.has(dateStr)) {
          datesData.push(datesMap.get(dateStr));
        } else {
          datesData.push({ dateOnly: dateStr, totalHours: 0 });
        }
        cur.setDate(cur.getDate() + 1);
      }
    } else {
      datesData = Array.from(datesMap.values())
        .sort((a, b) => a.dateOnly.localeCompare(b.dateOnly));
    }

    const categories = Array.from(categoriesSet).sort();
    if (!datesData.length) return;

    // Ensure all categories exist on every day object
    datesData.forEach(d => {
      categories.forEach(c => {
        if (d[c] === undefined) d[c] = 0;
      });
    });

    // D3 Stack generator
    const stack = d3.stack().keys(categories);
    const series = stack(datesData);

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', containerWidth)
      .attr('height', containerHeight);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    // X Scale: Band scale across dates
    const xScale = d3.scaleBand()
      .domain(datesData.map(d => d.dateOnly))
      .range([0, chartWidth])
      .padding(0.2);

    // Y Scale: Integration Hours
    const maxY = d3.max(datesData, d => d.totalHours) || 1;
    const yScale = d3.scaleLinear()
      .domain([0, maxY * 1.1])
      .range([chartHeight, 0]);

    // X Axis
    const xAxis = d3.axisBottom(xScale)
      .tickFormat((d, i) => {
        // If showing continuous empty days, show ticks sparsely if many days
        if (datesData.length > 40 && i % Math.ceil(datesData.length / 25) !== 0) {
          return '';
        }
        return d.substring(5);
      });

    const gX = g.append('g')
      .attr('transform', `translate(0, ${chartHeight})`)
      .call(xAxis)
      .attr('color', '#64748b');

    if (datesData.length > 15) {
      gX.selectAll('text')
        .attr('transform', 'rotate(-45)')
        .attr('text-anchor', 'end')
        .attr('dx', '-0.5em')
        .attr('dy', '0.5em')
        .attr('font-size', '10px');
    }

    // Y Axis
    g.append('g')
      .call(d3.axisLeft(yScale).ticks(6))
      .attr('color', '#64748b');

    // Y Axis Title
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -45)
      .attr('x', -chartHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94a3b8')
      .attr('font-size', '12px')
      .text('Total Integration Time (Hours)');

    // Stacked Bar Layers
    g.selectAll('.stack-layer')
      .data(series)
      .enter()
      .append('g')
      .attr('class', 'stack-layer')
      .attr('fill', d => this.getCategoryHex(d.key))
      .selectAll('rect')
      .data(d => d)
      .enter()
      .append('rect')
      .attr('x', d => xScale(d.data.dateOnly))
      .attr('y', d => yScale(d[1]))
      .attr('height', d => yScale(d[0]) - yScale(d[1]))
      .attr('width', Math.max(1, xScale.bandwidth()))
      .attr('rx', 1)
      .attr('cursor', 'pointer')
      .attr('opacity', 0.85)
      .on('pointermove', (event, d) => {
        const categoryKey = d3.select(event.target.parentNode).datum().key;
        const segmentHours = (d[1] - d[0]).toFixed(2);
        const dayTotalHours = d.data.totalHours.toFixed(2);
        const percentage = dayTotalHours > 0 ? ((segmentHours / dayTotalHours) * 100).toFixed(0) : '0';

        this.tooltip.innerHTML = `
          <div class="tooltip-title">${d.data.dateOnly} — ${categoryKey}</div>
          <div class="tooltip-row"><span>Segment Integration:</span> <span class="tooltip-value">${segmentHours} hrs (${percentage}%)</span></div>
          <div class="tooltip-row"><span>Day Total:</span> <span class="tooltip-value">${dayTotalHours} hrs</span></div>
        `;
        this.tooltip.style.left = `${event.clientX}px`;
        this.tooltip.style.top = `${event.clientY}px`;
        this.tooltip.classList.add('active');
      })
      .on('pointerleave', () => {
        this.tooltip.classList.remove('active');
      });

    this.renderCategoryLegend(categories);
  },

  /* ----------------------------------------------------
     3. METRIC TRENDS (Plottable metric over time)
  ---------------------------------------------------- */
  renderMetricTrends() {
    const containerWidth = this.chartContainer.clientWidth - 40;
    const containerHeight = Math.max(450, this.chartContainer.clientHeight - 80);

    const margin = { top: 30, right: 30, bottom: 60, left: 65 };
    const chartWidth = containerWidth - margin.left - margin.right;
    const chartHeight = containerHeight - margin.top - margin.bottom;

    const metric = this.selectedMetric;
    const metricLabels = {
      hfr: { title: 'Half-Flux Radius (HFR)', unit: '' },
      stars: { title: 'Detected Star Count', unit: ' stars' },
      rmsTotal: { title: 'Guiding RMS Total', unit: '″' },
      temperature: { title: 'Sensor Temperature', unit: '°C' },
      focuserPosition: { title: 'Focuser Position', unit: ' steps' },
      duration: { title: 'Exposure Duration', unit: 's' }
    };

    const metricMeta = metricLabels[metric] || { title: metric, unit: '' };

    // Filter rows with valid metric values
    const validRows = this.currentRows.filter(r => r[metric] !== undefined && r[metric] !== null && !isNaN(r[metric]))
      .sort((a, b) => a.dateTime - b.dateTime);

    if (!validRows.length) {
      this.chartContainer.innerHTML = `<div style="display:flex; justify-content:center; align-items:center; height:60%; color:var(--text-muted);">No metric data available for ${metricMeta.title}.</div>`;
      return;
    }

    const svg = d3.select(this.chartContainer)
      .append('svg')
      .attr('width', containerWidth)
      .attr('height', containerHeight);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const xScale = d3.scaleTime()
      .domain(d3.extent(validRows, d => d.dateTime))
      .range([0, chartWidth]);

    const yExtent = d3.extent(validRows, d => d[metric]);
    const minY = yExtent[0] > 0 ? yExtent[0] * 0.9 : yExtent[0] * 1.1;
    const maxY = yExtent[1] * 1.1 || 1;

    const yScale = d3.scaleLinear()
      .domain([minY, maxY])
      .range([chartHeight, 0]);

    // X Axis
    g.append('g')
      .attr('transform', `translate(0, ${chartHeight})`)
      .call(d3.axisBottom(xScale))
      .attr('color', '#64748b');

    // Y Axis
    g.append('g')
      .call(d3.axisLeft(yScale).ticks(6))
      .attr('color', '#64748b');

    // Y Axis Label
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -50)
      .attr('x', -chartHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94a3b8')
      .attr('font-size', '12px')
      .text(metricMeta.title);

    // Calculate Moving Average Trendline (window = 10 exposures)
    const windowSize = Math.max(3, Math.floor(validRows.length / 25));
    const movingAvgData = [];

    for (let i = 0; i < validRows.length; i++) {
      const start = Math.max(0, i - Math.floor(windowSize / 2));
      const end = Math.min(validRows.length, i + Math.ceil(windowSize / 2));
      const slice = validRows.slice(start, end);
      const avg = d3.mean(slice, d => d[metric]);
      movingAvgData.push({
        dateTime: validRows[i].dateTime,
        avg: avg
      });
    }

    // Draw Moving Average Line
    const lineGenerator = d3.line()
      .x(d => xScale(d.dateTime))
      .y(d => yScale(d.avg))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(movingAvgData)
      .attr('fill', 'none')
      .attr('stroke', '#00f0ff')
      .attr('stroke-width', 2.5)
      .attr('opacity', 0.85)
      .attr('d', lineGenerator);

    // Scatter dots
    g.selectAll('.metric-dot')
      .data(validRows)
      .enter()
      .append('circle')
      .attr('class', 'metric-dot')
      .attr('cx', d => xScale(d.dateTime))
      .attr('cy', d => yScale(d[metric]))
      .attr('r', 3)
      .attr('fill', d => this.getCategoryHex(this.getCategoryValue(d)))
      .attr('opacity', 0.55)
      .attr('cursor', 'pointer')
      .on('pointermove', (event, d) => {
        const catVal = this.getCategoryValue(d);
        const valStr = typeof d[metric] === 'number' ? d[metric].toFixed(2) : d[metric];

        this.tooltip.innerHTML = `
          <div class="tooltip-title">${d.targetName} (${catVal})</div>
          <div class="tooltip-row"><span>Time:</span> <span class="tooltip-value">${d.dateTime.toLocaleString()}</span></div>
          <div class="tooltip-row"><span>${metricMeta.title}:</span> <span class="tooltip-value">${valStr}${metricMeta.unit}</span></div>
          <div class="tooltip-row"><span>HFR / Stars:</span> <span class="tooltip-value">${d.hfr.toFixed(2)} / ${d.stars}</span></div>
        `;
        this.tooltip.style.left = `${event.clientX}px`;
        this.tooltip.style.top = `${event.clientY}px`;
        this.tooltip.classList.add('active');
      })
      .on('pointerleave', () => {
        this.tooltip.classList.remove('active');
      });

    // Categories present
    const categories = Array.from(new Set(validRows.map(d => this.getCategoryValue(d)))).sort();
    this.renderCategoryLegend(categories, true);
  },

  /* ----------------------------------------------------
     HELPERS & LEGENDS
  ---------------------------------------------------- */
  getCategoryValue(row) {
    if (this.colorBy === 'filter') return row.filter;
    if (this.colorBy === 'rig') return row.rig;
    return row.targetName;
  },

  getCategoryHex(val) {
    if (this.colorBy === 'filter') return this.getFilterHex(val);
    if (this.colorBy === 'rig') return this.getRigHex(val);
    return this.stringToHex(val);
  },

  getFilterHex(filterName) {
    const f = (filterName || '').trim().toUpperCase();
    if (!f || f === 'UNFILTERED') return '#7c4dff';
    if (f.includes('SV220') || f.includes('DUAL')) return '#9d4edd';
    if (f.startsWith('H')) return '#ff3b5c';
    if (f.startsWith('O')) return '#00f0ff';
    if (f.startsWith('S')) return '#d0006f';
    if (f.startsWith('R')) return '#ff5252';
    if (f.startsWith('G')) return '#4caf50';
    if (f.startsWith('B')) return '#2196f3';
    if (f.startsWith('L')) return '#e0f7fa';
    return '#a855f7';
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

  renderCalendarLegend(maxHours) {
    if (!this.legendContainer) return;
    this.legendContainer.innerHTML = `
      <div class="legend-title">Integration Intensity (Hours/Day)</div>
      <div class="legend-gradient-bar">
        <div class="gradient-strip" style="background: linear-gradient(to right, #162238, #00f0ff);"></div>
        <div class="gradient-labels">
          <span>0 hrs</span>
          <span>${(maxHours / 2).toFixed(1)} hrs</span>
          <span>${maxHours.toFixed(1)} hrs</span>
        </div>
      </div>
    `;
  },

  renderCategoryLegend(categories, includeTrendLine = false) {
    if (!this.legendContainer) return;
    const titleMap = {
      filter: 'Filter Categories',
      rig: 'Rig Categories',
      target: 'Target Categories'
    };

    let html = `<div class="legend-title">${titleMap[this.colorBy] || 'Legend'}</div>`;
    html += `<div class="legend-items-container">`;

    if (includeTrendLine) {
      html += `
        <div class="legend-item">
          <span class="legend-swatch" style="background:#00f0ff; height:3px; border-radius:1px;"></span>
          <span>Trendline (Moving Avg)</span>
        </div>`;
    }

    categories.slice(0, 15).forEach(cat => {
      const hex = this.getCategoryHex(cat);
      html += `
        <div class="legend-item">
          <span class="legend-swatch" style="background:${hex};"></span>
          <span>${cat}</span>
        </div>`;
    });

    html += `</div>`;
    this.legendContainer.innerHTML = html;
  },

  resize() {
    this.renderCurrentSubView();
  },

  destroy() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
  }
};
