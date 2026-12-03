
/* =========================================================
   FIELDSYNC SERVICE WORKER
========================================================= */

const CACHE_NAME = "fieldsync-v2";

const APP_FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json"
];


// Install service worker.
self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_NAME).then(cache => {

            return cache.addAll(APP_FILES);

        })

    );

    self.skipWaiting();

});


// Activate service worker.
self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys().then(cacheNames => {

            return Promise.all(

                cacheNames
                    .filter(name => name !== CACHE_NAME)
                    .map(name => caches.delete(name))

            );

        })

    );

    self.clients.claim();

});


// Fetch cached application files.
self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") {
        return;
    }

    const url = new URL(event.request.url);

    // Do not cache backend API requests.
    if (url.origin !== self.location.origin) {
        return;
    }

    event.respondWith(

        fetch(event.request)
            .then(response => {

                if (response && response.ok) {

                    const responseClone = response.clone();

                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, responseClone);
                    });

                }

                return response;

            })
            .catch(async () => {

                const cachedResponse = await caches.match(event.request);

                if (cachedResponse) {
                    return cachedResponse;
                }

                if (event.request.mode === "navigate") {

                    return caches.match("./index.html");

                }

                return Response.error();

            })

    );

});
