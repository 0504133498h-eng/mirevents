// אתר אירועי הישיבה: ניווט, מסכים ופעולות
const Store = window.SupabaseStore || window.LocalStore;
const app = document.getElementById("app");
let ME = null;

// ---------- עזרים ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fullName = (p) => `${p.first_name || ""} ${p.last_name || ""}`.trim();
const normPhone = (s) => String(s ?? "").replace(/\D/g, "");
const isAdmin = () => ME && ME.role === "admin";
const todayIso = () => new Date().toLocaleDateString("en-CA");
function gregDate(iso) { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }
function dateLine(e) { return [hebrewDate(e.date), gregDate(e.date), e.time].filter(Boolean).join(" · "); }
function toast(msg, bad) {
  const t = $("#toast"); t.textContent = msg; t.className = bad ? "bad" : ""; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 3000);
}
async function guard(fn) { try { await fn(); } catch (e) { toast(e.message || String(e), true); } }

// ---------- ניווט ----------
const routes = {
  login: viewLogin, events: viewEvents, event: viewEvent, "event-edit": viewEventEdit,
  people: viewPeople, import: viewImport, groups: viewGroups, users: viewUsers
};
const adminOnly = ["event-edit", "people", "import", "groups", "users"];

async function router() {
  const [name = "events", arg] = location.hash.replace(/^#\/?/, "").split("/");
  ME = await Store.currentUser();
  if (!ME && name !== "login") return (location.hash = "#/login");
  if (ME && name === "login") return (location.hash = "#/events");
  if (adminOnly.includes(name) && !isAdmin()) return (location.hash = "#/events");
  renderTop(name);
  app.innerHTML = '<p class="muted">טוען…</p>';
  await guard(() => (routes[name] || viewEvents)(arg));
}
window.addEventListener("hashchange", router);

function renderTop(active) {
  const bar = $("#topbar");
  bar.hidden = !ME;
  if (!ME) return;
  const links = [["events", "אירועים"]];
  if (isAdmin()) links.push(["people", "אנשים"], ["groups", "קבוצות"], ["users", "צוות"]);
  $("#nav").innerHTML = links.map(([r, t]) => `<a href="#/${r}" class="${active === r || (r === "events" && active.startsWith("event")) || (r === "people" && active === "import") ? "on" : ""}">${t}</a>`).join("");
  $("#whoName").textContent = `${ME.name} (${ME.role === "admin" ? "מנהל" : "מארגן"})`;
}
$("#logoutBtn").onclick = () => guard(async () => { await Store.logout(); location.hash = "#/login"; });

// ---------- כניסה ----------
async function viewLogin() {
  app.innerHTML = `
  <form class="card login" id="loginForm">
    <h1>אירועי הישיבה</h1>
    <p class="muted">כניסה לצוות בלבד</p>
    <label>שם משתמש<input name="u" autocomplete="username" required></label>
    <label>סיסמה<input name="p" type="password" autocomplete="current-password" required></label>
    <button class="primary big">כניסה</button>
    ${Store.mode === "local" ? `<p class="demo">מצב הדגמה מקומי. מנהל: admin / admin123 · מארגן: org / org123</p>` : ""}
  </form>`;
  $("#loginForm").onsubmit = (ev) => {
    ev.preventDefault();
    const f = ev.target;
    guard(async () => { await Store.login(f.u.value, f.p.value); location.hash = "#/events"; });
  };
}

// ---------- רשימת אירועים ----------
async function viewEvents() {
  const evs = await Store.listEvents();
  const t = todayIso();
  const upcoming = evs.filter((e) => !e.date || e.date >= t).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const past = evs.filter((e) => e.date && e.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const card = (e) => `
    <a class="card event-card ${e.date === t ? "today" : ""}" href="#/event/${e.id}">
      ${e.date === t ? '<span class="badge">היום</span>' : ""}
      <div class="ev-title">${esc(e.title)}</div>
      <div class="muted">${esc(e.type)}${e.place ? " · " + esc(e.place) : ""}</div>
      <div class="ev-date">${esc(dateLine(e))}</div>
    </a>`;
  app.innerHTML = `
    <div class="row-head"><h2>אירועים קרובים</h2>${isAdmin() ? '<a class="btn primary" href="#/event-edit">+ אירוע חדש</a>' : ""}</div>
    ${upcoming.map(card).join("") || `<p class="muted">${isAdmin() ? "אין אירועים קרובים." : "לא שויכת עדיין לאף אירוע."}</p>`}
    ${past.length ? `<details class="past"><summary>אירועים שהיו (${past.length})</summary>${past.map(card).join("")}</details>` : ""}`;
}

// ---------- יצירה ועריכה של אירוע ----------
async function viewEventEdit(id) {
  const [groups, users, ev] = await Promise.all([Store.listGroups(), Store.listUsers(), id ? Store.getEvent(id) : null]);
  const e = ev || { title: "", type: "", date: "", time: "", place: "", notes: "", group_ids: [], organizer_ids: [] };
  const types = ["כנס", "מכירה", "שיעור", "סעודה", "אחר"];
  app.innerHTML = `
  <form class="card" id="evForm">
    <h2>${id ? "עריכת אירוע" : "אירוע חדש"}</h2>
    <label>שם האירוע<input name="title" required value="${esc(e.title)}"></label>
    <label>סוג<input name="type" list="types" value="${esc(e.type)}"><datalist id="types">${types.map((t) => `<option value="${t}">`).join("")}</datalist></label>
    <div class="two">
      <label>תאריך<input name="date" type="date" value="${esc(e.date)}"></label>
      <label>שעה<input name="time" type="time" value="${esc(e.time)}"></label>
    </div>
    <p class="muted" id="hebPreview">${esc(hebrewDate(e.date))}</p>
    <label>מקום<input name="place" value="${esc(e.place)}"></label>
    <label>הערות<textarea name="notes" rows="2">${esc(e.notes)}</textarea></label>
    <fieldset><legend>קבוצות מוזמנות</legend>
      ${groups.map((g) => `<label class="chk"><input type="checkbox" name="g" value="${g.id}" ${e.group_ids.includes(g.id) ? "checked" : ""}> ${esc(g.name)}</label>`).join("") || '<p class="muted">אין קבוצות עדיין. צרו קבוצות במסך "קבוצות".</p>'}
    </fieldset>
    <fieldset><legend>מארגנים משויכים</legend>
      ${users.filter((u) => u.role === "organizer").map((u) => `<label class="chk"><input type="checkbox" name="o" value="${u.id}" ${e.organizer_ids.includes(u.id) ? "checked" : ""}> ${esc(u.name)}</label>`).join("") || '<p class="muted">אין מארגנים. הוסיפו במסך "צוות".</p>'}
    </fieldset>
    <div class="actions">
      <button class="primary">שמירה</button>
      <a class="btn" href="${id ? "#/event/" + id : "#/events"}">ביטול</a>
      ${id ? '<button type="button" class="danger" id="delEv">מחיקת האירוע</button>' : ""}
    </div>
  </form>`;
  const f = $("#evForm");
  f.date.oninput = () => ($("#hebPreview").textContent = hebrewDate(f.date.value));
  f.onsubmit = (x) => {
    x.preventDefault();
    guard(async () => {
      const saved = await Store.saveEvent({
        ...(id ? { id } : {}), title: f.title.value.trim(), type: f.type.value.trim(), date: f.date.value, time: f.time.value,
        place: f.place.value.trim(), notes: f.notes.value.trim(),
        group_ids: $$('input[name="g"]:checked', f).map((c) => c.value), organizer_ids: $$('input[name="o"]:checked', f).map((c) => c.value)
      });
      toast("האירוע נשמר"); location.hash = "#/event/" + saved.id;
    });
  };
  if (id) $("#delEv").onclick = () => confirm("למחוק את האירוע ואת כל סימוני ההגעה שלו?") && guard(async () => { await Store.deleteEvent(id); location.hash = "#/events"; });
}

// ---------- מסך אירוע וסימון הגעה ----------
async function viewEvent(id) {
  const e = await Store.getEvent(id);
  if (!e) { app.innerHTML = '<p class="muted">האירוע לא נמצא.</p>'; return; }
  const [people, groups, att] = await Promise.all([Store.invitees(e), Store.listGroups(), Store.getAttendance(id)]);
  const gName = Object.fromEntries(groups.map((g) => [g.id, g.name]));
  people.sort((a, b) => (a.last_name + a.first_name).localeCompare(b.last_name + b.first_name, "he"));
  let filter = "all", q = "";

  app.innerHTML = `
  <div class="card ev-head">
    <div class="row-head"><h2>${esc(e.title)}</h2>
      <div class="actions">
        ${isAdmin() ? `<a class="btn" href="#/event-edit/${id}">עריכה</a><button id="exportBtn">ייצוא לאקסל</button>` : ""}
      </div>
    </div>
    <div class="muted">${esc(e.type)}${e.place ? " · " + esc(e.place) : ""}</div>
    <div class="ev-date">${esc(dateLine(e))}</div>
    <div class="muted small">מוזמנים: ${e.group_ids.map((g) => esc(gName[g] || "")).join(", ") || "לא נבחרו קבוצות"}</div>
  </div>
  <div class="counter" id="counter"></div>
  <div class="sticky-tools">
    <input id="q" type="search" placeholder="חיפוש לפי שם או טלפון" autocomplete="off">
    <div class="seg" id="seg">
      <button data-f="all" class="on">כולם</button><button data-f="no">טרם הגיעו</button><button data-f="yes">הגיעו</button>
    </div>
  </div>
  <div id="list"></div>`;

  const counter = () => {
    const n = people.filter((p) => att[p.id]).length;
    $("#counter").innerHTML = `<b>${n}</b> הגיעו מתוך <b>${people.length}</b> מוזמנים`;
  };
  const draw = () => {
    const qq = q.trim(), qd = normPhone(qq);
    const rows = people.filter((p) => {
      if (filter === "yes" && !att[p.id]) return false;
      if (filter === "no" && att[p.id]) return false;
      if (!qq) return true;
      return fullName(p).includes(qq) || `${p.last_name} ${p.first_name}`.includes(qq) || (qd && normPhone(p.phone).includes(qd));
    });
    $("#list").innerHTML = rows.map((p) => `
      <button class="person ${att[p.id] ? "arrived" : ""}" data-id="${p.id}">
        <span class="pname">${esc(fullName(p))}</span>
        <span class="pmeta">${esc(gName[p.group_id] || "")}${p.phone ? " · " + esc(p.phone) : ""}</span>
        <span class="mark">${att[p.id] ? "✓ הגיע " + new Date(att[p.id]).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) : "סימון הגעה"}</span>
      </button>`).join("") || `<p class="muted">${people.length ? "אין תוצאות." : "אין מוזמנים. בחרו קבוצות מוזמנות לאירוע."}</p>`;
    counter();
  };
  $("#q").oninput = (x) => { q = x.target.value; draw(); };
  $("#seg").onclick = (x) => {
    const b = x.target.closest("button"); if (!b) return;
    filter = b.dataset.f; $$("#seg button").forEach((y) => y.classList.toggle("on", y === b)); draw();
  };
  $("#list").onclick = (x) => {
    const b = x.target.closest(".person"); if (!b) return;
    const pid = b.dataset.id, now = !att[pid];
    if (!now && !confirm("לבטל את סימון ההגעה?")) return;
    guard(async () => {
      await Store.setArrival(id, pid, now);
      if (now) att[pid] = new Date().toISOString(); else delete att[pid];
      draw();
      if (now && q) { $("#q").value = ""; q = ""; draw(); $("#q").focus(); }
    });
  };
  if (isAdmin()) $("#exportBtn").onclick = () => {
    const rows = people.map((p) => ({
      "שם פרטי": p.first_name, "שם משפחה": p.last_name, "טלפון": p.phone, "קבוצה": gName[p.group_id] || "",
      "הגיע": att[p.id] ? "כן" : "לא", "שעת הגעה": att[p.id] ? new Date(att[p.id]).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) : ""
    }));
    downloadXlsx(rows, `${e.title} ${e.date || ""}`.trim());
  };
  draw();
}

function downloadXlsx(rows, name) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, "רשימה");
  XLSX.writeFile(wb, name.replace(/[\\/:*?"<>|]/g, "-") + ".xlsx");
}

// ---------- מאגר אנשים ----------
async function viewPeople() {
  const [people, groups] = await Promise.all([Store.listPeople(), Store.listGroups()]);
  const gName = Object.fromEntries(groups.map((g) => [g.id, g.name]));
  people.sort((a, b) => (a.last_name + a.first_name).localeCompare(b.last_name + b.first_name, "he"));
  let q = "", gf = "";
  app.innerHTML = `
    <div class="row-head"><h2>אנשים (${people.length})</h2>
      <div class="actions">
        <button class="primary" id="addP">+ הוספה</button>
        <a class="btn" href="#/import">ייבוא מאקסל</a>
        <button id="expP">ייצוא</button>
      </div>
    </div>
    <div id="pform"></div>
    <div class="filters">
      <input id="q" type="search" placeholder="חיפוש לפי שם או טלפון">
      <select id="gf"><option value="">כל הקבוצות</option>${groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}</select>
    </div>
    <div id="list" class="table"></div>`;

  const draw = () => {
    const qd = normPhone(q);
    const rows = people.filter((p) => (!gf || p.group_id === gf) && (!q || fullName(p).includes(q) || `${p.last_name} ${p.first_name}`.includes(q) || (qd && normPhone(p.phone).includes(qd))));
    $("#list").innerHTML = rows.slice(0, 300).map((p) => `
      <div class="trow"><div><b>${esc(fullName(p))}</b><div class="muted small">${esc(gName[p.group_id] || "ללא קבוצה")}${p.phone ? " · " + esc(p.phone) : ""}${p.notes ? " · " + esc(p.notes) : ""}</div></div>
      <button class="link" data-edit="${p.id}">עריכה</button></div>`).join("") +
      (rows.length > 300 ? `<p class="muted">מוצגים 300 מתוך ${rows.length}. צמצמו בחיפוש.</p>` : "") +
      (!rows.length ? '<p class="muted">לא נמצאו אנשים.</p>' : "");
  };
  const form = (p) => {
    p = p || { first_name: "", last_name: "", phone: "", group_id: gf || "", notes: "" };
    $("#pform").innerHTML = `
      <form class="card" id="pf">
        <h3>${p.id ? "עריכת פרטים" : "איש חדש"}</h3>
        <div class="two"><label>שם פרטי<input name="first_name" required value="${esc(p.first_name)}"></label>
        <label>שם משפחה<input name="last_name" value="${esc(p.last_name)}"></label></div>
        <div class="two"><label>טלפון<input name="phone" type="tel" value="${esc(p.phone)}"></label>
        <label>קבוצה<select name="group_id"><option value="">ללא</option>${groups.map((g) => `<option value="${g.id}" ${g.id === p.group_id ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label></div>
        <label>הערות<input name="notes" value="${esc(p.notes)}"></label>
        <div class="actions"><button class="primary">שמירה</button><button type="button" id="cancelP">ביטול</button>
        ${p.id ? '<button type="button" class="danger" id="delP">מחיקה</button>' : ""}</div>
      </form>`;
    const f = $("#pf"); f.first_name.focus();
    $("#cancelP").onclick = () => ($("#pform").innerHTML = "");
    f.onsubmit = (x) => {
      x.preventDefault();
      guard(async () => {
        const data = Object.fromEntries(["first_name", "last_name", "phone", "group_id", "notes"].map((k) => [k, f[k].value.trim()]));
        const dup = data.phone && people.find((o) => o.id !== p.id && normPhone(o.phone) === normPhone(data.phone));
        if (dup && !confirm(`הטלפון הזה כבר רשום אצל ${fullName(dup)}. לשמור בכל זאת?`)) return;
        await Store.savePerson(p.id ? { ...data, id: p.id } : data);
        toast("נשמר"); viewPeople();
      });
    };
    if (p.id) $("#delP").onclick = () => confirm(`למחוק את ${fullName(p)}?`) && guard(async () => { await Store.deletePerson(p.id); toast("נמחק"); viewPeople(); });
  };
  $("#addP").onclick = () => form();
  $("#list").onclick = (x) => { const id = x.target.dataset.edit; if (id) { form(people.find((p) => p.id === id)); scrollTo(0, 0); } };
  $("#q").oninput = (x) => { q = x.target.value.trim(); draw(); };
  $("#gf").onchange = (x) => { gf = x.target.value; draw(); };
  $("#expP").onclick = () => downloadXlsx(people.map((p) => ({ "שם פרטי": p.first_name, "שם משפחה": p.last_name, "טלפון": p.phone, "קבוצה": gName[p.group_id] || "", "הערות": p.notes })), "מאגר אנשים");
  draw();
}

// ---------- ייבוא מאקסל ----------
const COLS = {
  first_name: ["שם פרטי", "פרטי", "first name", "first_name"],
  last_name: ["שם משפחה", "משפחה", "last name", "last_name"],
  full: ["שם", "שם מלא", "name"],
  phone: ["טלפון", "נייד", "פלאפון", "טל", "phone", "מספר טלפון"],
  group: ["קבוצה", "שיעור", "חבורה", "group"],
  notes: ["הערות", "הערה", "notes"]
};
function pickCol(headers, keys) { return headers.find((h) => keys.includes(String(h).trim().toLowerCase())); }

async function viewImport() {
  app.innerHTML = `
    <div class="card">
      <h2>ייבוא אנשים מאקסל</h2>
      <p>השורה הראשונה בקובץ צריכה להיות כותרות. עמודות מוכרות: <b>שם פרטי</b>, <b>שם משפחה</b> (או <b>שם</b> מלא), <b>טלפון</b>, <b>קבוצה</b>, <b>הערות</b>.</p>
      <p class="muted small">קבוצה שלא קיימת עדיין תיווצר אוטומטית. שורה עם טלפון שכבר קיים במאגר או בקובץ לא תיובא.</p>
      <input type="file" id="file" accept=".xlsx,.xls,.csv">
      <p><button class="link" id="tpl">הורדת קובץ דוגמה</button></p>
    </div>
    <div id="preview"></div>`;
  $("#tpl").onclick = () => downloadXlsx([{ "שם פרטי": "ישראל", "שם משפחה": "ישראלי", "טלפון": "0501234567", "קבוצה": "שיעור א", "הערות": "" }], "תבנית ייבוא");
  $("#file").onchange = (x) => guard(async () => {
    const file = x.target.files[0]; if (!file) return;
    const wb = XLSX.read(await file.arrayBuffer());
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false });
    if (!raw.length) throw new Error("הקובץ ריק");
    const headers = Object.keys(raw[0]);
    const c = Object.fromEntries(Object.entries(COLS).map(([k, keys]) => [k, pickCol(headers, keys)]));
    if (!c.first_name && !c.full) throw new Error("לא נמצאה עמודת שם. צריך עמודה בשם 'שם פרטי' או 'שם'.");
    const [people, groups] = await Promise.all([Store.listPeople(), Store.listGroups()]);
    const known = new Set(people.map((p) => normPhone(p.phone)).filter(Boolean));
    const gByName = Object.fromEntries(groups.map((g) => [g.name.trim(), g.id]));
    const seen = new Set();
    const rows = raw.map((r) => {
      let first = c.first_name ? String(r[c.first_name]).trim() : "", last = c.last_name ? String(r[c.last_name]).trim() : "";
      if (!first && c.full) { const parts = String(r[c.full]).trim().split(/\s+/); first = parts.shift() || ""; last = last || parts.join(" "); }
      let phone = c.phone ? String(r[c.phone]).trim() : "";
      if (/^5\d{8}$/.test(normPhone(phone))) phone = "0" + normPhone(phone); // אקסל מוחק את ה-0 בהתחלה
      const group = c.group ? String(r[c.group]).trim() : "";
      const np = normPhone(phone);
      let status = "ok";
      if (!first && !last) status = "noname";
      else if (np && known.has(np)) status = "dup";
      else if (np && seen.has(np)) status = "dupfile";
      if (np) seen.add(np);
      return { first_name: first, last_name: last, phone, group, notes: c.notes ? String(r[c.notes]).trim() : "", status };
    });
    const good = rows.filter((r) => r.status === "ok");
    const newGroups = [...new Set(good.map((r) => r.group).filter((g) => g && !gByName[g]))];
    const label = { ok: "ייובא", noname: "חסר שם", dup: "כבר קיים", dupfile: "כפול בקובץ" };
    $("#preview").innerHTML = `
      <div class="card">
        <h3>תצוגה מקדימה</h3>
        <p><b>${good.length}</b> ייובאו, <b>${rows.length - good.length}</b> ידלגו.${newGroups.length ? ` קבוצות חדשות שייווצרו: ${newGroups.map(esc).join(", ")}.` : ""}</p>
        <p class="muted small">עמודות שזוהו: ${Object.entries(c).filter(([, v]) => v).map(([, v]) => esc(v)).join(", ")}</p>
        <div class="scroll"><table><tr><th>מצב</th><th>שם פרטי</th><th>שם משפחה</th><th>טלפון</th><th>קבוצה</th></tr>
        ${rows.slice(0, 200).map((r) => `<tr class="${r.status}"><td>${label[r.status]}</td><td>${esc(r.first_name)}</td><td>${esc(r.last_name)}</td><td>${esc(r.phone)}</td><td>${esc(r.group)}</td></tr>`).join("")}
        </table>${rows.length > 200 ? `<p class="muted">מוצגות 200 שורות ראשונות מתוך ${rows.length}.</p>` : ""}</div>
        <div class="actions"><button class="primary" id="doImport" ${good.length ? "" : "disabled"}>ייבוא ${good.length} אנשים</button><a class="btn" href="#/people">ביטול</a></div>
      </div>`;
    $("#doImport").onclick = () => guard(async () => {
      $("#doImport").disabled = true;
      for (const name of newGroups) gByName[name] = (await Store.saveGroup({ name })).id;
      await Store.importPeople(good.map((r) => ({ first_name: r.first_name, last_name: r.last_name, phone: r.phone, group_id: gByName[r.group] || null, notes: r.notes })));
      toast(`יובאו ${good.length} אנשים`); location.hash = "#/people";
    });
  });
}

// ---------- קבוצות ----------
async function viewGroups() {
  const [groups, people] = await Promise.all([Store.listGroups(), Store.listPeople()]);
  const count = (id) => people.filter((p) => p.group_id === id).length;
  app.innerHTML = `
    <h2>קבוצות</h2>
    <form class="card inline" id="gf"><input name="name" placeholder="שם קבוצה חדשה" required><button class="primary">הוספה</button></form>
    <div class="table" id="glist">${groups.map((g) => `
      <div class="trow"><div><b>${esc(g.name)}</b> <span class="muted small">${count(g.id)} אנשים</span></div>
      <div><button class="link" data-ren="${g.id}">שינוי שם</button> <button class="link danger-t" data-del="${g.id}">מחיקה</button></div></div>`).join("") || '<p class="muted">אין קבוצות.</p>'}</div>`;
  $("#gf").onsubmit = (x) => { x.preventDefault(); guard(async () => { await Store.saveGroup({ name: x.target.name.value.trim() }); viewGroups(); }); };
  $("#glist").onclick = (x) => {
    const r = x.target.dataset.ren, d = x.target.dataset.del;
    if (r) { const g = groups.find((y) => y.id === r); const n = prompt("שם חדש לקבוצה", g.name); if (n && n.trim()) guard(async () => { await Store.saveGroup({ id: r, name: n.trim() }); viewGroups(); }); }
    if (d && confirm("למחוק את הקבוצה?")) guard(async () => { await Store.deleteGroup(d); viewGroups(); });
  };
}

// ---------- צוות (משתמשים) ----------
async function viewUsers() {
  const users = await Store.listUsers();
  const sbNote = Store.mode === "supabase" ? `<p class="muted small">משתמש חדש יוצרים ב-Supabase תחת Authentication, עם מייל בצורה <b>שם-משתמש@${esc(APP_CONFIG.USER_EMAIL_DOMAIN)}</b>. אחר כך הוא מופיע כאן, ומגדירים לו שם ותפקיד.</p>` : "";
  app.innerHTML = `
    <div class="row-head"><h2>צוות</h2>${Store.mode === "local" ? '<button class="primary" id="addU">+ משתמש</button>' : ""}</div>
    ${sbNote}<div id="uform"></div>
    <div class="table">${users.map((u) => `
      <div class="trow"><div><b>${esc(u.name)}</b><div class="muted small">${esc(u.username)} · ${u.role === "admin" ? "מנהל" : "מארגן"}</div></div>
      <button class="link" data-edit="${u.id}">עריכה</button></div>`).join("")}</div>
    ${Store.mode === "local" ? '<p><button class="link danger-t" id="reset">איפוס נתוני ההדגמה</button></p>' : ""}`;
  const form = (u) => {
    u = u || { name: "", username: "", role: "organizer" };
    $("#uform").innerHTML = `
      <form class="card" id="uf">
        <label>שם לתצוגה<input name="name" required value="${esc(u.name)}"></label>
        <label>שם משתמש<input name="username" required value="${esc(u.username)}" ${Store.mode === "supabase" ? "disabled" : ""}></label>
        ${Store.mode === "local" ? `<label>סיסמה${u.id ? " (ריק = ללא שינוי)" : ""}<input name="password" type="password" ${u.id ? "" : "required"}></label>` : ""}
        <label>תפקיד<select name="role"><option value="organizer">מארגן</option><option value="admin" ${u.role === "admin" ? "selected" : ""}>מנהל</option></select></label>
        <div class="actions"><button class="primary">שמירה</button><button type="button" id="cu">ביטול</button>
        ${u.id && u.id !== ME.id && Store.mode === "local" ? '<button type="button" class="danger" id="du">מחיקה</button>' : ""}</div>
      </form>`;
    const f = $("#uf");
    $("#cu").onclick = () => ($("#uform").innerHTML = "");
    f.onsubmit = (x) => { x.preventDefault(); guard(async () => {
      if (u.id === ME.id && f.role.value !== "admin") throw new Error("אי אפשר להוריד את עצמך מתפקיד מנהל");
      await Store.saveUser({ id: u.id, name: f.name.value.trim(), username: f.username.value.trim(), password: f.password ? f.password.value : "", role: f.role.value });
      toast("נשמר"); viewUsers();
    }); };
    if ($("#du")) $("#du").onclick = () => confirm("למחוק את המשתמש?") && guard(async () => { await Store.deleteUser(u.id); viewUsers(); });
  };
  if ($("#addU")) $("#addU").onclick = () => form();
  if ($("#reset")) $("#reset").onclick = () => confirm("למחוק את כל הנתונים ולחזור לנתוני הדוגמה?") && guard(async () => { await Store.resetDemo(); location.hash = "#/login"; router(); });
  $$("[data-edit]").forEach((b) => (b.onclick = () => form(users.find((u) => u.id === b.dataset.edit))));
}

router();
