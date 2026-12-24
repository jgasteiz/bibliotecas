self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Catalogue pages stay on the network. The listener is what older Android
  // Chrome still requires before it installs the site as an app.
});
