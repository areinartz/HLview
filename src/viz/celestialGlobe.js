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
          <select id="globe-color-mode" class="select-input" style="width: 110px;">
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
      <div id="globe-tooltip" class="viz-tooltip"></div>
    `;

    this.canvasContainer = this.container.querySelector('#globe-canvas-container');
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

      // Soft blue/cyan/white star color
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

    if (!this.currentRows || !this.currentRows.length) return;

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

    // Find max duration for scaling height
    let maxDur = 0;
    this.binnedData.forEach(bin => {
      if (bin.totalDuration > maxDur) maxDur = bin.totalDuration;
    });

    const R = this.sphereRadius;
    const cylRadius = Math.max(0.12, 0.15 * (B / 1.0));

    // Render cylinder per bin
    this.binnedData.forEach((bin) => {
      const totalHours = bin.totalDuration / 3600;
      // Cylinder height: min 0.3, max 6.0 units
      const height = 0.3 + (totalHours / Math.max(1, maxDur / 3600)) * 5.5;

      const raRad = (bin.binRa * Math.PI) / 180;
      const decRad = (bin.binDec * Math.PI) / 180;

      // Normal unit vector from center of sphere outwards
      const nx = Math.cos(decRad) * Math.cos(raRad);
      const ny = Math.sin(decRad);
      const nz = Math.cos(decRad) * Math.sin(raRad);
      const normal = new THREE.Vector3(nx, ny, nz);

      // Cylinder position: center is at R + height/2 along normal
      const pos = normal.clone().multiplyScalar(R + height / 2);

      const geometry = new THREE.CylinderGeometry(cylRadius, cylRadius * 0.9, height, 16);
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

      // Align cylinder Y-axis to normal vector
      const yAxis = new THREE.Vector3(0, 1, 0);
      mesh.quaternion.setFromUnitVectors(yAxis, normal);

      // Attach data payload for raycasting tooltips
      mesh.userData = { bin, totalHours };

      this.cylindersGroup.add(mesh);
    });
  },

  calculateBinColor(bin) {
    if (this.colorMode === 'filter') {
      // Find dominant filter
      let topFilter = 'Unfiltered';
      let maxD = 0;
      bin.filters.forEach((dur, f) => {
        if (dur > maxD) {
          maxD = dur;
          topFilter = f;
        }
      });
      return this.getFilterColor(topFilter);
    } else if (this.colorMode === 'rig') {
      let topRig = 'Unfiltered';
      let maxD = 0;
      bin.rigs.forEach((dur, r) => {
        if (dur > maxD) {
          maxD = dur;
          topRig = r;
        }
      });
      return this.getRigColor(topRig);
    } else if (this.colorMode === 'target') {
      const firstTarget = Array.from(bin.targets)[0] || 'Unknown';
      return this.stringToColor(firstTarget);
    } else if (this.colorMode === 'hfr') {
      const avgHfr = bin.hfrCount ? bin.hfrSum / bin.hfrCount : 3;
      // 1.5 -> Green (0x10b981), 2.5 -> Yellow (0xffb703), 4.0+ -> Red (0xff2a85)
      if (avgHfr < 2.0) return new THREE.Color(0x10b981);
      if (avgHfr < 3.0) return new THREE.Color(0xffb703);
      return new THREE.Color(0xff2a85);
    } else if (this.colorMode === 'duration') {
      const hours = bin.totalDuration / 3600;
      // Blue -> Cyan -> Gold
      if (hours < 2) return new THREE.Color(0x3b82f6);
      if (hours < 10) return new THREE.Color(0x00f0ff);
      return new THREE.Color(0xffb703);
    }
    return new THREE.Color(0x00f0ff);
  },

  getFilterColor(filterName) {
    const f = (filterName || '').toUpperCase();
    if (f.startsWith('H')) return new THREE.Color(0xff3b5c);
    if (f.startsWith('O')) return new THREE.Color(0x00f0ff);
    if (f.startsWith('S')) return new THREE.Color(0xd0006f);
    if (f.startsWith('R')) return new THREE.Color(0xff5252);
    if (f.startsWith('G')) return new THREE.Color(0x4caf50);
    if (f.startsWith('B')) return new THREE.Color(0x2196f3);
    if (f.startsWith('L')) return new THREE.Color(0xe0f7fa);
    if (f.includes('SV220')) return new THREE.Color(0x9d4edd);
    return new THREE.Color(0x7c4dff);
  },

  getRigColor(rigName) {
    const r = (rigName || '').toLowerCase();
    if (r.includes('narrowband')) return new THREE.Color(0xff007f);
    if (r.includes('widefield')) return new THREE.Color(0x9d4edd);
    if (r.includes('rgb')) return new THREE.Color(0x00f0ff);
    return new THREE.Color(0xffb703);
  },

  stringToColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const c = (hash & 0x00ffffff).toString(16).toUpperCase();
    const hex = '#' + '00000'.substring(0, 6 - c.length) + c;
    return new THREE.Color(hex);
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
          this.hoveredObject.material.emissiveIntensity = 0.2;
        }
        this.hoveredObject = obj;
        this.hoveredObject.material.emissiveIntensity = 0.7;
      }

      const { bin, totalHours } = obj.userData;
      const targetsList = Array.from(bin.targets).join(', ');
      const raHours = (bin.binRa / 15).toFixed(2);
      const decDeg = bin.binDec.toFixed(1);
      const avgHfr = bin.hfrCount ? (bin.hfrSum / bin.hfrCount).toFixed(2) : 'N/A';

      this.tooltip.innerHTML = `
        <div class="tooltip-title">${targetsList || 'Sky Bin'}</div>
        <div class="tooltip-row"><span>Coords (RA / Dec):</span> <span class="tooltip-value">${raHours}h / ${decDeg}°</span></div>
        <div class="tooltip-row"><span>Integration Time:</span> <span class="tooltip-value">${totalHours.toFixed(1)} hrs (${bin.frames} frames)</span></div>
        <div class="tooltip-row"><span>Avg HFR:</span> <span class="tooltip-value">${avgHfr}</span></div>
      `;
      this.tooltip.style.left = `${clientX}px`;
      this.tooltip.style.top = `${clientY}px`;
      this.tooltip.classList.add('active');
    } else {
      if (this.hoveredObject) {
        this.hoveredObject.material.emissiveIntensity = 0.2;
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
