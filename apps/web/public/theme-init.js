(() => {
  try {
    const stored = localStorage.getItem('theme');
    const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = stored === 'dark' || ((!stored || stored === 'system') && prefersDark);

    document.documentElement.classList.toggle('dark', dark);
  } catch {
    // localStorage might be unavailable.
  }
})();
