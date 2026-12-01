# HLview — NINA Astronomy Session Log Visualizer

**HLview** is an interactive, client-side web application for visualizing and analyzing astrophotography imaging logs exported from **N.I.N.A. (Nighttime Imaging 'N' Astronomy)** (such as NINA Session History CSVs).

All CSV parsing, filtering, and rendering run locally in the browser—no backend or data upload is required.

---

## Features

### 1. Celestial Globe (3D)
Built with **Three.js**, the 3D Celestial Globe maps your imaging history onto an interactive equatorial celestial sphere:
- **Sky Binning:** Group exposures into angular sky bins (`0.5°`, `1.0°`, `2.0°`, or `5.0°` in RA/Dec).
- **Stacked 3D Towers:** Tower height scales with total integration time in that sky region.
- **Color Modes:**
  - **Filter / Rig / Target:** Renders proportional stacked cylinder segments per category.
  - **HFR Quality:** Color-codes bins by average Half-Flux Radius (`< 2.0`, `< 3.0`, `≥ 3.0`).
  - **Integration Time:** Color-codes bins by total hours (`< 2h`, `< 10h`, `≥ 10h`).
- **Interactive Controls:** Orbit, pan, and zoom (`OrbitControls`), toggle **Auto-Rotate**, **Reset View**, and hover over any tower segment for detailed RA/Dec, target, filter, frame count, and HFR tooltips.

### 2. Timeline & Metric Trends
Built with **D3.js**, this view offers three sub-modes:
- **Calendar Heatmap:** Year-by-year GitHub-style calendar grid showing daily integration intensity, with hover tooltips for integration hours, frame count, targets, and average HFR.
- **Timeline (Stacked Bar Chart):** Daily integration hours stacked by **Filter**, **Rig**, or **Target**, with an option to **Include all calendar days** (to visualize gaps between clear nights).
- **Metric Trends:** Time-series scatter plot with a smoothed moving-average trendline for:
  - Half-Flux Radius (`HFR`)
  - Detected Star Count (`Stars`)
  - Guiding RMS Total (`Rms Total`)
  - Sensor Temperature (`Temperature`)
  - Focuser Position (`Focuser Position`)
  - Exposure Duration (`Duration`)

### 3. Stats & Summary
A dashboard summarizing the currently filtered dataset:
- **KPI Cards:** Total Integration (hrs), Total Exposures, Unique Targets, Imaging Nights, Average HFR, Avg Stars / Frame, and Avg Guiding RMS.
- **Breakdowns:** Top Targets by Integration Time and Integration by Filter & Rig.
- **Exposure Log Table:** Tabular preview of filtered frames (Date, Target, Filter, Rig, Exposure, HFR, Stars, RMS).

### 4. Filtering & Custom Rig Management
The collapsible **Filters & Rigs** sidebar updates all active visualizations in real time:
- **Targets:** Searchable multi-select target list.
- **Filter Types:** Multi-select filter checkboxes.
- **Rig Groupings:** Create, rename, or delete custom rig groups (e.g., *Narrowband Rig*, *Widefield Rig*, *RGB Rig*), and assign/unassign filters to rigs. Mappings are persisted automatically in `localStorage` (`hlview_rig_mappings`), with automatic discovery for common narrowband (`H`, `O`, `S`, `Ha`, `OIII`, `SII`) and broadband (`L`, `R`, `G`, `B`) filters.
- **Exposure & Quality:** Option to **Exclude Autofocus frames (< 5s)**.
- **Date Range:** Filter sessions by start and end date.

### 5. Flexible CSV Loading
- **Drag & Drop / File & Folder Picker:** Load individual CSV files or an entire folder of NINA history CSVs via **Load CSV Logs**.
- **Automatic Deduplication:** Duplicate frames across overlapping log files are deduplicated by `Filename`.
- **Example Dataset Support:** Clicking **Load Example Data** (or booting when `/example_data/*.csv` files are present) automatically loads bundled sample logs via Vite glob imports. *(Note: `example_data` is listed in `.gitignore`.)*

---

## Tech Stack

- **[Vite](https://vitejs.dev/)** (`^8.2.0`) — Development server and bundler
- **[Three.js](https://threejs.org/)** (`^0.185.1`) — 3D WebGL Celestial Globe rendering
- **[D3.js](https://d3js.org/)** (`^7.9.0`) — Calendar heatmap, stacked bar timeline, and metric trend charts
- **[PapaParse](https://www.papaparse.com/)** (`^5.5.4`) — Fast client-side CSV parsing
- **Vanilla ES Modules & CSS** — Zero-framework reactive store and modular plugin architecture

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)
- `npm`

### Installation & Development

```bash
# Install dependencies
npm install

# Start the Vite development server
npm run dev
```

### Production Build

```bash
# Build for production into dist/
npm run build

# Preview the production build locally
npm run preview
```

---

## Supported NINA CSV Columns

HLview parses standard N.I.N.A. session history CSV exports using the following columns (falling back gracefully when optional fields are missing):

| Column | Description |
| :--- | :--- |
| `Id` | Frame identifier |
| `Target Name` | Name of the astronomical target |
| `Target Ra` | Right Ascension in hours (`0`–`24`) |
| `Target Dec` | Declination in degrees (`-90`–`+90`) |
| `Target PositionAngle` / `Target Rotation` | Camera/target rotation angle |
| `Filename` | Exposure filename (used for deduplication and date fallback) |
| `dateTime` | Timestamp of the exposure |
| `Duration` | Exposure duration in seconds |
| `Filter` | Filter name (defaults to `Unfiltered` if empty) |
| `HFR` | Half-Flux Radius |
| `Stars` | Detected star count |
| `Temperature` | Sensor temperature (°C) |
| `Focuser Position` | Focuser step position |
| `Rms Total` / `Rms` | Total guiding RMS (supports numeric values or strings like `Tot: 0.18 (0.68")`) |

---

## Architecture & Plugin System

```text
HLview/
├── index.html                  # App shell, header actions, view & sidebar containers
├── package.json
├── public/                     # Static assets (favicon, icons)
└── src/
    ├── main.js                 # Entry point, plugin registration, example data loader
    ├── pluginRegistry.js       # Visualization plugin lifecycle & tab management
    ├── index.css / style.css   # Application styling
    ├── data/
    │   ├── csvParser.js        # PapaParse wrapper, normalization & deduplication
    │   ├── dataStore.js        # Central reactive store & aggregate KPIs
    │   ├── filterEngine.js     # Multi-criteria row filtering
    │   └── rigManager.js       # Filter-to-rig mappings & localStorage persistence
    ├── ui/
    │   ├── fileModal.js        # Drag-and-drop / file & folder upload modal
    │   └── sidebar.js          # Filters & Rig Groupings sidebar
    └── viz/
        ├── celestialGlobe.js   # Three.js 3D Celestial Globe plugin
        ├── sessionTimeline.js  # D3.js Calendar, Timeline & Metric Trends plugin
        └── statsPanel.js       # Stats & Summary dashboard plugin
```

### Adding a Visualization Plugin
HLview uses a lightweight plugin registry ([`src/pluginRegistry.js`](src/pluginRegistry.js)). To add a new tab/visualization, export an object implementing the plugin interface and register it in [`src/main.js`](src/main.js):

```js
export default {
  id: 'my-custom-viz',
  name: 'Custom View',
  icon: '🔭',

  init(container, dataStore) {
    // Mount DOM / canvas inside container
  },
  update(filteredRows) {
    // Re-render when data or filters change
  },
  resize() {
    // Handle container or window resize
  },
  destroy() {
    // Optional cleanup
  }
};
```

Then register it in `src/main.js`:

```js
import myCustomViz from './viz/myCustomViz.js';
pluginRegistry.register(myCustomViz);
```
