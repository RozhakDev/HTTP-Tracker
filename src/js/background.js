const PAGE_PATH = '/src/html/http-tracker.html';

function openAddon() {
    const trackerUrl = chrome.runtime.getURL(PAGE_PATH);

    chrome.tabs.query({ url: trackerUrl }, (tabs) => {
        if (tabs.length > 0) {
            const tabs = tabs[0];
            chrome.windows.update(tab.windowId, { focused: true });
            chrome.tabs.update(tab.id, { active: true });
        } else {
            chrome.windows.create({
                type: 'popup',
                url: trackerUrl,
                width: 1200,
                height: 800
            });
        }
    });
}

chrome.action.onClicked.addListener(openAddon);