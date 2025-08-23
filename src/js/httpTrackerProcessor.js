const eventTracker = (function() {
    const addedRequestId = [];
    const allRequestHeaders = new Map();
    const allResponseHeaders = new Map();
    let captureFormDataCheckboxValue = false;
    const decoder = new TextDecoder('UTF-8');
    const inputBoxDelay = 500;
    let filterPatternsToExcludeTimeout = null;
    let setPatternsToBlockTimeout = null;
    let filterPatternsToIncludeTimeout = null;
    let filterPatternsToMaskTimeout = null;
    let filterWithKey = '';
    let filterWithValue = '';
    let filterWithValueTimeout = null;
    let globalExcludeURLsList;
    let globalIncludeURLsList;
    let globalMaskPatternsList;
    let maskAttributesCheckboxValue = false;
    let maskedAttributesList;
    let optimizeResponseCookies;
    const requestFormData = new Map();
    const requestIdRedirectCount = new Map();
    let selectedWebEventRequestId = '';
    let toggleCaptureEvents = true;
    let findPatterns = '';
    let findPatternsTimeout = null;
    let multipleSearchPatterns = '';
    let isANDFilter = false;
    let selectedDomain = '';

    const CLASS_LIST_TO_ADD = `web_event_list_blank web_event_list_style`;
    const HEADER_CONTENT_BANNER = `<tr><td colspan=2 class='web_event_detail_cookie'>Headers</td></tr>`;
    const COOKIE_CONTENT_BANNER = `<tr><td colspan=2 class='web_event_detail_cookie'>Cookies (sorted by symbols, Aa-Zz)</td></tr>`;
    const COOKIE_CONTENT_BANNER_OPTIMIZED = '<tr><td colspan=2 class=\'web_event_detail_cookie\'>Cookies (optimized)</td></tr>';
    const COOKIE_CONTENT_BANNER_UNOPTIMIZED = '<tr><td colspan=2 class=\'web_event_detail_cookie\'>Cookies (unoptimized)</td></tr>';
    const ignoreHeaders = ['frameAncestors', 'frameId', 'parentFrameId', 'tabId', 'timeStamp', 'type', 'callerName', 'requestIdEnhanced', 'requestId'];
    const REQUEST_NOT_AVAILABLE = `<tr><td class='web_event_style_error' style='text-align: center;'>Request not available</td></tr>`;
    const RESPONSE_NOT_AVAILABLE = `<tr><td class='web_event_style_error' style='text-align: center;'>Response not available</td></tr>`;
    const HEADER_CONTENT_KEY = `<tr><td class='web_event_detail_header_key'>`;
    const HEADER_CONTENT_VALUE = `</td><td class='web_event_detail_header_value'>`;

    async function logRequestDetails(webEvent) {
        const inserted = insertEventUrls(webEvent);
        if (inserted) {
            addOrUpdateUrlListToPage(webEvent);
            displaySelectedEventDetails(webEvent);
        }
    }

    function insertEventUrls(webEvent) {
        const captureEvent = toggleCaptureEvents && isEventToCapture(webEvent);
        if (captureEvent) {
            setRedirectCount(webEvent);
            actionOnBeforeRequest(webEvent);
            actionOnBeforeSendHeaders(webEvent);
            actionOnSendHeaders(webEvent);
            actionOnBeforeRedirect(webEvent);
            actionOnAuthRequired(webEvent);
            actionOnHeadersReceived(webEvent);
            actionOnResponseStarted(webEvent);
            actionOnCompleted(webEvent);
            actionOnErrorOccurred(webEvent);
            return true;
        }
        return false;
    }

    function setRedirectCount(webEvent) {
        let redirectCount = requestIdRedirectCount.get(webEvent.requestId);
        if (redirectCount === undefined) {
            redirectCount = 0;
            requestIdRedirectCount.set(webEvent.requestId, redirectCount);
        } else if (redirectCount) {
            webEvent.requestIdEnhanced = `${webEvent.requestId}_${redirectCount}`;
        }
    }

    function actionOnBeforeRequest(webEvent) {
        if (webEvent.callerName === 'onBeforeRequest') {
            insertRequestBody(webEvent);
        }
    }

    function actionOnBeforeSendHeaders(webEvent) {
        if (webEvent.callerName === 'onBeforeSendHeaders') {
            insertRequestHeaders(webEvent);
        }
    }

    function actionOnSendHeaders(webEvent) {
        if (webEvent.callerName === 'onSendHeaders') {
            insertRequestHeaders(webEvent);
        }
    }

    function actionOnBeforeRedirect(webEvent) {
        if (webEvent.callerName === 'onBeforeRedirect') {
            if (webEvent.ip) {
                let redirectCount = requestIdRedirectCount.get(webEvent.requestId);
                requestIdRedirectCount.set(webEvent.requestId, ++redirectCount);
                insertResponseHeaders(webEvent);
            }
        }
    }

    function actionOnAuthRequired(webEvent) {
        if (webEvent.callerName === 'onAuthRequired') {
            insertResponseHeaders(webEvent);
        }
    }

    function actionOnHeadersReceived(webEvent) {
        if (webEvent.callerName === 'onHeadersReceived') {
            insertResponseHeaders(webEvent);
        }
    }

    function actionOnResponseStarted(webEvent) {
        if (webEvent.callerName === 'onResponseStarted') {
            insertResponseHeaders(webEvent);
        }
    }

    function actionOnCompleted(webEvent) {
        if (webEvent.callerName === 'onCompleted') {
            insertResponseHeaders(webEvent);
        }
    }

    function actionOnErrorOccurred(webEvent) {
        if (webEvent.callerName === 'onErrorOccurred') {
            insertResponseHeaders(webEvent);
        }
    }

    function isEventToCapture(webEvent) {
        const captureEventInclude = urlMatchIncludePattern(webEvent);
        const captureEventExclude = captureEventInclude ? urlMatchExcludePattern(webEvent) : true;
        return (captureEventInclude && !captureEventExclude);
    }

    /**
     * @function urlMatchIncludePattern
     * @description Check if the given webEvent should be included for tracking based on the include patterns.
     * @param {Object} webEvent The web event to check
     * @returns {boolean} True if the request should be included, false otherwise
     */
    function urlMatchIncludePattern(webEvent) {
        if (webEvent.requestIdEnhanced.includes('fakeRequest')) {
            return false;
        }
        if (!includeURLsList && !globalIncludeURLsList) {
            return true;
        }
        let found = false;
        if (includeURLsList && includeURLsList.length) {
            found = includeURLsList.some((v) => webEvent.url.toLowerCase().includes(v));
        }
        if (!found && globalIncludeURLsList && globalIncludeURLsList.length) {
            found = globalIncludeURLsList.some((v) => webEvent.url.toLowerCase().includes(v));
        } {
            return found;
        }
    }

    function urlMatchExcludePattern(webEvent) {
        let toExclude = false;
        if (excludeURLsList) {
            toExclude = excludeURLsList.some((v) => webEvent.url.toLowerCase().includes(v.toLowerCase()));
        } else if (!toExclude && globalExcludeURLsList) {
            toExclude = globalExcludeURLsList.some((v) => webEvent.url.toLowerCase().includes(v.toLowerCase()));
        }
        return toExclude;
    }

    function maskFieldsPattern(value) {
        let masking = false;
        if (maskAttributesCheckboxValue) {
            if (maskedAttributesList) {
                masking = maskedAttributesList.some((v) => value.toLowerCase().includes(v));
            }
            if (!masking && globalMaskPatternsList) {
                masking = globalMaskPatternsList.some((v) => value.toLowerCase().includes(v));
            }
        }
        return masking;
    }

    function addOrUpdateUrlListToPage(webEvent) {
        if (addedRequestId.indexOf(webEvent.requestIdEnhanced) === -1) {
            addEventList(webEvent);
        } else {
            updateEventList(webEvent);
        }
        filterEventList(webEvent);
    }

    function addEventList(webEvent) {
        addedRequestId.push(webEvent.requestIdEnhanced);
        const containerContent = '<div title=\'Click to view details\' class=\'' + CLASS_LIST_TO_ADD + '\' id=\'web_events_list_' + webEvent.requestIdEnhanced + '\'>' +
            generateURLContent(webEvent) +
            generateMETHODContent(webEvent) +
            generateSTATUSContent(webEvent) +
            generateDATETIMEContent(webEvent) +
            generateCACHEContent(webEvent) +
            '</div>';
        getById('urls_list').insertAdjacentHTML('beforeend', containerContent);
    }

    function updateEventList(webEvent) {
        if (webEvent.callerName === 'onErrorOccurred') {
            getById(`web_events_list_${webEvent.requestIdEnhanced}`).classList.add('web_event_style_error');
            getById(`web_event_status_${webEvent.requestIdEnhanced}`).innerHTML = STRING_ERROR;
        }
        else if (webEvent.statusCode) {
            getById(`web_events_list_${webEvent.requestIdEnhanced}`).classList.remove('web_event_style_error');
            getById(`web_event_status_${webEvent.requestIdEnhanced}`).innerHTML = webEvent.statusCode;
        }
        getById(`web_event_cache_${webEvent.requestIdEnhanced}`).innerHTML = webEvent.fromCache ? webEvent.fromCache : 'N/A';
    }

    function filterEventList(webEvent) {
        if (multipleSearchPatterns.length) {
            const type = getById('web_event_filter_key').selectedOptions[0].innerText;
            let value = '';
            if (type === 'CACHE') {
                value = webEvent.fromCache ? webEvent.fromCache : 'N/A';
            }
            if (type === 'METHOD') {
                value = webEvent.method;
            }
            if (type === 'STATUS') {
                value = `${(webEvent.statusCode ? webEvent.statusCode : webEvent.error ? STRING_ERROR : 'N/A')}`;
            }
            if (type === 'URL') {
                value = webEvent.url;
            }
            if (type === 'DATE') {
                value = `${(webEvent.timeStamp ? getReadableDate(webEvent.timeStamp) : 'N/A')}`;
            }
            if (!value.toString().toLowerCase().includes(filterWithValue)) {
                getById(`web_events_list_${webEvent.requestIdEnhanced}`).classList.add('web_event_list_hide');
            } else {
                getById(`web_events_list_${webEvent.requestIdEnhanced}`).classList.remove('web_event_list_hide');
            }
        }
    }

    function generateURLContent(webEvent) {
        return `<div class='web_event_list_url' id='web_event_url_${webEvent.requestIdEnhanced}'>${webEvent.url}</div>`;
    }

    function generateMETHODContent(webEvent) {
        return `<div class='web_event_list_method' id='web_event_method_${webEvent.requestIdEnhanced}'>${webEvent.method}</div>`;
    }

    function generateSTATUSContent(webEvent) {
        return `<div class='web_event_list_status' id='web_event_status_${webEvent.requestIdEnhanced}'>${(webEvent.statusCode ? webEvent.statusCode : webEvent.error ? STRING_ERROR : 'N/A')}</div>`;
    }

    function generateDATETIMEContent(webEvent) {
        return `<div class='web_event_list_date_time' id='web_event_time_${webEvent.requestIdEnhanced}'>${(webEvent.timeStamp ? getReadableDate(webEvent.timeStamp) : 'N/A')}</div>`;
    }

    function generateCACHEContent(webEvent) {
        return `<div class='web_event_list_cache' id='web_event_cache_${webEvent.requestIdEnhanced}'>N/A</div>`;
    }

    function getReadableDate(timestamp) {
        const date = new Date(timestamp);
        return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
    }

    function insertRequestBody(webEvent) {
        if (webEvent.requestBody && captureFormDataCheckboxValue) {
            requestFormData.set(webEvent.requestIdEnhanced, webEvent.requestBody);
        }
    }

    function insertRequestHeaders(webEvent) {
        if (webEvent.requestHeaders) {
            allRequestHeaders.set(webEvent.requestIdEnhanced, webEvent);
        }
    }

    function insertResponseHeaders(webEvent) {
        allResponseHeaders.set(webEvent.requestIdEnhanced, webEvent);
    }

    function displaySelectedEventDetails(webEvent) {
        if (selectedWebEventRequestId && webEvent.requestIdEnhanced === selectedWebEventRequestId) {
            displayEventProperties();
        }
    }

    function displayEventProperties() {
        const webEventIdRequest = allRequestHeaders.get(selectedWebEventRequestId);
        const webEventIdResponse = allResponseHeaders.get(selectedWebEventRequestId);
        const webEventIdRequestForm = requestFormData.get(selectedWebEventRequestId);

        const requestContainer = buildURLDetailsContainer(webEventIdRequest, 'requestDetails');
        const responseContainer = buildURLDetailsContainer(webEventIdResponse, 'responseDetails');
        const requestFormContainer = buildRequestFormContainer(webEventIdRequestForm);
        getById('web_event_details_selected_request').style.borderRight = '1px solid';
        getById('web_event_details_selected_response').style.borderRight = '1px solid';
        getById('web_event_details_selected_request').style.borderLeft = '1px solid';
        getById('web_event_details_selected_response').style.borderLeft = '1px solid';
        getById('web_event_details_selected_request').style.borderBottom = '1px solid';
        getById('web_event_details_selected_response').style.borderBottom = '1px solid';
        getById('request_headers_details').innerHTML = requestContainer + requestFormContainer;
        getById('response_headers_details').innerHTML = responseContainer;
        getById('web_details_selected_container').style = 'visibility: visible;';
    }

    function deleteCookiesForSelectedDomain() {
        cookiesList = httpTracker.browser.cookies.getAll({
            domain: getById('delete_cookies').value,
        }, removeCookies);
    }

    /**
     * Generates the content for the details pane of the selected url.
     * @param {object} webEventIdDetails - The web event details to generate the content for.
     * @param {string} detailsType - The type of details to generate. Can be either 'requestDetails' or 'responseDetails'.
     * @return {string} The content for the details pane.
     */
    function buildURLDetailsContainer(webEventIdDetails, detailsType) {
        let tableContent = '';
        let headersContent = '';
        if (webEventIdDetails) {
            tableContent = HEADER_CONTENT_BANNER;
            Object.entries(webEventIdDetails).forEach(([key, value]) => {
                if (key !== 'responseHeaders' && key !== 'requestHeaders') {
                    if (!ignoreHeaders.includes(key) && value !== undefined && value !== null) {
                        if (typeof value !== 'object') {
                            tableContent += generateHeaderKeyValueContent(key, value);
                        } else {
                            let content = '';
                            Object.entries(value).forEach(([k, v]) => {
                                content += `${k}: ${JSON.stringify(v)}, `;
                            });
                            content = content.substring(0, content.length - 2);
                            tableContent += generateHeaderKeyValueContent(key, content);
                        }
                    }
                } else {
                    const headers = sortJsonByProperty(value, 'name');
                    headersContent = generateHeaderDetails(headers);
                }
            });
        } else if (detailsType === 'responseDetails') {
            tableContent = RESPONSE_NOT_AVAILABLE;
        } else {
            tableContent = REQUEST_NOT_AVAILABLE;
        }
        return tableContent + headersContent;
    }

    function generateHeaderKeyValueContent(key, value) {
        if (maskFieldsPattern(key)) {
            value = value.toString().trim();
            if (value.length) {
                value = value.charAt(0) + '*****' + value.charAt(value.length - 1);
            }
        }
        return `${HEADER_CONTENT_KEY}${addMarkTag(key)}${HEADER_CONTENT_VALUE}${addMarkTag(value)}`;
    }

    function addMarkTag(text) {
        if (findPatterns.length) {
            const findStr = new RegExp(findPatterns, 'gi');
            const markedText = text.toString().replace(findStr, (match) => `<mark>${match}</mark>`);
            return markedText;
        }
        return text;
    }

    /**
     * Generates the content for the request form details pane of the selected url.
     * @param {object} webEventIdRequestForm - The web event request form details to generate the content for.
     * @return {string} The content for the request form details pane.
     */
    function buildRequestFormContainer(webEventIdRequestForm) {
        let formData = '';
        if (webEventIdRequestForm) {
            if (webEventIdRequestForm.formData) {
                formData = '<tr><td colspan=2 class=\'web_event_detail_cookie\'>Body (form fields data)</td></tr>';
                Object.entries(webEventIdRequestForm.formData).forEach(([key, value]) => {
                    formData += generateHeaderKeyValueContent(key, value);
                });
            } else if (webEventIdRequestForm.raw) {
                formData = '<tr><td colspan=2 class=\'web_event_detail_cookie\'>Body (raw form data)</td></tr>';
                for (const eachByte of webEventIdRequestForm.raw) {
                    const dataView = new DataView(eachByte.bytes);
                    const decodedString = decoder.decode(dataView);
                    formData += `<tr style='white-space: pre-wrap; word-break: break-all;'><td colspan=2>${addMarkTag(decodedString)}</td></tr>`;
                }
            }
        }
        return formData;
    }

    /**
     * Generates the content for the request/response headers pane of the selected url.
     * @param {object} headers - The headers to generate the content for.
     * @return {string} The content for the request/response headers pane.
     */
    function generateHeaderDetails(headers) {
        let generalHeadersContent = '';
        let banner = COOKIE_CONTENT_BANNER;
        let cookieContent = '';
        const optimizedCookiesMap = new Map();
        const unoptimizedCookiesList = [];
        headers.forEach((header) => {
            if (header.name === DELIMITER_REQUEST_COOKIE_KEY_NAME) {
                cookieContent += generateRequestCookieDetails(header.value, DELIMITER_REQUEST_COOKIE);
            }
            else if (header.name.toLowerCase() === DELIMITER_RESPONSE_COOKIE_KEY_NAME) {
                if (!optimizeResponseCookies) {
                    banner = COOKIE_CONTENT_BANNER_UNOPTIMIZED;
                    cookieContent += generateResponseCookieDetails(header.value, DELIMITER_RESPONSE_COOKIE);
                } else {
                    banner = COOKIE_CONTENT_BANNER_OPTIMIZED;
                    setOptimizedCookiesMap(header.value, DELIMITER_RESPONSE_COOKIE, optimizedCookiesMap);
                }
            }
            else {
                generalHeadersContent += `${HEADER_CONTENT_KEY}${addMarkTag(header.name)}${HEADER_CONTENT_VALUE}${addMarkTag(header.value)}</td></tr>`;
            }
        });
        if (optimizeResponseCookies) {
            sortMapByKey(optimizedCookiesMap).forEach((value, key) => {
                cookieContent += `${HEADER_CONTENT_KEY}${addMarkTag(key.split(':', 1))}${HEADER_CONTENT_VALUE}${addMarkTag(value.cookieValue)}</td></tr>`;
            });
        }
        if (cookieContent) {
            cookieContent = banner + cookieContent;
        }
        return generalHeadersContent + cookieContent;
    }

    /**
     * Generates the content for the request cookies pane of the selected url.
     * @param {string} cookieValue - The value of the cookie header.
     * @param {string} cookieDelim - The delimiter used for separating cookies.
     * @return {string} The content for the request cookies pane.
     */
    function generateRequestCookieDetails(cookieValue, cookieDelim) {
        const cookieList = cookieValue.split(cookieDelim).sort(sortArray);
        let cookieContent = '';
        const cookieMap = new Map();
        cookieList.forEach((cookie) => {
            if (cookie) {
                const firstOccurance = cookie.indexOf('=');
                if (firstOccurance > -1) {
                    cookieMap.set(cookie.substring(0, firstOccurance), cookie.substring(firstOccurance + 1));
                }
            }
        });
        cookieMap.forEach((value, key) => {
            cookieContent += `${HEADER_CONTENT_KEY}${addMarkTag(key)}${HEADER_CONTENT_VALUE}${addMarkTag(value)}</td></tr>`;
        });
        return cookieContent;
    }

    /**
     * Generates the content for the response cookies pane of the selected url.
     * @param {string} cookieValue - The value of the Set-Cookie header.
     * @param {string} cookieDelim - The delimiter used for separating cookies.
     * @return {string} The content for the response cookies pane.
     */
    function generateResponseCookieDetails(cookieValue, cookieDelim) {
        const cookieList = cookieValue.split(cookieDelim);
        let cookieContent = '';
        cookieList.forEach((cookie) => {
            if (cookie) {
                const cookieDetails = getCookieNameValue(cookie);
                cookieContent += `${HEADER_CONTENT_KEY}${addMarkTag(cookieDetails.cookieName)}${HEADER_CONTENT_VALUE}${addMarkTag(cookieDetails.cookieValue)}</td></tr>`;
            }
        });
        return cookieContent;
    }

    /**
     * Populate the optimizedCookiesMap with the Set-Cookie header value.
     * It creates a key from the cookie name, domain and path, and stores the
     * corresponding cookie details in the map.
     * @param {string} cookieValue - The value of the Set-Cookie header.
     * @param {string} cookieDelim - The delimiter used for separating cookies.
     * @param {Map<string, {cookieName: string, cookieValue: string, domain: string?, path: string?}>} optimizedCookiesMap - The map to store the cookie details.
     */
    function setOptimizedCookiesMap(cookieValue, cookieDelim, optimizedCookiesMap) {
        const cookieList = cookieValue.split(cookieDelim);
        cookieList.forEach((cookie) => {
            if (cookie) {
                let key = '';
                const cookieDetails = getCookieNameValue(cookie);
                if (cookieDetails.cookieName && cookieDetails.domain && cookieDetails.path) {
                    key = `${cookieDetails.cookieName}:${cookieDetails.domain}:${cookieDetails.path}`;
                } else if (cookieDetails.cookieName && cookieDetails.domain) {
                    key = `${cookieDetails.cookieName}:${cookieDetails.domain}`;
                } else {
                    key = `${cookieDetails.cookieName}`;
                }
                optimizedCookiesMap.set(key, cookieDetails);
            }
        });
    }

    function removeCookies(cookies) {
        const removedCookies = [];
        for (const cookie of cookies) {
            const protocol = cookie.secure ? 'https:' : 'http:';
            const cookieUrl = `${protocol}//${cookie.domain}${cookie.path}`;
            const removed = httpTracker.browser.cookies.remove({
                url: cookieUrl,
                name: cookie.name,
                storeId: cookie.storeId,
            });
            removedCookies.push(removed);
        }
        Promise.all(removedCookies).then((values) => {

        });
    }

    /**
     * Takes a cookie string and returns an object with the cookie name,
     * value, domain and path.
     * @param {string} cookie - The cookie string.
     * @return {Object} An object with the cookie name, value, domain and path.
     */
    function getCookieNameValue(cookie) {
        const firstOccurance = cookie.indexOf('=');
        const cookieObj = {};
        if (firstOccurance > -1) {
            cookieObj.cookieName = cookie.substring(0, firstOccurance);
            cookieObj.cookieValue = cookie.substring(firstOccurance + 1);
            if (cookieObj.cookieValue) {
                stringToArray(cookieObj.cookieValue, ';').forEach((attribute) => {
                    if (attribute) {
                        const attributeKeyValue = attribute.trim().split('=');
                        if (attributeKeyValue[0].toLowerCase() === 'domain' || attributeKeyValue[0].toLowerCase() === 'path') {
                            cookieObj[attributeKeyValue[0].toLowerCase()] = attributeKeyValue[1];
                        }
                        if (attributeKeyValue[0].toLowerCase() === 'domain') {
                            selectedDomain = attributeKeyValue[1];
                        }
                    }
                });
            }
        }
        return cookieObj;
    }

    function displayHiddenURLList() {
        const urlsList = getHiddenUrlsList();
        while (urlsList.length) {
            urlsList[0].classList.remove('web_event_list_hide');
        }
    }

    /**
     * Hide or show the URLs list based on the search patterns. If multiple
     * search patterns are given, they can be combined using either the OR
     * (default) or AND operator. If the OR operator is used, a row is
     * displayed if any of the patterns match. If the AND operator is used,
     * a row is displayed only if all the patterns match.
     */
    function hideOrShowURLList() {
        if (multipleSearchPatterns.length == 0) {
            displayHiddenURLList();
        } else {
            const allUrlsList = Array.prototype.slice.call(getAllUrlsList());
            for (const element of allUrlsList) {
                const string = element.childNodes[filterWithKey].innerHTML.toLowerCase();
                if (!isANDFilter) {
                    if (multipleSearchPatterns.some((v) => string.includes(v))) {
                        element.classList.remove('web_event_list_hide');
                    } else {
                        element.classList.add('web_event_list_hide');
                    }
                } else {
                    let index = 0;
                    multipleSearchPatterns.forEach((e) => {
                        if (index !== -1) {
                            index = string.indexOf(e, index);
                            if (index !== -1) {
                                index += e.length;
                            }
                        }
                    });
                    if (index === -1) {
                        element.classList.add('web_event_list_hide');
                    } else {
                        element.classList.remove('web_event_list_hide');
                    }
                }
            }
        }
    }

    function removeEntry(node) {
        const requestIdToRemove = node.id.substring(16, node.id.length);
        requestIdRedirectCount.delete(requestIdToRemove);
        allRequestHeaders.delete(requestIdToRemove);
        allResponseHeaders.delete(requestIdToRemove);
        requestFormData.delete(requestIdToRemove);
        node.remove();
        if (requestIdToRemove === selectedWebEventRequestId) {
            getById('delete_selected_web_event').disabled = true;
            getById('response_headers_details').innerHTML = '';
            getById('request_headers_details').innerHTML = '';
            getById('web_details_selected_container').style = 'visibility: hidden;';
            selectedWebEventRequestId = null;
            selectedEvent = null;
        }
    }

    function getHiddenUrlsList() {
        return getById('urls_list').getElementsByClassName('web_event_list_blank web_event_list_hide');
    }

    function getVisibleUrlsList() {
        const allUrls = getAllUrlsList();
        const visibleUrls = Array.prototype.filter.call(allUrls, function(eachUrl) {
            return !eachUrl.classList.contains('web_event_list_hide');
        });
        return visibleUrls;
    }

    function getAllUrlsList() {
        return getById('urls_list').getElementsByClassName('web_event_list_blank');
    }

    function bindDefaultEvents() {
        getById('track_urls_pattern').oninput = setPatternsToInclude;
        getById('exclude_urls_pattern').oninput = setPatternsToExclude;
        getById('block_urls_pattern').oninput = setPatternsToBlock;
        getById('mask_patterns_list').oninput = setPatternsToMask;
        getById('enable_mask_patterns').onchange = maskFieldsCheckbox;
        getById('include_form_data').onchange = captureFormDataCheckbox;
        getById('optimize_response_cookies').onchange = optimizeResponseCookiesCheckbox;
        getById('filter_web_events').oninput = filterEvents;
        getById('web_event_filter_key').oninput = filterEvents;
        getById('clear_filter_web_events').onclick = clearFilterBoxDisplayAllURLsAndUpdateButtons;
        getById('delete_all_filtered_web_events').onclick = deleteFilteredEvents;
        getById('delete_selected_web_event').onclick = removeSelectedEvent;
        getById('delete_all_web_events').onclick = clearAllEvents;
        getById('urls_list').onclick = setEventRowAsSelected;
        getById('urls_list').onkeydown = updateSelectedEventToContainer;
        getById('toggle_track_web_events').onclick = updateToggleCaptureEvents;
        getById('header_button_remove_0').onclick = clearAndRemoveHeaderContents;
        getById('header_button_add_0').onclick = addNewHeaderContainer;
        getById('add_modify_headers').oninput = generateHeadersToAddOrModify;
        getById('find_in_details_pattern').oninput = setFindPatterns;
        getById('delete_cookies_button').onclick = deleteCookiesForSelectedDomain;
        getById('preferences').addEventListener('click', function() {
            openAddonOptions();
        });
    }

    function setFindPatterns(event) {
        if (findPatternsTimeout) {
            clearTimeout(findPatternsTimeout);
        }
        findPatternsTimeout = setTimeout(function() {
            findPatterns = event.target.value.trim();
            displayEventProperties();
        }, inputBoxDelay);
    }

    /**
     * Go through all containers of class 'single_header_container' and if the 'name' input is not empty,
     * and the name is not in FORBIDDEN_HEADERS or FORBIDDEN_HEADERS_PATTERN, add the header to the
     * headersObject. The headersObject is then set as the headers to send with the request.
     * If the header name is invalid, mark it with red color.
     * If the headersObject is empty, display a message indicating that.
     */
    function generateHeadersToAddOrModify() {
        const headersObject = [];
        const conatiners = getByClassNames('single_header_container');
        Array.prototype.filter.call(conatiners, function(headerContainer) {
            index = headerContainer.id.substring(15);
            headerName = headerContainer.querySelector('.header_input_name').value.trim();
            if (headerName) {
                if (!FORBIDDEN_HEADERS.some((v) => headerName.toLowerCase() === v.toLowerCase()) &&
                    !FORBIDDEN_HEADERS_PATTERN.some((v) => headerName.toLowerCase().startsWith(v.toLowerCase()))) {
                    headerContainer.querySelector('.add_header_name').style.color = '';
                    if (headerContainer.querySelector('.header_input_apply').checked) {
                        const x = {};
                        x.name = headerName;
                        x.value = headerContainer.querySelector('.header_input_value').value;
                        x.url = headerContainer.querySelector('.header_input_url').value.trim();
                        headersObject.push(x);
                    }
                } else {
                    headerContainer.querySelector('.add_header_name').style.color = 'red';
                }
            }
        });
        setRequestHeadersList(headersObject);
        if (headersObject.length || conatiners.length) {
            getById('add_modify_headers_banner').innerHTML = `Add/Modify request headers: ${headersObject.length}`;
        } else {
            getById('add_modify_headers_banner').innerHTML = `Add/Modify request headers:`;
        }
    }

    function clearAndRemoveHeaderContents(event) {
        if (event.target.id.substring(21) === '0') {
            getById('header_name_0').value = '';
            getById('header_value_0').value = '';
            getById('header_url_0').value = '';
        } else {
            getById('header_details_' + event.target.id.substring(21)).remove();
        }
        generateHeadersToAddOrModify();
    }

    function addNewHeaderContainer(event) {
        const currentContainers = getByClassNames('single_header_container');
        const nextIndex = currentContainers.length;

        const headerDiv = document.createElement('div');
        headerDiv.id = 'header_details_' + nextIndex;
        headerDiv.className = 'single_header_container';

        const nameField = document.createElement('div');
        nameField.className = 'header-field';
        const nameLabel = document.createElement('label');
        nameLabel.htmlFor = 'header_name_' + nextIndex;
        nameLabel.textContent = 'Name';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.id = 'header_name_' + nextIndex;
        nameInput.className = 'header_input_name';
        nameField.append(nameLabel, nameInput);

        const valueField = document.createElement('div');
        valueField.className = 'header-field';
        const valueLabel = document.createElement('label');
        valueLabel.htmlFor = 'header_value_' + nextIndex;
        valueLabel.textContent = 'Value';
        const valueInput = document.createElement('input');
        valueInput.type = 'text';
        valueInput.id = 'header_value_' + nextIndex;
        valueInput.className = 'header_input_value';
        valueField.append(valueLabel, valueInput);

        const urlField = document.createElement('div');
        urlField.className = 'header-field';
        const urlLabel = document.createElement('label');
        urlLabel.htmlFor = 'header_url_' + nextIndex;
        urlLabel.textContent = 'URL';
        const urlInput = document.createElement('input');
        urlInput.type = 'text';
        urlInput.id = 'header_url_' + nextIndex;
        urlInput.className = 'header_input_url';
        urlField.append(urlLabel, urlInput);

        const applyField = document.createElement('div');
        applyField.style.alignSelf = 'flex-end';
        const applyInput = document.createElement('input');
        applyInput.type = 'checkbox';
        applyInput.id = 'header_apply_' + nextIndex;
        applyInput.className = 'header_input_apply';
        const applyLabel = document.createElement('label');
        applyLabel.htmlFor = 'header_apply_' + nextIndex;
        applyLabel.title = 'Check this to apply this header';
        applyLabel.textContent = 'Apply';
        applyField.append(applyInput, applyLabel);

        const actionsField = document.createElement('div');
        actionsField.className = 'header-actions';
        actionsField.style.alignSelf = 'flex-end';
        const removeButton = document.createElement('input');
        removeButton.type = 'button';
        removeButton.value = '-';
        removeButton.id = 'header_button_remove_' + nextIndex;
        removeButton.onclick = clearAndRemoveHeaderContents;
        const addButton = document.createElement('input');
        addButton.type = 'button';
        addButton.value = '+';
        addButton.id = 'header_button_add_' + nextIndex;
        addButton.onclick = addNewHeaderContainer;
        addButton.style.visibility = 'hidden';

        actionsField.append(removeButton, addButton);

        headerDiv.append(nameField, valueField, urlField, applyField, actionsField);
        currentContainers[nextIndex - 1].after(headerDiv);
    }

    function updateToggleCaptureEvents() {
        if (toggleCaptureEvents) {
            toggleCaptureEvents = false;
            getById('toggle_track_web_events').innerHTML = 'Resume tracker';
        } else {
            toggleCaptureEvents = true;
            getById('toggle_track_web_events').innerHTML = 'Pause tracker';
        }
    }

    function captureFormDataCheckbox() {
        captureFormDataCheckboxValue = getById('include_form_data').checked;
    }

    function optimizeResponseCookiesCheckbox() {
        optimizeResponseCookies = getById('optimize_response_cookies').checked;
        displayEventProperties();
    }

    function maskFieldsCheckbox() {
        maskAttributesCheckboxValue = getById('enable_mask_patterns').checked;
        displayEventProperties();
    }

    function setPatternsToMask(event) {
        if (filterPatternsToMaskTimeout) {
            clearTimeout(filterPatternsToMaskTimeout);
        }
        filterPatternsToMaskTimeout = setTimeout(function() {
            maskedAttributesList = stringToArray(event.target.value);
            displayEventProperties();
        }, inputBoxDelay);
    }

    function clearAllEvents() {
        requestFormData.clear();
        allRequestHeaders.clear();
        allResponseHeaders.clear();
        addedRequestId.length = 0;
        getById('web_event_details_selected_request').style.border = 'none';
        getById('web_event_details_selected_response').style.border = 'none';
        getById('response_headers_details').innerHTML = '';
        getById('request_headers_details').innerHTML = '';
        getById('urls_list').innerHTML = '';
        getById('web_details_selected_container').style = 'visibility: hidden;';
    }

    function deleteFilteredEvents() {
        const visibleUrlList = getVisibleUrlsList();
        if (visibleUrlList) {
            for (node of visibleUrlList) {
                removeEntry(node);
            }
        }
        clearFilterBoxDisplayAllURLsAndUpdateButtons();
    }

    function clearFilterBoxDisplayAllURLsAndUpdateButtons() {
        clearFilterBox();
        hideOrShowURLList();
        updateAllButtons();
    }

    function clearFilterBox() {
        filterWithValue = getById('filter_web_events').value = '';
        multipleSearchPatterns = '';
    }

    function updateSelectedEventToContainer(event) {
        if (event.target && event.target.classList.contains('web_event_list_container')) {
            const selectedEvent = getSelectedEvent();
            selectNextEligibleEvent(selectedEvent, event.keyCode);
        }
    }

    /**
     * Selects the next or previous eligible event from the list based on the given key code and currently selected event.
     * Eligible events are those that are not hidden.
     * @param {Element} selectedEvent - The currently selected event.
     * @param {number} keyCode - The key code of the key that was pressed, either 38 for up or 40 for down.
     */
    function selectNextEligibleEvent(selectedEvent, keyCode) {
        if (keyCode == 40) {
            let nextElement = selectedEvent ? selectedEvent.nextElementSibling : selectedEvent;
            while (nextElement) {
                if (nextElement.classList.contains('web_event_list_hide')) {
                    nextElement = nextElement.nextElementSibling;
                } else {
                    markSelectedRequest(nextElement.id);
                    break;
                }
            }
        } else if (keyCode == 38) {
            let previousElement = selectedEvent ? selectedEvent.previousElementSibling : selectedEvent;
            while (previousElement) {
                if (previousElement.classList.contains('web_event_list_hide')) {
                    previousElement = previousElement.previousElementSibling;
                } else {
                    markSelectedRequest(previousElement.id);
                    break;
                }
            }
        }
    }

    function removeSelectedEvent() {
        let selectedEvent = getSelectedEvent();
        if (selectedEvent) {
            removeEntry(selectedEvent);
            getById('delete_selected_web_event').disabled = true;
            selectedEvent = null;
        }
    }

    function setEventRowAsSelected(event) {
        if (event.target && event.target.parentElement.classList.contains('web_event_list_blank')) {
            markSelectedRequest(event.target.parentElement.id);
            getById('delete_selected_web_event').disabled = false;
            getById('delete_selected_web_event').classList.remove('web_event_list_filtered');
        }
    }

    function filterEvents(event) {
        if (filterWithValueTimeout) {
            clearTimeout(filterWithValueTimeout);
        }
        filterWithValueTimeout = setTimeout(function() {
            updateFilterOptions();
            hideOrShowURLList();
            updateAllButtons();
        }, inputBoxDelay);
    }

    /**
     * Updates the filter options and processes the filter value.
     * @param {string} filterWithValue - The current value of the filter input box.
     * @param {string} filterWithKey - The currently selected filter key.
     * @param {boolean} isANDFilter - Whether the filter is using AND or OR logic.
     * @param {string} multipleSearchPatterns - The processed filter value split into multiple search patterns.
     */
    function updateFilterOptions() {
        filterWithKey = getById('web_event_filter_key').selectedOptions[0].value;
        filterWithValue = getById('filter_web_events').value.toLowerCase().trim();
        isANDFilter = false;
        multipleSearchPatterns = '';
        if (filterWithValue) {
            if (filterWithValue.length < 3 || (filterWithValue.includes(DELIMITER_OR) && filterWithValue.includes(DELIMITER_AND))) {
                
            } else {
                if (filterWithValue.includes(DELIMITER_AND)) {
                    multipleSearchPatterns = stringToArray(filterWithValue, DELIMITER_AND);
                    multipleSearchPatterns = filterWithLength(multipleSearchPatterns, 2);
                } else {
                    multipleSearchPatterns = stringToArray(filterWithValue, DELIMITER_OR);
                    multipleSearchPatterns = filterWithLength(multipleSearchPatterns, 2);
                    isANDFilter = false;
                }
            }
        }
    }

    function setPatternsToExclude(event) {
        if (filterPatternsToExcludeTimeout) {
            clearTimeout(filterPatternsToExcludeTimeout);
        }
        filterPatternsToExcludeTimeout = setTimeout(function() {
            excludeURLsList = stringToArray(event.target.value);
        }, inputBoxDelay);
    }

    function setPatternsToBlock(event) {
        if (setPatternsToBlockTimeout) {
            clearTimeout(setPatternsToBlockTimeout);
        }
        setPatternsToBlockTimeout = setTimeout(function() {
            blockURLSList = stringToArray(event.target.value);
        }, inputBoxDelay);
    }

    async function setPatternsToInclude(event) {
        if (filterPatternsToIncludeTimeout) {
            clearTimeout(filterPatternsToIncludeTimeout);
        }
        filterPatternsToIncludeTimeout = setTimeout(function() {
            includeURLsList = stringToArray(event.target.value);
        }, inputBoxDelay);
    }

    function setInitialStateOfPage() {
        filterWithValue = getById('filter_web_events').value;
        captureFormDataCheckboxValue = getById('include_form_data').checked;
        optimizeResponseCookies = getById('optimize_response_cookies').checked;
        includeURLsList = stringToArray(getById('track_urls_pattern').value);
        excludeURLsList = stringToArray(getById('exclude_urls_pattern').value);
        maskedAttributesList = stringToArray(getById('mask_patterns_list').value);
        maskAttributesCheckboxValue = getById('enable_mask_patterns').checked;
        blockURLSList = stringToArray(getById('block_urls_pattern').value);
        updateAllButtons();
        hideOrShowURLList();
        hideOrShowInfoIcons();
    }

    function hideOrShowInfoIcons() {
        const infoInclude = getById('info_include');
        if (infoInclude) {
            if (globalIncludeURLsList && globalIncludeURLsList.length) {
                infoInclude.innerHTML = '&#9432;';
                infoInclude.title = `Patterns extended from preferences: ${globalIncludeURLsList}`;
                infoInclude.style.color = 'red';
            } else {
                infoInclude.innerHTML = '';
                infoInclude.title = '';
            }
        }

        const infoExclude = getById('info_exclude');
        if (infoExclude) {
            if (globalExcludeURLsList && globalExcludeURLsList.length) {
                infoExclude.innerHTML = '&#9432;';
                infoExclude.title = `Patterns extended from preferences: ${globalExcludeURLsList}`;
                infoExclude.style.color = 'red';
            } else {
                infoExclude.innerHTML = '';
                infoExclude.title = '';
            }
        }

        const infoMask = getById('info_mask');
        if (infoMask) {
            if (globalMaskPatternsList && globalMaskPatternsList.length) {
                infoMask.innerHTML = '&#9432;';
                infoMask.title = `Patterns extended from preferences: ${globalMaskPatternsList}`;
                infoMask.style.color = 'red';
            } else {
                infoMask.innerHTML = '';
                infoMask.title = '';
            }
        }
    }

    function updateAllButtons() {
        updateButonClearFilterWebEvents();
        updateButonDeleteSelectedWebEvent();
        updateButonDeleteAllFilteredWebEvents();
    }

    function updateButonClearFilterWebEvents() {
        if (!filterWithValue) {
            getById('clear_filter_web_events').disabled = true;
        } else {
            getById('clear_filter_web_events').disabled = false;
        }
    }

    function updateButonDeleteAllFilteredWebEvents() {
        if (filterWithValue && filterWithValue.length > 2) {
            const visibleUrlList = getVisibleUrlsList();
            if (visibleUrlList && visibleUrlList.length > 0) {
                getById('delete_all_filtered_web_events').disabled = false;
            } else {
                getById('delete_all_filtered_web_events').disabled = true;
            }
        } else {
            getById('delete_all_filtered_web_events').disabled = true;
        }
    }

    function updateButonDeleteSelectedWebEvent() {
        const selectedEvent = getSelectedEvent();
        if (!selectedEvent) {
            getById('delete_selected_web_event').disabled = true;
        }
    }

    function markSelectedRequest(requestId) {
        getById('web_event_detail_request_head').style.removeProperty('display');
        getById('web_event_detail_response_head').style.removeProperty('display');
        deselectEvent();
        const element = getById(requestId);
        element.classList.add('web_event_list_selected');
        selectedWebEventRequestId = requestId.substring(16);
        displayEventProperties();
    }

    function deselectEvent() {
        const selectedEvent = getSelectedEvent();
        if (selectedEvent) {
            selectedEvent.classList.remove('web_event_list_selected');
        }
    }

    function getSelectedEvent() {
        return getByClassNames('web_event_list_selected')[0];
    }

    document.addEventListener('DOMContentLoaded', function() {
        document.title = getManifestDetails().title;
        bindDefaultEvents();
        setInitialStateOfPage();
    });

    function getGlobalOptions(details) {
        globalExcludeURLsList = getPropertyFromStorage(details, httpTracker.STORAGE_KEY_EXCLUDE_PATTERN);
        globalMaskPatternsList = getPropertyFromStorage(details, httpTracker.STORAGE_KEY_MASK_PATTERN);
        globalIncludeURLsList = getPropertyFromStorage(details, httpTracker.STORAGE_KEY_INCLUDE_PATTERN);
    }

    /**
     * Listen for changes in global exclude/include/mask patterns and update the state.
     * @param {Object} changes Object with key-value pairs of changed storage items.
     * @param {String} namespace The storage area ("sync" or "local").
     */
    function getChangesFromStorge(changes, namespace) {
        for (const key in changes) {
            if (key === httpTracker.STORAGE_KEY_EXCLUDE_PATTERN) {
                globalExcludeURLsList = changes[key].newValue;
            } else if (key === httpTracker.STORAGE_KEY_INCLUDE_PATTERN) {
                globalIncludeURLsList = changes[key].newValue;
            } else if (key === httpTracker.STORAGE_KEY_MASK_PATTERN) {
                globalMaskPatternsList = changes[key].newValue;
            }
        }
        hideOrShowInfoIcons();
        displayEventProperties();
    }

    httpTracker.browser.storage.onChanged.addListener(getChangesFromStorge);
    httpTracker.browser.storage.sync.get([httpTracker.STORAGE_KEY_INCLUDE_PATTERN, httpTracker.STORAGE_KEY_EXCLUDE_PATTERN, httpTracker.STORAGE_KEY_MASK_PATTERN], getGlobalOptions);

    return {
        logRequestDetails: logRequestDetails,
    };
})();