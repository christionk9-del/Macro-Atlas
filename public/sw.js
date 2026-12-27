// Shows phone alerts when the site is closed. It keeps no pages or figures.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let note = {};
  try { note = e.data.json(); } catch { /* shown with the plain text below: iPhones need every push to show something */ }
  e.waitUntil(self.registration.showNotification(note.title ?? "Macro Atlas", {
    body: note.body ?? "Open the site to see your alerts.", tag: note.tag, icon: "/icon-192.png",
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(async (open) => {
      const alert = e.notification.tag?.startsWith("alert-");
      if (!open[0]) return self.clients.openWindow(alert ? "/?alerts" : "/");
      if (alert) open[0].postMessage("alerts"); // the page opens the list
      return open[0].focus();
    }));
});
