import { dataStore } from '../data/dataStore.js';

export class FileModal {
  constructor() {
    this.createDom();
    this.bindEvents();
  }

  createDom() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'file-modal-overlay';

    overlay.innerHTML = `
      <div class="modal-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <h3 style="font-size:1.1rem; color:var(--accent-cyan);">📁 Load NINA Session Logs</h3>
          <button id="modal-close-btn" class="btn btn-sm" style="border:none; background:none; font-size:1.2rem;">✕</button>
        </div>
        
        <div id="drop-zone" class="drag-drop-zone">
          <div class="drag-icon">🔭</div>
          <div style="font-weight:600; font-size:1rem; margin-bottom:6px;">Drag & Drop NINA CSV files here</div>
          <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:16px;">Or select CSV files from your computer</div>
          <div style="display:flex; gap:10px; justify-content:center;">
            <label class="btn btn-primary">
              Choose CSV Files
              <input type="file" id="file-picker-input" multiple accept=".csv" style="display:none;" />
            </label>
            <label class="btn">
              Choose Folder
              <input type="file" id="folder-picker-input" webkitdirectory directory multiple style="display:none;" />
            </label>
          </div>
        </div>

        <div style="margin-top:20px; font-size:0.75rem; color:var(--text-muted); text-align:center;">
          Supports single or batch NINA history CSV logs. All data processing is client-side in your browser.
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;
    this.dropZone = overlay.querySelector('#drop-zone');
    this.fileInput = overlay.querySelector('#file-picker-input');
    this.folderInput = overlay.querySelector('#folder-picker-input');
    this.closeBtn = overlay.querySelector('#modal-close-btn');
  }

  bindEvents() {
    this.closeBtn.addEventListener('click', () => this.hide());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.hide();
    });

    // Drag & Drop
    ['dragenter', 'dragover'].forEach(evtName => {
      this.dropZone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(evtName => {
      this.dropZone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropZone.classList.remove('dragover');
      });
    });

    this.dropZone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files && files.length) {
        this.handleFiles(files);
      }
    });

    this.fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length) {
        this.handleFiles(e.target.files);
      }
    });

    this.folderInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length) {
        const csvFiles = Array.from(e.target.files).filter(f => f.name.toLowerCase().endsWith('.csv'));
        this.handleFiles(csvFiles);
      }
    });
  }

  handleFiles(files) {
    dataStore.loadFiles(files);
    this.hide();
  }

  show() {
    this.overlay.classList.add('active');
  }

  hide() {
    this.overlay.classList.remove('active');
  }
}
