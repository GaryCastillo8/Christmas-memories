/**
 * Textos editables del sitio. Estos valores son los que se usan cuando
 * Supabase todavía no tiene contenido guardado. Todo se puede cambiar
 * desde el panel de administración una vez conectada la base de datos.
 */
export const DEFAULT_CONTENT = {
  hero: {
    eyebrow: "Una Navidad de Fire Space",
    title: "FIRE SPACE",
    script: "Recuerdos de Navidad",
    subtitle: "Un equipo, infinitos recuerdos, una Navidad para recordar.",
    message:
      "Entre las llamadas hasta tarde, las pequeñas victorias y todos los momentos intermedios, nos convertimos en familia. Este es nuestro pequeño rincón para recordarlo juntos.",
    admin_label: "Una nota del equipo",
    admin_words:
      "Para cada integrante de Fire Space: gracias por estar, por crear y por hacer que este equipo se sienta como en casa. Que esta Navidad te traiga descanso, calidez y mil recuerdos nuevos.",
    admin_signature: "Con cariño, Fire Space",
    cta_label: "Entrar a Recuerdos de Navidad",
    secondary_label: "Visitar el árbol",
    image_url: "assets/img/hero-default.svg",
    image_alt: "Bodegón navideño editorial con pino, adornos rubí, luz de vela y regalos",
    floating_note: "hecho de pequeños momentos",
    polaroid_caption: "Diciembre, juntos.",
    event_label: "Navidad 2026"
  },
  sections: {
    members_eyebrow: "Las personas detrás de la magia",
    members_title: "Nuestros Integrantes",
    members_lede:
      "Cada rostro guarda una parte de la historia. Busca un nombre conocido, abre un recuerdo y recuerda todo lo que este equipo ha compartido.",
    members_empty:
      "La galería espera a su primer rostro. Los integrantes aparecerán aquí en cuanto se sumen al equipo.",
    tree_eyebrow: "El árbol colectivo",
    tree_title: "Árbol de Navidad",
    tree_lede:
      "Cada adorno lo coloca un integrante de Fire Space. Juntos convierten un árbol vacío en nuestra historia.",
    tree_empty:
      "El árbol está vestido de luces y espera su primer recuerdo. Sé quien dé el primer paso.",
    letters_eyebrow: "Palabras que guardamos",
    letters_title: "Cartas Especiales",
    letters_lede:
      "Una pequeña colección de notas escritas por quienes hicieron que este año importara. Abre un sobre y quédate un rato.",
    letters_empty:
      "Las primeras cartas se están escribiendo. Vuelve pronto para leer lo que el equipo guardó para ti.",
    closing_eyebrow: "Hasta el próximo capítulo"
  },
  notice: {
    enabled: true,
    title: "Bienvenidos a Recuerdos de Navidad",
    body:
      "El árbol está abierto, las cartas esperan y cada recuerdo tiene su lugar. Ponte cómodo.",
    label: "Una pequeña nota de Fire Space"
  },
  star: {
    title: "La primera luz",
    message:
      "Antes del primer adorno, existía una estrella. La colocó con cariño el corazón detrás de Fire Space: una pequeña luz para todo lo que construimos juntos."
  },
  closing: {
    title: "Feliz Navidad, Fire Space",
    script: "Cada recuerdo se convirtió en parte de nuestra historia.",
    message:
      "Gracias por hacer que este año fuera inolvidable. Por las risas, la paciencia, las noches largas y las mil cosas pequeñas que nos hicieron ser quienes somos.",
    note: "Por los momentos que vivimos y por todos los que aún nos esperan.",
    signature: "Con amor, siempre — Fire Space",
    canva_url: "",
    canva_label: "Abrir nuestra presentación navideña",
    canva_soon: "Nuestra presentación navideña se está envolviendo. Vuelve pronto."
  }
};

export function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_CONTENT));
}

/** Fusión profunda sencilla que conserva claves desconocidas de la base. */
export function mergeContent(base, incoming) {
  if (!incoming || typeof incoming !== "object") return base;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  Object.keys(incoming).forEach((key) => {
    const value = incoming[key];
    if (value === null || value === undefined) return;
    if (
      typeof value === "object" &&
      !Array.isArray(value) &&
      base &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      out[key] = mergeContent(base[key], value);
    } else {
      out[key] = value;
    }
  });
  return out;
}

export function normalizeContent(content) {
  return mergeContent(cloneDefaults(), content || {});
}
