// Saves the CSV as a file. The settings page asks for the folder and has the text, but the Pebble
// phone app only lets a plugin write files. This is the whole plugin, and it shares no data with
// other apps.

Pebble.registerConfigHandler(function (message, respond) {
  Pebble.fileSystem.getHandle(message.folder).then(function (folder) {
    return folder.getFileHandle(message.name, { create: true });
  }).then(function (file) {
    return file.createWritable();
  }).then(function (writable) {
    return writable.write(message.text).then(function () { return writable.close(); });
  }).then(function () {
    respond({ saved: true });
  }, function (e) {
    respond({ error: e.name || 'Error' });
  });
});
