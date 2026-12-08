const { contextBridge, ipcRenderer } = require('electron');

const commands = ['read', 'refresh', 'select', 'requestAccess', 'openPrivacySettings', 'reminders', 'theme', 'openMain', 'hidePopover'];
function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('localCalendar', {
  ...Object.fromEntries(commands.map((command) => [
    command, (value) => ipcRenderer.invoke(`calendar:${command}`, value),
  ])),
  onState: (callback) => subscribe('calendar:state', callback),
});
contextBridge.exposeInMainWorld('taskistDesktop', {
  reminderOpen: (payload) => ipcRenderer.send('taskist:reminder-open', payload),
  onReminderAction: (callback) => subscribe('taskist:reminder-action', callback),
});
