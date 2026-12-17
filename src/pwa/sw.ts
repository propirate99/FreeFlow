const CACHE_NAME = "freeflow-shell-v1";
const CORE_ASSETS = ["/", "/index.html"];

self.addEventListener("install", (event: Event) => {
  const extendable = event as Event & { waitUntil?: (p: Promise<unknown>) => void };
  extendable.waitUntil?.(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)),
  );
});

self.addEventListener("fetch", (event: Event) => {
  const fetchEvent = event as Event & {
    request: Request;
    respondWith?: (r: Promise<Response>) => void;
  };
  if (fetchEvent.request.method !== "GET") return;

  fetchEvent.respondWith?.(
    fetch(fetchEvent.request).catch(async () => {
      const cached = await caches.match(fetchEvent.request);
      return cached ?? Response.error();
    }),
  );
});
