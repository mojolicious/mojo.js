import type {App} from './app.ts';
import type {Context} from './context.ts';
import type {SessionData} from './types.ts';
import crypto from 'node:crypto';
import {promisify} from 'node:util';

const scrypt = promisify(crypto.scrypt);
const randomBytes = promisify(crypto.randomBytes);

// Everybody knows this one
export const DEFAULT_SECRET = 'Insecure';

// Deriving keys with scrypt is slow on purpose, so it is only done once per secret
const keys = new Map<string, Promise<crypto.CipherKey>>();
function deriveKey(secret: string): Promise<crypto.CipherKey> {
  let key = keys.get(secret);
  if (key === undefined) {
    key = scrypt(secret, 'salt', 32) as Promise<crypto.CipherKey>;
    keys.set(secret, key);

    // Do not cache failures
    key.catch(() => keys.delete(secret));
  }
  return key;
}

/**
 * Session manager class, all session data is stored in encrypted cookies.
 */
export class Session {
  /**
   * Name for session cookies, defaults to `mojo`.
   * @example
   * app.session.cookieName = 'myapp';
   */
  cookieName = 'mojo';
  /**
   * Path for session cookies, defaults to `/`.
   * @example
   * app.session.cookiePath = '/foo';
   */
  cookiePath = '/';
  /**
   * Default time for sessions to expire in seconds from now, defaults to `3600`. The expiration timeout gets refreshed
   * for every request that uses the session. Setting the value to `0` will allow sessions to persist until the browser
   * window is closed, this can have security implications though. For more control you can also use the `expiration`
   * and `expires` session values.
   * @example
   * // Expire after one week without activity
   * app.session.expiration = 604800;
   */
  expiration = 3600;
  /**
   * Set the `HttpOnly` value on all session cookies, defaults to `true`.
   * @example
   * // Allow JavaScript to access session cookies
   * app.session.httpOnly = false;
   */
  httpOnly = true;
  /**
   * Set the `Partitioned` value on all session cookies, to be used in accordance with the CHIPS amendment to RFC 6265.
   * Defaults to `false`. Note that this property is EXPERIMENTAL and might change without warning!
   * @example
   * // Partitioned cookies have to be secure
   * app.session.partitioned = true;
   * app.session.secure = true;
   */
  partitioned = false;
  /**
   * Set the `SameSite` value on all session cookies, defaults to `lax`.
   * @example
   * app.session.sameSite = 'strict';
   */
  sameSite: 'lax' | 'strict' | 'none' = 'lax';
  /**
   * Set the `Secure` value on all session cookies, so that browsers send them only over HTTPS connections. Defaults to
   * `false`.
   * @example
   * // Only use session cookies with HTTPS in production
   * app.session.secure = app.mode === 'production';
   */
  secure = false;

  _app: WeakRef<App>;
  _warned = false;

  constructor(app: App) {
    this._app = new WeakRef(app);
  }

  /**
   * Decrypt cookie, returns `null` if none of the secrets match. An optional name can be used to bind the value to a
   * specific cookie name.
   * @example
   * const value = await Session.decrypt(app.secrets, encrypted, 'mycookie');
   */
  static async decrypt(secrets: string[], encrypted: string, name = ''): Promise<string | null> {
    const match = encrypted.match(/^([^-]+)--([^-]+)--([^-]+)$/);
    if (match === null) return null;

    const value = match[1];
    const iv = Buffer.from(match[2], 'base64');
    const authTag = Buffer.from(match[3], 'base64');

    for (const secret of secrets) {
      try {
        const key = await deriveKey(secret);

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {authTagLength: 16});
        decipher.setAAD(Buffer.from(name));
        decipher.setAuthTag(authTag);
        const decrypted = decipher.update(value, 'base64', 'utf8');
        return decrypted + decipher.final('utf8');
      } catch {
        continue;
      }
    }

    return null;
  }

  /**
   * Encrypt cookie. An optional name can be used to bind the value to a specific cookie name.
   * @example
   * // Send an encrypted cookie
   * const encrypted = await Session.encrypt(app.secrets[0], 'Hello Mojo!', 'mycookie');
   * ctx.res.setCookie('mycookie', encrypted, {path: '/'});
   */
  static async encrypt(secret: string, value: string, name = ''): Promise<string> {
    const key = await deriveKey(secret);
    const iv = await randomBytes(12);

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(name));
    const encrypted = cipher.update(value, 'utf8', 'base64') + cipher.final('base64');
    return encrypted + '--' + iv.toString('base64') + '--' + cipher.getAuthTag().toString('base64');
  }

  /**
   * Load session data from encrypted cookie, usually called with `ctx.session()`. Returns `null` if there is no valid
   * session.
   */
  async load(ctx: Context): Promise<SessionData | null> {
    const cookie = ctx.req.getCookie(this.cookieName);
    if (cookie === null) return null;

    const app = this._app.deref();
    if (app === undefined) return null;
    const decrypted = await Session.decrypt(app.secrets, cookie, this.cookieName);
    if (decrypted === null) return null;

    const data = JSON.parse(decrypted);
    const {expires} = data;
    delete data.expires;
    if (expires <= Math.round(Date.now() / 1000)) return null;

    if (data.nextFlash !== undefined) {
      data.flash = data.nextFlash;
      delete data.nextFlash;
    }

    return data;
  }

  /**
   * Store session data in encrypted cookie, usually called automatically.
   */
  async store(ctx: Context, data: SessionData): Promise<void> {
    if (typeof data.expires !== 'number') {
      const expiration = data.expiration ?? this.expiration;
      if (expiration > 0) data.expires = Math.round(Date.now() / 1000) + expiration;
    }

    const app = this._app.deref();
    if (app === undefined) return;

    if (this._warned === false && app.secrets[0] === DEFAULT_SECRET) {
      this._warned = true;
      app.log.warn('Your secret passphrase needs to be changed (see "app.secrets")');
    }

    delete data.flash;
    const encrypted = await Session.encrypt(app.secrets[0], JSON.stringify(data), this.cookieName);

    const {expires} = data;
    ctx.res.setCookie(this.cookieName, encrypted, {
      expires: expires === undefined ? undefined : new Date(expires * 1000),
      httpOnly: this.httpOnly,
      partitioned: this.partitioned,
      path: this.cookiePath,
      sameSite: this.sameSite,
      secure: this.secure
    });
  }
}
