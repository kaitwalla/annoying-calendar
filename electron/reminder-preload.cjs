// Bridge for the dedicated full-screen reminder window. Receives the meeting
// payload from main, and reports the button the user clicked back to main.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('reminderBridge', {
  onData: (cb) => ipcRenderer.on('taskist:reminder-data', (_e, data) => cb(data)),
  action: (a) => ipcRenderer.send('taskist:reminder-action', a),
});
