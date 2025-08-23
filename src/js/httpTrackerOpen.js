const bringToFront = {
    focused: true,
};

const createWindowProperties = {
    type: 'popup',
    url: chrome.runtime.getURL(httpTracker.PAGE_PATH),
    state: 'normal',
};

/**
 * Check if the addon options page exists and bring it to the front if it does,
 * otherwise open the addon options page.
 */
function openAddonOptions() {
    chrome.windows.getAll({
        'populate': true,
    }, getAddonOptions);
}

/**
 * Check if the addon options page exists and bring it to the front if it does,
 * otherwise open the addon options page.
 * @param {array} details - The details of all the windows.
 */
function getAddonOptions(details) {
    let existingWindow;
    if (details.length > 0) {
        details.some((eachWindow) => {
            if (eachWindow.tabs && eachWindow.tabs.some((tab) => tab.url.includes('/src/html/options.html'))) {
                existingWindow = eachWindow;
            }
        });
    }

    if (existingWindow) {
        chrome.tabs.query({
            'windowId': existingWindow.id,
            'url': chrome.runtime.getURL('/src/html/options.html'),
        }, function(tabs) {
            if (tabs && tabs.length == 1) {
                chrome.windows.update(
                    existingWindow.id, {
                        focused: true,
                    },
                );
                chrome.tabs.update(tabs[0].id, {
                    active: true,
                });
            }
        });
    } else {
        chrome.runtime.openOptionsPage();
    }
}

/**
 * Checks if the addon window should open in a tab or a popup window based on the user preference.
 * The preference is stored in the storage under the key httpTracker.STORAGE_KEY_OPEN_ADDON_IN_TAB.
 * If the preference is undefined it is set to false.
 */
function openAddon() {
    chrome.windows.getAll({
        'populate': true,
    }, getAddonWindow);
}

/**
 * Checks if the addon window should open in a tab or a popup window based on the user preference.
 * The preference is stored in the storage under the key httpTracker.STORAGE_KEY_OPEN_ADDON_IN_TAB.
 * If the preference is undefined it is set to false.
 * If the preference is true the addon window is opened in a tab, otherwise it is opened in a popup window.
 * @param {array} details - The details of all the windows.
 */
function getAddonWindow(details) {
    chrome.storage.sync.get([httpTracker.STORAGE_KEY_OPEN_ADDON_IN_TAB], function(cbResponseParams) {
        const value = getPropertyFromStorage(cbResponseParams, httpTracker.STORAGE_KEY_OPEN_ADDON_IN_TAB);
        if (value === undefined) {
            setPropertyToStorage(httpTracker.STORAGE_KEY_OPEN_ADDON_IN_TAB, false);
        }
        if (value) {
            openInTab(details);
        } else {
            openInPopWindow(details);
        }
    });
}

/**
 * If the addon window already exists, bring it to the foreground.
 * If it does not already exist, create a new tab with the addon page.
 * @param {array} details - The details of all the windows.
 */
function openInTab(details) {
    const existingWindow = getExistingAddonWindow(details);
    if (existingWindow) {
        chrome.tabs.query({
            'windowId': existingWindow.id,
            'url': chrome.runtime.getURL(httpTracker.PAGE_PATH),
        }, function(tabs) {
            if (tabs && tabs.length == 1) {
                chrome.windows.update(
                    existingWindow.id, {
                        focused: true,
                    },
                );
                chrome.tabs.update(tabs[0].id, {
                    active: true,
                });
            }
        });
    } else {
        chrome.tabs.create({
            'url': chrome.runtime.getURL(httpTracker.PAGE_PATH),
        });
    }
}

/**
 * Goes through all the existing windows and returns the one which has the addon page loaded.
 * @param {array} details - The details of all the windows.
 * @returns {object} - The details of the existing addon window, undefined if no addon window is found.
 */
function getExistingAddonWindow(details) {
    let existingWindow;
    if (details.length > 0) {
        details.some((eachWindow) => {
            if (eachWindow.tabs && eachWindow.tabs.some((tab) => tab.url.includes(httpTracker.PAGE_PATH))) {
                existingWindow = eachWindow;
            }
        });
    }
    return existingWindow;
}

/**
 * If the addon window already exists, bring it to the foreground.
 * If it does not already exist, create a new popup window with the addon page.
 * @param {array} details - The details of all the windows.
 */
function openInPopWindow(details) {
    const existingWindow = getExistingAddonWindow(details);
    if (existingWindow) {
        chrome.windows.get(existingWindow.id, focusExistingWindow);
    } else {
        chrome.windows.create(createWindowProperties);
    }
}

/**
 * This function is a callback of chrome.windows.get() method. If the existing addon window is found, then it brings to front.
 * If chrome.runtime.lastError exists, it calls onError() method with the error, else it calls chrome.windows.update() method.
 * If the addon window does not exist, it calls chrome.windows.create() method.
 * @param {object} addOnWindowDetails - The details of the existing addon window.
 */
function focusExistingWindow(addOnWindowDetails) {
    if (chrome.runtime.lastError) {
        onError(chrome.runtime.lastError);
    } else if (addOnWindowDetails) {
        chrome.windows.update(addOnWindowDetails.id, bringToFront);
    } else {
        chrome.windows.create(createWindowProperties);
    }
}