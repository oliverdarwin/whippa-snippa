const HELPER = 'http://localhost:4949';

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'capture') {
    chrome.tabs
      .captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then((dataUrl) => reply({ dataUrl }))
      .catch((e) => reply({ error: String(e && e.message) }));
    return true;
  }
  if (msg.type === 'api') {
    fetch(HELPER + msg.path, {
      method: msg.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: msg.body ? JSON.stringify(msg.body) : undefined,
    })
      .then((r) => r.json())
      .then((data) => reply({ data }))
      .catch(() => reply({ error: 'helper-down' }));
    return true;
  }
});

chrome.action.onClicked.addListener((tab) => {
  chrome.tabs.sendMessage(tab.id, { type: 'start' }).catch(() => {});
});
