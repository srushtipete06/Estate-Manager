const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('estateDesktop', {
  offline: true,
});
