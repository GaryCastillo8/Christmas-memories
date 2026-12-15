/* FIRE SPACE — CHRISTMAS MEMORIES
   Public experience controller. */

import { CONFIG, isPreviewMode } from "../config.js";
import { api } from "../core/api.js";
import { auth } from "../core/auth.js";
import { DEFAULT_CONTENT, normalizeContent } from "../core/content.js";
import { ORNAMENT_COLORS, ORNAMENT_TYPES, ornamentMarkup, ornamentSvg, ornamentLabel } from "../core/ornaments.js";
import { TREE_CAPACITY, treeSvgMarkup, placementForIndex } from "../core/tree-art.js";
import {
  $,
  $$,
  escapeHtml,
  escapeAttr,
  avatarMarkup,
  icon,
  openModal,
  toast,
  confirmDialog,
  debounce,
  firstName,
  formatDate,
  timeAgo,
  scrollToSection,
  initReveals,
  setBusy,
  prefersReducedMotion
} from "../core/ui.js";

const PREVIEW = isPreviewMode();

const state = {
  content: normalizeContent({}),
  members: {
    items: [],
    total: 0,
    offset: 0,
    search: "",
    loading: false,
    request: 0,
    error: false
  },
  letters: {
    items: [],
    total: 0,
    offset: 0,
    loading: false,
    request: 0,
    error: false
  },
  tree: {
    ornaments: [],
    count: 0,
    capacity: TREE_CAPACITY,
    star: null,
    loaded: false,
    loading: false,
    centered: false
  },
  workspace: null,
  zoom: 1,
  panelOpen: null
};

let treePollTimer = null;
let treeVisible = false;
let lastFocusedCard = null;

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}

async function init() {
  applyContent(state.content);
  const treeArt = document.getElementById("treeArt");
  if (treeArt) treeArt.innerHTML = treeSvgMarkup();
  renderTreeLegend();
  renderHeroOrnament();
  bindStaticEvents();
  initReveals();
  initTreePolling();
  if (PREVIEW) renderPreviewBanner();
  const footerYear = document.getElementById("footerYear");
  if (footerYear) footerYear.textContent = String(new Date().getFullYear());

  await loadContent();
  await auth.restore();
  refreshAuthUI();
  renderTreeSidebar();
  renderLettersCta();

  await Promise.allSettled([loadMembers(true), loadLetters(true), loadTree(), loadWorkspace()]);
  renderTreeSidebar();
  renderLettersCta();

  auth.onChange(async () => {
    refreshAuthUI();
    await loadWorkspace();
    renderTreeSidebar();
    renderLettersCta();
    if (state.tree.loaded) await loadTree({ silent: true });
  });

  if (window.location.hash) {
    const id = window.location.hash.replace("#", "");
    window.setTimeout(() => scrollToSection(id), 300);
  }
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

async function loadContent() {
  try {
    const content = await api.getContent();
    state.content = normalizeContent(content);
  } catch (error) {
    console.warn("No se pudo cargar el contenido; se usan los textos por defecto.", error);
    state.content = normalizeContent({});
  }
  applyContent(state.content);
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value === null || value === undefined ? "" : String(value);
}

function setHtml(id, value) {
  const node = document.getElementById(id);
  if (node) node.innerHTML = value || "";
}

function accentTitle(title, count = 1) {
  const words = String(title || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "";
  const n = Math.min(count, words.length);
  const head = words.slice(0, words.length - n).map((word) => escapeHtml(word)).join(" ");
  const tail = words.slice(-n).map((word) => escapeHtml(word)).join(" ");
  return `${head ? head + " " : ""}<em>${tail}</em>`;
}

function safeCanvaUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch (error) {
    return "";
  }
  return "";
}

function applyContent(content) {
  const hero = content.hero || {};
  const sections = content.sections || {};
  const notice = content.notice || {};
  const star = content.star || {};
  const closing = content.closing || {};

  setText("heroEyebrow", hero.eyebrow);
  setText("heroTitle", hero.title);
  const scriptText = document.getElementById("heroScriptText");
  if (scriptText) scriptText.textContent = hero.script || "";
  setText("heroSubtitle", hero.subtitle);
  setText("heroMessage", hero.message);
  const ctaLabel = document.querySelector("#heroCta span");
  if (ctaLabel) ctaLabel.textContent = hero.cta_label || "Entrar a Recuerdos de Navidad";
  const secondary = document.getElementById("heroSecondary");
  if (secondary) {
    const label = hero.secondary_label || "Visitar el árbol";
    const svg = secondary.querySelector("svg");
    secondary.textContent = label + " ";
    if (svg) secondary.appendChild(svg);
  }

  const image = document.getElementById("heroImage");
  if (image) {
    const src = hero.image_url || "assets/img/hero-default.svg";
    image.src = src;
    image.alt = hero.image_alt || "Recuerdos de Navidad de Fire Space";
    image.onerror = () => {
      image.onerror = null;
      image.src = "assets/img/hero-default.svg";
    };
  }
  setText("heroFrameNote", hero.floating_note);
  setText("heroPolaroidCaption", hero.polaroid_caption);
  setText("heroEventChip", hero.event_label);

  const noteWrap = document.getElementById("adminNoteWrap");
  const noteWords = document.getElementById("adminNoteWords");
  if (noteWrap && noteWords) {
    const showNote = Boolean(hero.admin_words);
    noteWrap.hidden = !showNote;
    setText("adminNoteLabel", hero.admin_label || "Una nota del equipo");
    setText("adminNoteWords", hero.admin_words);
    setText("adminNoteSignature", hero.admin_signature || "");
    const sig = document.getElementById("adminNoteSignature");
    if (sig) sig.hidden = !hero.admin_signature;
  }

  setText("membersEyebrow", sections.members_eyebrow);
  if (sections.members_title) setHtml("membersTitle", accentTitle(sections.members_title, 1));
  setText("membersLede", sections.members_lede);
  setText("membersEmptyText", sections.members_empty);

  setText("treeEyebrow", sections.tree_eyebrow);
  if (sections.tree_title) setHtml("treeTitle", accentTitle(sections.tree_title, 1));
  setText("treeLede", sections.tree_lede);

  setText("lettersEyebrow", sections.letters_eyebrow);
  if (sections.letters_title) setHtml("lettersTitle", accentTitle(sections.letters_title, 1));
  setText("lettersLede", sections.letters_lede);
  setText("lettersEmptyText", sections.letters_empty);

  const noticeBtn = document.getElementById("noticeBtn");
  if (noticeBtn) {
    const enabled = Boolean(notice.enabled && (notice.title || notice.body));
    noticeBtn.hidden = !enabled;
    if (!enabled) {
      const pop = document.getElementById("noticePopover");
      if (pop) pop.hidden = true;
    }
  }
  setText("noticeLabel", notice.label || "Una pequeña nota");
  setText("noticeTitle", notice.title);
  setText("noticeBody", notice.body);
  const dot = document.getElementById("noticeDot");
  if (dot) dot.hidden = wasNoticeSeen();

  setText("starNoteLabel", star.title || "La primera luz");
  setText("starNoteText", star.message || "");
  const starBtn = document.getElementById("treeStarBtn");
  if (starBtn) starBtn.setAttribute("aria-label", `${star.title || "La primera luz"} — una nota de la propietaria`);

  setText("closingEyebrow", sections.closing_eyebrow);
  if (closing.title) setHtml("closingTitle", accentTitle(closing.title, 2));
  setText("closingScript", closing.script);
  setText("closingMessage", closing.message);
  setText("closingNote", closing.note);
  setText("closingSignature", closing.signature);

  const canvaBtn = document.getElementById("canvaBtn");
  const canvaSoon = document.getElementById("canvaSoon");
  const canvaUrl = safeCanvaUrl(closing.canva_url);
  if (canvaBtn && canvaSoon) {
    if (canvaUrl) {
      canvaBtn.href = canvaUrl;
      canvaBtn.hidden = false;
      canvaSoon.hidden = true;
      const label = canvaBtn.querySelector("span");
      if (label) label.textContent = closing.canva_label || "Abrir nuestra presentación navideña";
    } else {
      canvaBtn.hidden = true;
      canvaSoon.hidden = false;
      const text = closing.canva_soon || "Nuestra presentación navideña se está envolviendo. Vuelve pronto.";
      canvaSoon.innerHTML = `${icon("clock", 14)} ${escapeHtml(text)}`;
    }
  }

  document.title = `${hero.title || "FIRE SPACE"} — ${hero.script || "Recuerdos de Navidad"}`;
}

function wasNoticeSeen() {
  try {
    return window.sessionStorage.getItem("fs-notice-seen") === "1";
  } catch (error) {
    return false;
  }
}

function markNoticeSeen() {
  try {
    window.sessionStorage.setItem("fs-notice-seen", "1");
  } catch (error) {
    /* ignore */
  }
  const dot = document.getElementById("noticeDot");
  if (dot) dot.hidden = true;
}

/* ------------------------------------------------------------------ */
/* Hero decoration                                                     */
/* ------------------------------------------------------------------ */

function renderHeroOrnament() {
  const node = document.getElementById("heroOrnament");
  if (node) node.innerHTML = ornamentSvg("bauble", "ruby");
}

function renderHeroFaces() {
  const node = document.getElementById("heroFaces");
  if (!node) return;
  const faces = state.members.items.slice(0, 3);
  if (faces.length) {
    node.innerHTML = faces
      .map(
        (member) =>
          `<span class="hero-face">${avatarMarkup(member.full_name, member.photo_url)}</span>`
      )
      .join("");
    return;
  }
  const tones = [
    ["#740107", "#b44a3c", "#f3d9b4"],
    ["#1f3a2b", "#54745a", "#edc484"],
    ["#8a5a2b", "#c99a57", "#f8ebd8"]
  ];
  node.innerHTML = tones
    .map(
      ([a, b, c]) =>
        `<span class="hero-face"><span class="avatar-fallback" style="--av-a:${a};--av-b:${b};--av-c:${c}">${icon(
          "star",
          13
        )}</span></span>`
    )
    .join("");
}

function renderTreeLegend() {
  const node = document.getElementById("treeLegend");
  if (!node) return;
  node.innerHTML = ORNAMENT_TYPES.map((ornament) => ornamentMarkup(ornament.id, "gold")).join("");
}

/* ------------------------------------------------------------------ */
/* Auth UI                                                             */
/* ------------------------------------------------------------------ */

function refreshAuthUI() {
  const button = document.getElementById("profileBtn");
  const avatar = document.getElementById("profileAvatar");
  const name = document.getElementById("profileName");
  if (!button || !avatar || !name) return;
  if (auth.isLoggedIn && auth.member) {
    button.classList.add("is-logged-in");
    button.setAttribute("aria-label", "Abrir tu perfil navideño");
    avatar.innerHTML = avatarMarkup(auth.member.full_name, auth.member.photo_url);
    name.textContent = firstName(auth.member.full_name);
  } else {
    button.classList.remove("is-logged-in");
    button.setAttribute("aria-label", "Iniciar sesión de integrante");
    avatar.innerHTML = icon("user", 18);
    name.textContent = "";
  }
}

async function loadWorkspace(force = false) {
  if (!auth.isLoggedIn) {
    state.workspace = null;
    return null;
  }
  if (state.workspace && !force) return state.workspace;
  try {
    state.workspace = await api.getWorkspace(auth.token);
    return state.workspace;
  } catch (error) {
    if (error.code === "session_expired" || error.code === "forbidden") {
      await auth.logout({ silent: true });
      toast("Tu sesión ha terminado. Inicia sesión de nuevo.", { type: "info" });
    }
    state.workspace = null;
    return null;
  }
}

async function ensureWorkspace(force = false) {
  if (!auth.isLoggedIn) return null;
  if (!state.workspace || force) {
    return loadWorkspace(force);
  }
  return state.workspace;
}

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

async function loadMembers(reset = false) {
  const grid = document.getElementById("memberGrid");
  if (!grid) return;
  if (state.members.loading && !reset) return;
  const request = ++state.members.request;
  state.members.loading = true;
  state.members.error = false;
  const loadButton = document.getElementById("loadMoreMembers");

  if (reset) {
    state.members.offset = 0;
    state.members.items = [];
    state.members.total = 0;
    grid.innerHTML = skeletonCards(8);
    grid.hidden = false;
    const empty = document.getElementById("membersEmpty");
    if (empty) empty.hidden = true;
    const wrap = document.getElementById("membersLoadWrap");
    if (wrap) wrap.hidden = true;
    setText("galleryStatus", state.members.search ? "Buscando en la galería…" : "Reuniendo los recuerdos…");
  } else if (loadButton) {
    setBusy(loadButton, true, "Cargando…");
  }

  try {
    const result = await api.listMembers({
      search: state.members.search,
      limit: CONFIG.MEMBERS_PAGE_SIZE,
      offset: reset ? 0 : state.members.offset
    });
    if (request !== state.members.request) return;
    const items = result.items || [];
    state.members.total = Number(result.total) || 0;
    state.members.offset = (reset ? 0 : state.members.offset) + items.length;
    state.members.items = reset ? items : state.members.items.concat(items);

    if (reset) grid.innerHTML = items.map(renderMemberCard).join("");
    else grid.insertAdjacentHTML("beforeend", items.map(renderMemberCard).join(""));

    const empty = document.getElementById("membersEmpty");
    if (state.members.items.length === 0) {
      grid.innerHTML = "";
      if (empty) {
        empty.hidden = false;
        setEmptyState(
          empty,
          state.members.search ? "No se encontraron nombres" : "La galería está esperando",
          state.members.search
            ? `Nadie coincide con «${state.members.search}» todavía. Prueba con otro nombre o usuario.`
            : state.content.sections.members_empty,
          state.members.search ? "Limpiar búsqueda" : "",
          () => {
            const search = document.getElementById("memberSearch");
            if (search) search.value = "";
            state.members.search = "";
            const clear = document.getElementById("searchClear");
            if (clear) clear.hidden = true;
            loadMembers(true);
          }
        );
      }
    } else if (empty) {
      empty.hidden = true;
      setEmptyState(empty, "", "", "", null);
    }

    setText(
      "galleryStatus",
      state.members.total
        ? `Mostrando ${state.members.items.length} de ${state.members.total} ${
            state.members.total === 1 ? "recuerdo" : "recuerdos"
          }`
        : "La galería está esperando"
    );
    setText(
      "memberCount",
      state.members.total
        ? `${state.members.total} ${state.members.total === 1 ? "integrante" : "integrantes"}`
        : "Nuestro equipo"
    );
    const wrap = document.getElementById("membersLoadWrap");
    if (wrap) wrap.hidden = state.members.items.length >= state.members.total;
    renderHeroFaces();
  } catch (error) {
    if (request !== state.members.request) return;
    state.members.error = true;
    grid.innerHTML = "";
    const empty = document.getElementById("membersEmpty");
    if (empty) {
      empty.hidden = false;
      setEmptyState(
        empty,
        "La galería está descansando",
        error.message || "La galería no se pudo cargar ahora mismo. Inténtalo de nuevo.",
        "Intentar de nuevo",
        () => loadMembers(true)
      );
    }
    setText("galleryStatus", "No se pudo cargar la galería");
    const wrap = document.getElementById("membersLoadWrap");
    if (wrap) wrap.hidden = true;
  } finally {
    if (request === state.members.request) {
      state.members.loading = false;
      if (loadButton) setBusy(loadButton, false);
    }
  }
}

function skeletonCards(count) {
  return Array.from({ length: count })
    .map(
      () =>
        `<div class="member-skeleton" aria-hidden="true"><div class="member-skeleton__photo skeleton"></div><div class="member-skeleton__line skeleton"></div><div class="member-skeleton__line member-skeleton__line--short skeleton"></div></div>`
    )
    .join("");
}

function renderMemberCard(member) {
  const name = escapeHtml(member.full_name || "Integrante de Fire Space");
  const username = member.username ? `@${escapeHtml(member.username)}` : "";
  const moment = member.moment ? escapeHtml(member.moment) : "";
  const treeMark = member.on_tree
    ? ` ${icon("star", 11, "member-tree-mark")}`
    : "";
  return `<button class="member-card" type="button" data-member-id="${escapeAttr(
    member.id
  )}" aria-label="Abrir el recuerdo de ${name}">
    <span class="member-card__photo">
      ${avatarMarkup(member.full_name, member.photo_url)}
      <span class="member-card__pin" aria-hidden="true">${icon("star", 13)}</span>
      <span class="member-card__hover" aria-hidden="true"><span>Abrir recuerdo ${icon("arrowRight", 12)}</span></span>
    </span>
    <span class="member-card__body">
      <span class="member-card__name">${name}</span>
      ${username ? `<span class="member-card__username">${username}${treeMark}</span>` : ""}
      ${moment ? `<span class="member-card__moment">${moment}</span>` : ""}
    </span>
  </button>`;
}

async function openMemberProfile(id) {
  try {
    const member = await api.getMember(id);
    if (!member) {
      toast("No se encontró ese recuerdo.", { type: "error" });
      return;
    }
    const initialsClass = member.photo_url ? "" : "";
    const modal = openModal({
      size: "lg",
      className: "modal-panel--flush",
      content: `<div class="profile-modal">
        <div class="profile-modal__media">
          ${avatarMarkup(member.full_name, member.photo_url, initialsClass)}
          <div class="profile-modal__stamp">
            <span>Un recuerdo de Fire Space</span>
            <strong>irrepetible</strong>
          </div>
        </div>
        <div class="profile-modal__content">
          <p class="profile-modal__eyebrow">Integrante de Fire Space</p>
          <h2 class="profile-modal__name">${escapeHtml(member.full_name || "Integrante de Fire Space")}</h2>
          ${member.username ? `<p class="profile-modal__username">@${escapeHtml(member.username)}</p>` : ""}
          ${
            member.moment
              ? `<p class="profile-modal__moment">${escapeHtml(member.moment)}</p>`
              : ""
          }
          ${
            member.description
              ? `<p class="profile-modal__description">${escapeHtml(member.description)}</p>`
              : `<p class="profile-modal__description">Una parte tranquila de la historia de Fire Space.</p>`
          }
          <div class="profile-modal__meta">
            ${
              member.on_tree
                ? `<span class="chip chip--forest">${icon("star", 11)} En el árbol</span>`
                : ""
            }
            ${member.letter_id ? `<span class="chip chip--gold">${icon("mail", 11)} Una carta te espera</span>` : ""}
            <span class="chip chip--muted">${icon("heart", 11)} Parte de la historia</span>
          </div>
          <div class="profile-modal__actions">
            <button class="btn btn-ghost" type="button" data-close-profile>Volver a la galería</button>
          </div>
        </div>
      </div>`,
      onClose: () => {
        if (lastFocusedCard && document.contains(lastFocusedCard)) {
          window.setTimeout(() => lastFocusedCard.focus({ preventScroll: true }), 40);
        }
        lastFocusedCard = null;
      }
    });
    const close = modal.panel.querySelector("[data-close-profile]");
    if (close) close.addEventListener("click", () => modal.close());
  } catch (error) {
    toast(error.message || "No se pudo abrir ese recuerdo.", { type: "error" });
  }
}

/* ------------------------------------------------------------------ */
/* Tree                                                                */
/* ------------------------------------------------------------------ */

async function loadTree(options = {}) {
  if (state.tree.loading) return;
  state.tree.loading = true;
  try {
    const tree = await api.getTree();
    const ornaments = Array.isArray(tree.ornaments) ? tree.ornaments : [];
    state.tree.ornaments = ornaments;
    state.tree.count = Number(tree.count);
    if (!Number.isFinite(state.tree.count)) state.tree.count = ornaments.length;
    state.tree.capacity = Number(tree.capacity) || TREE_CAPACITY;
    const star = tree.star && (tree.star.title || tree.star.message) ? tree.star : state.content.star;
    state.tree.star = star;
    state.tree.loaded = true;
    renderTree(options);
  } catch (error) {
    if (!options.silent) {
      renderTree({});
      const hint = document.getElementById("treeEmptyHint");
      if (hint) {
        hint.hidden = false;
        hint.innerHTML = `${icon("alert", 15)} No se pudo conectar con el árbol ahora mismo.`;
      }
      if (state.tree.ornaments.length === 0) {
        toast(error.message || "El árbol no se pudo cargar ahora mismo.", { type: "error" });
      }
    }
  } finally {
    state.tree.loading = false;
  }
}

function renderTree(options = {}) {
  const layer = document.getElementById("ornamentLayer");
  if (!layer) return;
  const mineId = auth.member ? auth.member.id : null;
  layer.innerHTML = state.tree.ornaments
    .map((ornament, index) => {
      const fallback = placementForIndex(index, ornament.member_id || ornament.id || index);
      const x = Number.isFinite(Number(ornament.x)) ? Number(ornament.x) : fallback.x;
      const y = Number.isFinite(Number(ornament.y)) ? Number(ornament.y) : fallback.y;
      const rotation = Number.isFinite(Number(ornament.rotation)) ? Number(ornament.rotation) : fallback.rotation;
      const scale = Number.isFinite(Number(ornament.scale)) ? Number(ornament.scale) : fallback.scale;
      const mine = mineId && ornament.member_id === mineId;
      const isNew = options.highlightMemberId && ornament.member_id === options.highlightMemberId;
      return `<button class="tree-ornament${mine ? " is-mine" : ""}${
        isNew ? " is-new" : ""
      }" type="button" data-ornament-id="${escapeAttr(
        ornament.id
      )}" aria-label="Abrir el recuerdo de ${escapeAttr(ornament.member_name || "un integrante")}: ${ornamentLabel(
        ornament.ornament_type
      )}" style="--x:${x};--y:${y};--rot:${rotation}deg;--s:${scale};z-index:${Math.round(
        y
      )}">${ornamentMarkup(ornament.ornament_type, ornament.color)}</button>`;
    })
    .join("");

  const count = state.tree.count;
  const capacity = state.tree.capacity || TREE_CAPACITY;
  setText("treeCountLabel", `· ${count} ${count === 1 ? "recuerdo" : "recuerdos"}`);
  setText("treeProgressCount", count);
  setText("treeCapacity", capacity);
  const fill = document.getElementById("treeProgressFill");
  if (fill) fill.style.width = `${Math.max(0, Math.min(100, (count / capacity) * 100))}%`;
  const emptyHint = document.getElementById("treeEmptyHint");
  if (emptyHint && count > 0) emptyHint.hidden = true;
  else if (emptyHint) {
    emptyHint.hidden = false;
    emptyHint.innerHTML = `${icon("star", 15)} El primer adorno aún espera.`;
  }
  if (!state.tree.centered) {
    state.tree.centered = true;
    window.requestAnimationFrame(centerTreeScroll);
  }
  renderTreeSidebar();
}

function centerTreeScroll() {
  const scroll = document.getElementById("treeScroll");
  if (!scroll) return;
  if (scroll.scrollWidth > scroll.clientWidth + 2) {
    scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
  }
}

function renderTreeSidebar() {
  const cta = document.getElementById("treeCta");
  const ctaLabel = document.getElementById("treeCtaLabel");
  const remove = document.getElementById("treeRemoveCta");
  const participation = document.getElementById("treeParticipation");
  const title = document.getElementById("treeActionTitle");
  const copy = document.getElementById("treeActionCopy");
  const hint = document.getElementById("treeHint");
  if (!cta || !ctaLabel || !title || !copy) return;

  const own =
    (state.tree.ornaments || []).find((ornament) => auth.member && ornament.member_id === auth.member.id) ||
    (state.workspace && state.workspace.ornament) ||
    null;
  const full = state.tree.count >= (state.tree.capacity || TREE_CAPACITY);

  if (!auth.isLoggedIn) {
    title.textContent = "Añade tu adorno";
    copy.textContent = "Elige un pedacito de Navidad, escribe unas palabras y cuélgalo en nuestro árbol compartido.";
    ctaLabel.textContent = "Inicia sesión para añadir el tuyo";
    cta.dataset.action = "signin";
    cta.disabled = false;
    remove.hidden = true;
    participation.hidden = true;
    if (hint) hint.querySelector("span").textContent = "Tu código de acceso personal es la llave del árbol compartido.";
    return;
  }

  if (own) {
    title.textContent = "Tu recuerdo ya está en el árbol";
    copy.textContent = "Puedes cambiar el adorno o las palabras cuando quieras. Tu pequeña luz se queda en el mismo lugar.";
    ctaLabel.textContent = "Editar mi adorno";
    cta.dataset.action = "edit";
    cta.disabled = false;
    remove.hidden = false;
    participation.hidden = false;
    participation.innerHTML = `
      <div class="tree-participating__row">
        ${ornamentMarkup(own.ornament_type, own.color)}
        <div>
          <strong>${escapeHtml(ornamentLabel(own.ornament_type))}</strong>
          <span>En el árbol · ${escapeHtml(firstName(auth.member.full_name))}</span>
        </div>
      </div>
      <p class="tree-participating__message">${
        own.message ? escapeHtml(own.message) : "Un pequeño recuerdo silencioso."
      }</p>`;
    if (hint) hint.querySelector("span").textContent = "Un adorno por integrante. El tuyo es visible para todos los que entren.";
    return;
  }

  title.textContent = "Añade tu adorno";
  copy.textContent = "Elige un pedacito de Navidad, escribe unas palabras y cuélgalo en nuestro árbol compartido.";
  ctaLabel.textContent = full ? "El árbol está lleno" : "Añade tu adorno";
  cta.dataset.action = "add";
  cta.disabled = full;
  remove.hidden = true;
  participation.hidden = true;
  if (hint)
    hint.querySelector("span").textContent =
      "Un adorno por integrante. Tu recuerdo se queda en el árbol para que todos lo vean.";
}

async function openOrnamentPicker(mode = "add") {
  if (!auth.isLoggedIn) {
    openLoginModal({ afterLogin: () => openOrnamentPicker(mode) });
    return;
  }
  const workspace = await ensureWorkspace(true);
  if (!workspace) {
    toast("Inicia sesión de nuevo para decorar el árbol.", { type: "error" });
    return;
  }
  const existing = workspace.ornament || null;
  const editing = Boolean(existing) && mode !== "add";
  const selected = {
    type: existing ? existing.ornament_type : "bauble",
    color: existing ? existing.color : "ruby",
    message: existing ? existing.message || "" : ""
  };
  if (!ORNAMENT_TYPES.some((item) => item.id === selected.type)) selected.type = "bauble";
  if (!ORNAMENT_COLORS[selected.color]) selected.color = "ruby";

  const typesMarkup = () =>
    ORNAMENT_TYPES.map(
      (type) =>
        `<button class="ornament-option${
          selected.type === type.id ? " is-selected" : ""
        }" type="button" data-pick-type="${type.id}" aria-pressed="${selected.type === type.id}">
          ${ornamentMarkup(type.id, selected.color)}
          <span>${escapeHtml(type.label)}</span>
        </button>`
    ).join("");

  const colorsMarkup = () =>
    Object.keys(ORNAMENT_COLORS)
      .map((key) => {
        const palette = ORNAMENT_COLORS[key];
        return `<button class="color-option${
          selected.color === key ? " is-selected" : ""
        }" type="button" data-pick-color="${key}" aria-label="${escapeHtml(
          palette.label
        )}" title="${escapeHtml(palette.label)}" style="background:radial-gradient(circle at 32% 26%, ${
          palette.light
        }, ${palette.main} 58%, ${palette.dark});"></button>`;
      })
      .join("");

  const modal = openModal({
    size: "lg",
    eyebrow: "Una pequeña luz para el árbol",
    title: editing ? "Edita tu adorno" : "Añade tu adorno",
    content: `<div class="ornament-picker">
      <div class="picker-layout">
        <div class="picker-preview">
          <div class="picker-preview__art" id="pickerPreviewArt">${ornamentSvg(selected.type, selected.color)}</div>
          <div class="picker-preview__label" id="pickerPreviewLabel">${escapeHtml(
            ornamentLabel(selected.type)
          )}</div>
          <div class="picker-preview__note" id="pickerPreviewNote">${escapeHtml(
            (ORNAMENT_TYPES.find((item) => item.id === selected.type) || {}).note || ""
          )}</div>
        </div>
        <div class="picker-form">
          <div class="picker-group">
            <div class="picker-group__title">Elige tu adorno <span>${ORNAMENT_TYPES.length} pequeñas luces</span></div>
            <div class="ornament-options" id="pickerTypes">${typesMarkup()}</div>
          </div>
          <div class="picker-group">
            <div class="picker-group__title">Elige un color <span>de nuestra paleta navideña</span></div>
            <div class="color-options" id="pickerColors">${colorsMarkup()}</div>
          </div>
          <div class="field">
            <label for="pickerMessage">Tu mensaje <span class="hint">— opcional</span></label>
            <textarea id="pickerMessage" maxlength="280" rows="4" placeholder="Unas palabras para colgar junto a tu adorno…">${escapeHtml(
              selected.message
            )}</textarea>
            <div class="message-meter"><span id="pickerCount">${selected.message.length} / 280</span></div>
          </div>
          <p class="field-error" id="pickerError"></p>
          <p class="tree-hint">
            ${icon("lock", 14)}
            <span>Solo el equipo de Fire Space puede ver el árbol. Tu nombre aparecerá junto a tu adorno.</span>
          </p>
        </div>
      </div>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-picker-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-picker-save>${
      editing ? "Guardar cambios" : "Colgar mi adorno"
    }</button>`
  });

  const types = modal.panel.querySelector("#pickerTypes");
  const colors = modal.panel.querySelector("#pickerColors");
  const previewArt = modal.panel.querySelector("#pickerPreviewArt");
  const previewLabel = modal.panel.querySelector("#pickerPreviewLabel");
  const previewNote = modal.panel.querySelector("#pickerPreviewNote");
  const message = modal.panel.querySelector("#pickerMessage");
  const count = modal.panel.querySelector("#pickerCount");
  const errorNode = modal.panel.querySelector("#pickerError");
  const save = modal.panel.querySelector("[data-picker-save]");
  const cancel = modal.panel.querySelector("[data-picker-cancel]");

  const syncPreview = () => {
    previewArt.innerHTML = ornamentSvg(selected.type, selected.color);
    previewLabel.textContent = ornamentLabel(selected.type);
    const type = ORNAMENT_TYPES.find((item) => item.id === selected.type);
    previewNote.textContent = type ? type.note : "";
  };

  types.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pick-type]");
    if (!button) return;
    selected.type = button.dataset.pickType;
    types.querySelectorAll("[data-pick-type]").forEach((node) => {
      const active = node.dataset.pickType === selected.type;
      node.classList.toggle("is-selected", active);
      node.setAttribute("aria-pressed", String(active));
    });
    syncPreview();
  });

  colors.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pick-color]");
    if (!button) return;
    selected.color = button.dataset.pickColor;
    colors.querySelectorAll("[data-pick-color]").forEach((node) => {
      node.classList.toggle("is-selected", node.dataset.pickColor === selected.color);
    });
    types.innerHTML = typesMarkup();
    syncPreview();
  });

  message.addEventListener("input", () => {
    const length = message.value.length;
    count.textContent = `${length} / 280`;
    count.parentElement.classList.toggle("is-near", length > 240);
  });

  cancel.addEventListener("click", () => modal.close());

  save.addEventListener("click", async () => {
    errorNode.textContent = "";
    const payload = {
      type: selected.type,
      color: selected.color,
      message: message.value.trim()
    };
    if (payload.message.length > 280) {
      errorNode.textContent = "Tu mensaje es demasiado largo. Máximo 280 caracteres.";
      return;
    }
    setBusy(save, true, editing ? "Guardando…" : "Colgando…");
    try {
      if (editing) await api.updateOrnament(auth.token, payload);
      else await api.placeOrnament(auth.token, payload);
      modal.close();
      toast(editing ? "Tu adorno se actualizó." : "Tu pequeña luz ya está en el árbol.", {
        title: "¡Feliz Navidad!"
      });
      await loadWorkspace(true);
      await loadTree({ highlightMemberId: auth.member.id });
      renderLettersCta();
    } catch (error) {
      errorNode.textContent = error.message || "No se pudo guardar tu adorno.";
      setBusy(save, false);
      if (error.code === "already_participating") {
        await loadWorkspace(true);
        await loadTree({ silent: true });
      }
    }
  });
}

function openOrnamentDetail(id) {
  const ornament = state.tree.ornaments.find((item) => item.id === id);
  if (!ornament) {
    toast("No se encontró ese adorno.", { type: "error" });
    return;
  }
  const mine = auth.member && ornament.member_id === auth.member.id;
  const modal = openModal({
    size: "md",
    eyebrow: "Un recuerdo en el árbol",
    title: escapeHtml(ornament.member_name || "Integrante de Fire Space"),
    content: `<div class="ornament-detail">
      <div class="ornament-detail__art">${ornamentMarkup(ornament.ornament_type, ornament.color)}</div>
      <div class="ornament-detail__meta">
        <span class="ornament-detail__type">${escapeHtml(ornamentLabel(ornament.ornament_type))}${
      mine ? " · tuyo" : ""
    }</span>
        <p class="ornament-detail__message">${
          ornament.message ? escapeHtml(ornament.message) : "Un pequeño recuerdo silencioso."
        }</p>
        <span class="ornament-detail__date">Colgado desde el ${formatDate(ornament.created_at, {
          day: "numeric",
          month: "long"
        })}</span>
      </div>
    </div>`,
    footer: `${
      mine
        ? `<button class="btn btn-primary" type="button" data-edit-own>Editar mi adorno</button>`
        : `<button class="btn btn-ghost" type="button" data-close>Cerrar</button>`
    }`
  });
  const close = modal.panel.querySelector("[data-close]");
  if (close) close.addEventListener("click", () => modal.close());
  const edit = modal.panel.querySelector("[data-edit-own]");
  if (edit)
    edit.addEventListener("click", () => {
      modal.close();
      window.setTimeout(() => openOrnamentPicker("edit"), 240);
    });
}

function openStarDetail() {
  const source =
    state.tree.star && (state.tree.star.title || state.tree.star.message)
      ? state.tree.star
      : state.content.star || DEFAULT_CONTENT.star;
  const star = {
    title: source.title || DEFAULT_CONTENT.star.title,
    message: source.message || DEFAULT_CONTENT.star.message
  };
  const starArt = document.getElementById("treeStarBtn")?.innerHTML || "";
  const modal = openModal({
    size: "sm",
    eyebrow: "La primera luz",
    title: escapeHtml(star.title || "La primera luz"),
    content: `<div class="star-detail">
      <div class="star-detail__art">${starArt}</div>
      <p class="ornament-detail__message">${escapeHtml(
        star.message || DEFAULT_CONTENT.star.message
      )}</p>
      <p class="ornament-detail__date">Colocada con cariño por la propietaria de Fire Space</p>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-close>Que siga brillando</button>`
  });
  const close = modal.panel.querySelector("[data-close]");
  if (close) close.addEventListener("click", () => modal.close());
}

/* ------------------------------------------------------------------ */
/* Letters                                                             */
/* ------------------------------------------------------------------ */

async function loadLetters(reset = false) {
  const grid = document.getElementById("lettersGrid");
  if (!grid) return;
  if (state.letters.loading && !reset) return;
  const request = ++state.letters.request;
  state.letters.loading = true;
  state.letters.error = false;
  const loadButton = document.getElementById("loadMoreLetters");

  if (reset) {
    state.letters.offset = 0;
    state.letters.items = [];
    state.letters.total = 0;
    grid.innerHTML = skeletonLetters(8);
    grid.hidden = false;
    const empty = document.getElementById("lettersEmpty");
    if (empty) empty.hidden = true;
    const wrap = document.getElementById("lettersLoadWrap");
    if (wrap) wrap.hidden = true;
    setText("lettersStatus", "Abriendo los primeros sobres…");
  } else if (loadButton) {
    setBusy(loadButton, true, "Abriendo…");
  }

  try {
    const result = await api.listLetters({
      limit: CONFIG.LETTERS_PAGE_SIZE,
      offset: reset ? 0 : state.letters.offset
    });
    if (request !== state.letters.request) return;
    const items = result.items || [];
    state.letters.total = Number(result.total) || 0;
    state.letters.offset = (reset ? 0 : state.letters.offset) + items.length;
    state.letters.items = reset ? items : state.letters.items.concat(items);

    if (reset) grid.innerHTML = items.map(renderLetterCard).join("");
    else grid.insertAdjacentHTML("beforeend", items.map(renderLetterCard).join(""));

    const empty = document.getElementById("lettersEmpty");
    if (state.letters.items.length === 0) {
      grid.innerHTML = "";
      if (empty) {
        empty.hidden = false;
        setEmptyState(
          empty,
          "Las primeras cartas se están escribiendo",
          state.content.sections.letters_empty,
          "",
          null
        );
      }
    } else if (empty) {
      empty.hidden = true;
      setEmptyState(empty, "", "", "", null);
    }

    setText(
      "lettersStatus",
      state.letters.total
        ? `${state.letters.total} ${state.letters.total === 1 ? "carta sellada" : "cartas selladas"} con cariño.`
        : "Cada carta es un pedacito de este año."
    );
    const wrap = document.getElementById("lettersLoadWrap");
    if (wrap) wrap.hidden = state.letters.items.length >= state.letters.total;
    renderLettersCta();
  } catch (error) {
    if (request !== state.letters.request) return;
    state.letters.error = true;
    grid.innerHTML = "";
    const empty = document.getElementById("lettersEmpty");
    if (empty) {
      empty.hidden = false;
      setEmptyState(
        empty,
        "Las cartas están descansando",
        error.message || "Las cartas no se pudieron cargar ahora mismo. Inténtalo de nuevo.",
        "Intentar de nuevo",
        () => loadLetters(true)
      );
    }
    setText("lettersStatus", "No se pudieron abrir las cartas");
    const wrap = document.getElementById("lettersLoadWrap");
    if (wrap) wrap.hidden = true;
  } finally {
    if (request === state.letters.request) {
      state.letters.loading = false;
      if (loadButton) setBusy(loadButton, false);
    }
  }
}

function skeletonLetters(count) {
  return Array.from({ length: count })
    .map(
      () =>
        `<div class="letter-card skeleton" style="pointer-events:none" aria-hidden="true"></div>`
    )
    .join("");
}

function renderLetterCard(letter) {
  const name = letter.member_name || "Integrante de Fire Space";
  return `<button class="letter-card" type="button" data-letter-id="${escapeAttr(
    letter.id
  )}" aria-label="Abrir la carta de ${escapeAttr(name)}">
    <span class="letter-card__flap" aria-hidden="true"></span>
    <span class="letter-card__flap-edge" aria-hidden="true"></span>
    <span class="letter-card__seal" aria-hidden="true">${icon("star", 18)}</span>
    <span class="letter-card__open" aria-hidden="true">Abrir ${icon("arrowUpRight", 10)}</span>
    <span class="letter-card__address">
      <span class="letter-card__to">Una carta de</span>
      <span class="letter-card__name">${escapeHtml(name)}</span>
    </span>
    <svg class="letter-card__sprig" width="34" height="34" viewBox="0 0 100 100" aria-hidden="true"><use href="#sprig"/></svg>
  </button>`;
}

function openLetter(id) {
  const letter = state.letters.items.find((item) => item.id === id);
  if (!letter) {
    toast("No se encontró esa carta.", { type: "error" });
    return;
  }
  const modal = openModal({
    size: "md",
    className: "letter-reader-panel",
    content: `<div class="letter-reader" id="letterReader">
      <div class="letter-reader__envelope" aria-hidden="true">
        <div class="letter-reader__flap"></div>
        <div class="letter-reader__seal">${icon("star", 18)}</div>
      </div>
      <div class="letter-reader__sheet">
        <p class="letter-reader__eyebrow">Cartas Especiales · Fire Space</p>
        <h2 class="letter-reader__title">Una carta de ${escapeHtml(letter.member_name || "un integrante de Fire Space")}</h2>
        <div class="letter-reader__message">${formatParagraphs(letter.message)}</div>
        <div class="letter-reader__signature">
          <div>
            <span>Con cariño</span>
            <strong>${escapeHtml(letter.member_name || "Fire Space")}</strong>
          </div>
          <span class="letter-reader__date">${formatDate(letter.updated_at || letter.created_at, {
            month: "long",
            year: "numeric"
          })}</span>
        </div>
      </div>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-close-letter>Volver a las cartas</button>`
  });
  const reader = modal.panel.querySelector("#letterReader");
  const close = modal.panel.querySelector("[data-close-letter]");
  if (close) close.addEventListener("click", () => modal.close());
  window.setTimeout(
    () => {
      if (reader) reader.classList.add("is-open");
    },
    prefersReducedMotion() ? 0 : 120
  );
}

function formatParagraphs(text) {
  const value = String(text || "").trim();
  if (!value) return "<p>Un pequeño recuerdo silencioso.</p>";
  return value
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function renderLettersCta() {
  const cta = document.getElementById("lettersCta");
  if (!cta) return;
  if (!auth.isLoggedIn) {
    cta.textContent = "Inicia sesión para escribir tu carta";
    return;
  }
  if (state.workspace && state.workspace.letter) {
    cta.textContent = "Edita tu carta";
  } else {
    cta.textContent = "Escribe tu carta";
  }
}

async function openLetterEditor() {
  if (!auth.isLoggedIn) {
    openLoginModal({ afterLogin: () => openLetterEditor() });
    return;
  }
  const workspace = await ensureWorkspace(true);
  if (!workspace) {
    toast("Inicia sesión de nuevo para escribir tu carta.", { type: "error" });
    return;
  }
  const existing = workspace.letter || null;
  const modal = openModal({
    size: "md",
    eyebrow: "Cartas Especiales",
    title: existing ? "Tu carta especial" : "Escribe tu carta",
    content: `<div>
      <p class="lede" style="margin-bottom:18px;">Unas palabras para quienes hicieron que este año importara. Aparecerá en el muro de cartas cuando el equipo la haya leído.</p>
      <div class="field">
        <label for="letterText">Tu carta</label>
        <textarea id="letterText" maxlength="2000" rows="7" placeholder="Querido Fire Space…">${escapeHtml(
          existing ? existing.message : ""
        )}</textarea>
        <div class="message-meter"><span id="letterCount">${
          existing ? existing.message.length : 0
        } / 2000</span></div>
      </div>
      ${
        existing
          ? `<div class="chip ${existing.published ? "chip--forest" : "chip--gold"}" style="margin-top:10px;">${
              existing.published ? "Publicada en el muro de cartas" : "Esperando un pequeño visto bueno"
            }</div>`
          : ""
      }
      <p class="field-error" id="letterError"></p>
      ${
        existing
          ? `<button class="link-arrow mt-2" type="button" id="deleteLetterBtn" style="background:none;border:0;padding:0;">Eliminar mi carta</button>`
          : ""
      }
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-letter-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-letter-save>${
      existing ? "Guardar mi carta" : "Enviar mi carta"
    }</button>`
  });

  const textarea = modal.panel.querySelector("#letterText");
  const count = modal.panel.querySelector("#letterCount");
  const errorNode = modal.panel.querySelector("#letterError");
  const save = modal.panel.querySelector("[data-letter-save]");
  const cancel = modal.panel.querySelector("[data-letter-cancel]");
  const remove = modal.panel.querySelector("#deleteLetterBtn");

  textarea.addEventListener("input", () => {
    count.textContent = `${textarea.value.length} / 2000`;
  });
  cancel.addEventListener("click", () => modal.close());

  save.addEventListener("click", async () => {
    errorNode.textContent = "";
    const message = textarea.value.trim();
    if (message.length < 20) {
      errorNode.textContent = "Tu carta necesita al menos 20 caracteres. Tómate un poco más de espacio.";
      return;
    }
    setBusy(save, true, "Guardando…");
    try {
      const result = await api.saveMyLetter(auth.token, message);
      state.workspace = { ...(state.workspace || workspace), letter: result };
      modal.close();
      toast(result.published ? "Tu carta ya está en el muro." : "Tu carta está guardada. Aparecerá después de un pequeño visto bueno.", {
        title: "Con cariño"
      });
      await loadLetters(true);
      renderLettersCta();
    } catch (error) {
      errorNode.textContent = error.message || "No se pudo guardar tu carta.";
      setBusy(save, false);
    }
  });

  if (remove) {
    remove.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "¿Eliminar tu carta?",
        message: "Se quitará del muro de cartas. Siempre puedes escribir otra.",
        confirmLabel: "Eliminar carta",
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteMyLetter(auth.token);
        state.workspace = { ...(state.workspace || workspace), letter: null };
        modal.close();
        toast("Tu carta fue eliminada.", { type: "info" });
        await loadLetters(true);
        renderLettersCta();
      } catch (error) {
        errorNode.textContent = error.message || "No se pudo eliminar tu carta.";
      }
    });
  }
}

/* ------------------------------------------------------------------ */
/* Workspace + login                                                   */
/* ------------------------------------------------------------------ */

function openLoginModal({ afterLogin = null } = {}) {
  if (auth.isLoggedIn) {
    openWorkspace();
    return;
  }
  const previewHint = PREVIEW
    ? `<div class="admin-gate__hint" style="text-align:left;margin-top:14px;">
        <strong>Vista previa de diseño:</strong> usa el código <code>FIRE-DEMO-2026</code> para probar la experiencia de integrante y de administración.
      </div>`
    : "";
  const modal = openModal({
    size: "sm",
    eyebrow: "Acceso de integrantes",
    title: "Te damos la bienvenida",
    content: `<div>
      <p class="lede" style="font-size:13.5px;margin-bottom:22px;">Este pequeño rincón pertenece al equipo de Fire Space. Introduce tu código de acceso personal para colgar tu adorno, escribir una carta y ver cómo crece el árbol.</p>
      <form id="loginForm" novalidate>
        <div class="field">
          <label for="loginCode">Tu código de acceso</label>
          <div class="input-group">
            ${icon("lock", 17)}
            <input id="loginCode" name="code" type="text" inputmode="text" autocomplete="one-time-code" maxlength="64" placeholder="FIRE-XXXXX-XXXXX" spellcheck="false" autocapitalize="characters">
          </div>
          <p class="hint">Tu código es personal y solo se guarda como un hash seguro. Nunca se muestra públicamente.</p>
        </div>
        <p class="field-error" id="loginError"></p>
        <button class="btn btn-primary btn-block" type="submit" id="loginSubmit" style="margin-top:6px;">Abrir mi rincón navideño</button>
      </form>
      ${previewHint}
      <p class="hint" style="text-align:center;margin-top:16px;">El equipo de Fire Space te compartió tu código. Si lo perdiste, pide uno nuevo.</p>
    </div>`,
    initialFocus: "#loginCode"
  });

  const form = modal.panel.querySelector("#loginForm");
  const input = modal.panel.querySelector("#loginCode");
  const errorNode = modal.panel.querySelector("#loginError");
  const submit = modal.panel.querySelector("#loginSubmit");

  if (PREVIEW) {
    const hint = modal.panel.querySelector(".admin-gate__hint");
    if (hint) {
      const demo = document.createElement("button");
      demo.type = "button";
      demo.className = "btn btn-sm btn-outline";
      demo.textContent = "Usar la cuenta de vista previa";
      demo.style.marginTop = "8px";
      demo.addEventListener("click", () => {
        input.value = "FIRE-DEMO-2026";
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      });
      hint.appendChild(demo);
    }
  }

  input.addEventListener("input", () => {
    const formatted = formatAccessCode(input.value);
    if (input.value !== formatted) input.value = formatted;
    errorNode.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorNode.textContent = "";
    const code = input.value.trim();
    if (code.replace(/[^A-Z0-9]/gi, "").length < 8) {
      errorNode.textContent = "Introduce tu código de acceso completo para continuar.";
      input.focus();
      return;
    }
    setBusy(submit, true, "Abriendo…");
    try {
      await auth.login(code);
      modal.close();
      const name = auth.member ? firstName(auth.member.full_name) : "amigo";
      toast(`¡Feliz Navidad, ${name}!`, { title: "Te damos la bienvenida" });
      refreshAuthUI();
      await loadWorkspace(true);
      renderTreeSidebar();
      renderLettersCta();
      await loadTree({ silent: true });
      if (afterLogin) window.setTimeout(() => afterLogin(), 280);
    } catch (error) {
      errorNode.textContent = error.message || "No se pudo verificar ese código.";
      setBusy(submit, false);
      input.focus();
    }
  });

  window.setTimeout(() => input.focus(), 120);
}

function formatAccessCode(value) {
  const raw = String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 64);
  if (raw.startsWith("FIRE") && raw.length > 4) {
    const rest = raw.slice(4);
    return `FIRE-${rest.replace(/(.{5})(?=.)/g, "$1-")}`;
  }
  return raw;
}

async function openWorkspace() {
  if (!auth.isLoggedIn) {
    openLoginModal();
    return;
  }
  const modal = openModal({
    size: "md",
    eyebrow: auth.adminRole
      ? `Sesión iniciada · ${auth.adminRole === "owner" ? "Propietaria" : auth.adminRole === "admin" ? "Administradora" : auth.adminRole}`
      : "Sesión iniciada",
    title: "Tu rincón navideño",
    content: `<div class="workspace" id="workspaceBody"><div class="skeleton" style="height:80px;border-radius:16px;"></div><div class="skeleton" style="height:120px;border-radius:16px;"></div></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-workspace-close>Seguir explorando</button><button class="btn btn-outline" type="button" data-workspace-signout>Cerrar sesión</button>`
  });

  const body = modal.panel.querySelector("#workspaceBody");
  const close = modal.panel.querySelector("[data-workspace-close]");
  const signout = modal.panel.querySelector("[data-workspace-signout]");
  if (close) close.addEventListener("click", () => modal.close());
  if (signout)
    signout.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "¿Cerrar sesión?",
        message: "Puedes volver a entrar cuando quieras con tu código de acceso personal.",
        confirmLabel: "Cerrar sesión"
      });
      if (!ok) return;
      await auth.logout();
      modal.close();
      toast("Sesión cerrada. ¡Feliz Navidad!", { type: "info" });
      refreshAuthUI();
      renderTreeSidebar();
      renderLettersCta();
    });

  const workspace = await loadWorkspace(true);
  if (!workspace) {
    body.innerHTML = `<div class="empty-state" style="box-shadow:none;padding:24px;"><p>No se pudo restaurar tu sesión. Inicia sesión de nuevo.</p><button class="btn btn-primary" type="button" data-open-login>Iniciar sesión</button></div>`;
    const login = modal.panel.querySelector("[data-open-login]");
    if (login)
      login.addEventListener("click", () => {
        modal.close();
        window.setTimeout(() => openLoginModal(), 220);
      });
    return;
  }

  const member = workspace.member || auth.member;
  const ornament = workspace.ornament;
  const letter = workspace.letter;
  body.innerHTML = `<div class="workspace">
    <div class="workspace__hello">
      <span class="workspace__avatar">${avatarMarkup(member.full_name, member.photo_url)}</span>
      <div>
        <h3>¡Feliz Navidad, ${escapeHtml(firstName(member.full_name))}!</h3>
        <p>qué alegría tenerte aquí</p>
      </div>
    </div>
    <div class="workspace__status">
      <div class="workspace__row">
        <span class="workspace__row-icon">${icon("tree", 19)}</span>
        <div>
          <strong>${ornament ? "Tu adorno ya está en el árbol" : "Tu pequeña luz te espera"}</strong>
          <span>${
            ornament
              ? `${escapeHtml(ornamentLabel(ornament.ornament_type))} · ${
                  ornament.message ? escapeHtml(ornament.message.slice(0, 78)) : "un pequeño recuerdo silencioso"
                }`
              : "Elige un adorno y deja unas palabras para el equipo."
          }</span>
        </div>
        <button class="btn btn-sm ${ornament ? "btn-ghost" : "btn-primary"}" type="button" data-workspace-ornament>${
          ornament ? "Editar" : "Añadir"
        }</button>
      </div>
      <div class="workspace__row">
        <span class="workspace__row-icon">${icon("mail", 19)}</span>
        <div>
          <strong>${
            letter
              ? letter.published
                ? "Tu carta ya está en el muro"
                : "Tu carta espera aprobación"
              : "Una carta tuya está esperando"
          }</strong>
          <span>${
            letter
              ? letter.published
                ? "El equipo puede leerla en el muro de cartas."
                : "Un pequeño visto bueno y será visible para todos."
              : "Escribe algo que quieras que el equipo guarde."
          }</span>
        </div>
        <button class="btn btn-sm ${letter ? "btn-ghost" : "btn-outline"}" type="button" data-workspace-letter>${
          letter ? "Editar" : "Escribir"
        }</button>
      </div>
    </div>
    <p class="workspace__note">${escapeHtml(
      state.content.star.message || "Eres parte de esta historia y este pequeño rincón brilla más gracias a ti."
    )}</p>
    ${
      auth.isAdmin
        ? `<a class="btn btn-ghost btn-block" href="admin.html">${icon("settings", 16)} Abrir el estudio de Fire Space</a>`
        : ""
    }
  </div>`;

  const ornamentButton = modal.panel.querySelector("[data-workspace-ornament]");
  const letterButton = modal.panel.querySelector("[data-workspace-letter]");
  if (ornamentButton)
    ornamentButton.addEventListener("click", () => {
      modal.close();
      window.setTimeout(() => {
        if (ornament) openOrnamentPicker("edit");
        else openOrnamentPicker("add");
      }, 230);
    });
  if (letterButton)
    letterButton.addEventListener("click", () => {
      modal.close();
      window.setTimeout(() => openLetterEditor(), 230);
    });
}

/* ------------------------------------------------------------------ */
/* Tree polling                                                        */
/* ------------------------------------------------------------------ */

function initTreePolling() {
  const section = document.getElementById("tree");
  if (section && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          treeVisible = entry.isIntersecting;
          if (treeVisible && state.tree.loaded) loadTree({ silent: true });
        });
      },
      { threshold: 0.08 }
    );
    observer.observe(section);
  } else {
    treeVisible = true;
  }

  treePollTimer = window.setInterval(() => {
    if (!treeVisible || document.visibilityState !== "visible") return;
    if (state.tree.loaded) loadTree({ silent: true });
  }, CONFIG.TREE_REFRESH_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && treeVisible && state.tree.loaded) {
      loadTree({ silent: true });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Zoom                                                                */
/* ------------------------------------------------------------------ */

const ZOOM_STEPS = [1, 1.25, 1.5, 1.75, 2];

function setZoom(next) {
  state.zoom = Math.min(2, Math.max(1, next));
  const canvas = document.getElementById("treeCanvas");
  const label = document.getElementById("treeZoomLabel");
  const scroll = document.getElementById("treeScroll");
  if (canvas) canvas.style.width = `${state.zoom * 100}%`;
  if (label) label.textContent = `${Math.round(state.zoom * 100)}%`;
  if (scroll && state.zoom > 1) {
    window.requestAnimationFrame(() => {
      scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
    });
  }
}

function stepZoom(direction) {
  const index = ZOOM_STEPS.findIndex((value) => value >= state.zoom - 0.01);
  const nextIndex = Math.min(ZOOM_STEPS.length - 1, Math.max(0, (index === -1 ? 0 : index) + direction));
  setZoom(ZOOM_STEPS[nextIndex]);
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function bindStaticEvents() {
  const profile = document.getElementById("profileBtn");
  if (profile)
    profile.addEventListener("click", () => {
      if (auth.isLoggedIn) openWorkspace();
      else openLoginModal();
    });

  const menuBtn = document.getElementById("menuBtn");
  const mobileMenu = document.getElementById("mobileMenu");
  const setMenu = (open) => {
    if (!menuBtn || !mobileMenu) return;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.innerHTML = icon(open ? "close" : "menu", 20);
    menuBtn.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
    mobileMenu.hidden = !open;
    mobileMenu.classList.toggle("is-open", open);
  };
  if (menuBtn)
    menuBtn.addEventListener("click", () => {
      const open = mobileMenu ? mobileMenu.hidden : false;
      setMenu(open);
    });

  const noticeBtn = document.getElementById("noticeBtn");
  const noticePopover = document.getElementById("noticePopover");
  const setNotice = (open) => {
    if (!noticeBtn || !noticePopover) return;
    noticeBtn.setAttribute("aria-expanded", String(open));
    noticePopover.hidden = !open;
    if (open) markNoticeSeen();
  };
  if (noticeBtn)
    noticeBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = noticePopover ? noticePopover.hidden : false;
      setNotice(open);
    });

  const search = document.getElementById("memberSearch");
  const clear = document.getElementById("searchClear");
  const runSearch = debounce(() => {
    state.members.search = search ? search.value.trim() : "";
    loadMembers(true);
  }, 280);
  if (search) {
    search.addEventListener("input", () => {
      if (clear) clear.hidden = !search.value;
      runSearch();
    });
  }
  if (clear) {
    clear.addEventListener("click", () => {
      if (search) {
        search.value = "";
        search.focus();
      }
      clear.hidden = true;
      state.members.search = "";
      loadMembers(true);
    });
  }

  const loadMoreMembers = document.getElementById("loadMoreMembers");
  if (loadMoreMembers) loadMoreMembers.addEventListener("click", () => loadMembers(false));

  const loadMoreLetters = document.getElementById("loadMoreLetters");
  if (loadMoreLetters) loadMoreLetters.addEventListener("click", () => loadLetters(false));

  const memberGrid = document.getElementById("memberGrid");
  if (memberGrid) {
    memberGrid.addEventListener("click", (event) => {
      const card = event.target.closest("[data-member-id]");
      if (!card) return;
      lastFocusedCard = card;
      openMemberProfile(card.dataset.memberId);
    });
  }

  const lettersGrid = document.getElementById("lettersGrid");
  if (lettersGrid) {
    lettersGrid.addEventListener("click", (event) => {
      const card = event.target.closest("[data-letter-id]");
      if (!card) return;
      openLetter(card.dataset.letterId);
    });
  }

  const lettersCta = document.getElementById("lettersCta");
  if (lettersCta) lettersCta.addEventListener("click", () => openLetterEditor());

  const ornamentLayer = document.getElementById("ornamentLayer");
  if (ornamentLayer) {
    ornamentLayer.addEventListener("click", (event) => {
      const button = event.target.closest("[data-ornament-id]");
      if (button) openOrnamentDetail(button.dataset.ornamentId);
    });
  }

  const treeCta = document.getElementById("treeCta");
  if (treeCta) {
    treeCta.addEventListener("click", () => {
      if (!auth.isLoggedIn) {
        openLoginModal({ afterLogin: () => openOrnamentPicker("add") });
        return;
      }
      const own = state.tree.ornaments.find(
        (ornament) => auth.member && ornament.member_id === auth.member.id
      );
      openOrnamentPicker(own ? "edit" : "add");
    });
  }

  const treeRemove = document.getElementById("treeRemoveCta");
  if (treeRemove) {
    treeRemove.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "¿Quitar tu adorno?",
        message: "Tu pequeño recuerdo dejará el árbol. Después podrás colocar uno nuevo.",
        confirmLabel: "Quitarlo",
        danger: true
      });
      if (!ok) return;
      try {
        await api.deleteMyOrnament(auth.token);
        toast("Tu adorno fue quitado.", { type: "info" });
        await loadWorkspace(true);
        await loadTree();
        renderTreeSidebar();
      } catch (error) {
        toast(error.message || "No se pudo quitar tu adorno.", { type: "error" });
      }
    });
  }

  const starBtn = document.getElementById("treeStarBtn");
  if (starBtn) starBtn.addEventListener("click", openStarDetail);

  const zoomIn = document.getElementById("treeZoomIn");
  const zoomOut = document.getElementById("treeZoomOut");
  const zoomReset = document.getElementById("treeZoomReset");
  if (zoomIn) zoomIn.addEventListener("click", () => stepZoom(1));
  if (zoomOut) zoomOut.addEventListener("click", () => stepZoom(-1));
  if (zoomReset)
    zoomReset.addEventListener("click", () => {
      setZoom(1);
      window.requestAnimationFrame(centerTreeScroll);
    });

  window.addEventListener(
    "resize",
    debounce(() => {
      state.tree.centered = false;
      if (state.zoom === 1) centerTreeScroll();
    }, 200)
  );

  $$('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href");
      if (!href || href === "#") return;
      const id = href.slice(1);
      if (!document.getElementById(id)) return;
      event.preventDefault();
      setMenu(false);
      setNotice(false);
      scrollToSection(id);
      try {
        history.replaceState(null, "", href);
      } catch (error) {
        /* ignore */
      }
      applyActiveNav(id);
    });
  });

  document.addEventListener("click", (event) => {
    if (noticePopover && !noticePopover.hidden) {
      if (!noticePopover.contains(event.target) && !noticeBtn.contains(event.target)) setNotice(false);
    }
    if (mobileMenu && !mobileMenu.hidden) {
      if (!mobileMenu.contains(event.target) && !menuBtn.contains(event.target)) setMenu(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setMenu(false);
      setNotice(false);
    }
  });

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      const header = document.getElementById("siteHeader");
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 14);
      updateActiveNav();
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

function applyActiveNav(id) {
  $$(".nav-link").forEach((link) => {
    const href = link.getAttribute("href") || "";
    link.classList.toggle("is-active", href === `#${id}`);
  });
}

function updateActiveNav() {
  const sections = ["home", "members", "tree", "letters", "closing"];
  const navOffset = (document.querySelector(".site-header")?.getBoundingClientRect().height || 0) + 90;
  let current = "home";
  sections.forEach((id) => {
    const section = document.getElementById(id);
    if (section && section.offsetTop <= window.scrollY + navOffset) current = id;
  });
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 4) current = "closing";
  applyActiveNav(current);
}

/* ------------------------------------------------------------------ */
/* Shared empty / preview helpers                                      */
/* ------------------------------------------------------------------ */

function setEmptyState(element, title, text, retryLabel, retry) {
  if (!element) return;
  const heading = element.querySelector("h3");
  const copy = element.querySelector("p");
  if (heading) heading.textContent = title || heading.textContent;
  if (copy && text) copy.textContent = text;
  let button = element.querySelector(".empty-retry");
  if (button) {
    button.remove();
    button = null;
  }
  if (retryLabel && retry) {
    button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-outline btn-sm empty-retry";
    button.textContent = retryLabel;
    button.addEventListener("click", retry);
    element.appendChild(button);
  }
}

function renderPreviewBanner() {
  if (document.querySelector(".preview-banner")) return;
  const banner = document.createElement("div");
  banner.className = "preview-banner";
  banner.innerHTML = `${icon("sparkle", 14)}<span>Vista previa de diseño · contenido de ejemplo, no se guarda nada.</span><a href="README.md" target="_blank" rel="noopener">Configuración</a>`;
  document.body.appendChild(banner);
}

function handleError(error) {
  const message = error && error.message ? error.message : "Algo salió mal.";
  toast(message, { type: "error" });
  if (error && error.code === "session_expired") {
    auth.logout({ silent: true });
    refreshAuthUI();
  }
}
