export function externalBusinessUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password
      || !url.hostname.includes('.') || /^\[|^[\d.]+$/.test(url.hostname)
      || /(^|\.)(localhost|local|internal|test)$/.test(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}
export const externalBusinessPhone = value => typeof value === 'string' && /^\+?[1-9]\d{7,14}$/.test(value) ? value : null;
export const isExternalResource = business => ['directory', 'article', 'job_listing'].includes(business?.listingType);
