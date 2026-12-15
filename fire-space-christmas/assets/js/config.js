/**
 * FIRE SPACE — RECUERDOS DE NAVIDAD
 * ------------------------------------------------------------------
 * Configuración pública del frontend estático.
 *
 * Pega aquí ÚNICAMENTE la clave pública "anon" de Supabase.
 * Nunca pegues la clave service_role en este archivo ni en ninguna
 * parte del frontend. La clave service_role pertenece al servidor /
 * SQL Editor.
 *
 * Los pasos de configuración están en README.md.
 */
export const CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  /** Bucket público de almacenamiento creado por supabase/01_schema.sql */
  MEDIA_BUCKET: "fire-space-media",

  /** Clave de la credencial de sesión (el código de acceso nunca se guarda). */
  SESSION_KEY: "fire-space-christmas-session",

  /** Pon true para explorar el diseño con contenido de ejemplo local y temporal. */
  PREVIEW: false,

  /** Tamaños de página de la galería y las cartas */
  MEMBERS_PAGE_SIZE: 16,
  LETTERS_PAGE_SIZE: 12,
  ADMIN_PAGE_SIZE: 20,

  /** Cada cuánto comprueba el árbol compartido si hay adornos nuevos (ms). */
  TREE_REFRESH_MS: 25000
};

export const PREVIEW_PARAM = "preview";

export function isSupabaseConfigured() {
  return Boolean(
    CONFIG.SUPABASE_URL &&
      CONFIG.SUPABASE_ANON_KEY &&
      !CONFIG.SUPABASE_URL.includes("YOUR-PROJECT") &&
      !CONFIG.SUPABASE_ANON_KEY.includes("YOUR-")
  );
}

export function isPreviewMode() {
  if (CONFIG.PREVIEW) return true;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(PREVIEW_PARAM) === "1" || params.get(PREVIEW_PARAM) === "true";
  } catch (error) {
    return false;
  }
}
