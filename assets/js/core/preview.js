/* Local, in-memory preview data.
   This exists only for design review (?preview=1). It is never used when
   Supabase is configured and it does not pretend to be persisted data. */

import { normalizeContent } from "./content.js";
import { placementForIndex, TREE_CAPACITY } from "./tree-art.js";
import { ORNAMENT_COLOR_IDS, ORNAMENT_TYPE_IDS } from "./ornaments.js";

const FIRST_NAMES = [
  "Aurora", "Camila", "Sofía", "Valentina", "Isabella", "Martina", "Luciana", "Julieta",
  "Emilia", "Renata", "Clara", "Bianca", "Noelia", "Alba", "Vera", "Luna", "Maya", "Elena",
  "Inés", "Paula", "Daniela", "Mariana", "Antonia", "Josefina", "Catalina", "Regina",
  "Victoria", "Adriana", "Natalia", "Carolina", "Alexa", "Zoe", "Aitana", "Miranda",
  "Selena", "Iris", "Eva", "Chloé", "Amy", "Riley", "Mateo", "Lucas", "Benjamín", "Diego",
  "Adrián", "Tomás", "Alejandro", "Samuel", "Nicolás", "Gabriel", "Rafael", "Iván", "Leo",
  "Noah", "Dylan", "Kai", "Ezra", "Luca", "Julián", "Marcos"
];
const LAST_NAMES = [
  "Vega", "Ríos", "Solano", "Navarro", "Serrano", "Cruz", "Mendoza", "Reyes", "Castro",
  "Ortega", "Silva", "Marín", "Romano", "Alba", "Prats", "Luna", "Sáez", "Verde", "Vidal",
  "Campos", "Paredes", "Nieto", "Aguilar", "Cordero", "Salas", "Bravo", "Medina", "Ponce",
  "Valle", "Cortés"
];
const MOMENTS = [
  "La noche de la primera nieve",
  "Nuestro primer gran lanzamiento",
  "La lluvia de ideas de las 2 a. m.",
  "El día en que todo el equipo apareció",
  "La broma interna que nunca terminó",
  "Nuestra primera foto de equipo",
  "La pequeña celebración que nadie planeó",
  "La noche que reímos hasta el amanecer",
  "La victoria silenciosa que lo significó todo",
  "El día que construimos algo de la nada",
  "La playlist que se volvió nuestra banda sonora",
  "La última llamada antes de las vacaciones"
];
const DESCRIPTIONS = [
  "De esas personas que hacen cada llamada un poco más ligera.",
  "Siempre con una idea nueva y una razón para reír.",
  "La voz tranquila en medio de un proyecto muy ruidoso.",
  "Convierte pequeños momentos en historias que todo el equipo recuerda.",
  "Trae los mejores snacks, la mejor energía y los peores chistes.",
  "Ayuda primero y nunca pide crédito.",
  "Hace que las fechas límite se sientan como un proyecto entre amigos.",
  "Una mano firme, una palabra cálida y una playlist excelente.",
  "El corazón de cada lugar donde está.",
  "Nuestro departamento no oficial de ánimo.",
  "Le encuentra el lado divertido a cada error, cada retraso y cada plan B.",
  "Hace que el equipo se sienta como en casa, mensaje a mensaje.",
  "La razón por la que algunas ideas imposibles terminaron sucediendo.",
  "Brillante en silencio y con un corazón enorme.",
  "Le pone un poco de magia al martes más común.",
  "La persona que todos quieren tener cerca."
];
const LETTERS = [
  "Este año tuvo muchas piezas en movimiento y fuiste una de las personas que hizo que todo fuera posible. Gracias por las risas, la paciencia y los pequeños momentos que convirtieron a un equipo en una familia. Ojalá esta Navidad te devuelva un poco del cariño que das a los demás.",
  "Hay personas que hacen que un proyecto se sienta como un lugar, y tú eres una de ellas. Gracias por estar, por cuidar los detalles y por ser exactamente tú en un año que nos pidió mucho a todos. Feliz Navidad; te mereces una muy bonita.",
  "Sigo pensando en todos esos días normales que, sin saber cómo, se volvieron mis recuerdos favoritos. Una llamada que se alargó, un chiste sin sentido, una pequeña victoria que celebramos como si fuera todo. Gracias por formar parte de cada uno de esos momentos.",
  "Tienes una forma de hacer que todos se sientan incluidos sin ni siquiera intentarlo. Es un don muy especial. Gracias por cada mensaje, cada saludo y cada vez que hiciste que el equipo se sintiera un poco más como en casa. Te deseo una Navidad tranquila y muy feliz.",
  "Si este año me enseñó algo, es que las mejores partes nunca estaban en el calendario. Eran los momentos intermedios con personas como tú. Gracias por hacer que esos momentos fueran especiales. Feliz Navidad y mil alegrías pequeñas para ti.",
  "Trajiste mucha luz a este equipo este año: a veces con fuerza, a veces en silencio, pero siempre justo cuando la necesitábamos. Ojalá las fiestas te traigan descanso, buena comida y personas que te quieran bien. Se te aprecia muchísimo.",
  "Por cada vez que te quedaste un poco más, explicaste con más calma o hiciste reír a alguien cuando el día pesaba: gracias. Fire Space es mejor porque estás en él. Que tengas una Navidad preciosa.",
  "Esta es una nota pequeña para un agradecimiento enorme. Hiciste que este año fuera más brillante de formas que quizá ni imaginas. Ojalá tu Navidad esté llena del mismo cariño que das a quienes te rodean.",
  "Los mejores recuerdos rara vez son los planeados. Son las risas hasta tarde, las pantallas compartidas, los mensajes de «espera, mira esto». Gracias por ser una de mis partes favoritas de este año. Feliz Navidad, con todo mi cariño.",
  "Eres una de las razones por las que este equipo se siente como algo más que un equipo. Gracias por tu paciencia, tu creatividad y tu amabilidad. Que tus fiestas sean tranquilas y tu año nuevo esté lleno de cosas buenas.",
  "Quería que supieras que tu presencia aquí importa. No solo el trabajo, sino la persona detrás de él. Gracias por ser parte de esta pequeña familia de Fire Space. Te deseo una Navidad que se sienta como un respiro profundo.",
  "Por los momentos que ya hemos guardado y por todos los que aún nos esperan. Gracias por hacer que este año fuera inolvidable. Feliz Navidad, con cariño, de parte de todos nosotros."
];
const ORNAMENT_MESSAGES = [
  "Por las noches largas, las bromas internas y la forma en que siempre volvimos a encontrarnos.",
  "Una pequeña luz por cada vez que este equipo hizo posible lo imposible.",
  "Por las llamadas que se volvieron recuerdos y los silencios que se sintieron como hogar.",
  "Cuelgo este adorno por el año en que crecimos más de lo que esperábamos.",
  "Para quienes siguieron apareciendo, incluso en los días más tranquilos.",
  "Un pequeño deseo por un año lleno de mañanas suaves y alegrías más brillantes.",
  "Para los compañeros que se volvieron amigos en el camino.",
  "Porque lo mejor de Fire Space nunca fue el trabajo: fuimos nosotros.",
  "Un pequeño recuerdo de un año que merecía ser recordado.",
  "Por las risas que nos acompañaron en las semanas más ajetreadas.",
  "Deseándole a todos una Navidad tan cálida como este equipo.",
  "Por el primer saludo, la última llamada y todo lo que pasó en medio."
];

function makeId(index) {
  return `preview-${String(index + 1).padStart(3, "0")}`;
}

function buildData() {
  const members = [];
  const usedNames = new Set();

  members.push({
    id: "preview-owner",
    full_name: "Creadora Fire Space",
    username: "creadora",
    photo_url: "",
    moment: "El día en que nació este pequeño espacio",
    description: "El coraz?n detr?s de Fire Space y quien guarda la primera estrella.",
    active: true,
    created_at: "2026-01-04T10:00:00.000Z",
    sort_order: 0
  });

  for (let i = 0; i < 131; i += 1) {
    let name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 7 + Math.floor(i / 8)) % LAST_NAMES.length]}`;
    if (usedNames.has(name)) name = `${name} ${String.fromCharCode(65 + (i % 26))}.`;
    usedNames.add(name);
    members.push({
      id: makeId(i),
      full_name: name,
      username: name.split(" ")[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") + (i + 1),
      photo_url: "",
      moment: MOMENTS[i % MOMENTS.length],
      description: DESCRIPTIONS[(i * 5) % DESCRIPTIONS.length],
      active: i % 31 !== 0,
      created_at: new Date(Date.UTC(2026, 0, 5 + (i % 300))).toISOString(),
      sort_order: i + 1
    });
  }

  const codes = new Map();
  codes.set("preview-owner", {
    active: true,
    hint: "FIRE-•••••-2026",
    last_used_at: "2026-12-11T20:30:00.000Z"
  });
  members.forEach((member, index) => {
    if (member.id === "preview-owner") return;
    if (index % 9 === 0) {
      codes.set(member.id, { active: true, hint: "FIRE-•••••-" + String(1000 + index).slice(-4), last_used_at: null });
    } else if (index % 13 === 0) {
      codes.set(member.id, { active: false, hint: "FIRE-•••••-" + String(2000 + index).slice(-4), last_used_at: null });
    }
  });

  const adminRoles = new Map([
    ["preview-owner", "owner"],
    ["preview-003", "admin"]
  ]);

  const letters = [];
  members.forEach((member, index) => {
    if (member.id === "preview-owner") return;
    if (index < 26) {
      letters.push({
        id: `letter-${index}`,
        member_id: member.id,
        message: LETTERS[index % LETTERS.length],
        published: index < 19,
        created_at: new Date(Date.UTC(2026, 11, 1 + (index % 10))).toISOString(),
        updated_at: new Date(Date.UTC(2026, 11, 1 + (index % 10))).toISOString()
      });
    }
  });

  const ornaments = [];
  let ornamentIndex = 0;
  members.forEach((member, index) => {
    if (member.id === "preview-owner") return;
    if (ornamentIndex >= 72) return;
    if (index % 2 === 0 && index < 150) {
      const placement = placementForIndex(ornamentIndex, member.id);
      ornaments.push({
        id: `ornament-${ornamentIndex}`,
        member_id: member.id,
        ornament_type: ORNAMENT_TYPE_IDS[ornamentIndex % ORNAMENT_TYPE_IDS.length],
        color: ORNAMENT_COLOR_IDS[(ornamentIndex * 3) % ORNAMENT_COLOR_IDS.length],
        message: ORNAMENT_MESSAGES[ornamentIndex % ORNAMENT_MESSAGES.length],
        x: placement.x,
        y: placement.y,
        rotation: placement.rotation,
        scale: placement.scale,
        created_at: new Date(Date.UTC(2026, 11, 3 + (ornamentIndex % 8))).toISOString()
      });
      ornamentIndex += 1;
    }
  });

  return {
    members,
    codes,
    adminRoles,
    letters,
    ornaments,
    content: normalizeContent({}),
    sessions: new Map(),
    ticketCounter: 0
  };
}

const data = buildData();

function findMember(id) {
  return data.members.find((member) => member.id === id);
}

function publicMember(member) {
  if (!member) return null;
  return {
    id: member.id,
    full_name: member.full_name,
    username: member.username,
    photo_url: member.photo_url,
    moment: member.moment,
    description: member.description,
    active: member.active,
    created_at: member.created_at,
    sort_order: member.sort_order
  };
}

function memberSummary(member) {
  const ornament = data.ornaments.find((item) => item.member_id === member.id);
  const letter = data.letters.find((item) => item.member_id === member.id);
  return {
    ...publicMember(member),
    on_tree: Boolean(ornament),
    ornament_type: ornament ? ornament.ornament_type : null,
    has_letter: Boolean(letter && letter.published),
    letter_pending: Boolean(letter && !letter.published),
    admin_role: data.adminRoles.get(member.id) || null
  };
}

function adminMemberRow(member) {
  const code = data.codes.get(member.id) || null;
  const ornament = data.ornaments.find((item) => item.member_id === member.id);
  const letter = data.letters.find((item) => item.member_id === member.id);
  return {
    ...publicMember(member),
    on_tree: Boolean(ornament),
    ornament_type: ornament ? ornament.ornament_type : null,
    has_letter: Boolean(letter),
    letter_published: Boolean(letter && letter.published),
    admin_role: data.adminRoles.get(member.id) || null,
    has_code: Boolean(code),
    code_active: Boolean(code && code.active),
    code_hint: code ? code.hint : "",
    code_last_used_at: code ? code.last_used_at : null
  };
}

function requireSession(token) {
  const session = data.sessions.get(token);
  if (!session) {
    const error = new Error("La sesión ha caducado");
    error.code = "session_expired";
    throw error;
  }
  return session;
}

function requireAdmin(token, ownerOnly = false) {
  const session = requireSession(token);
  const role = data.adminRoles.get(session.member_id);
  if (!role || (ownerOnly && role !== "owner")) {
    const error = new Error("No permitido");
    error.code = "forbidden";
    throw error;
  }
  return { session, role };
}

function normalizeCode(code) {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function makePreviewCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let value = "";
  for (let i = 0; i < 10; i += 1) value += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `FIRE-${value.slice(0, 5)}-${value.slice(5)}`;
}

function letterWithMember(letter) {
  const member = findMember(letter.member_id);
  return {
    ...letter,
    member_name: member ? member.full_name : "A Fire Space member",
    member_username: member ? member.username : "",
    member_photo: member ? member.photo_url : ""
  };
}

function ornamentWithMember(ornament) {
  const member = findMember(ornament.member_id);
  return {
    ...ornament,
    member_name: member ? member.full_name : "Fire Space",
    member_username: member ? member.username : "",
    member_photo: member ? member.photo_url : ""
  };
}

function dashboard() {
  const activeMembers = data.members.filter((member) => member.active).length;
  const activeCodes = Array.from(data.codes.values()).filter((code) => code.active).length;
  const published = data.letters.filter((letter) => letter.published).length;
  return {
    total_members: data.members.length,
    active_members: activeMembers,
    active_codes: activeCodes,
    profiles: data.members.filter((member) => member.photo_url).length,
    ornaments: data.ornaments.length,
    participants: new Set(data.ornaments.map((item) => item.member_id)).size,
    letters_total: data.letters.length,
    letters_published: published,
    letters_pending: data.letters.length - published,
    tree_capacity: TREE_CAPACITY,
    recent_ornaments: data.ornaments
      .slice(-5)
      .reverse()
      .map(ornamentWithMember),
    recent_letters: data.letters
      .slice(-5)
      .reverse()
      .map(letterWithMember)
  };
}

export const previewBackend = {
  isPreview: true,

  async getContent() {
    return data.content;
  },

  async listMembers({ search = "", limit = 16, offset = 0 } = {}) {
    const term = String(search || "").trim().toLowerCase();
    const filtered = data.members
      .filter((member) => member.active)
      .filter((member) => {
        if (!term) return true;
        return [member.full_name, member.username, member.moment]
          .join(" ")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes(term.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    return {
      items: filtered.slice(offset, offset + limit).map(memberSummary),
      total: filtered.length
    };
  },

  async getMember(id) {
    const member = findMember(id);
    if (!member || !member.active) return null;
    const letter = data.letters.find((item) => item.member_id === id && item.published);
    return { ...memberSummary(member), letter_id: letter ? letter.id : null };
  },

  async listLetters({ search = "", limit = 12, offset = 0 } = {}) {
    const term = String(search || "").trim().toLowerCase();
    let list = data.letters.filter((letter) => letter.published && findMember(letter.member_id));
    if (term) {
      list = list.filter((letter) => {
        const member = findMember(letter.member_id);
        return `${member.full_name} ${member.username} ${letter.message}`.toLowerCase().includes(term);
      });
    }
    list.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    return {
      items: list.slice(offset, offset + limit).map(letterWithMember),
      total: list.length
    };
  },

  async getTree() {
    return {
      ornaments: data.ornaments.map(ornamentWithMember),
      count: data.ornaments.length,
      capacity: TREE_CAPACITY,
      star: data.content.star
    };
  },

  async login(code) {
    const normalized = normalizeCode(code);
    if (normalized === "FIREDEMO2026") {
      const token = `preview-token-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      data.sessions.set(token, { member_id: "preview-owner" });
      return {
        token,
        member: publicMember(findMember("preview-owner")),
        admin_role: "owner"
      };
    }
    const error = new Error("No se encontró ese código de acceso.");
    error.code = "invalid_code";
    throw error;
  },

  async getSession(token) {
    let session = data.sessions.get(token);
    if (!session && String(token || "").startsWith("preview-token")) {
      session = { member_id: "preview-owner" };
      data.sessions.set(token, session);
    }
    if (!session) return null;
    const member = findMember(session.member_id);
    if (!member || !member.active) return null;
    return {
      member: publicMember(member),
      admin_role: data.adminRoles.get(member.id) || null
    };
  },

  async logout(token) {
    data.sessions.delete(token);
    return true;
  },

  async getWorkspace(token) {
    const session = requireSession(token);
    const member = findMember(session.member_id);
    const ornament = data.ornaments.find((item) => item.member_id === session.member_id) || null;
    const letter = data.letters.find((item) => item.member_id === session.member_id) || null;
    return {
      member: publicMember(member),
      admin_role: data.adminRoles.get(member.id) || null,
      ornament: ornament ? ornamentWithMember(ornament) : null,
      letter: letter ? letterWithMember(letter) : null
    };
  },

  async placeOrnament(token, payload) {
    const session = requireSession(token);
    if (data.ornaments.some((item) => item.member_id === session.member_id)) {
      const error = new Error("Ya colocaste un adorno.");
      error.code = "already_participating";
      throw error;
    }
    if (data.ornaments.length >= TREE_CAPACITY) {
      const error = new Error("El árbol está lleno.");
      error.code = "tree_full";
      throw error;
    }
    const member = findMember(session.member_id);
    const placement = placementForIndex(data.ornaments.length, member.id);
    const ornament = {
      id: `ornament-${Date.now()}`,
      member_id: member.id,
      ornament_type: ORNAMENT_TYPE_IDS.includes(payload.type) ? payload.type : "bauble",
      color: ORNAMENT_COLOR_IDS.includes(payload.color) ? payload.color : "ruby",
      message: String(payload.message || "").slice(0, 280),
      x: placement.x,
      y: placement.y,
      rotation: placement.rotation,
      scale: placement.scale,
      created_at: new Date().toISOString()
    };
    data.ornaments.push(ornament);
    return ornamentWithMember(ornament);
  },

  async updateOrnament(token, payload) {
    const session = requireSession(token);
    const ornament = data.ornaments.find((item) => item.member_id === session.member_id);
    if (!ornament) {
      const error = new Error("Todavía no has colocado un adorno.");
      error.code = "not_found";
      throw error;
    }
    ornament.ornament_type = ORNAMENT_TYPE_IDS.includes(payload.type) ? payload.type : ornament.ornament_type;
    ornament.color = ORNAMENT_COLOR_IDS.includes(payload.color) ? payload.color : ornament.color;
    ornament.message = String(payload.message || "").slice(0, 280);
    ornament.updated_at = new Date().toISOString();
    return ornamentWithMember(ornament);
  },

  async deleteMyOrnament(token) {
    const session = requireSession(token);
    const index = data.ornaments.findIndex((item) => item.member_id === session.member_id);
    if (index > -1) data.ornaments.splice(index, 1);
    return true;
  },

  async saveMyLetter(token, message) {
    const session = requireSession(token);
    const text = String(message || "").trim();
    if (text.length < 20) {
      const error = new Error("Tu carta es demasiado corta.");
      error.code = "letter_too_short";
      throw error;
    }
    let letter = data.letters.find((item) => item.member_id === session.member_id);
    if (!letter) {
      letter = {
        id: `letter-${Date.now()}`,
        member_id: session.member_id,
        message: text.slice(0, 2000),
        published: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      data.letters.push(letter);
    } else {
      letter.message = text.slice(0, 2000);
      letter.updated_at = new Date().toISOString();
    }
    return letterWithMember(letter);
  },

  async deleteMyLetter(token) {
    const session = requireSession(token);
    const index = data.letters.findIndex((item) => item.member_id === session.member_id);
    if (index > -1) data.letters.splice(index, 1);
    return true;
  },

  async createUploadTicket(token) {
    requireAdmin(token);
    data.ticketCounter += 1;
    return { ticket: `preview-ticket-${data.ticketCounter}`, prefix: `members/preview-ticket-${data.ticketCounter}/` };
  },

  async uploadImage(token, file) {
    requireAdmin(token);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
      reader.readAsDataURL(file);
    });
  },

  async adminDashboard(token) {
    requireAdmin(token);
    return dashboard();
  },

  async adminListMembers(token, { search = "", limit = 20, offset = 0 } = {}) {
    requireAdmin(token);
    const term = String(search || "").trim().toLowerCase();
    const list = data.members
      .filter((member) => {
        if (!term) return true;
        return `${member.full_name} ${member.username}`.toLowerCase().includes(term);
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    return {
      items: list.slice(offset, offset + limit).map(adminMemberRow),
      total: list.length
    };
  },

  async adminGetMember(token, id) {
    requireAdmin(token);
    const member = findMember(id);
    if (!member) return null;
    return {
      ...adminMemberRow(member),
      letter: (() => {
        const letter = data.letters.find((item) => item.member_id === id);
        return letter ? letterWithMember(letter) : null;
      })(),
      ornament: (() => {
        const ornament = data.ornaments.find((item) => item.member_id === id);
        return ornament ? ornamentWithMember(ornament) : null;
      })()
    };
  },

  async adminSaveMember(token, id, payload) {
    requireAdmin(token);
    const clean = {
      full_name: String(payload.full_name || "").trim(),
      username: String(payload.username || "").trim().toLowerCase(),
      photo_url: String(payload.photo_url || ""),
      moment: String(payload.moment || "").trim(),
      description: String(payload.description || "").trim(),
      active: Boolean(payload.active)
    };
    if (!clean.full_name) {
      const error = new Error("El nombre es obligatorio.");
      error.code = "name_required";
      throw error;
    }
    if (id) {
      const member = findMember(id);
      if (!member) throw new Error("No se encontró el integrante");
      Object.assign(member, clean);
      return publicMember(member);
    }
    const member = {
      id: `preview-${Date.now()}`,
      ...clean,
      created_at: new Date().toISOString(),
      sort_order: data.members.length
    };
    data.members.push(member);
    return publicMember(member);
  },

  async adminDeleteMember(token, id) {
    requireAdmin(token);
    const index = data.members.findIndex((member) => member.id === id);
    if (index === -1) return true;
    data.members.splice(index, 1);
    data.codes.delete(id);
    data.adminRoles.delete(id);
    data.letters = data.letters.filter((letter) => letter.member_id !== id);
    data.ornaments = data.ornaments.filter((ornament) => ornament.member_id !== id);
    return true;
  },

  async adminGenerateCode(token, memberId) {
    requireAdmin(token);
    const code = makePreviewCode();
    data.codes.set(memberId, { active: true, hint: `FIRE-•••••-${code.slice(-4)}`, last_used_at: null });
    return { code, member_id: memberId };
  },

  async adminSetCodeActive(token, memberId, active) {
    requireAdmin(token);
    const code = data.codes.get(memberId);
    if (code) code.active = Boolean(active);
    return true;
  },

  async adminGenerateMissingCodes(token) {
    requireAdmin(token);
    const results = [];
    data.members.forEach((member) => {
      const code = data.codes.get(member.id);
      if (!code || !code.active) {
        const generated = makePreviewCode();
        data.codes.set(member.id, {
          active: true,
          hint: `FIRE-•••••-${generated.slice(-4)}`,
          last_used_at: null
        });
        results.push({ member_id: member.id, name: member.full_name, username: member.username, code: generated });
      }
    });
    return { codes: results };
  },

  async adminListOrnaments(token, { search = "", limit = 24, offset = 0 } = {}) {
    requireAdmin(token);
    const term = String(search || "").trim().toLowerCase();
    let list = data.ornaments.map(ornamentWithMember);
    if (term) {
      list = list.filter((item) =>
        `${item.member_name} ${item.message} ${item.ornament_type}`.toLowerCase().includes(term)
      );
    }
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { items: list.slice(offset, offset + limit), total: list.length };
  },

  async adminDeleteOrnament(token, id) {
    requireAdmin(token);
    data.ornaments = data.ornaments.filter((ornament) => ornament.id !== id);
    return true;
  },

  async adminUpdateStar(token, star) {
    requireAdmin(token, true);
    data.content.star = {
      title: String(star.title || "").slice(0, 120),
      message: String(star.message || "").slice(0, 800)
    };
    return data.content.star;
  },

  async adminListLetters(token, { search = "", status = "all", limit = 20, offset = 0 } = {}) {
    requireAdmin(token);
    const term = String(search || "").trim().toLowerCase();
    let list = data.letters.map(letterWithMember);
    if (term) {
      list = list.filter((item) =>
        `${item.member_name} ${item.member_username} ${item.message}`.toLowerCase().includes(term)
      );
    }
    if (status === "published") list = list.filter((item) => item.published);
    if (status === "pending") list = list.filter((item) => !item.published);
    list.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    return { items: list.slice(offset, offset + limit), total: list.length };
  },

  async adminSaveLetter(token, payload) {
    requireAdmin(token);
    let letter = payload.id ? data.letters.find((item) => item.id === payload.id) : null;
    if (!letter && payload.member_id) {
      letter = data.letters.find((item) => item.member_id === payload.member_id);
    }
    if (!letter) {
      letter = {
        id: `letter-${Date.now()}`,
        member_id: payload.member_id,
        message: String(payload.message || "").slice(0, 2000),
        published: Boolean(payload.published),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      data.letters.push(letter);
    } else {
      letter.member_id = payload.member_id || letter.member_id;
      letter.message = String(payload.message || "").slice(0, 2000);
      letter.published = Boolean(payload.published);
      letter.updated_at = new Date().toISOString();
    }
    return letterWithMember(letter);
  },

  async adminDeleteLetter(token, id) {
    requireAdmin(token);
    data.letters = data.letters.filter((letter) => letter.id !== id);
    return true;
  },

  async adminPublishAllLetters(token) {
    requireAdmin(token);
    let count = 0;
    data.letters.forEach((letter) => {
      if (!letter.published) {
        letter.published = true;
        letter.updated_at = new Date().toISOString();
        count += 1;
      }
    });
    return { published: count };
  },

  async adminSaveContent(token, content) {
    requireAdmin(token);
    if (content.star) {
      const role = data.adminRoles.get(requireSession(token).member_id);
      if (role !== "owner") {
        const error = new Error("Solo la propietaria puede editar la estrella.");
        error.code = "owner_only";
        throw error;
      }
    }
    data.content = normalizeContent(content);
    return data.content;
  },

  async adminListAdmins(token) {
    requireAdmin(token);
    return data.members
      .filter((member) => data.adminRoles.has(member.id))
      .map((member) => ({
        member_id: member.id,
        full_name: member.full_name,
        username: member.username,
        photo_url: member.photo_url,
        role: data.adminRoles.get(member.id)
      }));
  },

  async adminSetRole(token, memberId, role) {
    requireAdmin(token, true);
    if (role === "none") data.adminRoles.delete(memberId);
    else if (role === "owner" || role === "admin") data.adminRoles.set(memberId, role);
    return true;
  },

  async adminImportMembers(token, rows) {
    requireAdmin(token);
    const results = [];
    const list = Array.isArray(rows) ? rows : [];
    list.forEach((row, index) => {
      try {
        const member = {
          id: `preview-import-${Date.now()}-${index}`,
          full_name: String(row.full_name || "").trim(),
          username: String(row.username || "").trim().toLowerCase(),
          photo_url: String(row.photo_url || ""),
          moment: String(row.moment || "").trim(),
          description: String(row.description || "").trim(),
          active: row.active !== false,
          created_at: new Date().toISOString(),
          sort_order: data.members.length
        };
        if (!member.full_name) throw new Error("Falta el nombre");
        if (member.username && data.members.some((item) => item.username === member.username)) {
          throw new Error("El nombre de usuario ya existe");
        }
        data.members.push(member);
        let code = null;
        if (row.generate_code !== false) {
          code = makePreviewCode();
          data.codes.set(member.id, { active: true, hint: `FIRE-•••••-${code.slice(-4)}`, last_used_at: null });
        }
        results.push({
          ok: true,
          row: index + 1,
          member_id: member.id,
          name: member.full_name,
          username: member.username,
          code
        });
      } catch (error) {
        results.push({ ok: false, row: index + 1, error: error.message });
      }
    });
    return { results };
  }
};
