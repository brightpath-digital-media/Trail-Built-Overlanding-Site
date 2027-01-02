// Enforces the owner's hold of 2026-12-14: no build, workflow or tool may request Amazon pages or Amazon image hosts.
// Hosts that serve Amazon pages or Amazon-hosted images. The Creators API hosts
// (api.amazon.com, creatorsapi.amazon) are an API, not a page, and are not matched.
const AMAZON_WEB_HOST = /(^|\.)(amazon\.(com|ca|de|fr|it|es|in|co\.[a-z]{2}|com\.[a-z]{2})|amzn\.to|amzn\.com|a\.co|media-amazon\.com|images-amazon\.com|ssl-images-amazon\.com)$/i;

function isAmazonWebUrl(value) {
  let host;
  try {
    host = new URL(String(value).replace(/^\/\//, 'https://')).hostname.replace(/\.$/, '');
  } catch {
    return false;
  }
  return host.toLowerCase() !== 'api.amazon.com' && AMAZON_WEB_HOST.test(host);
}

module.exports = { isAmazonWebUrl };
