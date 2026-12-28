// Serves the app's document (index.html) network first, falling back to the last good copy.

export const DOCUMENT_CACHE_NAME = "openchat_network_first";
const DOCUMENT_CACHE_KEY = "openchat_document";
const NETWORK_TIMEOUT_MS = 8000;
const NETWORK_ATTEMPTS = 2;

// A valid document response must be a 200 with a non-empty body. Returns a
// fully-buffered reconstruction of the response, or undefined if invalid.
// Note: iOS occasionally returns a synthetic empty 200 for navigation requests
// (e.g. when the app is backgrounded/foregrounded or on a network blip).
// content-length cannot be trusted – those synthetic responses can carry a
// non-zero header with a zero-byte body.
//
// The body must be validated by buffering it COMPLETELY and serving the page a
// response reconstructed from the buffer. Reading just the first chunk of a
// clone and cancelling the reader stalls the original response's stream on an
// iOS/WebKit cold service-worker start, so the navigation never finishes and
// every relaunch of the installed PWA is a white screen. The document is only
// index.html, so buffering is cheap.
async function bufferValidDocumentResponse(
    response: Response | undefined,
): Promise<Response | undefined> {
    if (!response || response.status !== 200) return undefined;

    let body: ArrayBuffer;
    try {
        // drain a clone in full (a fully-read clone is safe; a partially-read,
        // cancelled one is not) leaving the original intact for logging
        body = await response.clone().arrayBuffer();
    } catch {
        return undefined;
    }
    if (body.byteLength === 0) return undefined;

    // the buffer holds decoded bytes, so drop the headers that describe the
    // original encoded payload — a stale content-length can truncate the
    // reconstructed body and a content-encoding can get it decoded twice
    const headers = new Headers(response.headers);
    headers.delete("content-encoding");
    headers.delete("content-length");
    headers.delete("transfer-encoding");

    return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}

async function logInvalidDocumentResponse(label: string, response: Response): Promise<void> {
    let bodyLength = 0;
    try {
        const buf = await response.clone().arrayBuffer();
        bodyLength = buf.byteLength;
    } catch {
        bodyLength = -1;
    }

    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
        headers[key] = value;
    });

    console.warn(`SW: ${label}`, {
        status: response.status,
        statusText: response.statusText,
        url: response.url,
        type: response.type,
        redirected: response.redirected,
        bodyLength,
        headers,
    });
}

// Fetch the document from the network with a timeout, returning undefined on
// timeout or network error.
async function fetchWithTimeout(
    request: Request,
    timeoutMs: number,
): Promise<Response | undefined> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(request, { signal: controller.signal });
    } catch {
        return undefined;
    } finally {
        clearTimeout(timer);
    }
}

// A self-reloading fallback page shown when neither the network nor the cache
// can provide a valid document. It immediately reloads so the user is not
// stuck on a blank white screen.
function makeReloadFallbackResponse(): Response {
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <script>location.reload();</script>
</head>
<body></body>
</html>`;
    return new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
    });
}

// Returns a valid cached document, or undefined (and deletes a corrupt one).
async function getCachedDocument(): Promise<Response | undefined> {
    const cache = await caches.open(DOCUMENT_CACHE_NAME);
    const cached = await cache.match(DOCUMENT_CACHE_KEY);
    if (!cached) return undefined;
    const buffered = await bufferValidDocumentResponse(cached);
    if (buffered) return buffered;
    await logInvalidDocumentResponse("cached document is invalid/empty – deleting", cached);
    await cache.delete(DOCUMENT_CACHE_KEY);
    return undefined;
}

// Returns a valid document from the network, or undefined. An invalid response (iOS's synthetic
// empty 200) is worth another go. A timeout or an outright failure isn't.
async function getNetworkDocument(request: Request): Promise<Response | undefined> {
    for (let attempt = 1; attempt <= NETWORK_ATTEMPTS; attempt++) {
        const response = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
        if (!response) {
            console.warn("SW: network fetch timed out or failed");
            return undefined;
        }
        const buffered = await bufferValidDocumentResponse(response);
        if (buffered) return buffered;
        await logInvalidDocumentResponse(
            `invalid/empty network response, attempt ${attempt} of ${NETWORK_ATTEMPTS}`,
            response,
        );
    }
    return undefined;
}

async function cacheDocument(document: Response): Promise<void> {
    const cache = await caches.open(DOCUMENT_CACHE_NAME);
    await cache.put(DOCUMENT_CACHE_KEY, document);
}

// The cache is only a fallback, so when it can't be used (a full disk, or storage that is blocked or
// corrupt) the navigation carries on without it.
export async function handleNavigation({ request }: { request: Request }): Promise<Response> {
    const fromNetwork = await getNetworkDocument(request);
    if (fromNetwork) {
        try {
            await cacheDocument(fromNetwork.clone());
        } catch (err) {
            console.warn("SW: unable to cache the document", err);
        }
        return fromNetwork;
    }

    try {
        const cached = await getCachedDocument();
        if (cached) {
            console.warn("SW: serving cached document after invalid/failed network response");
            return cached;
        }
    } catch (err) {
        console.warn("SW: unable to read the cached document", err);
    }

    // Nothing valid anywhere – return a self-reloading placeholder so the user
    // is not left on a blank white screen.
    console.error(
        "SW: no valid document available from network or cache – serving reload fallback",
    );
    return makeReloadFallbackResponse();
}
