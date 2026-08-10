import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export default {
  id: 'celestial-globe',
  name: 'Celestial Globe (3D)',
  icon: '🌐',

  init(container, dataStore) {
    this.container = container;
    this.dataStore = dataStore;
    this.binSizeDeg = 1.0; // default 1 degree binning
    this.colorMode = 'filter'; // filter, rig, target, hfr, duration
    this.autoRotate = false;
    this.sphereRadius = 10;
    this.binnedData = new Map();

    this.createDomStructure();
    this.initThreeScene();
    this.initRaycaster();

    // Resize handler
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
  },

  createDomStructure() {
    this.container.innerHTML = `
      <div class="floating-controls">
        <div class="floating-control-item">
          <label>Bin Size:</label>
          <select id="globe-bin-size" class="select-input" style="width: 80px;">
            <option value="0.5">0.5°</option>
            <option value="1.0" selected>1.0°</option>
            <option value="2.0">2.0°</option>
            <option value="5.0">5.0°</option>
          </select>
        </div>
        <div class="floating-control-item">
          <label>Color By:</label>
          <select id="globe-color-mode" class="select-input" style="width: 120px;">
            <option value="filter" selected>Filter</option>
            <option value="rig">Rig</option>
            <option value="target">Target</option>
            <option value="hfr">HFR Quality</option>
            <option value="duration">Integration Time</option>
          </select>
        </div>
        <div class="floating-control-item">
          <button id="globe-auto-spin" class="btn btn-sm">
            <span>🔄 Auto-Rotate</span>
          </button>
        </div>
        <div class="floating-control-item">
          <button id="globe-reset-cam" class="btn btn-sm">
            <span>🎯 Reset View</span>
          </button>
        </div>
      </div>
      <div id="globe-canvas-container" style="width:100%; height:100%;"></div>
      <div id="globe-legend" class="viz-legend"></div>
      <div id="globe-tooltip" class="viz-tooltip"></div>
    `;

    this.canvasContainer = this.container.querySelector('#globe-canvas-container');
    this.legendContainer = this.container.querySelector('#globe-legend');
    this.tooltip = this.container.querySelector('#globe-tooltip');

    // Controls listeners
    this.container.querySelector('#globe-bin-size').addEventListener('change', (e) => {
      this.binSizeDeg = parseFloat(e.target.value);
      this.rebuildCylinders();
    });

    this.container.querySelector('#globe-color-mode').addEventListener('change', (e) => {
      this.colorMode = e.target.value;
      this.rebuildCylinders();
    });

    const spinBtn = this.container.querySelector('#globe-auto-spin');
    spinBtn.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      spinBtn.classList.toggle('btn-primary', this.autoRotate);
    });

    this.container.querySelector('#globe-reset-cam').addEventListener('click', () => {
      this.resetCamera();
    });
  },

  initThreeScene() {
    const width = this.canvasContainer.clientWidth || window.innerWidth;
    const height = this.canvasContainer.clientHeight || window.innerHeight;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070c);

    // Camera
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    this.resetCamera();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.canvasContainer.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 50;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0x00f0ff, 1.2);
    dirLight1.position.set(20, 20, 20);
    this.scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x9d4edd, 0.8);
    dirLight2.position.set(-20, -20, -20);
    this.scene.add(dirLight2);

    // Groups
    this.globeGroup = new THREE.Group();
    this.cylindersGroup = new THREE.Group();
    this.gridGroup = new THREE.Group();
    this.starsGroup = new THREE.Group();

    this.scene.add(this.globeGroup);
    this.globeGroup.add(this.gridGroup);
    this.globeGroup.add(this.cylindersGroup);
    this.scene.add(this.starsGroup);

    // Build Celestial Sphere Wireframe & Grid
    this.buildCelestialGrid();
    this.buildBackgroundStars();

    // Animation Loop
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  },

  resetCamera() {
    this.camera.position.set(0, 8, 26);
    this.camera.lookAt(0, 0, 0);
    if (this.controls) this.controls.reset();
  },

  buildCelestialGrid() {
    const R = this.sphereRadius;

    // Outer wireframe sphere
    const sphereGeo = new THREE.SphereGeometry(R, 36, 18);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0x1a2642,
      wireframe: true,
      transparent: true,
      opacity: 0.15
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    this.gridGroup.add(sphereMesh);

    // Equatorial Plane Disk
    const eqGeo = new THREE.RingGeometry(R - 0.05, R + 0.05, 64);
    const eqMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.4
    });
    const eqMesh = new THREE.Mesh(eqGeo, eqMat);
    eqMesh.rotation.x = Math.PI / 2;
    this.gridGroup.add(eqMesh);

    // Grid lines for RA (Hour circles every 2 hours = 30 deg)
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.3
    });

    for (let h = 0; h < 24; h += 2) {
      const raRad = (h * 15 * Math.PI) / 180;
      const points = [];
      for (let dec = -90; dec <= 90; dec += 5) {
        const decRad = (dec * Math.PI) / 180;
        const x = R * Math.cos(decRad) * Math.cos(raRad);
        const y = R * Math.sin(decRad);
        const z = R * Math.cos(decRad) * Math.sin(raRad);
        points.push(new THREE.Vector3(x, y, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, lineMat);
      this.gridGroup.add(line);

      // Add RA labels (0h, 2h...)
      const labelText = `${h}h`;
      const sprite = this.createTextSprite(labelText, '#00f0ff');
      const lx = (R + 0.6) * Math.cos(raRad);
      const lz = (R + 0.6) * Math.sin(raRad);
      sprite.position.set(lx, 0, lz);
      this.gridGroup.add(sprite);
    }

    // Grid lines for Dec (Parallels -60, -30, +30, +60)
    for (const dec of [-60, -30, 30, 60]) {
      const decRad = (dec * Math.PI) / 180;
      const rDec = R * Math.cos(decRad);
      const y = R * Math.sin(decRad);
      const points = [];
      for (let ra = 0; ra <= 360; ra += 5) {
        const raRad = (ra * Math.PI) / 180;
        const x = rDec * Math.cos(raRad);
        const z = rDec * Math.sin(raRad);
        points.push(new THREE.Vector3(x, y, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(geo, lineMat);
      this.gridGroup.add(line);
    }

    // Celestial Poles Markers
    const poleGeo = new THREE.ConeGeometry(0.3, 1.2, 8);
    const nPoleMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const nPole = new THREE.Mesh(poleGeo, nPoleMat);
    nPole.position.set(0, R + 0.6, 0);
    this.gridGroup.add(nPole);

    const sPoleMat = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const sPole = new THREE.Mesh(poleGeo, sPoleMat);
    sPole.rotation.x = Math.PI;
    sPole.position.set(0, -R - 0.6, 0);
    this.gridGroup.add(sPole);
  },

  buildBackgroundStars() {
    const starsGeo = new THREE.BufferGeometry();
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const r = 80 + Math.random() * 60;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const c = new THREE.Color();
      c.setHSL(0.55 + Math.random() * 0.15, 0.6, 0.7 + Math.random() * 0.3);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starsMat = new THREE.PointsMaterial({
      size: 1.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.8
    });

    const starField = new THREE.Points(starsGeo, starsMat);
    this.starsGroup.add(starField);
  },

  createTextSprite(text, color = '#ffffff') {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = color;
    ctx.font = 'Bold 16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 32, 16);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(1.5, 0.75, 1);
    return sprite;
  },

  update(filteredRows) {
    this.currentRows = filteredRows || [];
    this.rebuildCylinders();
  },

  rebuildCylinders() {
    // Clear existing cylinders
    while (this.cylindersGroup.children.length > 0) {
      const obj = this.cylindersGroup.children[0];
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
      this.cylindersGroup.remove(obj);
    }

    if (!this.currentRows || !this.currentRows.length) {
      this.renderLegend();
      return;
    }

    // Group rows into sky bins
    const B = this.binSizeDeg;
    this.binnedData.clear();

    for (const r of this.currentRows) {
      const raDeg = r.targetRa * 15; // 0..360
      const decDeg = r.targetDec;    // -90..+90

      const binRa = Math.floor(raDeg / B) * B + B / 2;
      const binDec = Math.floor((decDeg + 90) / B) * B + B / 2 - 90;

      const key = `${binRa.toFixed(2)}_${binDec.toFixed(2)}`;

      if (!this.binnedData.has(key)) {
        this.binnedData.set(key, {
          binRa,
          binDec,
          totalDuration: 0,
          frames: 0,
          targets: new Set(),
          filters: new Map(),
          rigs: new Map(),
          hfrSum: 0,
          hfrCount: 0,
          rows: []
        });
      }

      const bin = this.binnedData.get(key);
      bin.totalDuration += r.duration;
      bin.frames++;
      bin.targets.add(r.targetName);

      bin.filters.set(r.filter, (bin.filters.get(r.filter) || 0) + r.duration);
      bin.rigs.set(r.rig, (bin.rigs.get(r.rig) || 0) + r.duration);

      if (r.hfr > 0) {
        bin.hfrSum += r.hfr;
        bin.hfrCount++;
      }
      bin.rows.push(r);
    }

    // Find max duration for scaling overall tower height
    let maxDur = 0;
    this.binnedData.forEach(bin => {
      if (bin.totalDuration > maxDur) maxDur = bin.totalDuration;
    });

    const R = this.sphereRadius;
    const cylRadius = Math.max(0.12, 0.15 * (B / 1.0));

    // Render stacked cylinders per bin
    this.binnedData.forEach((bin) => {
      const totalHours = bin.totalDuration / 3600;
      const totalHeight = 0.3 + (totalHours / Math.max(1, maxDur / 3600)) * 5.5;

      const raRad = (bin.binRa * Math.PI) / 180;
      const decRad = (bin.binDec * Math.PI) / 180;

      const nx = Math.cos(decRad) * Math.cos(raRad);
      const ny = Math.sin(decRad);
      const nz = Math.cos(decRad) * Math.sin(raRad);
      const normal = new THREE.Vector3(nx, ny, nz);
      const yAxis = new THREE.Vector3(0, 1, 0);

      // Check if we stack segments by category (filter, rig, target) or render continuous gradient (hfr, duration)
      if (this.colorMode === 'filter' || this.colorMode === 'rig' || this.colorMode === 'target') {
        const catMap = new Map();

        if (this.colorMode === 'filter') {
          bin.filters.forEach((dur, f) => catMap.set(f, dur));
        } else if (this.colorMode === 'rig') {
          bin.rigs.forEach((dur, r) => catMap.set(r, dur));
        } else if (this.colorMode === 'target') {
          // Group duration by target name in bin
          bin.rows.forEach(r => {
            catMap.set(r.targetName, (catMap.get(r.targetName) || 0) + r.duration);
          });
        }

        const categories = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
        let currentOffset = 0;

        categories.forEach(([catName, catDuration]) => {
          const segFraction = catDuration / bin.totalDuration;
          const segHeight = Math.max(0.1, totalHeight * segFraction);
          const segHours = catDuration / 3600;

          // Segment center position along normal
          const segCenterR = R + currentOffset + segHeight / 2;
          const pos = normal.clone().multiplyScalar(segCenterR);

          const geometry = new THREE.CylinderGeometry(cylRadius, cylRadius * 0.95, segHeight, 16);
          const colorHex = this.getCategoryHex(catName, this.colorMode);
          const color = new THREE.Color(colorHex);

          const material = new THREE.MeshStandardMaterial({
            color: color,
            metalness: 0.3,
            roughness: 0.3,
            emissive: color,
            emissiveIntensity: 0.25
          });

          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.copy(pos);
          mesh.quaternion.setFromUnitVectors(yAxis, normal);

          mesh.userData = {
            bin,
            totalHours,
            category: catName,
            categoryHours: segHours
          };

          this.cylindersGroup.add(mesh);
          currentOffset += segHeight;
        });
      } else {
        // Continuous color modes: hfr, duration
        const pos = normal.clone().multiplyScalar(R + totalHeight / 2);
        const geometry = new THREE.CylinderGeometry(cylRadius, cylRadius * 0.9, totalHeight, 16);
        const color = this.calculateBinColor(bin);

        const material = new THREE.MeshStandardMaterial({
          color: color,
          metalness: 0.3,
          roughness: 0.3,
          emissive: color,
          emissiveIntensity: 0.2
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(pos);
        mesh.quaternion.setFromUnitVectors(yAxis, normal);

        mesh.userData = { bin, totalHours, category: null };
        this.cylindersGroup.add(mesh);
      }
    });

    this.renderLegend();
  },

  calculateBinColor(bin) {
    if (this.colorMode === 'hfr') {
      const avgHfr = bin.hfrCount ? bin.hfrSum / bin.hfrCount : 3;
      if (avgHfr < 2.0) return new THREE.Color(0x10b981);
      if (avgHfr < 3.0) return new THREE.Color(0xffb703);
      return new THREE.Color(0xff2a85);
    } else if (this.colorMode === 'duration') {
      const hours = bin.totalDuration / 3600;
      if (hours < 2) return new THREE.Color(0x3b82f6);
      if (hours < 10) return new THREE.Color(0x00f0ff);
      return new THREE.Color(0xffb703);
    }
    return new THREE.Color(0x00f0ff);
  },

  getCategoryHex(catName, mode) {
    if (mode === 'filter') return this.getFilterHex(catName);
    if (mode === 'rig') return this.getRigHex(catName);
    return this.stringToHex(catName);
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

  renderLegend() {
    if (!this.legendContainer) return;
    this.legendContainer.innerHTML = '';

    const titleMap = {
      filter: 'Filter Categories',
      rig: 'Rig Categories',
      target: 'Target Categories',
      hfr: 'HFR Quality',
      duration: 'Integration Hours'
    };

    let contentHtml = `<div class="legend-title">${titleMap[this.colorMode] || 'Legend'}</div>`;

    if (this.colorMode === 'filter') {
      const filters = Array.from(new Set(this.currentRows.map(r => r.filter))).sort();
      contentHtml += `<div class="legend-items-container">`;
      filters.forEach(f => {
        const hex = this.getFilterHex(f);
        contentHtml += `
          <div class="legend-item">
            <span class="legend-swatch" style="background:${hex};"></span>
            <span>${f}</span>
          </div>`;
      });
      contentHtml += `</div>`;
    } else if (this.colorMode === 'rig') {
      const rigs = Array.from(new Set(this.currentRows.map(r => r.rig))).sort();
      contentHtml += `<div class="legend-items-container">`;
      rigs.forEach(r => {
        const hex = this.getRigHex(r);
        contentHtml += `
          <div class="legend-item">
            <span class="legend-swatch" style="background:${hex};"></span>
            <span>${r}</span>
          </div>`;
      });
      contentHtml += `</div>`;
    } else if (this.colorMode === 'target') {
      const targets = Array.from(new Set(this.currentRows.map(r => r.targetName))).slice(0, 10);
      contentHtml += `<div class="legend-items-container">`;
      targets.forEach(t => {
        const hex = this.stringToHex(t);
        contentHtml += `
          <div class="legend-item">
            <span class="legend-swatch" style="background:${hex};"></span>
            <span>${t}</span>
          </div>`;
      });
      contentHtml += `</div>`;
    } else if (this.colorMode === 'hfr') {
      contentHtml += `
        <div class="legend-gradient-bar">
          <div class="gradient-strip" style="background: linear-gradient(to right, #10b981, #ffb703, #ff2a85);"></div>
          <div class="gradient-labels">
            <span>&lt; 2.0 (Sharp)</span>
            <span>2.5</span>
            <span>&gt; 3.0 (Soft)</span>
          </div>
        </div>`;
    } else if (this.colorMode === 'duration') {
      contentHtml += `
        <div class="legend-gradient-bar">
          <div class="gradient-strip" style="background: linear-gradient(to right, #3b82f6, #00f0ff, #ffb703);"></div>
          <div class="gradient-labels">
            <span>&lt; 2h</span>
            <span>5h</span>
            <span>&gt; 10h</span>
          </div>
        </div>`;
    }

    this.legendContainer.innerHTML = contentHtml;
  },

  initRaycaster() {
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.hoveredObject = null;

    const onPointerMove = (event) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      this.checkIntersection(event.clientX, event.clientY);
    };

    this.renderer.domElement.addEventListener('pointermove', onPointerMove);
  },

  checkIntersection(clientX, clientY) {
    if (!this.cylindersGroup || !this.cylindersGroup.children.length) return;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const intersects = this.raycaster.intersectObjects(this.cylindersGroup.children);

    if (intersects.length > 0) {
      const obj = intersects[0].object;
      if (this.hoveredObject !== obj) {
        if (this.hoveredObject) {
          this.hoveredObject.material.emissiveIntensity = 0.25;
        }
        this.hoveredObject = obj;
        this.hoveredObject.material.emissiveIntensity = 0.75;
      }

      const { bin, totalHours, category, categoryHours } = obj.userData;
      const targetsList = Array.from(bin.targets).join(', ');
      const raHours = (bin.binRa / 15).toFixed(2);
      const decDeg = bin.binDec.toFixed(1);
      const avgHfr = bin.hfrCount ? (bin.hfrSum / bin.hfrCount).toFixed(2) : 'N/A';

      let catHtml = '';
      if (category && categoryHours) {
        catHtml = `<div class="tooltip-row"><span>Segment (${category}):</span> <span class="tooltip-value" style="color:var(--accent-cyan);">${categoryHours.toFixed(1)} hrs</span></div>`;
      }

      this.tooltip.innerHTML = `
        <div class="tooltip-title">${targetsList || 'Sky Bin'}</div>
        <div class="tooltip-row"><span>Coords (RA / Dec):</span> <span class="tooltip-value">${raHours}h / ${decDeg}°</span></div>
        ${catHtml}
        <div class="tooltip-row"><span>Total Integration:</span> <span class="tooltip-value">${totalHours.toFixed(1)} hrs (${bin.frames} frames)</span></div>
        <div class="tooltip-row"><span>Avg HFR:</span> <span class="tooltip-value">${avgHfr}</span></div>
      `;
      this.tooltip.style.left = `${clientX}px`;
      this.tooltip.style.top = `${clientY}px`;
      this.tooltip.classList.add('active');
    } else {
      if (this.hoveredObject) {
        this.hoveredObject.material.emissiveIntensity = 0.25;
        this.hoveredObject = null;
      }
      this.tooltip.classList.remove('active');
    }
  },

  animate() {
    requestAnimationFrame(this.animate);

    if (this.autoRotate && this.globeGroup) {
      this.globeGroup.rotation.y += 0.002;
    }

    if (this.controls) {
      this.controls.update();
    }

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  },

  resize() {
    if (!this.renderer || !this.camera || !this.canvasContainer) return;
    const width = this.canvasContainer.clientWidth;
    const height = this.canvasContainer.clientHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  },

  destroy() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.renderer) {
      this.renderer.dispose();
      this.canvasContainer.removeChild(this.renderer.domElement);
    }
  }
};
