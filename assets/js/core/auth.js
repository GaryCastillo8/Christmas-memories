/* Session state for the individual access-code login. */

import { CONFIG } from "../config.js";
import { api, dataMode } from "./api.js";

const listeners = new Set();
const STORAGE = dataMode.preview ? window.sessionStorage : window.localStorage;
let restorePromise = null;

export const auth = {
  token: null,
  member: null,
  adminRole: null,
  ready: false,

  get isLoggedIn() {
    return Boolean(this.token && this.member);
  },

  get isOwner() {
    return this.adminRole === "owner";
  },

  get isAdmin() {
    return this.adminRole === "owner" || this.adminRole === "admin";
  },

  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  emit() {
    listeners.forEach((listener) => {
      try {
        listener(this);
      } catch (error) {
        console.error(error);
      }
    });
  },

  async restore() {
    if (restorePromise) return restorePromise;
    restorePromise = (async () => {
      let token = null;
      try {
        token = STORAGE.getItem(CONFIG.SESSION_KEY);
      } catch (error) {
        token = null;
      }
      if (token) {
        try {
          const session = await api.getSession(token);
          if (session && session.member) {
            this.token = token;
            this.member = session.member;
            this.adminRole = session.admin_role || null;
          } else {
            this.clearStorage();
          }
        } catch (error) {
          this.clearStorage();
        }
      }
      this.ready = true;
      this.emit();
      return this;
    })();
    return restorePromise;
  },

  async login(code) {
    const result = await api.login(code);
    if (!result || !result.token || !result.member) {
      throw new Error("No se pudo verificar el código de acceso.");
    }
    this.token = result.token;
    this.member = result.member;
    this.adminRole = result.admin_role || null;
    try {
      STORAGE.setItem(CONFIG.SESSION_KEY, result.token);
    } catch (error) {
      /* private mode */
    }
    this.emit();
    return result;
  },

  async refresh() {
    if (!this.token) return null;
    try {
      const session = await api.getSession(this.token);
      if (!session) {
        await this.logout({ silent: true });
        return null;
      }
      this.member = session.member;
      this.adminRole = session.admin_role || null;
      this.emit();
      return session;
    } catch (error) {
      if (error.code === "session_expired") {
        await this.logout({ silent: true });
      }
      return null;
    }
  },

  async logout({ silent = false } = {}) {
    const token = this.token;
    this.token = null;
    this.member = null;
    this.adminRole = null;
    this.clearStorage();
    this.emit();
    if (token) {
      try {
        await api.logout(token);
      } catch (error) {
        /* The local session is already gone. */
      }
    }
    if (!silent) return true;
    return true;
  },

  clearStorage() {
    try {
      STORAGE.removeItem(CONFIG.SESSION_KEY);
    } catch (error) {
      /* ignore */
    }
  }
};

/* Multi-tab session sync (production, localStorage). */
try {
  window.addEventListener("storage", (event) => {
    if (event.key !== CONFIG.SESSION_KEY) return;
    if (!event.newValue) {
      auth.token = null;
      auth.member = null;
      auth.adminRole = null;
      auth.emit();
      return;
    }
    auth.token = event.newValue;
    api.getSession(event.newValue).then((session) => {
      if (session && session.member) {
        auth.member = session.member;
        auth.adminRole = session.admin_role || null;
        auth.emit();
      }
    });
  });
} catch (error) {
  /* ignore */
}
