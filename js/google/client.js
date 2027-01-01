// The drive.file scope: the site sees only files it created or that someone picked in it.
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { loadScript } from './load-script.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const ABOUT_ME = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
const SESSION_KEY = 'familytree-session';
const SIGN_IN_SCRIPT = 'https://accounts.google.com/gsi/client';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const READ_TIMEOUT = 180_000; // photos on a slow connection take long
const WRITE_TIMEOUT = 300_000; // a save sends the new photos too

const jsonRequest = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function refusalError(status, { message, errors, details = [] }) {
  const reasons = [errors?.[0]?.reason, ...details.map((d) => d.reason)].filter(Boolean).join(' ');
  if (
    /SERVICE_DISABLED|accessNotConfigured|API_KEY_SERVICE_BLOCKED/.test(reasons) ||
    /denied on the service/i.test(message)
  )
    return new Error(
      tr`The Google Sheets API or Google Drive API is not enabled in the Google project, or the site key does not allow it.`,
    );
  if (status === 404)
    return appError(tr`You do not have access to this file.`, {
      missing: true,
    });
  if (status === 429 || status >= 500 || /rateLimit/i.test(reasons))
    return appError(tr`Google is not responding right now. Try again in a minute.`, { offline: true });
  if (/storageQuota/i.test(reasons)) return new Error(tr`The owner’s Google Drive is full.`);
  if (status === 403)
    return new Error(tr`Google does not allow this change. Check that you can edit the file.`);
  if (/not supported for this document/i.test(message))
    return appError(tr`This file is not a Google Sheet with a tree.`, { missing: true, invalid: true });
  return new Error(tr`Google rejected the request (${status}): ${message || tr`no reason given`}`);
}

/** Reads the whole answer too, because the connection may also break half-way through it. */
async function request(url, options) {
  // A stalled save ends like a broken connection, so the caller checks whether it went through.
  const signal = AbortSignal.timeout(options.method ? WRITE_TIMEOUT : READ_TIMEOUT);
  try {
    const response = await fetch(url, { ...options, signal });
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch {
    throw appError(tr`No connection to Google Drive. Check your internet connection and try again.`, {
      offline: true,
    });
  }
}

function errorIn(text) {
  try {
    return JSON.parse(text).error || {};
  } catch {
    return {};
  }
}

function resultOf({ ok, status, text }) {
  if (!ok) throw refusalError(status, errorIn(text));
  return text ? JSON.parse(text) : null; // empty after some changes
}

const signedBy = (token) => ({ Authorization: `Bearer ${token}` });

export class GoogleClient {
  /** `askToSignIn` shows a request to sign in again, because Google opens its window only after a click. */
  constructor(config, askToSignIn) {
    this.config = config;
    this.askToSignIn = askToSignIn;
  }

  /** The sign-in outlives the tab, but Google gives a site without a server access for only an hour. Later one click renews it for `knownEmail`. */
  init() {
    // Nothing waits for the script here. When it fails, the sign-in button tries again and shows the error.
    loadScript(SIGN_IN_SCRIPT).catch(() => {});
    this.session = readJson(localStore, SESSION_KEY);
    this.knownEmail = this.session?.email;
    if (this.hasSession()) this.email = this.knownEmail;
    addEventListener('storage', ({ key, newValue }) => {
      if (key === SESSION_KEY && !newValue) location.reload(); // signed out in another tab
    });
  }

  // ---- Signing in ----
  hasSession() {
    return this.session?.until > Date.now();
  }

  /** `isChoosing`: Google asks for the account even when it knows it, so the person taps on its page. */
  async requestToken(isChoosing = false) {
    await loadScript(SIGN_IN_SCRIPT);
    const { oauth2 } = google.accounts;
    const account = this.email || this.knownEmail || '';
    return new Promise((resolve, reject) => {
      const onToken = (response) => {
        if (response.error) reject(new Error(tr`Google did not confirm the sign-in. Try again.`));
        else if (!oauth2.hasGrantedAllScopes(response, SCOPE))
          reject(
            new Error(
              tr`Tick the permission for Drive files. Without it the site has nowhere to save the tree.`,
            ),
          );
        else resolve(response);
      };
      oauth2
        .initTokenClient({
          client_id: this.config.googleClientId,
          scope: SCOPE,
          login_hint: account,
          prompt: account && !isChoosing ? '' : 'select_account',
          callback: onToken,
          error_callback: () => reject(new Error(tr`The sign-in window was closed or blocked.`)),
        })
        .requestAccessToken();
    });
  }

  /** Another account in the middle of work is refused: the waiting changes would be saved in its name. */
  async signIn({ isChoosing = false } = {}) {
    const { access_token: token, expires_in: seconds } = await this.requestToken(isChoosing);
    const { user } = resultOf(await request(ABOUT_ME, { headers: signedBy(token) }));
    const email = user.emailAddress.toLowerCase();
    if (this.email && this.email !== email)
      throw appError(tr`This is a different account. Sign in as ${this.email} to continue.`, {
        signedOut: true,
      });
    this.session = { token, until: Date.now() + (seconds - 60) * 1000, email };
    this.email = email;
    writeJson(localStore, SESSION_KEY, this.session);
  }

  /** The access ends on Google's side too, so that a copy of it stops working at once. `keepalive`: the page reloads right away. */
  signOut() {
    const token = this.session?.token;
    if (token)
      fetch(REVOKE, { method: 'POST', body: new URLSearchParams({ token }), keepalive: true }).catch(
        () => {},
      );
    localStore.removeItem(SESSION_KEY);
    location.reload();
  }

  /** Several requests at once share one window. */
  async ensureSession() {
    if (this.hasSession()) return;
    this.pendingSignIn ??= this.askToSignIn(() => this.signIn()).finally(() => {
      this.pendingSignIn = null;
    });
    await this.pendingSignIn;
  }

  // ---- Requests ----
  async call(url, options = {}, isRetry = false) {
    await this.ensureSession();
    const { token } = this.session;
    const headers = { ...options.headers, ...signedBy(token) };
    const response = await request(url, { ...options, headers });
    if (response.status === 401 && !isRetry) {
      if (this.session?.token === token) this.session = null;
      return this.call(url, options, true);
    }
    return resultOf(response);
  }

  send(method, url, body) {
    return this.call(url, jsonRequest(method, body));
  }
}
