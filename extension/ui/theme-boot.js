try {
  const t = localStorage.getItem('veltguard-theme');
  if (t === 'light' || t === 'dark' || t === 'system') document.documentElement.dataset.theme = t;
} catch {}
