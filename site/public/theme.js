// A separate file, so that the Content Security Policy allows it. Runs before the first paint: a saved theme doesn't flash.
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage can be blocked. The system theme applies.
}
