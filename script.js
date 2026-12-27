"use strict";


// A phone on a LAN development server may be outside a secure context.
const id = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
const folder = (title, children = []) => ({ id: id(), title, children });
const word = (term, definition) => ({ id: id(), term, definition });
const discovery = (title, description, nextStep, vocabulary) =>
  ({ id: id(), title, description, nextStep, vocabulary });

function examples() {
  return folder("Home", [
    folder("Manufacturing", [
      folder("Career Development", [
        discovery("Lean Six Sigma",
          "Process optimization is an established professional discipline connecting manufacturing, business and technology.",
          "Ask former clan members about their certifications, occupations and career paths.", [
            word("DMAIC", "Define, Measure, Analyze, Improve, Control."),
            word("Kaizen", "Continuous improvement."),
            word("SIPOC", "Suppliers, Inputs, Process, Outputs, Customers.")
          ]),
        discovery("Operational Excellence", "Systematic improvement of organizational performance.",
          "Map the steps in a production process.", [
            word("Value Stream Mapping", "A visual method for tracing materials and information through a process."),
            word("Gemba", "The place where the work happens.")
          ])
      ]),
      folder("Process Improvement")
    ]),
    folder("Software Development", [
      folder("Information Architecture", [
        discovery("Dynamic Product Pages", "One template can display many different products.",
          "Compare how the browser and server render a product page.", [
            word("SSR", "Server-side rendering."),
            word("CSR", "Client-side rendering."),
            word("Templating", "Combining a reusable layout with data to produce a page.")
          ])
      ])
    ]),
    folder("Music")
  ]);
}

function vocabularyFor(node) {
  return node.vocabulary ?? node.children.flatMap(vocabularyFor);
}


function initialLog(legacy) {
  const data = legacy ?? examples();
  // Attach art only to the starter paths on initial setup or import.
  const samples = [
    ["Manufacturing", "manufacturing", {
      "Career Development": "career", "Process Improvement": "process"
    }],
    ["Software Development", "software", { "Information Architecture": "architecture" }],
    ["Music", "music", {}]
  ];
  for (const [title, cover, groups] of samples) {
    const category = data.children.find(child => child.title === title);
    if (!category) continue;
    category.cover = "covers/" + cover + ".jpg";
    for (const group of category.children) {
      if (Object.hasOwn(groups, group.title)) group.cover = "covers/" + groups[group.title] + ".jpg";
    }
  }
  return data;
}

const $ = selector => document.querySelector(selector);
const view = $("#view");
const dialog = $("dialog");
const form = $("form");
const fields = $("#fields");
const save = $("#save");
const levels = ["home", "category", "significance", "discovery"];
const expanded = new Set();
const imageUrls = [];
const placeholder = "covers/placeholder.svg";
let root;
let route = [];
let columns = 2;

function locate(data, path) {
  return path.reduce((node, key) => node?.children.find(child => child.id === key), data);
}

function element(parent, tag, text = "", style = "") {
  const el = document.createElement(tag);
  el.className = style;
  el.textContent = text;
  parent.append(el);
  return el;
}

const icons = {
  add: "M12 5v14M5 12h14",
  edit: "M4 16 16 4q2-2 4 0t0 4L8 20l-5 1ZM14 6l4 4",
  down: "M5 9l7 7 7-7",
  back: "M20 12H4m7-7-7 7 7 7",
  right: "m9 5 7 7-7 7",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  single: "M3 3h18v7H3zM3 14h18v7H3z",
  double: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"
};

function icon(parent, name) {
  parent.insertAdjacentHTML("beforeend", '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' + icons[name] + '"/></svg>');
}

function button(parent, text, action, style = "", symbol, hint) {
  const b = element(parent, "button", "", style);
  b.type = "button";
  b.onclick = action;
  if (symbol) icon(b, symbol);
  if (text) element(b, "span", text);
  if (hint) b.title = hint;
  if (!text) b.setAttribute("aria-label", hint);
  return b;
}

function definitions(parent, words) {
  if (!words.length) return element(parent, "p", "No terms yet.", "muted");
  const list = element(parent, "dl");
  for (const item of words) {
    const pair = element(list, "div");
    element(pair, "dt", item.term);
    element(pair, "dd", item.definition);
  }
}

function render() {
  const node = locate(root, route);
  const title = route.length ? node.title : "Categories";
  document.title = title + " · ReaLize";
  view.hidden = false;
  view.replaceChildren();
  imageUrls.splice(0).forEach(url => URL.revokeObjectURL(url));

  const vocabulary = $("#vocabulary");
  vocabulary.replaceChildren();
  const words = vocabularyFor(node);
  const count = words.length + (words.length === 1 ? " term" : " terms");
  button(vocabulary, count, () => {
    show(title + " · Vocabulary");
    definitions(fields, words);
  }, "count", "book", "View vocabulary");

  if (route.length) {
    const nav = element(view, "nav");
    nav.setAttribute("aria-label", "Breadcrumb");
    button(nav, "Categories", () => goUp(0), "", "back");
    if (route.length === 2) {
      icon(nav, "right");
      button(nav, locate(root, route.slice(0, 1)).title, () => goUp(1));
    }
  }
  const row = element(view, "div", "", "heading");
  const heading = element(row, "h1", title);
  heading.id = "title";
  heading.tabIndex = -1;
  if (route.length < 2) {
    folderGrid(row, node);
  } else {
    const add = button(row, "New discovery", () => edit(), "primary", "add", "New discovery");
    add.setAttribute("aria-label", "New discovery");
    const list = element(view, "div", "", "cards");
    node.children.forEach(record => discoveryCard(list, record));
    if (!node.children.length) element(list, "p", "No discoveries yet.", "muted");
  }
}

function folderGrid(row, node) {
  const toggle = element(row, "div", "", "columns");
  toggle.setAttribute("role", "group");
  toggle.setAttribute("aria-label", "Grid layout");
  const grid = element(view, "div", "", "grid");
  function changeLayout(n) {
    columns = n;
    grid.dataset.columns = n;
    one.setAttribute("aria-pressed", n === 1);
    two.setAttribute("aria-pressed", n === 2);
  }
  const one = button(toggle, "", () => changeLayout(1), "", "single", "One column");
  const two = button(toggle, "", () => changeLayout(2), "", "double", "Two columns");
  changeLayout(columns);
  for (const child of node.children) {
    const tile = element(grid, "div", "", "tile");
    tile.dataset.id = child.id;
    const open = button(tile, child.title, () => enter(child.id), "cover", null, child.title);
    const image = element(open, "img");
    image.alt = "";
    if (child.cover instanceof Blob) {
      image.src = URL.createObjectURL(child.cover);
      imageUrls.push(image.src);
    } else {
      image.src = child.cover || placeholder;
    }
    button(tile, "", () => edit(child), "pencil", "edit", "Edit " + child.title);
  }
  button(grid, "New " + levels[route.length + 1], () => edit(), "tile create", "add");
}

function discoveryCard(list, record) {
  const card = element(list, "article");
  card.dataset.id = record.id;
  const summary = button(element(card, "h2"), record.title, () => {
    if (expanded.has(record.id)) expanded.delete(record.id);
    else expanded.add(record.id);
    sync();
  }, "summary");
  icon(summary, "down");
  const body = element(card, "div", "", "body");
  body.id = "details-" + record.id;
  summary.setAttribute("aria-controls", body.id);
  const content = element(body, "div");
  element(content, "h3", "Discovery");
  element(content, "p", record.description || "—");
  element(content, "h3", "Next step");
  element(content, "p", record.nextStep || "—");
  element(content, "h3", "Vocabulary");
  definitions(content, record.vocabulary);
  button(content, "Edit discovery", () => edit(record), "edit", "edit");

  function sync() {
    const open = expanded.has(record.id);
    summary.setAttribute("aria-expanded", open);
    body.inert = !open;
  }
  sync();
}

// Each level has a history entry. Both the back button and breadcrumbs use it.
function enter(key) {
  history.replaceState({ route, scroll: scrollY }, "");
  const next = [...route, key];
  history.pushState({ route: next, scroll: 0 }, "");
  navigate(next, 0);
}

function goUp(depth) {
  if (route.length > depth) history.go(depth - route.length);
}

function navigate(next, scroll) {
  const entering = next.length > route.length;
  const key = entering ? next[route.length] : route[next.length];
  const tile = () => Array.from(view.querySelectorAll(".tile")).find(el => el.dataset.id === key);
  const origin = entering ? tile() : view;
  const animate = origin && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const update = () => {
    route = next;
    expanded.clear();
    render();
    scrollTo(0, scroll);
    const target = entering ? view : tile();
    if (animate && target) target.style.viewTransitionName = "folder";
    const focus = entering ? $("#title") : target?.querySelector(".cover");
    focus?.focus({ preventScroll: true });
  };
  if (!animate) return update();
  // A rapid second navigation can interrupt an animation before cleanup.
  view.style.viewTransitionName = "";
  for (const item of view.querySelectorAll(".tile")) item.style.viewTransitionName = "";
  origin.style.viewTransitionName = "folder";
  const transition = document.startViewTransition(() => {
    origin.style.viewTransitionName = "";
    update();
  });
  transition.finished.then(() => {
    if (route !== next) return;
    view.style.viewTransitionName = "";
    if (tile()) tile().style.viewTransitionName = "";
  });
}

async function start() {
  root = await logStore.open(initialLog);
  history.scrollRestoration = "manual";
  const saved = history.state?.route;
  if (Array.isArray(saved) && locate(root, saved)) route = saved;
  history.replaceState({ route, scroll: 0 }, "");
  window.onpopstate = event => {
    if (dialog.open) dialog.close();
    const next = event.state?.route ?? [];
    navigate(locate(root, next) ? next : [], event.state?.scroll ?? 0);
  };
  $("#home").onclick = () => goUp(0);
  render();
}

function show(title, submit) {
  $("#heading").textContent = title;
  $("#warning").textContent = "";
  fields.replaceChildren();
  save.hidden = !submit;
  save.disabled = false;
  save.className = "primary";
  save.textContent = "Save";
  $("#cancel").textContent = submit ? "Cancel" : "Close";
  form.onsubmit = async event => {
    event.preventDefault();
    if (!submit || save.disabled) return;
    save.disabled = true;
    try {
      await submit();
    } catch (error) {
      $("#warning").textContent = error instanceof DOMException
        ? "Save failed. Check available browser storage and permissions."
        : error.message;
    } finally {
      save.disabled = false;
    }
  };
  if (!dialog.open) dialog.showModal();
}

function input(parent, label, value = "", rows = 0, required = true) {
  const field = element(element(parent, "label", label), rows ? "textarea" : "input");
  if (rows) field.rows = rows;
  field.value = value;
  field.required = required;
  field.oninput = () => field.setCustomValidity(required && !field.value.trim() ? "Enter text." : "");
  return field;
}

// Keep a bounded, metadata-free copy of each cover in the log.
async function resize(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/webp", 0.86);
    });
  } finally {
    bitmap.close();
  }
}

function coverEditor(initial) {
  let cover = initial;
  let url;
  const label = element(fields, "label", "Cover image (optional)");
  const upload = element(label, "input");
  upload.type = "file";
  upload.accept = "image/*";
  const preview = element(fields, "img", "", "preview");
  preview.alt = "Folder cover preview";
  const remove = button(fields, "Remove image", () => {
    upload.value = "";
    cover = null;
    $("#warning").textContent = "";
    refresh();
  });
  function refresh() {
    if (url) URL.revokeObjectURL(url);
    url = cover instanceof Blob ? URL.createObjectURL(cover) : null;
    preview.src = url || cover || placeholder;
    remove.hidden = !cover;
  }
  dialog.addEventListener("close", () => {
    if (url) URL.revokeObjectURL(url);
  }, { once: true });
  upload.onchange = async () => {
    const file = upload.files[0];
    if (!file) return;
    $("#warning").textContent = "";
    save.disabled = remove.disabled = upload.disabled = true;
    try {
      const blob = await resize(file);
      if (dialog.open && fields.contains(upload)) {
        cover = blob;
        refresh();
      }
    } catch {
      upload.value = "";
      if (fields.contains(upload)) $("#warning").textContent = "Cannot read this image. Try a JPEG, PNG or WebP file.";
    } finally {
      if (fields.contains(upload)) save.disabled = remove.disabled = upload.disabled = false;
    }
  };
  refresh();
  return () => cover;
}

function discoveryEditor(original) {
  const description = input(fields, "Discovery", original?.description, 4, false);
  const next = input(fields, "Next step", original?.nextStep, 2, false);
  element(fields, "h3", "Vocabulary");
  const list = element(fields, "div");
  const entries = new Map();
  function add(item = word("", "")) {
    const pair = element(list, "div", "", "pair");
    const group = element(pair, "div");
    const term = input(group, "Term", item.term);
    entries.set(item.id, [term, input(group, "Definition", item.definition, 2)]);
    button(pair, "Remove", () => {
      entries.delete(item.id);
      pair.remove();
    }, "danger");
    return term;
  }
  original?.vocabulary.forEach(add);
  button(fields, "Add term", () => add().focus(), "", "add");
  return () => ({
    description: description.value,
    nextStep: next.value,
    vocabulary: Array.from(entries, ([id, [term, definition]]) =>
      ({ id, term: term.value.trim(), definition: definition.value.trim() }))
  });
}

async function commit(change, focusId) {
  const draft = structuredClone(root);
  change(locate(draft, route).children);
  root = await logStore.save(draft);
  dialog.close();
  render();
  const focus = Array.from(view.querySelectorAll("[data-id]")).find(el => el.dataset.id === focusId);
  const target = focus?.querySelector(".cover, .summary") || $("#title");
  target.focus({ preventScroll: true });
  if (focusId) target.scrollIntoView({ block: "nearest" });
}

function edit(original) {
  const kind = levels[route.length + 1];
  const record = kind === "discovery";
  show((original ? "Edit " : "New ") + kind, () => {
    const title = name.value.trim();
    const item = original ? { ...original, title } : record ? { id: id(), title } : folder(title);
    if (record) Object.assign(item, readFields());
    else item.cover = readFields();
    return commit(children => {
      if (original) children[children.findIndex(child => child.id === item.id)] = item;
      else children.push(item);
    }, item.id);
  });
  const name = input(fields, record ? "Discovery title" : "Name", original?.title);
  const readFields = record ? discoveryEditor(original) : coverEditor(original?.cover);
  name.focus();
  name.select();
  if (original && !record) {
    button(fields, "Delete " + kind, () => {
      show("Delete " + kind + "?", () => commit(children => {
        children.splice(children.findIndex(child => child.id === original.id), 1);
      }));
      element(fields, "p", "“" + original.title + "” and all its contents will be permanently deleted.");
      save.textContent = "Delete";
      save.className = "danger";
      $("#cancel").focus();
    }, "danger");
  }
}

$("#cancel").onclick = () => dialog.close();
start().catch(error => {
  console.error(error);
  $("#error").textContent = "Could not open the discovery log. Check browser storage permissions. Existing records have been left in place.";
});

