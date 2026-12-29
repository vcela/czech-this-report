// Runs before the first paint. Light is the default; dark only by the visitor's choice.
try {
  if (localStorage.getItem("ctr-theme") === "dark") document.documentElement.dataset.theme = "dark";
} catch {}
