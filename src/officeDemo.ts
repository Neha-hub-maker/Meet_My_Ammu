export function isOfficeDemo() {
  return new URLSearchParams(window.location.search).get('demo') === '1';
}

export function officeDemoHref(path: string, reference?: string, cookId?: string) {
  const params = new URLSearchParams({ demo: '1' });
  if (reference) params.set('ref', reference);
  if (cookId) params.set('cook', cookId);
  return `${path}?${params}`;
}
