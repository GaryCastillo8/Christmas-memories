/* The data layer.
   - Supabase (production): every read/write goes through a SECURITY DEFINER
     RPC. No table is exposed to the public schema role.
   - Preview: temporary in-memory sample content for design review.
   - Offline: elegant empty states before Supabase is connected. */

import { CONFIG, isSupabaseConfigured, isPreviewMode } from "../config.js";
import { DEFAULT_CONTENT, normalizeContent, cloneDefaults } from "./content.js";
import { TREE_CAPACITY } from "./tree-art.js";
import { previewBackend } from "./preview.js";

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";

export class ApiError extends Error {
  constructor(code, message, details) {
    super(message || "Algo salió mal.");
    this.name = "ApiError";
    this.code = code || "unknown";
    this.details = details || null;
  }
}

const MESSAGES = {
  not_configured: "Esta parte de la experiencia aún no está conectada. Añade los datos de tu proyecto Supabase.",
  invalid_code: "No encontramos ese código de acceso. Revísalo con calma e inténtalo de nuevo.",
  account_disabled: "Este acceso está pausado. Habla con el equipo de Fire Space.",
  too_many_attempts: "Demasiados intentos. Descansa un momento e inténtalo de nuevo en unos minutos.",
  session_expired: "Tu sesión ha terminado. Introduce tu código de acceso de nuevo.",
  forbidden: "Esta zona está reservada para el equipo de Fire Space.",
  owner_only: "Solo la propietaria de Fire Space puede hacer este cambio.",
  already_participating: "Ya tienes un adorno en el árbol.",
  tree_full: "El árbol ya está lleno de recuerdos. Avisa al equipo, por favor.",
  not_found: "No encontramos ese registro.",
  name_required: "El nombre es obligatorio.",
  username_taken: "Ese nombre de usuario ya está en uso.",
  invalid_type: "Ese adorno no está disponible.",
  invalid_color: "Ese color no está disponible.",
  letter_too_short: "Tu carta necesita al menos 20 caracteres.",
  letter_too_long: "Tu carta es demasiado larga. Máximo 2.000 caracteres.",
  message_too_long: "El mensaje del adorno es demasiado largo. Máximo 280 caracteres.",
  username_too_long: "Ese nombre de usuario es demasiado largo. Máximo 40 caracteres.",
  photo_url_too_long: "Ese enlace de imagen es demasiado largo. Prueba a subir la foto.",
  moment_too_long: "Ese momento especial es demasiado largo.",
  description_too_long: "Esa descripción es demasiado larga.",
  member_required: "Elige al integrante al que pertenece esta carta.",
  member_has_letter: "Ese integrante ya tiene una carta. Edita la existente.",
  cannot_delete_self: "No puedes eliminar tu propia cuenta mientras tienes la sesión abierta.",
  owner_protected: "La cuenta de la propietaria está protegida y no se puede eliminar.",
  last_owner: "No puedes quitar a la última propietaria del proyecto.",
  invalid_role: "Ese rol del estudio no es válido.",
  invalid_star: "La estrella necesita un título y un mensaje.",
  invalid_data: "No se pudieron leer los datos del formulario. Inténtalo de nuevo.",
  invalid_content_key: "Esa sección de contenido no se reconoce.",
  invalid_content_value: "No se pudo guardar ese contenido. Revisa los campos e inténtalo de nuevo.",
  content_too_large: "Esa sección de contenido es demasiado grande para guardarla.",
  invalid_rows: "No se pudo leer ese lote del CSV.",
  too_many_rows: "Ese lote del CSV es demasiado grande. Impórtalo en grupos más pequeños.",
  upload_failed: "No se pudo subir la imagen. Inténtalo de nuevo o usa una URL de imagen.",
  network: "Se perdió la conexión. Revisa tu internet e inténtalo de nuevo.",
  rate_limited: "Un poco demasiado rápido. Espera un momento e inténtalo de nuevo."
};

export function friendlyError(error) {
  if (!error) return new ApiError("unknown", "Algo salió mal.");
  if (error instanceof ApiError) return error;
  const raw = String(error.message || error.code || error);
  const key = String(error.code || "").toLowerCase();
  const rawKey = raw.trim().toLowerCase();
  if (MESSAGES[key]) return new ApiError(key, MESSAGES[key], raw);
  if (MESSAGES[rawKey]) return new ApiError(rawKey, MESSAGES[rawKey], raw);
  if (/invalid_code/i.test(raw)) return new ApiError("invalid_code", MESSAGES.invalid_code, raw);
  if (/account_disabled/i.test(raw)) return new ApiError("account_disabled", MESSAGES.account_disabled, raw);
  if (/too_many_attempts/i.test(raw)) return new ApiError("too_many_attempts", MESSAGES.too_many_attempts, raw);
  if (/session_expired|jwt expired|invalid token/i.test(raw)) {
    return new ApiError("session_expired", MESSAGES.session_expired, raw);
  }
  if (/owner_only/i.test(raw)) return new ApiError("owner_only", MESSAGES.owner_only, raw);
  if (/forbidden|not allowed|permission denied/i.test(raw)) {
    return new ApiError("forbidden", MESSAGES.forbidden, raw);
  }
  if (/already_participating/i.test(raw)) return new ApiError("already_participating", MESSAGES.already_participating, raw);
  if (/tree_full/i.test(raw)) return new ApiError("tree_full", MESSAGES.tree_full, raw);
  if (/letter_too_short/i.test(raw)) return new ApiError("letter_too_short", MESSAGES.letter_too_short, raw);
  if (/duplicate key.*username|username_taken/i.test(raw)) {
    return new ApiError("username_taken", MESSAGES.username_taken, raw);
  }
  if (/fetch|network|failed to fetch/i.test(raw)) return new ApiError("network", MESSAGES.network, raw);
  if (/rate limit/i.test(raw)) return new ApiError("rate_limited", MESSAGES.rate_limited, raw);
  return new ApiError(key || "unknown", raw || "Algo salió mal.", raw);
}

let supabaseClient = null;
let supabasePromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") resolve();
      else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("No se pudo cargar la librería de Supabase.")), {
          once: true
        });
      }
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "1";
      resolve();
    };
    script.onerror = () => reject(new Error("No se pudo cargar la librería de Supabase. Revisa tu conexión."));
    document.head.appendChild(script);
  });
}

async function getClient() {
  if (!isSupabaseConfigured()) throw new ApiError("not_configured", MESSAGES.not_configured);
  if (supabaseClient) return supabaseClient;
  if (!supabasePromise) {
    supabasePromise = (async () => {
      if (!window.supabase || !window.supabase.createClient) await loadScript(SUPABASE_CDN);
      if (!window.supabase || !window.supabase.createClient) {
        throw new ApiError("not_configured", "No se pudo cargar la librería de Supabase.");
      }
      supabaseClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      return supabaseClient;
    })();
  }
  return supabasePromise;
}

async function rpc(name, args = {}) {
  const client = await getClient();
  const { data, error } = await client.rpc(name, args);
  if (error) throw friendlyError(error);
  return data;
}

/* ------------------------------------------------------------------ */
/* Image preparation                                                   */
/* ------------------------------------------------------------------ */

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer esa imagen."));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export async function prepareImage(file, { maxWidth = 1200, maxHeight = 1500, quality = 0.87 } = {}) {
  if (!file) throw new Error("Elige primero una imagen.");
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    throw new Error("Elige una imagen JPG, PNG o WebP.");
  }
  const image = await loadImage(file);
  const ratio = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  let blob = await canvasToBlob(canvas, "image/webp", quality);
  let extension = "webp";
  let type = "image/webp";
  if (!blob) {
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
    extension = "jpg";
    type = "image/jpeg";
  }
  if (!blob) throw new Error("No se pudo preparar la imagen para subirla.");
  if (blob.size > 4.6 * 1024 * 1024) {
    blob = await canvasToBlob(canvas, "image/jpeg", 0.72);
    extension = "jpg";
    type = "image/jpeg";
  }
  return { blob, extension, type, width, height };
}

function randomId() {
  try {
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch (error) {
    return Math.random().toString(36).slice(2);
  }
}

/* ------------------------------------------------------------------ */
/* Backends                                                            */
/* ------------------------------------------------------------------ */

const offlineBackend = {
  isPreview: false,
  async getContent() {
    return cloneDefaults();
  },
  async listMembers() {
    return { items: [], total: 0 };
  },
  async getMember() {
    return null;
  },
  async listLetters() {
    return { items: [], total: 0 };
  },
  async getTree() {
    return { ornaments: [], count: 0, capacity: TREE_CAPACITY, star: DEFAULT_CONTENT.star };
  },
  async login() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async getSession() {
    return null;
  },
  async logout() {
    return true;
  },
  async getWorkspace() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async placeOrnament() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async updateOrnament() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async deleteMyOrnament() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async saveMyLetter() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async deleteMyLetter() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async createUploadTicket() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  async uploadImage() {
    throw new ApiError("not_configured", MESSAGES.not_configured);
  },
  adminDashboard: notConfigured,
  adminListMembers: notConfigured,
  adminGetMember: notConfigured,
  adminSaveMember: notConfigured,
  adminDeleteMember: notConfigured,
  adminGenerateCode: notConfigured,
  adminSetCodeActive: notConfigured,
  adminGenerateMissingCodes: notConfigured,
  adminListOrnaments: notConfigured,
  adminDeleteOrnament: notConfigured,
  adminUpdateStar: notConfigured,
  adminListLetters: notConfigured,
  adminSaveLetter: notConfigured,
  adminDeleteLetter: notConfigured,
  adminPublishAllLetters: notConfigured,
  adminSaveContent: notConfigured,
  adminListAdmins: notConfigured,
  adminSetRole: notConfigured,
  adminImportMembers: notConfigured
};

async function notConfigured() {
  throw new ApiError("not_configured", MESSAGES.not_configured);
}

const supabaseBackend = {
  isPreview: false,

  getContent: () => rpc("get_site_content"),
  listMembers: (params) => rpc("list_members", { p_search: params.search || "", p_limit: params.limit || 16, p_offset: params.offset || 0 }),
  getMember: (id) => rpc("get_member", { p_id: id }),
  listLetters: (params) =>
    rpc("list_letters", { p_search: params.search || "", p_limit: params.limit || 12, p_offset: params.offset || 0 }),
  getTree: () => rpc("get_tree"),

  login: (code) => rpc("login_with_code", { p_code: code }),
  getSession: (token) => rpc("get_session", { p_token: token }),
  logout: (token) => rpc("logout", { p_token: token }),
  getWorkspace: (token) => rpc("get_my_workspace", { p_token: token }),

  placeOrnament: (token, payload) =>
    rpc("place_ornament", {
      p_token: token,
      p_type: payload.type,
      p_color: payload.color,
      p_message: payload.message || ""
    }),
  updateOrnament: (token, payload) =>
    rpc("update_my_ornament", {
      p_token: token,
      p_type: payload.type,
      p_color: payload.color,
      p_message: payload.message || ""
    }),
  deleteMyOrnament: (token) => rpc("delete_my_ornament", { p_token: token }),
  saveMyLetter: (token, message) => rpc("save_my_letter", { p_token: token, p_message: message }),
  deleteMyLetter: (token) => rpc("delete_my_letter", { p_token: token }),

  async createUploadTicket(token) {
    return rpc("create_upload_ticket", { p_token: token });
  },

  async uploadImage(token, file, onProgress) {
    const prepared = await prepareImage(file);
    const ticket = await rpc("create_upload_ticket", { p_token: token });
    if (!ticket || !ticket.prefix) throw new ApiError("upload_failed", MESSAGES.upload_failed);
    const path = `${ticket.prefix}${Date.now()}-${randomId()}.${prepared.extension}`;
    const client = await getClient();
    if (typeof onProgress === "function") onProgress(35);
    const { error } = await client.storage.from(CONFIG.MEDIA_BUCKET).upload(path, prepared.blob, {
      contentType: prepared.type,
      cacheControl: "31536000",
      upsert: false
    });
    if (error) throw new ApiError("upload_failed", MESSAGES.upload_failed, error.message);
    if (typeof onProgress === "function") onProgress(85);
    const { data } = client.storage.from(CONFIG.MEDIA_BUCKET).getPublicUrl(path);
    if (!data || !data.publicUrl) throw new ApiError("upload_failed", MESSAGES.upload_failed);
    if (typeof onProgress === "function") onProgress(100);
    return data.publicUrl;
  },

  adminDashboard: (token) => rpc("admin_dashboard", { p_token: token }),
  adminListMembers: (token, params) =>
    rpc("admin_list_members", {
      p_token: token,
      p_search: params.search || "",
      p_limit: params.limit || 20,
      p_offset: params.offset || 0
    }),
  adminGetMember: (token, id) => rpc("admin_get_member", { p_token: token, p_id: id }),
  adminSaveMember: (token, id, payload) =>
    rpc("admin_save_member", { p_token: token, p_id: id || null, p_data: payload }),
  adminDeleteMember: (token, id) => rpc("admin_delete_member", { p_token: token, p_id: id }),
  adminGenerateCode: (token, memberId) => rpc("admin_generate_code", { p_token: token, p_member_id: memberId }),
  adminSetCodeActive: (token, memberId, active) =>
    rpc("admin_set_code_active", { p_token: token, p_member_id: memberId, p_active: active }),
  adminGenerateMissingCodes: (token) => rpc("admin_generate_missing_codes", { p_token: token }),
  adminListOrnaments: (token, params) =>
    rpc("admin_list_ornaments", {
      p_token: token,
      p_search: params.search || "",
      p_limit: params.limit || 24,
      p_offset: params.offset || 0
    }),
  adminDeleteOrnament: (token, id) => rpc("admin_delete_ornament", { p_token: token, p_id: id }),
  adminUpdateStar: (token, star) => rpc("admin_update_star", { p_token: token, p_data: star }),
  adminListLetters: (token, params) =>
    rpc("admin_list_letters", {
      p_token: token,
      p_search: params.search || "",
      p_status: params.status || "all",
      p_limit: params.limit || 20,
      p_offset: params.offset || 0
    }),
  adminSaveLetter: (token, payload) => rpc("admin_save_letter", { p_token: token, p_data: payload }),
  adminDeleteLetter: (token, id) => rpc("admin_delete_letter", { p_token: token, p_id: id }),
  adminPublishAllLetters: (token) => rpc("admin_publish_all_letters", { p_token: token }),
  adminSaveContent: (token, content) => rpc("admin_save_content", { p_token: token, p_data: content }),
  adminListAdmins: (token) => rpc("admin_list_admins", { p_token: token }),
  adminSetRole: (token, memberId, role) =>
    rpc("admin_set_role", { p_token: token, p_member_id: memberId, p_role: role }),
  adminImportMembers: (token, rows) => rpc("admin_import_members", { p_token: token, p_rows: rows })
};

function resolveBackend() {
  if (isPreviewMode()) return previewBackend;
  if (!isSupabaseConfigured()) return offlineBackend;
  return supabaseBackend;
}

export const dataMode = {
  get preview() {
    return isPreviewMode();
  },
  get connected() {
    return isSupabaseConfigured();
  }
};

/* Public API surface ------------------------------------------------- */

export const api = {
  async getContent() {
    try {
      const content = await resolveBackend().getContent();
      return normalizeContent(content);
    } catch (error) {
      if (error.code === "not_configured") return cloneDefaults();
      throw friendlyError(error);
    }
  },

  listMembers(params) {
    return resolveBackend().listMembers(params);
  },

  getMember(id) {
    return resolveBackend().getMember(id);
  },

  listLetters(params) {
    return resolveBackend().listLetters(params);
  },

  getTree() {
    return resolveBackend().getTree();
  },

  async login(code) {
    try {
      return await resolveBackend().login(code);
    } catch (error) {
      throw friendlyError(error);
    }
  },

  async getSession(token) {
    if (!token) return null;
    try {
      return await resolveBackend().getSession(token);
    } catch (error) {
      if (error.code === "session_expired") return null;
      throw friendlyError(error);
    }
  },

  logout(token) {
    return resolveBackend().logout(token);
  },

  getWorkspace(token) {
    return resolveBackend().getWorkspace(token);
  },

  placeOrnament(token, payload) {
    return resolveBackend().placeOrnament(token, payload);
  },

  updateOrnament(token, payload) {
    return resolveBackend().updateOrnament(token, payload);
  },

  deleteMyOrnament(token) {
    return resolveBackend().deleteMyOrnament(token);
  },

  saveMyLetter(token, message) {
    return resolveBackend().saveMyLetter(token, message);
  },

  deleteMyLetter(token) {
    return resolveBackend().deleteMyLetter(token);
  },

  createUploadTicket(token) {
    return resolveBackend().createUploadTicket(token);
  },

  uploadImage(token, file, onProgress) {
    return resolveBackend().uploadImage(token, file, onProgress);
  },

  adminDashboard(token) {
    return resolveBackend().adminDashboard(token);
  },

  adminListMembers(token, params) {
    return resolveBackend().adminListMembers(token, params);
  },

  adminGetMember(token, id) {
    return resolveBackend().adminGetMember(token, id);
  },

  adminSaveMember(token, id, payload) {
    return resolveBackend().adminSaveMember(token, id, payload);
  },

  adminDeleteMember(token, id) {
    return resolveBackend().adminDeleteMember(token, id);
  },

  adminGenerateCode(token, memberId) {
    return resolveBackend().adminGenerateCode(token, memberId);
  },

  adminSetCodeActive(token, memberId, active) {
    return resolveBackend().adminSetCodeActive(token, memberId, active);
  },

  adminGenerateMissingCodes(token) {
    return resolveBackend().adminGenerateMissingCodes(token);
  },

  adminListOrnaments(token, params) {
    return resolveBackend().adminListOrnaments(token, params);
  },

  adminDeleteOrnament(token, id) {
    return resolveBackend().adminDeleteOrnament(token, id);
  },

  adminUpdateStar(token, star) {
    return resolveBackend().adminUpdateStar(token, star);
  },

  adminListLetters(token, params) {
    return resolveBackend().adminListLetters(token, params);
  },

  adminSaveLetter(token, payload) {
    return resolveBackend().adminSaveLetter(token, payload);
  },

  adminDeleteLetter(token, id) {
    return resolveBackend().adminDeleteLetter(token, id);
  },

  adminPublishAllLetters(token) {
    return resolveBackend().adminPublishAllLetters(token);
  },

  adminSaveContent(token, content) {
    return resolveBackend().adminSaveContent(token, content);
  },

  adminListAdmins(token) {
    return resolveBackend().adminListAdmins(token);
  },

  adminSetRole(token, memberId, role) {
    return resolveBackend().adminSetRole(token, memberId, role);
  },

  adminImportMembers(token, rows) {
    return resolveBackend().adminImportMembers(token, rows);
  }
};
