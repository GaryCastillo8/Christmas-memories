/* Shared interface helpers: icons, modals, toasts, scroll and small utilities. */

let modalRoot = null;
let toastRegion = null;
let scrollLocks = 0;
let savedScrollY = 0;
const modalStack = [];

/* ------------------------------------------------------------------ */
/* Tiny DOM helpers                                                    */
/* ------------------------------------------------------------------ */

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function el(tag, attrs = {}, html = "") {
  const node = document.createElement(tag);
  Object.keys(attrs).forEach((key) => {
    if (key === "className") node.className = attrs[key];
    else if (key === "dataset") Object.assign(node.dataset, attrs[key]);
    else if (key.startsWith("on") && typeof attrs[key] === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), attrs[key]);
    } else if (attrs[key] !== null && attrs[key] !== undefined) {
      node.setAttribute(key, attrs[key]);
    }
  });
  if (html) node.innerHTML = html;
  return node;
}

export function escapeHtml(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function debounce(fn, delay = 250) {
  let timer = null;
  return function debounced(...args) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn.apply(this, args), delay);
  };
}

export function firstName(name) {
  const clean = String(name || "").trim();
  if (!clean) return "friend";
  return clean.split(/\s+/)[0];
}

export function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "FS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_GRADIENTS = [
  ["#740107", "#B44A3C", "#F3D9B4"],
  ["#1F3A2B", "#54745A", "#EDC484"],
  ["#8A5A2B", "#C99A57", "#F8EBD8"],
  ["#580000", "#870011", "#EDC484"],
  ["#3F4A3B", "#7E8D72", "#F3D9B4"],
  ["#7A3B2E", "#B97A63", "#F8E7D2"]
];

export function avatarTone(seed) {
  const text = String(seed || "fire-space");
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 997;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function avatarMarkup(name, photoUrl, className = "") {
  const safeName = escapeAttr(name || "Integrante de Fire Space");
  if (photoUrl) {
    return `<img class="${className}" src="${escapeAttr(photoUrl)}" alt="${safeName}" loading="lazy" decoding="async">`;
  }
  const [dark, mid, light] = avatarTone(name);
  return `<span class="avatar-fallback ${className}" style="--av-a:${dark};--av-b:${mid};--av-c:${light}" role="img" aria-label="${safeName}">${escapeHtml(
    initials(name)
  )}</span>`;
}

export function formatDate(value, options = {}) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("es", {
      day: "numeric",
      month: "long",
      year: "numeric",
      ...options
    }).format(date);
  } catch (error) {
    return date.toDateString();
  }
}

export function timeAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 45) return "ahora mismo";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} ${hours === 1 ? "hora" : "horas"}`;
  const days = Math.round(hours / 24);
  if (days < 7) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  return formatDate(value, { day: "numeric", month: "short" });
}

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

const ICONS = {
  star: '<path d="M12 2.6l2.8 5.9 6.4.9-4.7 4.5 1.2 6.3L12 17.2l-5.7 3l1.2-6.3-4.7-4.5 6.4-.9L12 2.6Z"/>',
  sparkle:
    '<path d="M12 2c.8 5.7 2.4 7.7 8 9-5.6 1.3-7.2 3.3-8 9-.8-5.7-2.4-7.7-8-9 5.6-1.3 7.2-3.3 8-9Z"/>',
  arrowRight: '<path d="M4 12h15"/><path d="M13 6l6 6-6 6"/>',
  arrowDown: '<path d="M12 4v15"/><path d="M6 13l6 6 6-6"/>',
  arrowUpRight: '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.6-4 3.4-6 7.5-6s6.9 2 7.5 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.4-2"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 19h16"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4l10-10-4-4L4 16v4Z"/><path d="M13.5 5.5l4 4"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>',
  refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.1A7 7 0 0 1 19 9"/><path d="M17.9 15.9A7 7 0 0 1 5 15"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A10.6 10.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.2 2.9"/><path d="M6.6 6.7A17.7 17.7 0 0 0 2.5 12S6 18 12 18a10 10 0 0 0 4-.8"/>',
  logout: '<path d="M10 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5"/><path d="M14 8l4 4-4 4"/><path d="M9 12h9"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.8 20c.5-3.6 2.9-5.5 6.2-5.5s5.7 1.9 6.2 5.5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4"/><path d="M17.5 14.7c2.3.4 3.7 2.1 4 4.6"/>',
  tree: '<path d="M12 2l5 8h-3l4 7H6l4-7H7l5-8Z"/><path d="M12 17v5"/><path d="M9 22h6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5-9 10"/>',
  alert: '<path d="M12 3L2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>',
  code: '<path d="M8 6l-6 6 6 6"/><path d="M16 6l6 6-6 6"/><path d="M13 4l-2 16"/>',
  heart: '<path d="M12 20s-8-4.8-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.2-8 10-8 10Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 3v4M16 3v4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.4 4 5.6 4 9s-1.5 6.6-4 9c-2.5-2.4-4-5.6-4-9s1.5-6.6 4-9Z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8C10 8 6 7.2 6 4.8 6 3.3 7.3 2.5 8.5 3 10.5 3.8 12 8 12 8Z"/><path d="M12 8c2 0 6-.8 6-3.2 0-1.5-1.3-2.3-2.5-1.8C13.5 3.8 12 8 12 8Z"/>',
  send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4 18-7Z"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>'
};

export function icon(name, size = 20, className = "") {
  const body = ICONS[name] || ICONS.sparkle;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function starDivider() {
  return `<span class="star-divider" aria-hidden="true"><span></span>${icon("star", 12)}<span></span></span>`;
}

/* ------------------------------------------------------------------ */
/* Scroll lock                                                         */
/* ------------------------------------------------------------------ */

function lockScroll() {
  if (scrollLocks === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("has-modal");
    document.body.classList.add("has-modal");
  }
  scrollLocks += 1;
}

function unlockScroll() {
  if (scrollLocks === 0) return;
  scrollLocks -= 1;
  if (scrollLocks === 0) {
    document.documentElement.classList.remove("has-modal");
    document.body.classList.remove("has-modal");
    /* The scroll position is never detached from the page, so the gallery
       stays exactly where it was. The nudge helps browsers that clamp
       scrolling while overflow is hidden. */
    if (savedScrollY) window.scrollTo(0, savedScrollY);
    savedScrollY = 0;
  }
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

function ensureRoots() {
  if (!modalRoot) {
    modalRoot = document.getElementById("modalRoot");
    if (!modalRoot) {
      modalRoot = el("div", { id: "modalRoot" });
      document.body.appendChild(modalRoot);
    }
  }
  if (!toastRegion) {
    toastRegion = document.getElementById("toastRegion");
    if (!toastRegion) {
      toastRegion = el("div", { id: "toastRegion", className: "toast-region", "aria-live": "polite" });
      document.body.appendChild(toastRegion);
    }
  }
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function openModal(options = {}) {
  ensureRoots();
  const {
    title = "",
    eyebrow = "",
    content = "",
    footer = "",
    size = "md",
    className = "",
    hideClose = false,
    closeOnBackdrop = true,
    onClose = null,
    labelledBy = "",
    initialFocus = null
  } = options;

  const previousFocus = document.activeElement;
  const overlay = el("div", { className: "modal-overlay" });
  const panel = el("div", {
    className: `modal-panel modal-panel--${size} ${className}`.trim(),
    role: "dialog",
    "aria-modal": "true",
    tabindex: "-1",
    "aria-label": title ? undefined : "Diálogo",
    "aria-labelledby": title ? "modalTitle" : undefined
  });
  if (labelledBy) {
    panel.removeAttribute("aria-label");
    panel.setAttribute("aria-labelledby", labelledBy);
  }

  const header =
    title || eyebrow
      ? `<header class="modal-head">
          <div>
            ${eyebrow ? `<p class="eyebrow eyebrow--small">${eyebrow}</p>` : ""}
            ${title ? `<h2 id="modalTitle">${title}</h2>` : ""}
          </div>
        </header>`
      : "";
  const closeButton = hideClose
    ? ""
    : `<button class="modal-close" type="button" aria-label="Cerrar">${icon("close", 20)}</button>`;

  panel.innerHTML = `${closeButton}${header}<div class="modal-body"></div>${
    footer ? `<footer class="modal-foot">${footer}</footer>` : ""
  }`;
  const body = $(".modal-body", panel);
  if (typeof content === "string") body.innerHTML = content;
  else if (content instanceof Node) body.appendChild(content);

  overlay.appendChild(panel);
  modalRoot.appendChild(overlay);

  let closed = false;
  let closeTimer = null;

  const entry = {
    overlay,
    panel,
    body,
    close,
    setBody(next) {
      if (typeof next === "string") body.innerHTML = next;
      else if (next instanceof Node) {
        body.innerHTML = "";
        body.appendChild(next);
      }
    },
    setFooter(next) {
      let foot = $(".modal-foot", panel);
      if (!next) {
        if (foot) foot.remove();
        return;
      }
      if (!foot) {
        foot = el("footer", { className: "modal-foot" });
        panel.appendChild(foot);
      }
      foot.innerHTML = next;
    }
  };

  function close(result) {
    if (closed) return;
    closed = true;
    window.clearTimeout(closeTimer);
    overlay.classList.add("is-closing");
    const index = modalStack.indexOf(entry);
    if (index > -1) modalStack.splice(index, 1);
    unlockScroll();
    window.setTimeout(() => {
      overlay.remove();
      if (previousFocus && typeof previousFocus.focus === "function" && document.contains(previousFocus)) {
        previousFocus.focus({ preventScroll: true });
      }
      if (typeof onClose === "function") onClose(result);
    }, 230);
  }

  entry.close = close;

  const closeBtn = $(".modal-close", panel);
  if (closeBtn) closeBtn.addEventListener("click", () => close());

  if (closeOnBackdrop) {
    overlay.addEventListener("mousedown", (event) => {
      if (event.target === overlay) close();
    });
  }

  overlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (modalStack[modalStack.length - 1] === entry) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = $$(FOCUSABLE, panel).filter(
      (node) => node.offsetParent !== null || node === document.activeElement
    );
    if (!focusable.length) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  modalStack.push(entry);
  lockScroll();
  window.requestAnimationFrame(() => {
    overlay.classList.add("is-open");
    let target = null;
    if (initialFocus) target = typeof initialFocus === "string" ? $(initialFocus, panel) : initialFocus;
    if (!target) target = $(".modal-close", panel) || focusableIn(panel);
    if (target && target.focus) {
      window.setTimeout(() => target.focus({ preventScroll: true }), 80);
    }
  });

  // Keep closeTimer referenced for linting / clarity
  closeTimer = null;
  return entry;
}

function focusableIn(root) {
  const list = $$(FOCUSABLE, root).filter((node) => node.offsetParent !== null);
  return list[0] || root;
}

export function closeTopModal() {
  const entry = modalStack[modalStack.length - 1];
  if (entry) entry.close();
}

/* ------------------------------------------------------------------ */
/* Toast + confirm                                                     */
/* ------------------------------------------------------------------ */

export function toast(message, options = {}) {
  ensureRoots();
  const { type = "success", title = "", duration = 4200 } = options;
  const node = el("div", { className: `toast toast--${type}`, role: "status" });
  const iconName = type === "error" ? "alert" : type === "info" ? "info" : "check";
  node.innerHTML = `
    <span class="toast-icon">${icon(iconName, 18)}</span>
    <span class="toast-copy">${title ? `<strong>${escapeHtml(title)}</strong>` : ""}<span>${escapeHtml(
    message
  )}</span></span>
    <button class="toast-close" type="button" aria-label="Cerrar">${icon("close", 16)}</button>
  `;
  toastRegion.appendChild(node);
  window.requestAnimationFrame(() => node.classList.add("is-visible"));
  const remove = () => {
    node.classList.remove("is-visible");
    window.setTimeout(() => node.remove(), 260);
  };
  const timer = window.setTimeout(remove, duration);
  $(".toast-close", node).addEventListener("click", () => {
    window.clearTimeout(timer);
    remove();
  });
  return remove;
}

export function confirmDialog(options = {}) {
  const {
    title = "¿Estás seguro/a?",
    message = "",
    confirmLabel = "Confirmar",
    cancelLabel = "Cancelar",
    danger = false
  } = options;
  return new Promise((resolve) => {
    let settled = false;
    const modal = openModal({
      title: escapeHtml(title),
      size: "sm",
      content: `<p class="confirm-copy">${escapeHtml(message)}</p>`,
      footer: `<button class="btn btn-ghost" type="button" data-cancel>${escapeHtml(
        cancelLabel
      )}</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="button" data-confirm>${escapeHtml(
        confirmLabel
      )}</button>`,
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });
    const finish = (value) => {
      settled = true;
      resolve(value);
      modal.close();
    };
    $("[data-cancel]", modal.panel).addEventListener("click", () => finish(false));
    $("[data-confirm]", modal.panel).addEventListener("click", () => finish(true));
  });
}

/* ------------------------------------------------------------------ */
/* Buttons, copy, download                                             */
/* ------------------------------------------------------------------ */

export function setBusy(button, busy, busyLabel = "Un momento…") {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add("is-busy");
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escapeHtml(busyLabel)}</span>`;
  } else {
    button.disabled = false;
    button.classList.remove("is-busy");
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    /* fall through */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

export function downloadFile(filename, content, mime = "text/plain;charset=utf-8") {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ------------------------------------------------------------------ */
/* Navigation / reveals                                                */
/* ------------------------------------------------------------------ */

export function scrollToSection(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const header = document.querySelector(".site-header");
  const offset = header ? header.getBoundingClientRect().height + 12 : 0;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

export function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (error) {
    return false;
  }
}

export function initReveals() {
  const nodes = $$(".reveal");
  if (!nodes.length) return;
  /* Only now, with JavaScript running, hide elements for the entrance
     animation. Without this class the content stays fully visible. */
  document.documentElement.classList.add("reveal-ready");
  if (!("IntersectionObserver" in window) || prefersReducedMotion()) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  nodes.forEach((node) => observer.observe(node));

  /* Fail-safe: content must never stay invisible if the observer is late
     or unavailable (very tall screens, unusual browser settings, etc.). */
  window.setTimeout(() => {
    nodes.forEach((node) => node.classList.add("is-visible"));
  }, 3200);
}

export function setButtonLoadingContent(button, innerHtml) {
  if (!button) return;
  button.dataset.originalHtml = button.innerHTML;
  button.innerHTML = innerHtml;
}

export function qsFromHash() {
  try {
    return new URLSearchParams(window.location.search);
  } catch (error) {
    return new URLSearchParams();
  }
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}
