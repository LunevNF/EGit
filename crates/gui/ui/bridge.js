window.invoke = (command, args = {}) => window.__TAURI__.core.invoke(command, args);
