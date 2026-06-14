chrome.runtime.onInstalled.addListener(() => {
  console.log('P2P Stream Player installed.');
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'PLAYER_READY') {
    sendResponse({ ok: true, source: sender.id });
    return true;
  }

  if (message?.type === 'PING') {
    sendResponse({ ok: true, type: 'PONG' });
    return true;
  }

  return false;
});
