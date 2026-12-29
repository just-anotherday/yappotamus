const params = new URLSearchParams(location.search);
history.replaceState(null, '', location.pathname);
const pending = JSON.parse(sessionStorage.getItem('stocks-ai-start') || 'null');
sessionStorage.removeItem('stocks-ai-start');
if (pending) {
  const code = params.get('state') === pending.state ? params.get('code') : null;
  sessionStorage.setItem('stocks-ai-result', JSON.stringify({ ...pending, code }));
}
location.replace('/');
