import './index.css';
import { dataStore } from './data/dataStore.js';
import { pluginRegistry } from './pluginRegistry.js';
import { Sidebar } from './ui/sidebar.js';
import { FileModal } from './ui/fileModal.js';

// Import Visualization Plugins
import celestialGlobe from './viz/celestialGlobe.js';
import sessionTimeline from './viz/sessionTimeline.js';
import statsPanel from './viz/statsPanel.js';

// Vite glob import for example dataset
const exampleFilesGlob = import.meta.glob('/example_data/*.csv', { query: '?raw', import: 'default' });

document.addEventListener('DOMContentLoaded', () => {
  const tabsContainer = document.querySelector('#app-tabs-container');
  const viewContainer = document.querySelector('#main-view-container');
  const sidebarPanel = document.querySelector('#sidebar-panel');
  const openModalBtn = document.querySelector('#open-file-modal-btn');
  const loadExampleBtn = document.querySelector('#load-example-btn');
  const toggleSidebarBtn = document.querySelector('#toggle-sidebar-btn');

  // Register Plugins
  pluginRegistry.register(celestialGlobe);
  pluginRegistry.register(sessionTimeline);
  pluginRegistry.register(statsPanel);

  // Render Tabs
  renderPluginTabs(tabsContainer, viewContainer);

  // Mount Plugins DOM
  pluginRegistry.mountAll(viewContainer, dataStore);

  // Initialize UI Components
  const sidebar = new Sidebar(sidebarPanel);
  const fileModal = new FileModal();

  // Button Listeners
  openModalBtn.addEventListener('click', () => fileModal.show());
  toggleSidebarBtn.addEventListener('click', () => {
    sidebarPanel.classList.toggle('collapsed');
  });

  loadExampleBtn.addEventListener('click', () => {
    loadExampleData();
  });

  // Subscribe to DataStore updates
  dataStore.subscribe((store) => {
    pluginRegistry.notifyDataUpdate(store.filteredRows);
  });

  // Resize Listener
  window.addEventListener('resize', () => {
    pluginRegistry.notifyResize();
  });

  // Auto-load example data on first boot
  loadExampleData();
});

function renderPluginTabs(tabsContainer, viewContainer) {
  tabsContainer.innerHTML = '';
  const plugins = pluginRegistry.getPlugins();

  plugins.forEach((plugin) => {
    const btn = document.createElement('button');
    btn.className = `tab-btn ${plugin.id === pluginRegistry.activePluginId ? 'active' : ''}`;
    btn.innerHTML = `<span>${plugin.icon}</span> <span>${plugin.name}</span>`;

    btn.addEventListener('click', () => {
      tabsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      pluginRegistry.setActivePlugin(plugin.id, viewContainer, dataStore);
    });

    tabsContainer.appendChild(btn);
  });
}

async function loadExampleData() {
  dataStore.setLoading(true);
  try {
    const keys = Object.keys(exampleFilesGlob);
    if (!keys.length) {
      console.warn('No example files found in glob');
      dataStore.setLoading(false);
      return;
    }

    const loadPromises = keys.map(async (key) => {
      const fileName = key.split('/').pop();
      const csvText = await exampleFilesGlob[key]();
      return { csvText, fileName };
    });

    const fileResults = await Promise.all(loadPromises);
    for (const { csvText, fileName } of fileResults) {
      await dataStore.loadCSVText(csvText, fileName);
    }
  } catch (err) {
    console.error('Error loading example dataset:', err);
  } finally {
    dataStore.setLoading(false);
  }
}
