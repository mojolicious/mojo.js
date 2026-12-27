import {format, type URL} from 'node:url';
import {Cookie, CookieJar as ToughCookieJar, defaultPath, domainMatch, pathMatch} from 'tough-cookie';

/**
 * Cookie jar class, based on `tough-cookie`.
 */
export class CookieJar {
  /**
   * Cookie storage.
   */
  storage: ToughCookieJar;

  constructor(storage = new ToughCookieJar()) {
    this.storage = storage;
  }

  /**
   * Get value for `Cookie` header from storage, or `null` if there are no cookies for this URL.
   */
  async loadCookies(url: URL): Promise<string | null> {
    const cookies = await this.storage.getCookies(this._cookieURL(url));
    if (cookies.length > 0) return cookies.map(cookie => cookie.cookieString()).join('; ');
    return null;
  }

  /**
   * Store cookies from `Set-Cookie` headers.
   */
  async storeCookies(url: URL, headers: string[]): Promise<void> {
    const cookieURL = this._cookieURL(url);
    const cookies = headers.map(value => Cookie.parse(value)).filter(cookie => cookie !== undefined);
    const secure = url.protocol === 'http:' && cookies.length > 0 ? await this._secureCookies() : [];

    for (const cookie of cookies) {
      // Secure cookies can only be replaced with HTTPS (RFC 6265bis, section 5.7)
      const domain = cookie.domain ?? url.hostname;
      const path = cookie.path ?? defaultPath(url.pathname);
      if (secure.some(old => old.key === cookie.key && isRelated(old, domain, path))) continue;

      // Invalid cookies are ignored
      await this.storage.setCookie(cookie, cookieURL, {ignoreError: true});
    }
  }

  _cookieURL(currentURL: URL): string {
    return format(currentURL, {auth: false, fragment: false, search: false});
  }

  async _secureCookies(): Promise<Cookie[]> {
    const cookies = await this.storage.store.getAllCookies();
    const now = Date.now();
    return cookies.filter(cookie => cookie.secure === true && (cookie.expiryTime() ?? Infinity) > now);
  }
}

// Subdomains too, because they would receive both cookies
function isRelated(cookie: Cookie, domain: string, path: string): boolean {
  if (pathMatch(path, cookie.path ?? '/') === false) return false;
  return domainMatch(domain, cookie.domain) === true || domainMatch(cookie.domain, domain) === true;
}
