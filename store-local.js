// מאגר נתונים מקומי (בדפדפן). משמש להרצה ולהדגמה בלי Supabase.
// שימו לב: במצב הזה הסיסמאות שמורות בדפדפן ואין אבטחה אמיתית. האבטחה האמיתית מגיעה עם Supabase.
(function () {
  const KEY = "mirevents_v1";
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function seed() {
    const g1 = uid(), g2 = uid(), g3 = uid();
    const admin = { id: uid(), name: "מנהל ראשי", username: "admin", password: "admin123", role: "admin" };
    const org = { id: uid(), name: "מארגן לדוגמה", username: "org", password: "org123", role: "organizer" };
    const names = [["אברהם","כהן"],["יצחק","לוי"],["יעקב","פרידמן"],["משה","גולדברג"],["אהרן","שטרן"],["יוסף","רוזנברג"],["דוד","ויס"],["שלמה","קליין"],["חיים","הורוביץ"],["מרדכי","שפירא"],["נחום","פישר"],["ברוך","לנדאו"]];
    const groups = [g1, g1, g1, g1, g2, g2, g2, g2, g3, g3, g3, g3];
    const people = names.map((n, i) => ({ id: uid(), first_name: n[0], last_name: n[1], phone: "05" + (20000000 + i * 731) , group_id: groups[i], notes: "" }));
    const today = new Date(); const iso = (d) => d.toISOString().slice(0, 10);
    const e1 = { id: uid(), title: "כנס חנוכה", type: "כנס", date: iso(today), time: "19:30", place: "היכל הישיבה", notes: "", group_ids: [g1, g2], organizer_ids: [org.id] };
    const later = new Date(today); later.setDate(later.getDate() + 14);
    const e2 = { id: uid(), title: "מכירת בדים", type: "מכירה", date: iso(later), time: "16:00", place: "אולם קטן", notes: "", group_ids: [g3], organizer_ids: [] };
    return {
      users: [admin, org],
      groups: [{ id: g1, name: "שיעור א" }, { id: g2, name: "שיעור ב" }, { id: g3, name: "אברכים" }],
      people, events: [e1, e2], attendance: [], session: null
    };
  }

  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.users) return s; } catch (e) {}
    const s = seed(); save(s); return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  let db = load();
  const commit = () => save(db);
  const pub = (u) => u && ({ id: u.id, name: u.name, username: u.username, role: u.role });
  const me = () => pub(db.users.find((u) => u.id === db.session));

  window.LocalStore = {
    mode: "local",
    async currentUser() { return me() || null; },
    async login(username, password) {
      const u = db.users.find((x) => x.username === username.trim() && x.password === password);
      if (!u) throw new Error("שם משתמש או סיסמה שגויים");
      db.session = u.id; commit(); return pub(u);
    },
    async logout() { db.session = null; commit(); },

    async listUsers() { return db.users.map(pub); },
    async saveUser(u) {
      if (db.users.some((x) => x.username === u.username && x.id !== u.id)) throw new Error("שם המשתמש כבר קיים");
      if (u.id) {
        const x = db.users.find((y) => y.id === u.id);
        Object.assign(x, { name: u.name, username: u.username, role: u.role });
        if (u.password) x.password = u.password;
      } else {
        if (!u.password) throw new Error("צריך סיסמה למשתמש חדש");
        db.users.push({ id: uid(), name: u.name, username: u.username, password: u.password, role: u.role });
      }
      commit();
    },
    async deleteUser(id) { db.users = db.users.filter((u) => u.id !== id); db.events.forEach((e) => e.organizer_ids = e.organizer_ids.filter((o) => o !== id)); commit(); },

    async listGroups() { return [...db.groups].sort((a, b) => a.name.localeCompare(b.name, "he")); },
    async saveGroup(g) {
      if (g.id) Object.assign(db.groups.find((x) => x.id === g.id), { name: g.name });
      else { g = { id: uid(), name: g.name }; db.groups.push(g); }
      commit(); return g;
    },
    async deleteGroup(id) {
      if (db.people.some((p) => p.group_id === id)) throw new Error("יש אנשים בקבוצה הזו. העבירו אותם קודם לקבוצה אחרת.");
      db.groups = db.groups.filter((g) => g.id !== id);
      db.events.forEach((e) => e.group_ids = e.group_ids.filter((x) => x !== id));
      commit();
    },

    async listPeople() { return [...db.people]; },
    async savePerson(p) {
      if (p.id) Object.assign(db.people.find((x) => x.id === p.id), p);
      else db.people.push({ ...p, id: uid() });
      commit();
    },
    async deletePerson(id) { db.people = db.people.filter((p) => p.id !== id); db.attendance = db.attendance.filter((a) => a.person_id !== id); commit(); },
    async importPeople(rows) { rows.forEach((r) => db.people.push({ ...r, id: uid() })); commit(); },

    async listEvents() {
      const u = me(); let evs = db.events;
      if (u && u.role !== "admin") evs = evs.filter((e) => e.organizer_ids.includes(u.id));
      return [...evs];
    },
    async getEvent(id) { return db.events.find((e) => e.id === id) || null; },
    async saveEvent(e) {
      if (e.id) Object.assign(db.events.find((x) => x.id === e.id), e);
      else { e = { ...e, id: uid() }; db.events.push(e); }
      commit(); return e;
    },
    async deleteEvent(id) { db.events = db.events.filter((e) => e.id !== id); db.attendance = db.attendance.filter((a) => a.event_id !== id); commit(); },

    // רשימת מוזמנים: כל האנשים בקבוצות שהוזמנו לאירוע
    async invitees(event) { return db.people.filter((p) => event.group_ids.includes(p.group_id)); },
    async getAttendance(eventId) {
      const m = {}; db.attendance.filter((a) => a.event_id === eventId).forEach((a) => m[a.person_id] = a.arrived_at); return m;
    },
    async setArrival(eventId, personId, arrived) {
      db.attendance = db.attendance.filter((a) => !(a.event_id === eventId && a.person_id === personId));
      if (arrived) db.attendance.push({ event_id: eventId, person_id: personId, arrived_at: new Date().toISOString() });
      commit();
    },
    async resetDemo() { localStorage.removeItem(KEY); db = load(); }
  };
})();
