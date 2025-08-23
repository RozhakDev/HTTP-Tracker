let customManifestDetails;
let addModifyRequestHeadersList;
let blockURLSList;
let includeURLsList;
let excludeURLsList;

/**
 * Generic error handler to print errors to the console.
 * @param {Error} e The error to be printed
 */
function onError(e) {
    console.error(e);
}

/**
 * Retrieve an element from the DOM by its id.
 * @param {string} elementId The id of the element to be retrieved
 * @returns {Element} The element with the given id
 */
function getById(elementId) {
    return document.getElementById(elementId);
}

/**
 * Retrieve elements from the DOM that match the given class names
 * @param {string} classNamesSpaceDelimited The class names to search for, separated by spaces
 * @returns {HTMLCollectionOf<Element>} The elements with the given class names
 */
function getByClassNames(classNamesSpaceDelimited) {
    return document.getElementsByClassName(classNamesSpaceDelimited);
}

/**
 * Sorts strings in a custom way to group them by symbols, numbers and alphabets
 * @param {string} a The first string to compare
 * @param {string} b The second string to compare
 * @returns {number} A negative value if a is less than b, a positive value if a is greater than b, 0 if they are equal
 */
function sortArray(a, b) {
    const digitRegex = /^\d/;
    const alphabetRegex = /^[a-zA-Z]/;
    const symbolRegex = /^[^\w\s]/;
    a = a.toLowerCase();
    b = b.toLowerCase();
    const scoreA = symbolRegex.test(a) * 1 || digitRegex.test(a) * 10 || alphabetRegex.test(a) * 100;
    const scoreB = symbolRegex.test(b) * 1 || digitRegex.test(b) * 10 || alphabetRegex.test(b) * 100;

    if (scoreA !== scoreB) {
        return scoreA - scoreB;
    } else if (a < b) {
        return -1;
    } else if (a > b) {
        return 1;
    }
    return 0;
}

/**
 * Converts a string with a delimiter into an array, trims each element and filters out empty strings
 * @param {string} stringWithDelimiter The string to convert to an array
 * @param {string} [delimiter=','] The delimiter to split the string with
 * @returns {string[]} The array of strings if the input string is not empty, undefined otherwise
 */
function stringToArray(stringWithDelimiter, delimiter = ',') {
    if (stringWithDelimiter && stringWithDelimiter.trim().length > 0) {
        return (stringWithDelimiter.split(delimiter).map((e) => e.trim()).filter((e) => e));
    } else {
        return undefined;
    }
}

/**
 * Filters out array elements with a length less than or equal to the given length
 * @param {string[]} array The array to filter
 * @param {number} [length=0] The length below which elements are filtered out
 * @returns {string[]} The filtered array if the input array is not empty, undefined otherwise
 */
function filterWithLength(array, length = 0) {
    if (array && array.length > 0) {
        return (array.filter((e) => e.length > length));
    }
}

/**
 * Returns a new array with unique elements from the given array
 * @param {string[]} arrayWithEntries The array to filter for unique elements
 * @returns {string[]} The new array with unique elements if the input array is not empty, an empty string otherwise
 */
function uniqueArray(arrayWithEntries) {
    if (arrayWithEntries && arrayWithEntries.length) {
        return [...new Set(arrayWithEntries)];
    } else {
        return '';
    }
}

/**
 * Returns a new Map with the same key-value pairs as the input map but with its keys sorted alphabetically
 * @param {Map} unsortedMap The map to sort
 * @returns {Map} The sorted map if the input map is not empty, undefined otherwise
 */
function sortMapByKey(unsortedMap) {
    return new Map([...unsortedMap.entries()].sort());
}

/**
 * Sorts an array of JSON objects by a given property
 * @param {Object[]} jsonObjectArray The array of JSON objects to sort
 * @param {string} property The property to sort on
 * @returns {Object[]} The sorted array of JSON objects
 */
function sortJsonByProperty(jsonObjectArray, property) {
    const sortedObject = jsonObjectArray.sort(function(a, b) {
        return a[property].localeCompare(b[property]);
    });
    return sortedObject;
}

/**
 * Gets the stored global exclude patterns from the storage
 * @param {Object} details The storage details returned from chrome.storage.sync.get()
 * @returns {string[]} The existing global exclude patterns
 */
function getStoredDetails(details) {
    if (chrome.runtime.lastError) {
        onError(chrome.runtime.lastError);
    } else {
        let existingValues = [];
        if (details.httpTrackerGlobalExcludePatterns) {
            existingValues = details.httpTrackerGlobalExcludePatterns;
        }
        return existingValues;
    }
}

/**
 * Sets the global list of headers to add or modify to the given list
 * @param {Object[]} headersList The list of headers to add or modify
 */
function setRequestHeadersList(headersList) {
    addModifyRequestHeadersList = headersList;
}

/**
 * Returns an object with the addon title and version from the manifest
 * @returns {{title: string}} The object with the addon title and version
 */
function getManifestDetails() {
    if (!customManifestDetails) {
        const manifest = chrome.runtime.getManifest();
        if (manifest) {
            customManifestDetails = {};
            customManifestDetails.title = `${manifest.action.default_title} (version : ${manifest.version})`;
        }
    }
    return customManifestDetails;
}

/**
 * Checks if the given webEvent url matches any of the patterns in the blockURLSList and returns true if it does, false otherwise
 * @param {Object} webEvent The web event to check
 * @returns {boolean} True if the request should be blocked, false otherwise
 */
function blockRequests(webEvent) {
    let block = false;
    if (blockURLSList) {
        blockURLSList.some((value) => {
            if (webEvent.url.includes(value)) {
                block = true;
            }
        });
    }
    return block;
}

/**
 * Modifies the request headers of a web event according to the global list of headers to add or modify
 * @param {Object} webEvent The web event to modify
 * @returns {Object[]} The modified request headers
 */
function addModifyRequestHeaders(webEvent) {
    const addHeaders = true;
    if (includeURLsList) {
        if (!(includeURLsList.some((value) => webEvent.url.toLowerCase().includes(value)))) {
            return webEvent.requestHeaders;
        }
    }
    if (excludeURLsList) {
        if (excludeURLsList.some((value) =>
                webEvent.url.includes(value),
            )) {
            return webEvent.requestHeaders;
        }
    }
    if (addHeaders && addModifyRequestHeadersList) {
        addModifyRequestHeadersList.forEach((newHeader) => {
            if ((newHeader.hasOwnProperty('url') && webEvent.url.includes(newHeader['url'])) ||
                !newHeader.hasOwnProperty('url')) {
                let found = false;
                for (const header of webEvent.requestHeaders) {
                    if (header.name.toLowerCase() === newHeader.name.toLowerCase()) {
                        header.value = newHeader.value;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    webEvent.requestHeaders.push({
                        'name': newHeader.name,
                        'value': newHeader.value,
                    });
                }
            }
        });
    }
    return webEvent.requestHeaders;
}

/**
 * Gets a property from the chrome storage details.
 * If the property does not exist, this method calls onError() with the error.
 * @param {Object} details - The storage details returned from chrome.storage.sync.get()
 * @param {string} key - The key to get the property from
 * @returns {Object} The value of the property. If the property does not exist, this method calls onError() with the error.
 */
function getPropertyFromStorage(details, key) {
    if (chrome.runtime.lastError) {
        onError(chrome.runtime.lastError);
    } else {
        return details[key];
    }
}

/**
 * Sets a property in the chrome storage.
 * @param {string} key - The key of the property to set
 * @param {Object} value - The value of the property to set
 * @returns {undefined}
 */
function setPropertyToStorage(key, value) {
    chrome.storage.sync.set({
        [key]: value,
    }, function() {

    });
}