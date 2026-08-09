class PluginRegistry {
  constructor() {
    this.plugins = new Map();
    this.activePluginId = null;
    this.containers = new Map();
    this.listeners = new Set();
  }

  register(plugin) {
    if (!plugin || !plugin.id) {
      throw new Error('Plugin must have an id');
    }
    this.plugins.set(plugin.id, plugin);
    if (!this.activePluginId) {
      this.activePluginId = plugin.id;
    }
    this.notify();
  }

  getPlugins() {
    return Array.from(this.plugins.values());
  }

  getActivePlugin() {
    return this.plugins.get(this.activePluginId);
  }

  setActivePlugin(id, viewContainer, dataStore) {
    if (!this.plugins.has(id)) return;
    const oldId = this.activePluginId;
    this.activePluginId = id;

    // Show/hide plugin containers
    this.plugins.forEach((plugin, pId) => {
      const container = this.containers.get(pId);
      if (container) {
        if (pId === id) {
          container.classList.add('active');
          if (plugin.update) {
            plugin.update(dataStore.filteredRows);
          }
          if (plugin.resize) {
            plugin.resize();
          }
        } else {
          container.classList.remove('active');
        }
      }
    });

    this.notify();
  }

  mountAll(viewContainer, dataStore) {
    this.plugins.forEach((plugin, id) => {
      let panel = viewContainer.querySelector(`.viz-panel[data-plugin-id="${id}"]`);
      if (!panel) {
        panel = document.createElement('div');
        panel.className = `viz-panel ${id === this.activePluginId ? 'active' : ''}`;
        panel.setAttribute('data-plugin-id', id);
        viewContainer.appendChild(panel);
      }
      this.containers.set(id, panel);

      if (plugin.init) {
        plugin.init(panel, dataStore);
      }
    });
  }

  notifyDataUpdate(filteredRows) {
    const active = this.getActivePlugin();
    if (active && active.update) {
      active.update(filteredRows);
    }
  }

  notifyResize() {
    const active = this.getActivePlugin();
    if (active && active.resize) {
      active.resize();
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    this.listeners.forEach(fn => fn(this));
  }
}

export const pluginRegistry = new PluginRegistry();
