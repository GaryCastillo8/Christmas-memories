/* FIRE SPACE — Christmas Studio
   Administration controller. */

import { CONFIG, isSupabaseConfigured, isPreviewMode } from "../config.js";
import { api } from "../core/api.js";
import { auth } from "../core/auth.js";
import { normalizeContent } from "../core/content.js";
import { ORNAMENT_TYPES, ornamentMarkup, ornamentLabel } from "../core/ornaments.js";
import { TREE_CAPACITY } from "../core/tree-art.js";
import { parseCsv, memberTemplateCsv, toCsv } from "../core/csv.js";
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
  formatDate,
  timeAgo,
  firstName,
  setBusy,
  copyText,
  downloadFile
} from "../core/ui.js";

const PREVIEW = isPreviewMode();
const PAGE_SIZE = CONFIG.ADMIN_PAGE_SIZE || 20;

const VIEW_META = {
  overview: {
    title: "Resumen",
    subtitle: "El pequeño taller detrás de Recuerdos de Navidad"
  },
  members: {
    title: "Integrantes",
    subtitle: "Los rostros, los recuerdos y los códigos de acceso"
  },
  tree: {
    title: "Árbol de Navidad",
    subtitle: "El árbol compartido, sus adornos y la primera estrella"
  },
  letters: {
    title: "Cartas",
    subtitle: "Palabras del equipo, esperando ser guardadas"
  },
  content: {
    title: "Contenido de la página",
    subtitle: "Cada palabra e imagen de la página pública"
  },
  access: {
    title: "Accesos y roles",
    subtitle: "Códigos personales y las personas detrás del estudio"
  },
  settings: {
    title: "Ajustes",
    subtitle: "Conexión, seguridad y los pequeños detalles"
  }
};

const state = {
  view: "overview",
  appBooted: false,
  content: normalizeContent({}),
  contentLoaded: false,
  contentDraft: null,
  contentTab: "hero",
  contentDirty: false,
  dashboard: null,
  members: { items: [], total: 0, offset: 0, search: "", loading: false, request: 0 },
  access: { items: [], total: 0, offset: 0, search: "", loading: false, request: 0 },
  ornaments: { items: [], total: 0, offset: 0, search: "", loading: false, request: 0 },
  letters: { items: [], total: 0, offset: 0, search: "", status: "all", loading: false, request: 0 },
  admins: [],
  importRows: [],
  importResults: []
};

let gateBound = false;

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}

async function init() {
  bindChrome();
  if (PREVIEW) renderPreviewBanner();
  try {
    const requested = new URLSearchParams(window.location.search).get("view");
    if (requested && VIEW_META[requested]) state.view = requested;
  } catch (error) {
    /* ignore */
  }
  await auth.restore();
  refreshGateOrApp();
  auth.onChange(() => refreshGateOrApp());
  window.addEventListener("beforeunload", (event) => {
    if (state.contentDirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

function bindChrome() {
  const nav = document.getElementById("adminNav");
  if (nav) {
    nav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (!button) return;
      closeSidebar();
      go(button.dataset.view);
    });
  }

  const signOut = document.getElementById("adminSignOut");
  if (signOut) signOut.addEventListener("click", signOutFlow);

  const toggle = document.getElementById("adminMenuToggle");
  const sidebar = document.getElementById("adminSidebar");
  const backdrop = document.getElementById("adminBackdrop");
  if (toggle)
    toggle.addEventListener("click", () => {
      const open = sidebar && !sidebar.classList.contains("is-open");
      if (sidebar) sidebar.classList.toggle("is-open", open);
      if (backdrop) backdrop.classList.toggle("is-open", open);
    });
  if (backdrop) backdrop.addEventListener("click", closeSidebar);
}

function closeSidebar() {
  const sidebar = document.getElementById("adminSidebar");
  const backdrop = document.getElementById("adminBackdrop");
  if (sidebar) sidebar.classList.remove("is-open");
  if (backdrop) backdrop.classList.remove("is-open");
}

function refreshGateOrApp() {
  const gate = document.getElementById("adminGate");
  const app = document.getElementById("adminApp");
  if (!gate || !app) return;

  if (!isSupabaseConfigured() && !PREVIEW) {
    app.hidden = true;
    gate.hidden = false;
    state.appBooted = false;
    renderSetupGate();
    return;
  }

  if (!auth.isLoggedIn) {
    app.hidden = true;
    gate.hidden = false;
    state.appBooted = false;
    renderLoginGate();
    return;
  }

  if (!auth.isAdmin) {
    app.hidden = true;
    gate.hidden = false;
    state.appBooted = false;
    renderReservedGate();
    return;
  }

  gate.hidden = true;
  app.hidden = false;
  renderAdminUser();
  if (!state.appBooted) {
    state.appBooted = true;
    setActiveNav(state.view);
    go(state.view);
  }
}

function renderAdminUser() {
  const node = document.getElementById("adminUser");
  if (!node || !auth.member) return;
  node.innerHTML = `<span class="admin-user__avatar">${avatarMarkup(
    auth.member.full_name,
    auth.member.photo_url
  )}</span>
  <span class="admin-user__text"><strong>${escapeHtml(auth.member.full_name || "Fire Space")}</strong><span>${
    auth.adminRole === "owner" ? "Propietaria" : "Administrador"
  }</span></span>`;
}

/* ------------------------------------------------------------------ */
/* Gate                                                                */
/* ------------------------------------------------------------------ */

function setGateHeading(title, script) {
  const heading = document.querySelector("#adminGate .admin-gate__card h1");
  const sub = document.querySelector("#adminGate .admin-gate__card .script");
  if (heading) heading.textContent = title;
  if (sub) sub.textContent = script;
}

function renderSetupGate() {
  setGateHeading("El estudio casi está listo", "solo falta una pequeña conexión");
  const node = document.getElementById("gateContent");
  if (!node) return;
  node.innerHTML = `<div class="admin-gate__setup">
    <p><strong>Conecta tu proyecto de Supabase para abrir el estudio.</strong> Esta página ya está construida; solo necesita su base de datos y su almacenamiento.</p>
    <ol>
      <li>Abre tu proyecto en <strong>supabase.com</strong> y entra en el <strong>SQL Editor</strong>.</li>
      <li>Ejecuta <code>supabase/01_schema.sql</code>: crea las tablas, las reglas de seguridad y el bucket de fotos.</li>
      <li>Ejecuta <code>supabase/02_bootstrap_owner.sql</code> con tu nombre y el código de acceso que elijas.</li>
      <li>Pega la URL de tu proyecto y la clave pública <strong>anon</strong> en <code>assets/js/config.js</code>.</li>
      <li>Recarga esta página e inicia sesión con tu código de propietaria.</li>
    </ol>
    <p style="margin-top:10px;">Nunca pegues la clave <code>service_role</code> en el frontend. La clave anon pública es la única que necesita este sitio.</p>
  </div>`;
}

function renderLoginGate() {
  setGateHeading("La puerta del estudio", "para quienes hacen la magia");
  const node = document.getElementById("gateContent");
  if (!node) return;
  const previewHint = PREVIEW
    ? `<div class="admin-gate__hint"><strong>Vista previa de diseño:</strong> usa <code>FIRE-DEMO-2026</code> para abrir el estudio con datos de ejemplo temporales.</div>`
    : "";
  node.innerHTML = `<p>Esta zona está reservada para el equipo de Fire Space. Introduce tu código de acceso personal para gestionar la página de Recuerdos de Navidad.</p>
    <form id="gateLoginForm" novalidate>
      <div class="field">
        <label for="gateCode">Tu código de acceso</label>
        <div class="input-group">
          ${icon("lock", 17)}
          <input id="gateCode" type="text" inputmode="text" autocomplete="one-time-code" maxlength="64" placeholder="FIRE-XXXXX-XXXXX" spellcheck="false" autocapitalize="characters">
        </div>
      </div>
      <p class="admin-gate__error" id="gateError"></p>
      <button class="btn btn-primary btn-block" type="submit" id="gateSubmit">Abrir el estudio</button>
    </form>
    ${previewHint}`;

  const form = document.getElementById("gateLoginForm");
  const input = document.getElementById("gateCode");
  const error = document.getElementById("gateError");
  const submit = document.getElementById("gateSubmit");
  if (!form || !input || !submit) return;

  if (PREVIEW) {
    const hint = node.querySelector(".admin-gate__hint");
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
    error.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    if (input.value.replace(/[^A-Z0-9]/gi, "").length < 8) {
      error.textContent = "Introduce tu código de acceso completo para continuar.";
      input.focus();
      return;
    }
    setBusy(submit, true, "Abriendo…");
    try {
      await auth.login(input.value.trim());
      if (!auth.isAdmin) {
        toast("Ese código pertenece a una cuenta de integrante. El estudio es para el equipo de Fire Space.", {
          type: "info"
        });
        refreshGateOrApp();
        return;
      }
      toast(`Te damos la bienvenida, ${firstName(auth.member.full_name)}.`, { title: "El estudio está abierto" });
      refreshGateOrApp();
    } catch (err) {
      error.textContent = err.message || "No se pudo verificar ese código.";
      setBusy(submit, false);
      input.focus();
    }
  });

  window.setTimeout(() => input.focus(), 120);
}

function renderReservedGate() {
  setGateHeading("Una puerta para el equipo", "casi tuya");
  const node = document.getElementById("gateContent");
  if (!node) return;
  node.innerHTML = `<p>Has iniciado sesión como <strong>${escapeHtml(
    auth.member ? auth.member.full_name : "un integrante de Fire Space"
  )}</strong>, pero este estudio está reservado para el equipo de Fire Space.</p>
    <div class="admin-gate__setup">
      <p>Tu nivel de acceso actual es <strong>member</strong>. Si crees que es un error, pide a la propietaria que añada tu cuenta al equipo del estudio.</p>
    </div>
    <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap;">
      <a class="btn btn-ghost" href="index.html" style="flex:1;">Volver al sitio</a>
      <button class="btn btn-outline" type="button" id="gateReservedSignOut" style="flex:1;">Cerrar sesión</button>
    </div>`;
  const out = document.getElementById("gateReservedSignOut");
  if (out) out.addEventListener("click", signOutFlow);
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

async function signOutFlow() {
  const ok = await confirmDialog({
    title: "¿Cerrar sesión en el estudio?",
    message: "Puedes volver a entrar cuando quieras con tu código de acceso personal.",
    confirmLabel: "Cerrar sesión"
  });
  if (!ok) return;
  await auth.logout();
  state.appBooted = false;
  state.dashboard = null;
  state.contentLoaded = false;
  state.members.items = [];
  state.access.items = [];
  state.ornaments.items = [];
  state.letters.items = [];
  refreshGateOrApp();
  toast("Sesión cerrada. El estudio quedó bloqueado.", { type: "info" });
}

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

async function go(view) {
  if (!VIEW_META[view]) view = "overview";
  if (!auth.isAdmin) return;
  state.view = view;
  setActiveNav(view);
  try {
    const url = new URL(window.location.href);
    if (view === "overview") url.searchParams.delete("view");
    else url.searchParams.set("view", view);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch (error) {
    /* ignore */
  }
  const meta = VIEW_META[view];
  const title = document.getElementById("adminPageTitle");
  const subtitle = document.getElementById("adminPageSubtitle");
  if (title) title.textContent = meta.title;
  if (subtitle) subtitle.textContent = meta.subtitle;
  closeSidebar();
  window.scrollTo({ top: 0, behavior: "auto" });

  const content = document.getElementById("adminContent");
  if (!content) return;
  content.innerHTML = loadingView();

  if (view === "overview") await renderOverview();
  else if (view === "members") await renderMembers();
  else if (view === "tree") await renderTreeAdmin();
  else if (view === "letters") await renderLettersAdmin();
  else if (view === "content") await renderContentView();
  else if (view === "access") await renderAccessView();
  else if (view === "settings") renderSettingsView();
}

function setActiveNav(view) {
  $$("#adminNav [data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
}

function loadingView() {
  return `<div class="admin-view">
    <div class="skeleton" style="height:64px;border-radius:14px;margin-bottom:18px;"></div>
    <div class="stat-grid">
      ${Array.from({ length: 6 })
        .map(() => `<div class="skeleton" style="height:128px;border-radius:16px;"></div>`)
        .join("")}
    </div>
    <div class="skeleton" style="height:300px;border-radius:18px;"></div>
  </div>`;
}

function renderViewError(error, retry) {
  const content = document.getElementById("adminContent");
  if (!content) return;
  const message = error && error.message ? error.message : "Algo salió mal.";
  content.innerHTML = `<div class="empty-state" style="margin-top:30px;">
    <div class="empty-state__art">${icon("alert", 26)}</div>
    <h3>El estudio necesita un momento</h3>
    <p>${escapeHtml(message)}</p>
    <button class="btn btn-primary" type="button" id="adminRetry">Intentar de nuevo</button>
  </div>`;
  const button = document.getElementById("adminRetry");
  if (button) button.addEventListener("click", retry);
  if (error && (error.code === "session_expired" || error.code === "forbidden")) {
    auth.logout({ silent: true });
    state.appBooted = false;
    refreshGateOrApp();
  }
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

async function renderOverview() {
  try {
    const dashboard = await api.adminDashboard(auth.token);
    state.dashboard = dashboard;
    updateLetterBadge(dashboard.letters_pending);
    const content = document.getElementById("adminContent");
    if (!content) return;
    const total = Number(dashboard.total_members) || 0;
    const participants = Number(dashboard.participants) || 0;
    const percent = total ? Math.round((participants / total) * 100) : 0;
    const pending = Number(dashboard.letters_pending) || 0;
    const greeting = greetingWord();

    content.innerHTML = `<section class="admin-view">
      <div class="admin-section-head">
        <div>
          <h2>${greeting}, ${escapeHtml(firstName(auth.member.full_name))}.</h2>
          <p>Aquí está el pequeño mundo detrás de Recuerdos de Navidad: cada rostro, cada adorno, cada carta.</p>
        </div>
        <span class="chip chip--gold">${icon("calendar", 12)} ${formatDate(new Date(), {
          weekday: "long",
          day: "numeric",
          month: "long"
        })}</span>
      </div>

      <div class="stat-grid">
        ${statCard("users", total, "Integrantes", "accent")}
        ${statCard("lock", dashboard.active_codes || 0, "Cuentas activas")}
        ${statCard("image", dashboard.profiles || 0, "Perfiles con foto")}
        ${statCard("tree", dashboard.ornaments || 0, "Adornos en el árbol", "dark")}
        ${statCard("star", participants, "Integrantes que participaron")}
        ${statCard("mail", dashboard.letters_published || 0, "Cartas publicadas")}
      </div>

      <div class="dashboard-grid">
        <div class="admin-card">
          <div class="admin-card__head">
            <div><h3>El árbol, juntos</h3><p>Cuánto del equipo ya dejó un recuerdo</p></div>
            <span class="chip ${percent >= 70 ? "chip--forest" : "chip--gold"}">${percent}% del equipo</span>
          </div>
          <div class="admin-card__body">
            <div class="participation-panel">
              <div class="progress-ring" style="--value:${percent}">
                <span class="progress-ring__value">${percent}%</span>
                <span class="progress-ring__label">participaron</span>
              </div>
              <div class="participation-copy">
                <h3>${participants} de ${total} integrantes</h3>
                <p>ya colgaron un pequeño recuerdo en el árbol compartido. El árbol tiene espacio para ${
                  Number(dashboard.tree_capacity) || TREE_CAPACITY
                } adornos en total.</p>
                <a class="chip chip--ruby" href="index.html#tree" target="_blank" rel="noopener">${icon(
                  "external",
                  11
                )} Ver el árbol público</a>
              </div>
            </div>
          </div>
        </div>

        <div class="admin-card">
          <div class="admin-card__head">
            <div><h3>Últimos adornos</h3><p>Nuevas pequeñas luces en el árbol</p></div>
          </div>
          ${activityOrnaments(dashboard.recent_ornaments)}
        </div>
      </div>

      <div class="dashboard-grid" style="margin-top:18px;">
        <div class="admin-card">
          <div class="admin-card__head">
            <div><h3>Cartas que llegan</h3><p>${pending} esperando un pequeño visto bueno</p></div>
            <span class="chip ${pending ? "chip--gold" : "chip--forest"}">${pending ? "Necesita revisión" : "Todo al día"}</span>
          </div>
          ${activityLetters(dashboard.recent_letters)}
        </div>

        <div class="admin-card">
          <div class="admin-card__head">
            <div><h3>Pequeños atajos</h3><p>Algunas formas de seguir moviendo la magia</p></div>
          </div>
          <div class="quick-actions">
            <button class="btn btn-primary btn-sm" type="button" data-quick="member">${icon("plus", 13)} Añadir integrante</button>
            <button class="btn btn-outline btn-sm" type="button" data-quick="import">${icon("upload", 13)} Importar CSV</button>
            <button class="btn btn-outline btn-sm" type="button" data-quick="content">${icon("edit", 13)} Contenido de la página</button>
            <button class="btn btn-outline btn-sm" type="button" data-quick="letters">${icon("mail", 13)} Revisar cartas</button>
          </div>
          <div class="admin-card__body" style="padding-top:0;">
            <p class="hint">Todo lo que cambies aquí se guarda en la base de datos compartida. La página pública lo mostrará la próxima vez que se cargue.</p>
          </div>
        </div>
      </div>
    </section>`;

    content.querySelectorAll("[data-quick]").forEach((button) => {
      button.addEventListener("click", async () => {
        const action = button.dataset.quick;
        if (action === "member") {
          await go("members");
          openMemberEditor();
        } else if (action === "import") {
          await go("members");
          openImportModal();
        } else if (action === "content") {
          await go("content");
        } else if (action === "letters") {
          await go("letters");
        }
      });
    });
  } catch (error) {
    renderViewError(error, () => go("overview"));
  }
}

function greetingWord() {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

function statCard(iconName, value, label, variant = "") {
  return `<div class="stat-card ${variant ? `stat-card--${variant}` : ""}">
    <div class="stat-card__icon">${icon(iconName, 16)}</div>
    <div class="stat-card__value">${Number(value) || 0}</div>
    <div class="stat-card__label">${escapeHtml(label)}</div>
  </div>`;
}

function activityOrnaments(items) {
  if (!Array.isArray(items) || !items.length) {
    return `<div class="table-empty">${icon("star", 22)}<div>Todavía no hay adornos. El primero aún espera.</div></div>`;
  }
  return `<div class="activity-list">${items
    .map(
      (ornament) => `<div class="activity-item">
        <span class="activity-item__art">${ornamentMarkup(ornament.ornament_type, ornament.color || "ruby")}</span>
        <span class="activity-item__copy">
          <strong>${escapeHtml(ornament.member_name || "Integrante de Fire Space")}</strong>
          <span>${escapeHtml(ornamentLabel(ornament.ornament_type))}${
        ornament.message ? ` · ${escapeHtml(ornament.message)}` : ""
      }</span>
        </span>
        <span class="activity-item__time">${timeAgo(ornament.created_at)}</span>
      </div>`
    )
    .join("")}</div>`;
}

function activityLetters(items) {
  if (!Array.isArray(items) || !items.length) {
    return `<div class="table-empty">${icon("mail", 22)}<div>Todavía no llegaron cartas.</div></div>`;
  }
  return `<div class="activity-list">${items
    .map(
      (letter) => `<div class="activity-item">
        <span class="activity-item__art" style="display:grid;place-items:center;border-radius:50%;background:rgba(237,196,132,.24);color:var(--cherry);">${icon(
          "mail",
          16
        )}</span>
        <span class="activity-item__copy">
          <strong>${escapeHtml(letter.member_name || "Integrante de Fire Space")}</strong>
          <span>${escapeHtml(String(letter.message || "").slice(0, 92))}</span>
        </span>
        <span class="activity-item__time">${letter.published ? "Publicada" : "Pendiente"} · ${timeAgo(
        letter.updated_at
      )}</span>
      </div>`
    )
    .join("")}</div>`;
}

function updateLetterBadge(pending) {
  const badge = document.getElementById("lettersNavBadge");
  if (!badge) return;
  const count = Number(pending) || 0;
  badge.hidden = count === 0;
  badge.textContent = count > 99 ? "99+" : String(count);
}

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

async function renderMembers() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div>
        <h2>Nuestros integrantes</h2>
        <p>Añade cada rostro, mantén cálidos los recuerdos y entrega códigos de acceso personales cuando estén listos.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-outline" type="button" id="importMembersBtn">${icon("upload", 15)} Importar CSV</button>
        <button class="btn btn-primary" type="button" id="addMemberBtn">${icon("plus", 15)} Añadir integrante</button>
      </div>
    </div>
    <div class="admin-card">
      <div class="admin-toolbar" style="padding:14px 16px 0;">
        <label class="input-group">
          <span class="sr-only">Buscar integrantes</span>
          ${icon("search", 17)}
          <input type="search" id="adminMemberSearch" placeholder="Buscar integrantes…" autocomplete="off">
        </label>
        <span class="chip" id="adminMemberCount">—</span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="refreshMembers">${icon("refresh", 13)} Actualizar</button>
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Integrante</th>
              <th>Momento especial</th>
              <th>Árbol</th>
              <th>Carta</th>
              <th>Acceso</th>
              <th>Estado</th>
              <th style="text-align:right;">Acciones</th>
            </tr>
          </thead>
          <tbody id="adminMembersBody"></tbody>
        </table>
      </div>
      <div class="pagination" id="adminMembersPagination"></div>
    </div>
  </section>`;

  const search = document.getElementById("adminMemberSearch");
  if (search) {
    search.value = state.members.search;
    search.addEventListener(
      "input",
      debounce(() => {
        state.members.search = search.value.trim();
        loadAdminMembers(true);
      }, 280)
    );
  }
  document.getElementById("addMemberBtn")?.addEventListener("click", () => openMemberEditor());
  document.getElementById("importMembersBtn")?.addEventListener("click", openImportModal);
  document.getElementById("refreshMembers")?.addEventListener("click", () => loadAdminMembers(false));

  const body = document.getElementById("adminMembersBody");
  if (body) {
    body.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      const row = event.target.closest("[data-member-id]");
      if (!button || !row) return;
      const id = row.dataset.memberId;
      const name = row.dataset.memberName || "este integrante";
      if (button.dataset.action === "edit") openMemberEditor(id);
      else if (button.dataset.action === "code") openCodeModal(id, name);
      else if (button.dataset.action === "delete") deleteMember(id, name);
    });
  }

  await loadAdminMembers(true);
}

async function loadAdminMembers(reset = false) {
  const body = document.getElementById("adminMembersBody");
  if (!body) return;
  if (state.members.loading && !reset) return;
  const request = ++state.members.request;
  state.members.loading = true;
  if (reset) {
    state.members.offset = 0;
    state.members.items = [];
    body.innerHTML = skeletonRows(5);
  }
  try {
    const result = await api.adminListMembers(auth.token, {
      search: state.members.search,
      limit: PAGE_SIZE,
      offset: reset ? 0 : state.members.offset
    });
    if (request !== state.members.request) return;
    const items = result.items || [];
    state.members.total = Number(result.total) || 0;
    state.members.offset = (reset ? 0 : state.members.offset) + items.length;
    state.members.items = reset ? items : state.members.items.concat(items);
    body.innerHTML = items.map(memberRow).join("");
    if (!items.length) body.innerHTML = emptyTableRow(7, "No se encontraron integrantes. Añade el primer rostro o prueba otra búsqueda.");
    setText("adminMemberCount", `${state.members.total} ${state.members.total === 1 ? "integrante" : "integrantes"}`);
    renderPagination(document.getElementById("adminMembersPagination"), {
      total: state.members.total,
      offset: reset ? 0 : state.members.offset - items.length,
      limit: PAGE_SIZE,
      onChange: (next) => {
        state.members.offset = next;
        loadAdminMembers(false);
      }
    });
  } catch (error) {
    if (request !== state.members.request) return;
    body.innerHTML = emptyTableRow(7, error.message || "No se pudieron cargar los integrantes.");
    setText("adminMemberCount", "—");
    if (error.code === "session_expired" || error.code === "forbidden") {
      auth.logout({ silent: true });
      refreshGateOrApp();
    }
  } finally {
    if (request === state.members.request) state.members.loading = false;
  }
}

function memberRow(member) {
  const roleChip = member.admin_role
    ? `<span class="chip ${member.admin_role === "owner" ? "chip--ruby" : "chip--forest"}" style="margin-top:4px;">${
        member.admin_role === "owner" ? "Propietaria" : "Admin"
      }</span>`
    : "";
  const tree = member.on_tree
    ? `<span class="chip chip--forest">${icon("star", 10)} En el árbol</span>`
    : `<span class="table-muted">—</span>`;
  const letter = member.has_letter
    ? `<span class="chip ${member.letter_published ? "chip--gold" : ""}">${
        member.letter_published ? "Publicada" : "Pendiente"
      }</span>`
    : `<span class="table-muted">—</span>`;
  const code = !member.has_code
    ? `<span class="table-muted">Sin código</span>`
    : `<div class="table-code-stack"><span class="status ${
        member.code_active ? "status--active" : "status--off"
      }">${member.code_active ? "Activo" : "Pausado"}</span><span class="table-code">${escapeHtml(
        member.code_hint || "•••••"
      )}</span></div>`;
  return `<tr data-member-id="${escapeAttr(member.id)}" data-member-name="${escapeAttr(
    member.full_name
  )}">
    <td>
      <div class="table-member">
        <span class="table-avatar">${avatarMarkup(member.full_name, member.photo_url)}</span>
        <span class="table-member__text"><strong>${escapeHtml(
          member.full_name || "Integrante de Fire Space"
        )}</strong><span>${member.username ? "@" + escapeHtml(member.username) : "sin usuario"}</span>${roleChip}</span>
      </div>
    </td>
    <td><span class="table-muted">${escapeHtml(member.moment || "—")}</span></td>
    <td>${tree}</td>
    <td>${letter}</td>
    <td>${code}</td>
    <td><span class="status ${member.active ? "status--active" : "status--off"}">${
      member.active ? "Activo" : "Pausado"
    }</span></td>
    <td>
      <div class="table-actions">
        <button type="button" data-action="edit" aria-label="Editar a ${escapeAttr(member.full_name)}" title="Editar integrante">${icon(
          "edit",
          15
        )}</button>
        <button type="button" data-action="code" aria-label="Gestionar el código de acceso de ${escapeAttr(
          member.full_name
        )}" title="Código de acceso">${icon("lock", 15)}</button>
        <button class="is-danger" type="button" data-action="delete" aria-label="Eliminar a ${escapeAttr(
          member.full_name
        )}" title="Eliminar integrante">${icon("trash", 15)}</button>
      </div>
    </td>
  </tr>`;
}

function skeletonRows(count) {
  return Array.from({ length: count })
    .map(
      () => `<tr>${Array.from({ length: 7 })
        .map(
          () =>
            `<td><div class="skeleton" style="height:14px;border-radius:6px;width:80%;"></div></td>`
        )
        .join("")}</tr>`
    )
    .join("");
}

function emptyTableRow(cols, message) {
  return `<tr><td colspan="${cols}"><div class="table-empty">${icon(
    "info",
    22
  )}<div>${escapeHtml(message)}</div></div></td></tr>`;
}

function renderPagination(container, { total, offset, limit, onChange }) {
  if (!container) return;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.floor(offset / limit) + 1);
  container.innerHTML = `<span class="pagination-info">Página ${page} de ${pages} · ${total} ${
    total === 1 ? "registro" : "registros"
  }</span><div class="pagination-actions">
    <button class="btn btn-ghost btn-sm" type="button" data-page="prev" ${page <= 1 ? "disabled" : ""}>Anterior</button>
    <button class="btn btn-ghost btn-sm" type="button" data-page="next" ${
      page >= pages ? "disabled" : ""
    }>Siguiente</button>
  </div>`;
  container.querySelector('[data-page="prev"]')?.addEventListener("click", () => {
    if (page > 1) onChange((page - 2) * limit);
  });
  container.querySelector('[data-page="next"]')?.addEventListener("click", () => {
    if (page < pages) onChange(page * limit);
  });
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value === null || value === undefined ? "" : String(value);
}

async function deleteMember(id, name) {
  if (auth.member && id === auth.member.id) {
    toast("No puedes eliminar tu propia cuenta mientras tienes la sesión abierta.", { type: "info" });
    return;
  }
  const ok = await confirmDialog({
    title: "¿Eliminar a este integrante?",
    message: `${name} se eliminará de la galería, del árbol y de las cartas. Su código de acceso dejará de funcionar. Esta acción no se puede deshacer.`,
    confirmLabel: "Eliminar integrante",
    danger: true
  });
  if (!ok) return;
  try {
    await api.adminDeleteMember(auth.token, id);
    toast(`${name} fue eliminado.`, { type: "info" });
    await loadAdminMembers(false);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudo eliminar a ese integrante.", { type: "error" });
  }
}

async function refreshDashboardSilently() {
  try {
    state.dashboard = await api.adminDashboard(auth.token);
    updateLetterBadge(state.dashboard.letters_pending);
  } catch (error) {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Member editor                                                       */
/* ------------------------------------------------------------------ */

async function openMemberEditor(id = null) {
  let member = null;
  if (id) {
    try {
      member = await api.adminGetMember(auth.token, id);
    } catch (error) {
      toast(error.message || "No se pudo cargar ese integrante.", { type: "error" });
      return;
    }
  }

  let photoUrl = member ? member.photo_url || "" : "";
  const modal = openModal({
    size: "lg",
    eyebrow: member ? "Perfil de integrante" : "Un rostro nuevo",
    title: member ? "Editar integrante" : "Añadir integrante",
    content: `<div class="editor-grid">
      <div>
        <div class="form-section">
          <div class="form-section__title">${icon("user", 13)} La persona</div>
          <div class="field">
            <label for="memberName">Nombre completo *</label>
            <input id="memberName" type="text" maxlength="120" value="${escapeAttr(
              member ? member.full_name : ""
            )}" placeholder="p. ej. Camila Ríos">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="memberUsername">Usuario</label>
              <input id="memberUsername" type="text" maxlength="40" value="${escapeAttr(
                member && member.username ? member.username : ""
              )}" placeholder="camila">
            </div>
            <div class="field">
              <label for="memberActive">Estado del perfil</label>
              <label class="switch" for="memberActive">
                <input id="memberActive" type="checkbox" ${!member || member.active ? "checked" : ""}>
                Visible en la galería
              </label>
            </div>
          </div>
        </div>
        <div class="form-section">
          <div class="form-section__title">${icon("star", 13)} El recuerdo</div>
          <div class="field">
            <label for="memberMoment">Momento especial</label>
            <input id="memberMoment" type="text" maxlength="160" value="${escapeAttr(
              member ? member.moment || "" : ""
            )}" placeholder="La noche de la primera nieve">
          </div>
          <div class="field">
            <label for="memberDescription">Unas palabras</label>
            <textarea id="memberDescription" maxlength="600" rows="4" placeholder="Una breve descripción de su historia en Fire Space…">${escapeHtml(
              member ? member.description || "" : ""
            )}</textarea>
          </div>
        </div>
        <p class="field-error" id="memberError"></p>
      </div>
      <aside class="photo-editor">
        <div class="photo-preview" id="memberPhotoPreview">${avatarMarkup(
          member ? member.full_name : "",
          photoUrl
        )}</div>
        <div class="photo-actions">
          <button class="btn btn-ghost btn-sm" type="button" id="uploadMemberPhoto">${icon(
            "upload",
            13
          )} Subir foto</button>
          <button class="btn btn-ghost btn-sm" type="button" id="removeMemberPhoto">Quitar</button>
          <input type="file" id="memberPhotoFile" accept="image/jpeg,image/png,image/webp" hidden>
        </div>
        <div class="upload-progress" id="memberUploadProgress" hidden><span></span></div>
        <div class="field">
          <label for="memberPhotoUrl">O pega una URL de imagen</label>
          <input id="memberPhotoUrl" type="url" value="${escapeAttr(photoUrl)}" placeholder="https://…">
        </div>
        <p class="hint">JPG, PNG o WebP. Las imágenes se redimensionan antes de subirse. Una foto cuadrada o vertical se ve mejor.</p>
      </aside>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-member-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-member-save>${
      member ? "Guardar cambios" : "Añadir integrante"
    }</button>`
  });

  const nameInput = modal.panel.querySelector("#memberName");
  const username = modal.panel.querySelector("#memberUsername");
  const moment = modal.panel.querySelector("#memberMoment");
  const description = modal.panel.querySelector("#memberDescription");
  const active = modal.panel.querySelector("#memberActive");
  const photoInput = modal.panel.querySelector("#memberPhotoUrl");
  const preview = modal.panel.querySelector("#memberPhotoPreview");
  const file = modal.panel.querySelector("#memberPhotoFile");
  const upload = modal.panel.querySelector("#uploadMemberPhoto");
  const remove = modal.panel.querySelector("#removeMemberPhoto");
  const progress = modal.panel.querySelector("#memberUploadProgress");
  const errorNode = modal.panel.querySelector("#memberError");
  const save = modal.panel.querySelector("[data-member-save]");
  const cancel = modal.panel.querySelector("[data-member-cancel]");

  const updatePreview = () => {
    preview.innerHTML = avatarMarkup(nameInput.value.trim() || "Integrante de Fire Space", photoUrl);
  };

  nameInput.addEventListener("input", updatePreview);
  photoInput.addEventListener(
    "input",
    debounce(() => {
      photoUrl = photoInput.value.trim();
      updatePreview();
    }, 300)
  );
  remove.addEventListener("click", () => {
    photoUrl = "";
    photoInput.value = "";
    updatePreview();
  });
  upload.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const chosen = file.files && file.files[0];
    if (!chosen) return;
    errorNode.textContent = "";
    setBusy(upload, true, "Subiendo…");
    if (progress) {
      progress.hidden = false;
      progress.querySelector("span").style.width = "12%";
    }
    try {
      const url = await api.uploadImage(auth.token, chosen, (percent) => {
        if (progress) progress.querySelector("span").style.width = `${percent}%`;
      });
      photoUrl = url;
      photoInput.value = url;
      updatePreview();
      toast("La foto está lista.");
    } catch (err) {
      errorNode.textContent = err.message || "No se pudo subir la foto.";
    } finally {
      setBusy(upload, false);
      if (progress) window.setTimeout(() => (progress.hidden = true), 600);
      file.value = "";
    }
  });
  cancel.addEventListener("click", () => modal.close());

  save.addEventListener("click", async () => {
    errorNode.textContent = "";
    const payload = {
      full_name: nameInput.value.trim(),
      username: username.value.trim().toLowerCase(),
      photo_url: photoUrl,
      moment: moment.value.trim(),
      description: description.value.trim(),
      active: active.checked
    };
    if (!payload.full_name) {
      errorNode.textContent = "El nombre es obligatorio.";
      nameInput.focus();
      return;
    }
    setBusy(save, true, "Guardando…");
    try {
      const result = await api.adminSaveMember(auth.token, id, payload);
      modal.close();
      toast(member ? "Integrante actualizado." : "Integrante añadido a la galería.");
      await loadAdminMembers(true);
      if (state.dashboard) await refreshDashboardSilently();
      if (!member) {
        const newId = result && (result.id || result.member_id);
        if (newId) {
          window.setTimeout(
            () => openCodeModal(newId, result.full_name || payload.full_name, { justCreated: true }),
            250
          );
        }
      }
    } catch (err) {
      errorNode.textContent = err.message || "No se pudo guardar ese integrante.";
      setBusy(save, false);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Access codes                                                        */
/* ------------------------------------------------------------------ */

async function openCodeModal(id, name, options = {}) {
  let member = null;
  try {
    member = await api.adminGetMember(auth.token, id);
  } catch (error) {
    toast(error.message || "No se pudieron cargar los datos de acceso.", { type: "error" });
    return;
  }
  if (!member) {
    toast("No se encontró ese integrante.", { type: "error" });
    return;
  }

  let current = {
    hasCode: Boolean(member.has_code),
    active: Boolean(member.code_active),
    hint: member.code_hint || ""
  };

  const modal = openModal({
    size: "md",
    eyebrow: "Acceso personal",
    title: `Acceso de ${member.full_name}`,
    content: `<div>
      ${
        options.justCreated
          ? `<p class="code-warning" style="margin-bottom:14px;">${icon(
              "star",
              14
            )} Se creó el perfil del integrante. El último paso es su código de acceso personal.</p>`
          : ""
      }
      <div class="workspace__hello" style="padding-bottom:14px;">
        <span class="workspace__avatar">${avatarMarkup(member.full_name, member.photo_url)}</span>
        <div><h3 style="font-size:1.8rem;">${escapeHtml(member.full_name)}</h3><p style="font-family:var(--sans);font-size:10px;color:var(--ink-muted);letter-spacing:.08em;text-transform:uppercase;">${
          member.username ? "@" + escapeHtml(member.username) : "sin usuario"
        }</p></div>
      </div>
      <div id="codeCurrent">${codeStatusMarkup(current)}</div>
      <div id="newCodeArea" style="margin-top:14px;"></div>
      <div class="code-warning" style="margin-top:14px;">${icon(
        "info",
        14
      )}<span>Los códigos se guardan como hashes seguros, así que el código completo se muestra una sola vez. Si se pierde, genera uno nuevo. Al generar uno nuevo, el anterior deja de funcionar de inmediato.</span></div>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-code-close>Cerrar</button><button class="btn btn-outline" type="button" data-code-toggle>${
      current.hasCode && current.active ? "Pausar acceso" : "Activar acceso"
    }</button><button class="btn btn-primary" type="button" data-code-generate>Regenerar código</button>`
  });

  const statusNode = modal.panel.querySelector("#codeCurrent");
  const newArea = modal.panel.querySelector("#newCodeArea");
  const toggle = modal.panel.querySelector("[data-code-toggle]");
  const generate = modal.panel.querySelector("[data-code-generate]");
  const close = modal.panel.querySelector("[data-code-close]");
  close.addEventListener("click", () => modal.close());

  const refreshStatus = () => {
    statusNode.innerHTML = codeStatusMarkup(current);
    toggle.textContent = current.hasCode && current.active ? "Pausar acceso" : "Activar acceso";
    toggle.hidden = !current.hasCode;
    generate.textContent = current.hasCode ? "Regenerar código" : "Generar código";
  };
  refreshStatus();
  if (!current.hasCode) {
    toggle.hidden = true;
    generate.textContent = "Generar código";
  }

  generate.addEventListener("click", async () => {
    if (current.hasCode) {
      const ok = await confirmDialog({
        title: "¿Generar un código nuevo?",
        message: "El código actual dejará de funcionar de inmediato. Asegúrate de que el integrante sepa que le llegará uno nuevo.",
        confirmLabel: "Generar código nuevo",
        danger: true
      });
      if (!ok) return;
    }
    setBusy(generate, true, "Generando…");
    try {
      const result = await api.adminGenerateCode(auth.token, id);
      const code = result && result.code;
      if (!code) throw new Error("No se pudo generar el código.");
      current = { hasCode: true, active: true, hint: `FIRE-•••••-${code.slice(-4)}` };
      refreshStatus();
      newArea.innerHTML = `<div class="code-box"><code>${escapeHtml(
        code
      )}</code><button class="icon-btn" type="button" data-copy-code aria-label="Copiar código">${icon(
        "copy",
        16
      )}</button><button class="icon-btn" type="button" data-download-code aria-label="Descargar código">${icon(
        "download",
        16
      )}</button></div><p class="hint" style="margin-top:8px;">Guarda este código ahora. No se volverá a mostrar.</p>`;
      const copy = newArea.querySelector("[data-copy-code]");
      const download = newArea.querySelector("[data-download-code]");
      if (copy)
        copy.addEventListener("click", async () => {
          const ok = await copyText(code);
          toast(ok ? "Código copiado." : "Selecciona el código y cópialo manualmente.", {
            type: ok ? "success" : "info"
          });
        });
      if (download)
        download.addEventListener("click", () => {
          downloadFile(
            `fire-space-code-${(member.username || member.full_name).replace(/\s+/g, "-").toLowerCase()}.txt`,
            `FIRE SPACE — Recuerdos de Navidad\nCódigo de acceso personal de ${member.full_name}\n\n${code}\n\nMantén este código en privado. Sirve para iniciar sesión como este integrante.\n`,
            "text/plain;charset=utf-8"
          );
        });
      toast("Un nuevo código de acceso está listo.", { title: "Código generado" });
      await loadAdminMembers(false);
      if (state.view === "access") await loadAccessMembers(false);
    } catch (error) {
      toast(error.message || "No se pudo generar el código.", { type: "error" });
    } finally {
      setBusy(generate, false);
    }
  });

  toggle.addEventListener("click", async () => {
    if (!current.hasCode) return;
    const next = !current.active;
    if (!next) {
      const ok = await confirmDialog({
        title: "¿Pausar este acceso?",
        message: "El integrante cerrará su sesión y no podrá entrar hasta que se reactive el acceso.",
        confirmLabel: "Pausar acceso",
        danger: true
      });
      if (!ok) return;
    }
    setBusy(toggle, true, "Actualizando…");
    try {
      await api.adminSetCodeActive(auth.token, id, next);
      current.active = next;
      refreshStatus();
      toast(next ? "Acceso activado." : "Acceso pausado.", { type: "info" });
      await loadAdminMembers(false);
      if (state.view === "access") await loadAccessMembers(false);
    } catch (error) {
      toast(error.message || "No se pudo actualizar el acceso.", { type: "error" });
    } finally {
      setBusy(toggle, false);
    }
  });

  if (options.justCreated && !current.hasCode) {
    window.setTimeout(() => generate.click(), 420);
  }
}

function codeStatusMarkup(current) {
  if (!current.hasCode) {
    return `<div class="code-warning">${icon(
      "lock",
      14
    )}<span>Este integrante todavía no tiene un código personal. Genera uno para que pueda entrar.</span></div>`;
  }
  return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px;border:1px solid var(--line);border-radius:12px;background:rgba(255,250,241,.6);">
    <span class="status ${current.active ? "status--active" : "status--off"}">${
      current.active ? "Activo" : "Pausado"
    }</span>
    <span class="table-code">${escapeHtml(current.hint || "FIRE-•••••-••••")}</span>
    <span class="hint" style="margin-left:auto;">código completo oculto por seguridad</span>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

function openImportModal() {
  state.importRows = [];
  state.importResults = [];
  const modal = openModal({
    size: "lg",
    eyebrow: "Trae a todo el equipo",
    title: "Importar integrantes desde CSV",
    content: `<div id="importStep">
      <p class="lede" style="font-size:13px;margin-bottom:18px;">Sube un CSV con tu lista de integrantes. Las columnas pueden ir en cualquier orden. Solo <strong>full_name</strong> es obligatorio.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn btn-ghost btn-sm" type="button" id="downloadTemplate">${icon("download", 13)} Descargar plantilla CSV</button>
        <span class="chip">full_name · username · moment · description · photo_url · active</span>
      </div>
      <div class="import-drop" id="importDrop" role="button" tabindex="0">
        ${icon("upload", 28)}
        <strong>Suelta tu CSV aquí</strong>
        <span>o haz clic para elegir un archivo · se recomienda UTF-8</span>
        <input type="file" id="csvFile" accept=".csv,text/csv" hidden>
      </div>
      <div id="importPreviewArea" style="margin-top:16px;"></div>
      <label class="checkbox" style="margin-top:14px;"><input type="checkbox" id="generateCodes" checked> Generar un código de acceso personal para cada integrante nuevo</label>
      <p class="hint" style="margin-top:6px;">Los códigos generados se muestran una sola vez después de la importación. Descarga el archivo de resultados antes de cerrar.</p>
      <div id="importResultsArea" style="margin-top:14px;"></div>
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-import-cancel>Cerrar</button><button class="btn btn-primary" type="button" data-import-run disabled>Importar integrantes</button>`
  });

  const drop = modal.panel.querySelector("#importDrop");
  const fileInput = modal.panel.querySelector("#csvFile");
  const previewArea = modal.panel.querySelector("#importPreviewArea");
  const resultsArea = modal.panel.querySelector("#importResultsArea");
  const generateCodes = modal.panel.querySelector("#generateCodes");
  const run = modal.panel.querySelector("[data-import-run]");
  const cancel = modal.panel.querySelector("[data-import-cancel]");
  cancel.addEventListener("click", () => modal.close());

  modal.panel.querySelector("#downloadTemplate").addEventListener("click", () => {
    downloadFile("fire-space-members-template.csv", memberTemplateCsv(), "text/csv;charset=utf-8");
  });

  const openFile = () => fileInput.click();
  drop.addEventListener("click", openFile);
  drop.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFile();
    }
  });
  ["dragenter", "dragover"].forEach((type) =>
    drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.add("is-over");
    })
  );
  ["dragleave", "drop"].forEach((type) =>
    drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.remove("is-over");
    })
  );
  drop.addEventListener("drop", (event) => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) readCsvFile(file);
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) readCsvFile(file);
  });

  async function readCsvFile(file) {
    if (!/\.csv$/i.test(file.name) && file.type && !/csv|text\/plain/i.test(file.type)) {
      toast("Elige un archivo .csv.", { type: "error" });
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      const rows = parsed.rows.filter((row) =>
        Object.keys(row).some((key) => String(row[key] || "").trim())
      );
      if (!rows.length) {
        previewArea.innerHTML = `<div class="code-warning">${icon(
          "alert",
          14
        )}<span>Ese archivo no contenía filas. Comprueba que la primera línea tenga los nombres de las columnas.</span></div>`;
        run.disabled = true;
        return;
      }
      state.importRows = rows
        .map((row) => {
          const activeRaw = String(row.active || "").trim().toLowerCase();
          return {
            full_name: String(row.full_name || "").trim(),
            username: String(row.username || "").trim().toLowerCase(),
            moment: String(row.moment || "").trim(),
            description: String(row.description || "").trim(),
            photo_url: String(row.photo_url || "").trim(),
            active: !["false", "0", "no", "inactive", "paused"].includes(activeRaw)
          };
        })
        .filter((row) => row.full_name || row.username || row.moment || row.description);
      const invalid = state.importRows.filter((row) => !row.full_name).length;
      const valid = state.importRows.length - invalid;
      previewArea.innerHTML = `<div class="import-summary">
        <span class="chip chip--forest">${valid} listos</span>
        ${invalid ? `<span class="chip" style="color:#9a1c24;">${invalid} sin nombre</span>` : ""}
        <span class="chip chip--muted">${parsed.headers.length} columnas encontradas</span>
      </div>
      <div class="import-preview"><table><thead><tr><th>Nombre completo</th><th>Usuario</th><th>Momento</th><th>Foto</th><th>Activo</th></tr></thead><tbody>
        ${state.importRows
          .slice(0, 6)
          .map(
            (row) => `<tr><td>${escapeHtml(row.full_name || "—")}</td><td>${escapeHtml(
              row.username || "—"
            )}</td><td>${escapeHtml(row.moment || "—")}</td><td>${row.photo_url ? "sí" : "—"}</td><td>${
              row.active ? "sí" : "no"
            }</td></tr>`
          )
          .join("")}
      </tbody></table></div>
      ${state.importRows.length > 6 ? `<p class="hint" style="margin-top:8px;">Mostrando las primeras 6 de ${state.importRows.length} filas.</p>` : ""}`;
      run.disabled = valid === 0;
    } catch (error) {
      toast("No se pudo leer ese CSV. Revisa el archivo e inténtalo de nuevo.", { type: "error" });
    }
  }

  run.addEventListener("click", async () => {
    const validRows = state.importRows
      .map((row, index) => ({ ...row, _index: index }))
      .filter((row) => row.full_name);
    if (!validRows.length) return;
    const withCodes = generateCodes.checked;
    setBusy(run, true, "Importando…");
    resultsArea.innerHTML = `<div class="code-warning">${icon(
      "clock",
      14
    )}<span>Importando ${validRows.length} integrantes, un pasito a la vez…</span></div>`;
    const results = [];
    const batchSize = 25;
    try {
      for (let i = 0; i < validRows.length; i += batchSize) {
        const batch = validRows.slice(i, i + batchSize).map((row) => ({
          ...row,
          generate_code: withCodes
        }));
        const response = await api.adminImportMembers(auth.token, batch);
        const batchResults = response && Array.isArray(response.results) ? response.results : [];
        batchResults.forEach((result) => {
          const validPosition = i + (Number(result.row) || 1) - 1;
          const source = validRows[validPosition] || {};
          results.push({ ...result, originalIndex: source._index });
        });
        resultsArea.innerHTML = `<div class="code-warning">${icon(
          "clock",
          14
        )}<span>Importados ${Math.min(i + batchSize, validRows.length)} de ${validRows.length}…</span></div>`;
      }
      state.importResults = results;
      const ok = results.filter((result) => result.ok);
      const failed = results.filter((result) => !result.ok);
      resultsArea.innerHTML = `<div class="import-summary">
        <span class="chip chip--forest">${ok.length} añadidos</span>
        ${failed.length ? `<span class="chip" style="color:#9a1c24;">${failed.length} necesitan atención</span>` : ""}
        ${withCodes ? `<span class="chip chip--gold">${ok.filter((r) => r.code).length} códigos generados</span>` : ""}
      </div>
      <div class="import-results">
        ${results
          .map((result) => {
            const row = state.importRows[result.originalIndex] || {};
            return `<div class="import-result ${result.ok ? "" : "is-error"}">
              <span>${result.ok ? icon("check", 14) : icon("alert", 14)}</span>
              <span><strong>${escapeHtml(row.full_name || result.name || `Fila ${result.row}`)}</strong>${
                result.code ? ` · <code>${escapeHtml(result.code)}</code>` : ""
              }${result.error ? ` · ${escapeHtml(result.error)}` : ""}</span>
            </div>`;
          })
          .join("")}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
        <button class="btn btn-ghost btn-sm" type="button" id="downloadImportResults">${icon(
          "download",
          13
        )} Descargar resultados${withCodes ? " y códigos" : ""}</button>
        <button class="btn btn-primary btn-sm" type="button" id="importDone">Listo</button>
      </div>`;
      run.hidden = true;
      modal.panel.querySelector("#downloadImportResults").addEventListener("click", downloadImportResults);
      modal.panel.querySelector("#importDone").addEventListener("click", () => modal.close());
      toast(`${ok.length} integrantes añadidos.`, { title: "El equipo está creciendo" });
      await loadAdminMembers(true);
      if (state.dashboard) await refreshDashboardSilently();
    } catch (error) {
      resultsArea.innerHTML = `<div class="code-warning">${icon(
        "alert",
        14
      )}<span>${escapeHtml(error.message || "La importación se detuvo de forma inesperada.")}</span></div>`;
      setBusy(run, false);
    }
  });
}

function downloadImportResults() {
  const rows = state.importResults.map((result) => {
    const row = state.importRows[result.originalIndex] || {};
    return {
      full_name: row.full_name || result.name || "",
      username: row.username || result.username || "",
      access_code: result.code || "",
      status: result.ok ? "importado" : "error",
      error: result.error || ""
    };
  });
  const csv = toCsv(["full_name", "username", "access_code", "status", "error"], rows);
  downloadFile("fire-space-import-results.csv", csv, "text/csv;charset=utf-8");
  toast("Resultados descargados. Guarda los códigos en un lugar seguro.", { type: "info" });
}

/* ------------------------------------------------------------------ */
/* Tree admin                                                          */
/* ------------------------------------------------------------------ */

async function renderTreeAdmin() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  try {
    if (!state.contentLoaded) {
      state.content = normalizeContent(await api.getContent());
      state.contentLoaded = true;
    }
  } catch (error) {
    /* The page content is not essential for this view. */
  }
  const star = state.content.star || {};
  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div>
        <h2>El árbol compartido</h2>
        <p>Cada adorno pertenece a un integrante. La estrella de la cima pertenece a la propietaria.</p>
      </div>
      <a class="btn btn-outline" href="index.html#tree" target="_blank" rel="noopener">${icon(
        "external",
        14
      )} Ver el árbol público</a>
    </div>

    <div class="admin-card" style="margin-bottom:18px;">
      <div class="admin-card__head">
        <div><h3>La primera estrella</h3><p>${auth.isOwner ? "Solo tú puedes editar este mensaje" : "Solo propietaria — visible para todos"}</p></div>
        <span class="chip ${auth.isOwner ? "chip--gold" : "chip--muted"}">${icon("lock", 11)} ${
    auth.isOwner ? "Propietaria" : "Solo lectura"
  }</span>
      </div>
      <div class="admin-card__body">
        <div class="field-row">
          <div class="field">
            <label for="starTitle">Título de la estrella</label>
            <input id="starTitle" type="text" maxlength="120" value="${escapeAttr(
              star.title || "La primera luz"
            )}" ${auth.isOwner ? "" : "disabled"}>
          </div>
          <div class="field">
            <label for="starSign">Una pequeña nota</label>
            <input type="text" value="Colocada con cariño por la propietaria de Fire Space" disabled>
          </div>
        </div>
        <div class="field">
          <label for="starMessage">Mensaje de la estrella</label>
          <textarea id="starMessage" rows="3" maxlength="800" ${auth.isOwner ? "" : "disabled"}>${escapeHtml(
            star.message || ""
          )}</textarea>
        </div>
        ${
          auth.isOwner
            ? `<button class="btn btn-primary btn-sm" type="button" id="saveStar">${icon(
                "check",
                13
              )} Guardar la estrella</button>`
            : `<p class="hint">La estrella es un recuerdo exclusivo de la propietaria. Puedes verla en el árbol público, pero no cambiarla ni quitarla.</p>`
        }
      </div>
    </div>

    <div class="admin-card">
      <div class="admin-toolbar" style="padding:14px 16px 0;">
        <label class="input-group">
          <span class="sr-only">Buscar adornos</span>
          ${icon("search", 17)}
          <input type="search" id="adminOrnamentSearch" placeholder="Buscar adornos…" autocomplete="off">
        </label>
        <span class="chip" id="adminOrnamentCount">—</span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="refreshOrnaments">${icon("refresh", 13)} Actualizar</button>
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Integrante</th><th>Adorno</th><th>Mensaje</th><th>Colgado desde</th><th style="text-align:right;">Acciones</th></tr></thead>
          <tbody id="adminOrnamentsBody"></tbody>
        </table>
      </div>
      <div class="pagination" id="adminOrnamentsPagination"></div>
    </div>
  </section>`;

  const starSave = document.getElementById("saveStar");
  if (starSave) {
    starSave.addEventListener("click", async () => {
      const title = document.getElementById("starTitle").value.trim();
      const message = document.getElementById("starMessage").value.trim();
      if (!title || !message) {
        toast("Dale a la estrella un título y un mensaje antes de guardar.", { type: "info" });
        return;
      }
      setBusy(starSave, true, "Guardando…");
      try {
        const saved = await api.adminUpdateStar(auth.token, { title, message });
        state.content.star = saved || { title, message };
        toast("La primera estrella se actualizó.");
      } catch (error) {
        toast(error.message || "No se pudo guardar la estrella.", { type: "error" });
      } finally {
        setBusy(starSave, false);
      }
    });
  }

  const search = document.getElementById("adminOrnamentSearch");
  if (search) {
    search.value = state.ornaments.search;
    search.addEventListener(
      "input",
      debounce(() => {
        state.ornaments.search = search.value.trim();
        loadAdminOrnaments(true);
      }, 280)
    );
  }
  document.getElementById("refreshOrnaments")?.addEventListener("click", () => loadAdminOrnaments(false));
  const body = document.getElementById("adminOrnamentsBody");
  if (body) {
    body.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      const row = event.target.closest("[data-ornament-id]");
      if (!button || !row) return;
      if (button.dataset.action === "delete") {
        deleteOrnament(row.dataset.ornamentId, row.dataset.memberName || "este integrante");
      }
    });
  }
  await loadAdminOrnaments(true);
}

async function loadAdminOrnaments(reset = false) {
  const body = document.getElementById("adminOrnamentsBody");
  if (!body) return;
  if (state.ornaments.loading && !reset) return;
  const request = ++state.ornaments.request;
  state.ornaments.loading = true;
  if (reset) {
    state.ornaments.offset = 0;
    state.ornaments.items = [];
    body.innerHTML = skeletonRows(4);
  }
  try {
    const result = await api.adminListOrnaments(auth.token, {
      search: state.ornaments.search,
      limit: 24,
      offset: reset ? 0 : state.ornaments.offset
    });
    if (request !== state.ornaments.request) return;
    const items = result.items || [];
    state.ornaments.total = Number(result.total) || 0;
    state.ornaments.offset = (reset ? 0 : state.ornaments.offset) + items.length;
    state.ornaments.items = reset ? items : state.ornaments.items.concat(items);
    body.innerHTML = items
      .map(
        (ornament) => `<tr data-ornament-id="${escapeAttr(ornament.id)}" data-member-name="${escapeAttr(
          ornament.member_name || ""
        )}">
          <td><div class="table-member">
            <span class="table-avatar">${avatarMarkup(ornament.member_name, ornament.member_photo)}</span>
            <span class="table-member__text"><strong>${escapeHtml(
              ornament.member_name || "Integrante de Fire Space"
            )}</strong><span>${ornament.member_username ? "@" + escapeHtml(ornament.member_username) : ""}</span></span>
          </div></td>
          <td><div style="display:flex;align-items:center;gap:8px;"><span style="width:34px;height:34px;">${ornamentMarkup(
            ornament.ornament_type,
            ornament.color || "ruby"
          )}</span><span class="table-muted">${escapeHtml(ornamentLabel(ornament.ornament_type))}</span></div></td>
          <td><p class="table-message">${escapeHtml(ornament.message || "Un pequeño recuerdo silencioso.")}</p></td>
          <td><span class="table-muted">${formatDate(ornament.created_at, {
            day: "numeric",
            month: "short",
            year: "numeric"
          })}</span></td>
          <td><div class="table-actions"><button class="is-danger" type="button" data-action="delete" title="Quitar adorno" aria-label="Quitar adorno">${icon(
            "trash",
            15
          )}</button></div></td>
        </tr>`
      )
      .join("");
    if (!items.length) body.innerHTML = emptyTableRow(5, "No se encontraron adornos. El árbol espera su primer recuerdo.");
    setText("adminOrnamentCount", `${state.ornaments.total} ${state.ornaments.total === 1 ? "adorno" : "adornos"}`);
    renderPagination(document.getElementById("adminOrnamentsPagination"), {
      total: state.ornaments.total,
      offset: reset ? 0 : state.ornaments.offset - items.length,
      limit: 24,
      onChange: (next) => {
        state.ornaments.offset = next;
        loadAdminOrnaments(false);
      }
    });
  } catch (error) {
    body.innerHTML = emptyTableRow(5, error.message || "No se pudieron cargar los adornos.");
    if (error.code === "session_expired" || error.code === "forbidden") {
      auth.logout({ silent: true });
      refreshGateOrApp();
    }
  } finally {
    if (request === state.ornaments.request) state.ornaments.loading = false;
  }
}

async function deleteOrnament(id, name) {
  const ok = await confirmDialog({
    title: "¿Quitar este adorno?",
    message: `El adorno de ${name} dejará el árbol. Después podrá colocar uno nuevo.`,
    confirmLabel: "Quitar adorno",
    danger: true
  });
  if (!ok) return;
  try {
    await api.adminDeleteOrnament(auth.token, id);
    toast("El adorno fue quitado.", { type: "info" });
    await loadAdminOrnaments(false);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudo quitar el adorno.", { type: "error" });
  }
}

/* ------------------------------------------------------------------ */
/* Letters admin                                                       */
/* ------------------------------------------------------------------ */

async function renderLettersAdmin() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div>
        <h2>Cartas especiales</h2>
        <p>Lee lo que escribió el equipo, apruébalo para el muro o escribe una carta en nombre de alguien.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-outline" type="button" id="publishAllLetters">${icon("check", 14)} Publicar todas las pendientes</button>
        <button class="btn btn-primary" type="button" id="newLetterBtn">${icon("plus", 14)} Nueva carta</button>
      </div>
    </div>
    <div class="admin-card">
      <div class="admin-toolbar" style="padding:14px 16px 0;">
        <label class="input-group">
          <span class="sr-only">Buscar cartas</span>
          ${icon("search", 17)}
          <input type="search" id="adminLetterSearch" placeholder="Buscar cartas…" autocomplete="off">
        </label>
        <select id="adminLetterStatus" class="input" style="max-width:170px;min-height:42px;border-radius:999px;padding:8px 14px;font-size:12px;">
          <option value="all">Todas las cartas</option>
          <option value="published">Publicadas</option>
          <option value="pending">Esperando</option>
        </select>
        <span class="chip" id="adminLetterCount">—</span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="refreshLetters">${icon("refresh", 13)} Actualizar</button>
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Integrante</th><th>Carta</th><th>Estado</th><th>Última actualización</th><th style="text-align:right;">Acciones</th></tr></thead>
          <tbody id="adminLettersBody"></tbody>
        </table>
      </div>
      <div class="pagination" id="adminLettersPagination"></div>
    </div>
  </section>`;

  const search = document.getElementById("adminLetterSearch");
  if (search) {
    search.value = state.letters.search;
    search.addEventListener(
      "input",
      debounce(() => {
        state.letters.search = search.value.trim();
        loadAdminLetters(true);
      }, 280)
    );
  }
  const status = document.getElementById("adminLetterStatus");
  if (status) {
    status.value = state.letters.status;
    status.addEventListener("change", () => {
      state.letters.status = status.value;
      loadAdminLetters(true);
    });
  }
  document.getElementById("refreshLetters")?.addEventListener("click", () => loadAdminLetters(false));
  document.getElementById("newLetterBtn")?.addEventListener("click", () => openAdminLetterEditor(null));
  document.getElementById("publishAllLetters")?.addEventListener("click", publishAllLetters);

  const body = document.getElementById("adminLettersBody");
  if (body) {
    body.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      const row = event.target.closest("[data-letter-id]");
      if (!button || !row) return;
      const letter = state.letters.items.find((item) => item.id === row.dataset.letterId);
      if (!letter) return;
      if (button.dataset.action === "edit") openAdminLetterEditor(letter);
      else if (button.dataset.action === "delete") deleteLetter(letter);
      else if (button.dataset.action === "toggle") toggleLetter(letter);
    });
  }
  await loadAdminLetters(true);
}

async function loadAdminLetters(reset = false) {
  const body = document.getElementById("adminLettersBody");
  if (!body) return;
  if (state.letters.loading && !reset) return;
  const request = ++state.letters.request;
  state.letters.loading = true;
  if (reset) {
    state.letters.offset = 0;
    state.letters.items = [];
    body.innerHTML = skeletonRows(4);
  }
  try {
    const result = await api.adminListLetters(auth.token, {
      search: state.letters.search,
      status: state.letters.status,
      limit: PAGE_SIZE,
      offset: reset ? 0 : state.letters.offset
    });
    if (request !== state.letters.request) return;
    const items = result.items || [];
    state.letters.total = Number(result.total) || 0;
    state.letters.offset = (reset ? 0 : state.letters.offset) + items.length;
    state.letters.items = reset ? items : state.letters.items.concat(items);
    body.innerHTML = items
      .map(
        (letter) => `<tr data-letter-id="${escapeAttr(letter.id)}">
          <td><div class="table-member">
            <span class="table-avatar">${avatarMarkup(letter.member_name, letter.member_photo)}</span>
            <span class="table-member__text"><strong>${escapeHtml(
              letter.member_name || "Integrante de Fire Space"
            )}</strong><span>${letter.member_username ? "@" + escapeHtml(letter.member_username) : ""}</span></span>
          </div></td>
          <td><p class="table-message">${escapeHtml(String(letter.message || "").slice(0, 150))}</p></td>
          <td><span class="status ${letter.published ? "status--active" : "status--pending"}">${
            letter.published ? "Publicada" : "Esperando"
          }</span></td>
          <td><span class="table-muted">${timeAgo(letter.updated_at)}</span></td>
          <td><div class="table-actions">
            <button type="button" data-action="edit" title="Editar carta" aria-label="Editar carta">${icon("edit", 15)}</button>
            <button type="button" data-action="toggle" title="${letter.published ? "Despublicar" : "Publicar"}" aria-label="${
              letter.published ? "Despublicar" : "Publicar"
            }">${icon(letter.published ? "eyeOff" : "check", 15)}</button>
            <button class="is-danger" type="button" data-action="delete" title="Eliminar carta" aria-label="Eliminar carta">${icon(
              "trash",
              15
            )}</button>
          </div></td>
        </tr>`
      )
      .join("");
    if (!items.length) body.innerHTML = emptyTableRow(5, "Todavía no hay cartas aquí. Se puede escribir una nueva en cualquier momento.");
    setText("adminLetterCount", `${state.letters.total} ${state.letters.total === 1 ? "carta" : "cartas"}`);
    renderPagination(document.getElementById("adminLettersPagination"), {
      total: state.letters.total,
      offset: reset ? 0 : state.letters.offset - items.length,
      limit: PAGE_SIZE,
      onChange: (next) => {
        state.letters.offset = next;
        loadAdminLetters(false);
      }
    });
  } catch (error) {
    body.innerHTML = emptyTableRow(5, error.message || "No se pudieron cargar las cartas.");
    if (error.code === "session_expired" || error.code === "forbidden") {
      auth.logout({ silent: true });
      refreshGateOrApp();
    }
  } finally {
    if (request === state.letters.request) state.letters.loading = false;
  }
}

async function openAdminLetterEditor(letter) {
  let members = [];
  try {
    const result = await api.adminListMembers(auth.token, { search: "", limit: 200, offset: 0 });
    members = result.items || [];
  } catch (error) {
    toast("No se pudo cargar la lista de integrantes. Aún puedes editar cartas existentes.", { type: "info" });
  }
  const currentMember = letter
    ? members.find((member) => member.id === letter.member_id)
    : null;
  if (letter && !currentMember) {
    members.unshift({
      id: letter.member_id,
      full_name: letter.member_name || "Integrante actual",
      username: letter.member_username || ""
    });
  }

  const modal = openModal({
    size: "md",
    eyebrow: letter ? "Carta especial" : "Una carta nueva",
    title: letter ? "Editar carta" : "Escribir una carta en nombre de alguien",
    content: `<div>
      <div class="field">
        <label for="adminLetterMember">De parte de</label>
        <select id="adminLetterMember">
          <option value="">Elige un integrante…</option>
          ${members
            .map(
              (member) =>
                `<option value="${escapeAttr(member.id)}" ${
                  letter && member.id === letter.member_id ? "selected" : ""
                }>${escapeHtml(member.full_name)}${member.username ? ` (@${escapeHtml(member.username)})` : ""}</option>`
            )
            .join("")}
        </select>
      </div>
      <div class="field">
        <label for="adminLetterMessage">La carta</label>
        <textarea id="adminLetterMessage" rows="9" maxlength="2000" placeholder="Querido Fire Space…">${escapeHtml(
          letter ? letter.message : ""
        )}</textarea>
        <div class="message-meter"><span id="adminLetterCount">${letter ? letter.message.length : 0} / 2000</span></div>
      </div>
      <label class="switch"><input id="adminLetterPublished" type="checkbox" ${
        letter && letter.published ? "checked" : ""
      }> Publicada en el muro de cartas</label>
      <p class="field-error" id="adminLetterError" style="margin-top:10px;"></p>
      ${
        letter
          ? `<button class="link-arrow" type="button" id="deleteAdminLetter" style="background:none;border:0;padding:0;margin-top:18px;">Eliminar esta carta</button>`
          : ""
      }
    </div>`,
    footer: `<button class="btn btn-ghost" type="button" data-letter-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-letter-save>${
      letter ? "Guardar carta" : "Crear carta"
    }</button>`
  });

  const memberSelect = modal.panel.querySelector("#adminLetterMember");
  const message = modal.panel.querySelector("#adminLetterMessage");
  const published = modal.panel.querySelector("#adminLetterPublished");
  const count = modal.panel.querySelector("#adminLetterCount");
  const errorNode = modal.panel.querySelector("#adminLetterError");
  const save = modal.panel.querySelector("[data-letter-save]");
  const cancel = modal.panel.querySelector("[data-letter-cancel]");
  const remove = modal.panel.querySelector("#deleteAdminLetter");

  message.addEventListener("input", () => {
    count.textContent = `${message.value.length} / 2000`;
  });
  cancel.addEventListener("click", () => modal.close());

  save.addEventListener("click", async () => {
    errorNode.textContent = "";
    if (!memberSelect.value) {
      errorNode.textContent = "Elige al integrante al que pertenece esta carta.";
      return;
    }
    if (message.value.trim().length < 20) {
      errorNode.textContent = "La carta necesita al menos 20 caracteres.";
      return;
    }
    setBusy(save, true, "Guardando…");
    try {
      await api.adminSaveLetter(auth.token, {
        id: letter ? letter.id : null,
        member_id: memberSelect.value,
        message: message.value.trim(),
        published: published.checked
      });
      modal.close();
      toast(letter ? "Carta actualizada." : "Carta creada.");
      await loadAdminLetters(true);
      if (state.dashboard) await refreshDashboardSilently();
    } catch (error) {
      errorNode.textContent = error.message || "No se pudo guardar la carta.";
      setBusy(save, false);
    }
  });

  if (remove)
    remove.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "¿Eliminar esta carta?",
        message: "Se quitará del muro de cartas. El integrante puede escribir otra.",
        confirmLabel: "Eliminar carta",
        danger: true
      });
      if (!ok) return;
      try {
        await api.adminDeleteLetter(auth.token, letter.id);
        modal.close();
        toast("La carta fue eliminada.", { type: "info" });
        await loadAdminLetters(false);
        if (state.dashboard) await refreshDashboardSilently();
      } catch (error) {
        errorNode.textContent = error.message || "No se pudo eliminar la carta.";
      }
    });
}

async function toggleLetter(letter) {
  try {
    await api.adminSaveLetter(auth.token, {
      id: letter.id,
      member_id: letter.member_id,
      message: letter.message,
      published: !letter.published
    });
    toast(letter.published ? "La carta ya no está publicada." : "La carta ya está en el muro.", {
      type: "info"
    });
    await loadAdminLetters(false);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudo actualizar la carta.", { type: "error" });
  }
}

async function deleteLetter(letter) {
  const ok = await confirmDialog({
    title: "¿Eliminar esta carta?",
    message: `La carta de ${letter.member_name || "este integrante"} se quitará del muro de cartas.`,
    confirmLabel: "Eliminar carta",
    danger: true
  });
  if (!ok) return;
  try {
    await api.adminDeleteLetter(auth.token, letter.id);
    toast("La carta fue eliminada.", { type: "info" });
    await loadAdminLetters(false);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudo eliminar la carta.", { type: "error" });
  }
}

async function publishAllLetters() {
  const ok = await confirmDialog({
    title: "¿Publicar todas las cartas pendientes?",
    message: "Todas las cartas que esperan aprobación aparecerán en el muro público de cartas.",
    confirmLabel: "Publicar todas"
  });
  if (!ok) return;
  try {
    const result = await api.adminPublishAllLetters(auth.token);
    toast(`${(result && result.published) || 0} ${((result && result.published) || 0) === 1 ? "carta publicada" : "cartas publicadas"}.`);
    await loadAdminLetters(true);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudieron publicar las cartas.", { type: "error" });
  }
}

/* ------------------------------------------------------------------ */
/* Access & roles                                                      */
/* ------------------------------------------------------------------ */

async function renderAccessView() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  if (!state.dashboard) {
    try {
      state.dashboard = await api.adminDashboard(auth.token);
    } catch (error) {
      /* the numbers are a nice-to-have */
    }
  }
  const dashboard = state.dashboard || {};
  const owner = auth.isOwner;
  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div>
        <h2>Accesos y roles</h2>
        <p>Cada integrante tiene un código personal. La propietaria también decide quién puede ayudar en el estudio.</p>
      </div>
      <button class="btn btn-primary" type="button" id="generateMissingCodes">${icon(
        "refresh",
        14
      )} Generar códigos faltantes</button>
    </div>

    <div class="stat-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      ${statCard("lock", dashboard.active_codes || 0, "Códigos de acceso activos", "accent")}
      ${statCard("users", dashboard.total_members || 0, "Integrantes en la galería")}
      ${statCard("mail", dashboard.letters_pending || 0, "Cartas esperando")}
    </div>

    <div class="admin-card" style="margin-bottom:18px;">
      <div class="admin-card__head">
        <div><h3>El mueble de códigos</h3><p>Todos los códigos se guardan como hashes: los códigos completos se muestran una vez, al generarlos.</p></div>
        <span class="chip chip--gold">${icon("lock", 11)} Personal para cada integrante</span>
      </div>
      <div class="admin-toolbar" style="padding:14px 16px 0;">
        <label class="input-group">
          <span class="sr-only">Buscar accesos</span>
          ${icon("search", 17)}
          <input type="search" id="adminAccessSearch" placeholder="Buscar integrantes…" autocomplete="off">
        </label>
        <span class="chip" id="adminAccessCount">—</span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" type="button" id="refreshAccess">${icon("refresh", 13)} Actualizar</button>
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Integrante</th><th>Código</th><th>Acceso</th><th>Último uso</th><th style="text-align:right;">Acciones</th></tr></thead>
          <tbody id="adminAccessBody"></tbody>
        </table>
      </div>
      <div class="pagination" id="adminAccessPagination"></div>
    </div>

    <div class="admin-card">
      <div class="admin-card__head">
        <div><h3>El equipo del estudio</h3><p>${owner ? "Puedes invitar a integrantes para que ayuden a gestionar la página." : "Solo la propietaria puede cambiar los roles del estudio."}</p></div>
        ${owner ? `<button class="btn btn-outline btn-sm" type="button" id="promoteMember">${icon("plus", 13)} Añadir administrador</button>` : `<span class="chip chip--muted">${icon("lock", 11)} Solo propietaria</span>`}
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Persona</th><th>Rol</th><th>Se unió al estudio</th><th style="text-align:right;">Acciones</th></tr></thead>
          <tbody id="adminRolesBody"><tr><td colspan="4"><div class="table-empty">Cargando el equipo del estudio…</div></td></tr></tbody>
        </table>
      </div>
    </div>
  </section>`;

  const search = document.getElementById("adminAccessSearch");
  if (search) {
    search.value = state.access.search;
    search.addEventListener(
      "input",
      debounce(() => {
        state.access.search = search.value.trim();
        loadAccessMembers(true);
      }, 280)
    );
  }
  document.getElementById("refreshAccess")?.addEventListener("click", () => loadAccessMembers(false));
  document.getElementById("generateMissingCodes")?.addEventListener("click", generateMissingCodes);
  document.getElementById("promoteMember")?.addEventListener("click", openPromoteModal);

  const body = document.getElementById("adminAccessBody");
  if (body) {
    body.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      const row = event.target.closest("[data-member-id]");
      if (!button || !row) return;
      openCodeModal(row.dataset.memberId, row.dataset.memberName || "este integrante");
    });
  }

  await Promise.allSettled([loadAccessMembers(true), loadRoles()]);
}

async function loadAccessMembers(reset = false) {
  const body = document.getElementById("adminAccessBody");
  if (!body) return;
  if (state.access.loading && !reset) return;
  const request = ++state.access.request;
  state.access.loading = true;
  if (reset) {
    state.access.offset = 0;
    state.access.items = [];
    body.innerHTML = skeletonRows(4);
  }
  try {
    const result = await api.adminListMembers(auth.token, {
      search: state.access.search,
      limit: PAGE_SIZE,
      offset: reset ? 0 : state.access.offset
    });
    if (request !== state.access.request) return;
    const items = result.items || [];
    state.access.total = Number(result.total) || 0;
    state.access.offset = (reset ? 0 : state.access.offset) + items.length;
    state.access.items = reset ? items : state.access.items.concat(items);
    body.innerHTML = items
      .map(
        (member) => `<tr data-member-id="${escapeAttr(member.id)}" data-member-name="${escapeAttr(
          member.full_name
        )}">
          <td><div class="table-member">
            <span class="table-avatar">${avatarMarkup(member.full_name, member.photo_url)}</span>
            <span class="table-member__text"><strong>${escapeHtml(member.full_name)}</strong><span>${
              member.username ? "@" + escapeHtml(member.username) : "sin usuario"
            }</span></span>
          </div></td>
          <td>${
            member.has_code
              ? `<span class="table-code">${escapeHtml(member.code_hint || "FIRE-•••••-••••")}</span>`
              : `<span class="table-muted">Sin código todavía</span>`
          }</td>
          <td><span class="status ${member.code_active ? "status--active" : "status--off"}">${
            member.has_code ? (member.code_active ? "Activo" : "Pausado") : "Ninguno"
          }</span></td>
          <td><span class="table-muted">${member.code_last_used_at ? timeAgo(member.code_last_used_at) : "Nunca"}</span></td>
          <td><div class="table-actions"><button type="button" data-action="manage" title="Gestionar acceso" aria-label="Gestionar acceso">${icon(
            "lock",
            15
          )}</button></div></td>
        </tr>`
      )
      .join("");
    if (!items.length) body.innerHTML = emptyTableRow(5, "No se encontraron integrantes.");
    setText("adminAccessCount", `${state.access.total} ${state.access.total === 1 ? "integrante" : "integrantes"}`);
    renderPagination(document.getElementById("adminAccessPagination"), {
      total: state.access.total,
      offset: reset ? 0 : state.access.offset - items.length,
      limit: PAGE_SIZE,
      onChange: (next) => {
        state.access.offset = next;
        loadAccessMembers(false);
      }
    });
  } catch (error) {
    body.innerHTML = emptyTableRow(5, error.message || "No se pudo cargar el acceso.");
  } finally {
    if (request === state.access.request) state.access.loading = false;
  }
}

async function loadRoles() {
  const body = document.getElementById("adminRolesBody");
  if (!body) return;
  try {
    const admins = await api.adminListAdmins(auth.token);
    state.admins = Array.isArray(admins) ? admins : [];
    body.innerHTML = state.admins
      .map(
        (admin) => `<tr data-admin-id="${escapeAttr(admin.member_id)}">
          <td><div class="table-member">
            <span class="table-avatar">${avatarMarkup(admin.full_name, admin.photo_url)}</span>
            <span class="table-member__text"><strong>${escapeHtml(admin.full_name)}</strong><span>${
              admin.username ? "@" + escapeHtml(admin.username) : ""
            }</span></span>
          </div></td>
          <td><span class="chip ${admin.role === "owner" ? "chip--ruby" : "chip--forest"}">${
            admin.role === "owner" ? "Propietaria" : "Administrador"
          }</span></td>
          <td><span class="table-muted">${admin.role === "owner" ? "El corazón del proyecto" : "Con acceso de confianza al estudio"}</span></td>
          <td><div class="table-actions">${
            auth.isOwner && admin.role !== "owner" && admin.member_id !== auth.member.id
              ? `<button class="is-danger" type="button" data-action="demote" title="Quitar acceso al estudio" aria-label="Quitar acceso al estudio">${icon(
                  "trash",
                  15
                )}</button>`
              : `<span class="table-muted">—</span>`
          }</div></td>
        </tr>`
      )
      .join("");
    if (!state.admins.length) body.innerHTML = emptyTableRow(4, "Todavía no hay administradores del estudio.");
    body.querySelectorAll('[data-action="demote"]').forEach((button) => {
      button.addEventListener("click", () => {
        const row = button.closest("[data-admin-id]");
        const admin = state.admins.find((item) => item.member_id === row.dataset.adminId);
        if (admin) demoteAdmin(admin);
      });
    });
  } catch (error) {
    body.innerHTML = emptyTableRow(4, error.message || "No se pudo cargar el equipo del estudio.");
  }
}

async function demoteAdmin(admin) {
  if (admin.member_id === auth.member.id) {
    toast("No puedes quitarte tu propio acceso al estudio.", { type: "info" });
    return;
  }
  const ok = await confirmDialog({
    title: "¿Quitar acceso al estudio?",
    message: `${admin.full_name} pasará a ser un integrante normal. Su código de acceso y su perfil se conservarán.`,
    confirmLabel: "Quitar acceso",
    danger: true
  });
  if (!ok) return;
  try {
    await api.adminSetRole(auth.token, admin.member_id, "none");
    toast(`${admin.full_name} ya no es administrador del estudio.`, { type: "info" });
    await loadRoles();
  } catch (error) {
    toast(error.message || "No se pudo cambiar el rol.", { type: "error" });
  }
}

function openPromoteModal() {
  if (!auth.isOwner) {
    toast("Solo la propietaria puede añadir administradores.", { type: "info" });
    return;
  }
  const modal = openModal({
    size: "md",
    eyebrow: "Equipo del estudio",
    title: "Añadir un administrador",
    content: `<p class="lede" style="font-size:13px;margin-bottom:14px;">Los administradores pueden gestionar integrantes, adornos, cartas y contenido de la página. Solo la propietaria puede editar la primera estrella y cambiar los roles del estudio.</p>
      <label class="input-group" style="margin-bottom:12px;">
        <span class="sr-only">Buscar integrantes</span>
        ${icon("search", 17)}
        <input type="search" id="promoteSearch" placeholder="Buscar integrantes…" autocomplete="off">
      </label>
      <div id="promoteResults" style="display:grid;gap:6px;max-height:360px;overflow:auto;"></div>`,
    footer: `<button class="btn btn-ghost" type="button" data-promote-close>Cerrar</button>`
  });
  const search = modal.panel.querySelector("#promoteSearch");
  const results = modal.panel.querySelector("#promoteResults");
  const close = modal.panel.querySelector("[data-promote-close]");
  close.addEventListener("click", () => modal.close());

  const render = async (term = "") => {
    results.innerHTML = `<div class="table-empty">Buscando un integrante…</div>`;
    try {
      const response = await api.adminListMembers(auth.token, { search: term, limit: 20, offset: 0 });
      const rows = (response.items || []).filter(
        (member) => !member.admin_role && member.id !== auth.member.id
      );
      results.innerHTML = rows.length
        ? rows
            .map(
              (member) => `<div class="workspace__row" style="grid-template-columns:auto 1fr auto;">
                <span class="table-avatar">${avatarMarkup(member.full_name, member.photo_url)}</span>
                <div><strong>${escapeHtml(member.full_name)}</strong><span>${
                  member.username ? "@" + escapeHtml(member.username) : ""
                }</span></div>
                <button class="btn btn-sm btn-outline" type="button" data-promote="${escapeAttr(
                  member.id
                )}" data-name="${escapeAttr(member.full_name)}">Hacer admin</button>
              </div>`
            )
            .join("")
        : `<div class="table-empty">No hay integrantes disponibles para un nuevo rol.</div>`;
      results.querySelectorAll("[data-promote]").forEach((button) => {
        button.addEventListener("click", async () => {
          const ok = await confirmDialog({
            title: "¿Añadir al equipo del estudio?",
            message: `${button.dataset.name} podrá gestionar integrantes, cartas, el árbol y el contenido de la página.`,
            confirmLabel: "Hacer administrador"
          });
          if (!ok) return;
          try {
            await api.adminSetRole(auth.token, button.dataset.promote, "admin");
            toast(`${button.dataset.name} ya es administrador del estudio.`);
            modal.close();
            await loadRoles();
          } catch (error) {
            toast(error.message || "No se pudo cambiar el rol.", { type: "error" });
          }
        });
      });
    } catch (error) {
      results.innerHTML = `<div class="table-empty">${escapeHtml(error.message || "No se pudieron cargar los integrantes.")}</div>`;
    }
  };

  search.addEventListener(
    "input",
    debounce(() => render(search.value.trim()), 260)
  );
  render("");
}

async function generateMissingCodes() {
  const ok = await confirmDialog({
    title: "¿Generar todos los códigos que faltan?",
    message: "Se creará un código personal nuevo para cada integrante que no tenga uno activo. Los códigos completos se muestran una sola vez, así que descarga los resultados de inmediato.",
    confirmLabel: "Generar códigos"
  });
  if (!ok) return;
  try {
    const result = await api.adminGenerateMissingCodes(auth.token);
    const codes = result && Array.isArray(result.codes) ? result.codes : [];
    if (!codes.length) {
      toast("Todos los integrantes ya tienen un código activo.", { type: "info" });
      return;
    }
    const modal = openModal({
      size: "lg",
      eyebrow: "Recién salidos del mueble de códigos",
      title: `${codes.length} ${codes.length === 1 ? "código de acceso nuevo" : "códigos de acceso nuevos"}`,
      content: `<div class="code-warning" style="margin-bottom:14px;">${icon(
        "info",
        14
      )}<span>Guarda esta lista ahora. Los códigos se guardan como hashes seguros y no se pueden volver a mostrar.</span></div>
        <div class="import-preview" style="max-height:420px;">
          <table><thead><tr><th>Integrante</th><th>Usuario</th><th>Código de acceso</th></tr></thead><tbody>
            ${codes
              .map(
                (item) => `<tr><td>${escapeHtml(item.name || "")}</td><td>${escapeHtml(
                  item.username || ""
                )}</td><td><code>${escapeHtml(item.code || "")}</code></td></tr>`
              )
              .join("")}
          </tbody></table>
        </div>`,
      footer: `<button class="btn btn-ghost" type="button" data-codes-close>Cerrar</button><button class="btn btn-primary" type="button" data-codes-download>${icon(
        "download",
        14
      )} Descargar códigos</button>`
    });
    modal.panel.querySelector("[data-codes-close]").addEventListener("click", () => modal.close());
    modal.panel.querySelector("[data-codes-download]").addEventListener("click", () => {
      const csv = toCsv(
        ["full_name", "username", "access_code"],
        codes.map((item) => ({
          full_name: item.name,
          username: item.username,
          access_code: item.code
        }))
      );
      downloadFile("fire-space-access-codes.csv", csv, "text/csv;charset=utf-8");
    });
    await loadAccessMembers(true);
    if (state.dashboard) await refreshDashboardSilently();
  } catch (error) {
    toast(error.message || "No se pudieron generar los códigos.", { type: "error" });
  }
}

/* ------------------------------------------------------------------ */
/* Page content                                                       */
/* ------------------------------------------------------------------ */

async function renderContentView() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  try {
    if (!state.contentLoaded) {
      state.content = normalizeContent(await api.getContent());
      state.contentLoaded = true;
    }
    state.contentDraft = normalizeContent(JSON.parse(JSON.stringify(state.content)));
    state.contentDirty = false;
  } catch (error) {
    renderViewError(error, () => go("content"));
    return;
  }

  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div>
        <h2>La página, palabra por palabra</h2>
        <p>Cambia la portada, las pequeñas notas, los títulos de las secciones y el mensaje de cierre. Guarda cuando te guste cómo queda.</p>
      </div>
      <a class="btn btn-outline" href="index.html" target="_blank" rel="noopener">${icon(
        "eye",
        14
      )} Vista previa de la página</a>
    </div>
    <div class="content-layout">
      <div class="content-tabs" id="contentTabs">
        ${contentTabButton("hero", "La portada", "home")}
        ${contentTabButton("note", "Nota del equipo", "heart")}
        ${contentTabButton("sections", "Textos de sección", "edit")}
        ${contentTabButton("notice", "Aviso", "bell")}
        ${contentTabButton("star", "La primera estrella", "star")}
        ${contentTabButton("closing", "Cierre", "send")}
      </div>
      <div class="content-panel">
        <div id="contentFields"></div>
        <div class="sticky-save">
          <span id="contentSaveStatus">Todo está guardado.</span>
          <button class="btn btn-primary btn-sm" type="button" id="saveContent">${icon(
            "check",
            14
          )} Guardar cambios</button>
        </div>
      </div>
    </div>
  </section>`;

  document.getElementById("contentTabs").addEventListener("click", (event) => {
    const button = event.target.closest("[data-content-tab]");
    if (!button) return;
    state.contentTab = button.dataset.contentTab;
    document.querySelectorAll("[data-content-tab]").forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.contentTab === state.contentTab);
    });
    renderContentFields();
  });

  wireContentFields();
  document.getElementById("saveContent").addEventListener("click", saveContent);
  renderContentFields();
}

function contentTabButton(id, label, iconName) {
  return `<button type="button" data-content-tab="${id}" class="${state.contentTab === id ? "is-active" : ""}">${icon(
    iconName,
    14
  )} ${label}</button>`;
}

function getPath(object, path) {
  return path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function setPath(object, path, value) {
  const keys = path.split(".");
  let current = object;
  keys.forEach((key, index) => {
    if (index === keys.length - 1) current[key] = value;
    else {
      if (!current[key] || typeof current[key] !== "object") current[key] = {};
      current = current[key];
    }
  });
}

function field(label, path, options = {}) {
  const value = getPath(state.contentDraft, path);
  const hint = options.hint ? `<p class="field-hint">${escapeHtml(options.hint)}</p>` : "";
  if (options.toggle) {
    return `<div class="field"><label class="switch"><input type="checkbox" data-content-field="${path}" ${
      value ? "checked" : ""
    } ${options.disabled ? "disabled" : ""}> ${escapeHtml(options.toggleLabel || label)}</label>${hint}</div>`;
  }
  if (options.textarea) {
    return `<div class="field"><label for="cf-${path}">${escapeHtml(label)}</label><textarea id="cf-${path}" rows="${
      options.rows || 3
    }" data-content-field="${path}" ${options.disabled ? "disabled" : ""}>${escapeHtml(
      value == null ? "" : value
    )}</textarea>${hint}</div>`;
  }
  return `<div class="field"><label for="cf-${path}">${escapeHtml(label)}</label><input id="cf-${path}" type="${
    options.type || "text"
  }" data-content-field="${path}" value="${escapeAttr(value == null ? "" : value)}" ${
    options.disabled ? "disabled" : ""
  }>${hint}</div>`;
}

function renderContentFields() {
  const container = document.getElementById("contentFields");
  if (!container) return;
  const draft = state.contentDraft;
  let html = "";

  if (state.contentTab === "hero") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>La portada</h3><span>lo primero que todos ven</span></div>
      <div class="field-row">
        ${field("Antetítulo", "hero.eyebrow", { hint: "p. ej. Una Navidad de Fire Space" })}
        ${field("Etiqueta del evento", "hero.event_label", { hint: "Se muestra en la pequeña etiqueta flotante" })}
      </div>
      <div class="field-row">
        ${field("Título principal", "hero.title")}
        ${field("Línea manuscrita", "hero.script")}
      </div>
      ${field("Subtítulo", "hero.subtitle", { textarea: true, rows: 2 })}
      ${field("Mensaje de bienvenida", "hero.message", { textarea: true, rows: 3 })}
      <div class="field-row">
        ${field("Botón principal", "hero.cta_label")}
        ${field("Botón secundario", "hero.secondary_label")}
      </div>
      <div class="field-row">
        ${field("Nota flotante", "hero.floating_note", { hint: "La línea manuscrita sobre la foto" })}
        ${field("Leyenda de la polaroid", "hero.polaroid_caption")}
      </div>
      <div class="field-row">
        ${field("URL de la imagen principal", "hero.image_url")}
        ${field("Descripción de la imagen (alt)", "hero.image_alt")}
      </div>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:8px;">
        <img class="content-preview-image" id="contentHeroPreview" src="${escapeAttr(
          draft.hero.image_url || "assets/img/hero-default.svg"
        )}" alt="">
        <div style="display:grid;gap:8px;">
          <button class="btn btn-ghost btn-sm" type="button" id="uploadHeroImage">${icon(
            "upload",
            13
          )} Subir una nueva imagen de portada</button>
          <input type="file" id="heroImageFile" accept="image/jpeg,image/png,image/webp" hidden>
          <span class="hint">Las imágenes verticales (aprox. 4:5) se ven mejor. La ilustración por defecto vuelve si la URL está vacía.</span>
        </div>
      </div>
    </div>`;
  } else if (state.contentTab === "note") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>Una nota del equipo</h3><span>las palabras cálidas bajo la portada</span></div>
      ${field("Pequeña etiqueta", "hero.admin_label", { hint: "p. ej. Una nota del equipo" })}
      ${field("La nota", "hero.admin_words", { textarea: true, rows: 5 })}
      ${field("Firma", "hero.admin_signature")}
      <p class="hint">Deja la nota vacía para ocultar toda la tarjeta de la página.</p>
    </div>`;
  } else if (state.contentTab === "sections") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>Nuestros Integrantes</h3><span>la galería</span></div>
      <div class="field-row">
        ${field("Antetítulo", "sections.members_eyebrow")}
        ${field("Título", "sections.members_title")}
      </div>
      ${field("Introducción", "sections.members_lede", { textarea: true, rows: 3 })}
      ${field("Mensaje de galería vacía", "sections.members_empty", { textarea: true, rows: 2 })}
    </div>
    <div class="content-block">
      <div class="content-block__title"><h3>Árbol de Navidad</h3><span>el recuerdo compartido</span></div>
      <div class="field-row">
        ${field("Antetítulo", "sections.tree_eyebrow")}
        ${field("Título", "sections.tree_title")}
      </div>
      ${field("Introducción", "sections.tree_lede", { textarea: true, rows: 3 })}
      ${field("Mensaje de árbol vacío", "sections.tree_empty", { textarea: true, rows: 2 })}
    </div>
    <div class="content-block">
      <div class="content-block__title"><h3>Cartas Especiales</h3><span>los sobres</span></div>
      <div class="field-row">
        ${field("Antetítulo", "sections.letters_eyebrow")}
        ${field("Título", "sections.letters_title")}
      </div>
      ${field("Introducción", "sections.letters_lede", { textarea: true, rows: 3 })}
      ${field("Mensaje de cartas vacías", "sections.letters_empty", { textarea: true, rows: 2 })}
    </div>
    <div class="content-block">
      <div class="content-block__title"><h3>Cierre</h3><span>la última palabra</span></div>
      ${field("Antetítulo", "sections.closing_eyebrow")}
    </div>`;
  } else if (state.contentTab === "notice") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>El pequeño aviso</h3><span>la campana de la cabecera</span></div>
      ${field("Mostrar el aviso", "notice.enabled", { toggle: true, toggleLabel: "Mostrar la campana del aviso en la navegación" })}
      ${field("Pequeña etiqueta", "notice.label")}
      ${field("Título", "notice.title")}
      ${field("Mensaje", "notice.body", { textarea: true, rows: 3 })}
      <p class="hint">La campana solo aparece cuando el aviso está activado y tiene título o mensaje.</p>
    </div>`;
  } else if (state.contentTab === "star") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>La primera estrella</h3><span>${auth.isOwner ? "solo propietaria" : "solo lectura"}</span></div>
      ${
        auth.isOwner
          ? `<p class="hint" style="margin-bottom:14px;">Este es tu recuerdo. Permanece en la cima del árbol y los integrantes no pueden quitarlo.</p>`
          : `<div class="code-warning" style="margin-bottom:14px;">${icon(
              "lock",
              14
            )}<span>Solo la propietaria de Fire Space puede editar la estrella. Puedes verla aquí, pero los campos están bloqueados.</span></div>`
      }
      ${field("Título de la estrella", "star.title", { disabled: !auth.isOwner })}
      ${field("Mensaje de la estrella", "star.message", { textarea: true, rows: 4, disabled: !auth.isOwner })}
    </div>`;
  } else if (state.contentTab === "closing") {
    html = `<div class="content-block">
      <div class="content-block__title"><h3>El cierre</h3><span>el agradecimiento</span></div>
      ${field("Título", "closing.title")}
      ${field("Línea manuscrita", "closing.script")}
      ${field("Mensaje", "closing.message", { textarea: true, rows: 4 })}
      ${field("Nota extra", "closing.note", { textarea: true, rows: 2 })}
      ${field("Firma", "closing.signature")}
      <div class="field-row">
        ${field("Enlace de Canva", "closing.canva_url", { type: "url", hint: "Pega el enlace para compartir cuando la presentación esté lista." })}
        ${field("Texto del botón", "closing.canva_label")}
      </div>
      ${field("Mensaje mientras el enlace está vacío", "closing.canva_soon", { textarea: true, rows: 2 })}
    </div>`;
  }

  container.innerHTML = html;

  if (state.contentTab === "hero") {
    const upload = document.getElementById("uploadHeroImage");
    const file = document.getElementById("heroImageFile");
    const preview = document.getElementById("contentHeroPreview");
    if (upload && file) {
      upload.addEventListener("click", () => file.click());
      file.addEventListener("change", async () => {
        const chosen = file.files && file.files[0];
        if (!chosen) return;
        setBusy(upload, true, "Subiendo…");
        try {
          const url = await api.uploadImage(auth.token, chosen, (percent) => {
            upload.innerHTML = `<span class="spinner"></span><span>Subiendo ${Math.round(percent)}%</span>`;
          });
          state.contentDraft.hero.image_url = url;
          setPath(state.contentDraft, "hero.image_url", url);
          const input = document.querySelector('[data-content-field="hero.image_url"]');
          if (input) input.value = url;
          if (preview) preview.src = url;
          markContentDirty();
          toast("La nueva imagen de portada está lista.");
        } catch (error) {
          toast(error.message || "No se pudo subir la imagen.", { type: "error" });
        } finally {
          setBusy(upload, false);
          file.value = "";
        }
      });
    }
  }
}

function wireContentFields() {
  const panel = document.getElementById("contentFields");
  if (!panel) return;
  panel.addEventListener("input", (event) => {
    const input = event.target.closest("[data-content-field]");
    if (!input) return;
    const path = input.dataset.contentField;
    let value;
    if (input.type === "checkbox") value = input.checked;
    else value = input.value;
    setPath(state.contentDraft, path, value);
    markContentDirty();
    if (path === "hero.image_url") {
      const preview = document.getElementById("contentHeroPreview");
      if (preview) preview.src = value || "assets/img/hero-default.svg";
    }
  });
  panel.addEventListener("change", (event) => {
    const input = event.target.closest("[data-content-field]");
    if (!input) return;
    const path = input.dataset.contentField;
    if (input.type === "checkbox") {
      setPath(state.contentDraft, path, input.checked);
      markContentDirty();
    }
  });
}

function markContentDirty() {
  state.contentDirty = true;
  const status = document.getElementById("contentSaveStatus");
  if (status) {
    status.textContent = "Tienes cambios sin guardar.";
    status.style.color = "#a8752d";
  }
}

async function saveContent() {
  const button = document.getElementById("saveContent");
  if (!button) return;
  const payload = {};
  ["hero", "sections", "notice", "star", "closing"].forEach((key) => {
    if (state.contentDraft && state.contentDraft[key]) {
      payload[key] = JSON.parse(JSON.stringify(state.contentDraft[key]));
    }
  });
  if (!auth.isOwner) delete payload.star;
  setBusy(button, true, "Guardando…");
  try {
    const saved = await api.adminSaveContent(auth.token, payload);
    state.content = normalizeContent(saved);
    state.contentDraft = normalizeContent(JSON.parse(JSON.stringify(state.content)));
    state.contentDirty = false;
    const status = document.getElementById("contentSaveStatus");
    if (status) {
      status.textContent = "Todo está guardado.";
      status.style.color = "";
    }
    toast("El contenido de la página se guardó.");
  } catch (error) {
    toast(error.message || "No se pudo guardar el contenido.", { type: "error" });
  } finally {
    setBusy(button, false);
  }
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

function renderSettingsView() {
  const content = document.getElementById("adminContent");
  if (!content) return;
  let host = "sin conexión";
  try {
    host = new URL(CONFIG.SUPABASE_URL).host || "sin conexión";
  } catch (error) {
    host = CONFIG.SUPABASE_URL ? "URL no válida" : "sin conexión";
  }
  const mode = PREVIEW ? "Vista previa de diseño" : isSupabaseConfigured() ? "Supabase en vivo" : "Sin conexión";
  const configured = isSupabaseConfigured();
  content.innerHTML = `<section class="admin-view">
    <div class="admin-section-head">
      <div><h2>La pequeña sala de máquinas</h2><p>La conexión, las notas de seguridad y los detalles que mantienen la página en marcha.</p></div>
      <span class="chip ${configured ? "chip--forest" : "chip--gold"}">${icon(
        configured ? "check" : "info",
        11
      )} ${mode}</span>
    </div>
    <div class="dashboard-grid">
      <div class="admin-card">
        <div class="admin-card__head"><div><h3>Conexión</h3><p>Donde viven los recuerdos compartidos</p></div></div>
        <div class="admin-card__body">
          <div class="tag-list" style="margin-bottom:16px;">
            <span class="chip ${configured ? "chip--forest" : "chip--gold"}">${configured ? "Configurado" : "Vista previa / sin conexión"}</span>
            <span class="chip">Bucket: ${escapeHtml(CONFIG.MEDIA_BUCKET)}</span>
            <span class="chip">Capacidad del árbol: ${TREE_CAPACITY}</span>
          </div>
          <div class="field">
            <label>Proyecto Supabase</label>
            <input type="text" value="${escapeAttr(host)}" readonly>
          </div>
          <div class="field">
            <label>Clave anon pública</label>
            <input type="text" value="${configured ? "Configurada — no se muestra en esta pantalla" : "Sin configurar"}" readonly>
          </div>
          <p class="hint">La clave anon pública es segura para el navegador. La clave service_role nunca debe colocarse en el frontend. La base de datos valida todas las escrituras.</p>
        </div>
      </div>
      <div class="admin-card">
        <div class="admin-card__head"><div><h3>La pequeña lista de comprobación</h3><p>Todo lo que hace que la página cobre vida</p></div></div>
        <div class="admin-card__body" style="display:grid;gap:10px;">
          ${checkRow(configured, "URL de Supabase y clave pública")}
          ${checkRow(true, "Acceso con código")}
          ${checkRow(auth.isOwner, auth.isOwner ? "Cuenta de propietaria" : "Cuenta de propietaria (eres administrador)")}
          ${checkRow(true, "Árbol y cartas compartidos")}
          ${checkRow(true, "Bucket de fotos")}
          ${checkRow(true, "Edición de contenido")}
        </div>
      </div>
    </div>
    <div class="dashboard-grid" style="margin-top:18px;">
      <div class="admin-card">
        <div class="admin-card__head"><div><h3>Notas de seguridad</h3><p>Cómo se mantiene privado este pequeño mundo</p></div></div>
        <div class="admin-card__body">
          <ul style="margin:0;padding-left:18px;display:grid;gap:7px;font-size:12px;line-height:1.6;color:var(--ink-soft);">
            <li>Los códigos de acceso se guardan como hashes bcrypt, nunca en texto plano.</li>
            <li>Cada sesión usa un token opaco y hasheado con fecha de caducidad.</li>
            <li>El acceso directo a las tablas está denegado; todas las lecturas y escrituras pasan por funciones validadas.</li>
            <li>Un integrante puede colocar exactamente un adorno, garantizado por una regla única en la base de datos.</li>
            <li>La estrella de la propietaria está protegida por una comprobación exclusiva en la base de datos.</li>
            <li>Los códigos generados se muestran una vez. Si se pierden, genera uno nuevo.</li>
          </ul>
        </div>
      </div>
      <div class="admin-card">
        <div class="admin-card__head"><div><h3>Tu sesión</h3><p>Sesión iniciada en el estudio</p></div></div>
        <div class="admin-card__body">
          <div class="workspace__hello" style="padding-bottom:16px;">
            <span class="workspace__avatar">${avatarMarkup(
              auth.member.full_name,
              auth.member.photo_url
            )}</span>
            <div><h3 style="font-size:1.8rem;">${escapeHtml(auth.member.full_name)}</h3><p style="font-family:var(--sans);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-muted);">${
              auth.isOwner ? "Propietaria · acceso completo" : "Administrador"
            }</p></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn btn-outline btn-sm" href="index.html" target="_blank" rel="noopener">${icon(
              "external",
              13
            )} Ver sitio</a>
            <button class="btn btn-ghost btn-sm" type="button" id="settingsSignOut">${icon(
              "logout",
              13
            )} Cerrar sesión</button>
          </div>
        </div>
      </div>
    </div>
  </section>`;
  const signOut = document.getElementById("settingsSignOut");
  if (signOut) signOut.addEventListener("click", signOutFlow);
}

function checkRow(ok, label) {
  return `<div style="display:flex;align-items:center;gap:9px;font-size:12px;color:var(--ink-soft);">
    <span class="status ${ok ? "status--active" : "status--pending"}">${ok ? "Listo" : "Revisar"}</span>
    <span>${escapeHtml(label)}</span>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Preview banner                                                      */
/* ------------------------------------------------------------------ */

function renderPreviewBanner() {
  if (document.querySelector(".preview-banner")) return;
  const banner = document.createElement("div");
  banner.className = "preview-banner";
  banner.innerHTML = `${icon("sparkle", 14)}<span>Vista previa de diseño · los cambios son temporales</span><a href="index.html?preview=1">Ver sitio</a>`;
  document.body.appendChild(banner);
}
