// מאגר נתונים ב-Supabase. נבחר אוטומטית כשממלאים את config.js.
// עדיין לא נבדק מול פרויקט Supabase אמיתי.
(function () {
  const cfg = window.APP_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) return;
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const toEmail = (u) => (u.includes("@") ? u : u.trim().toLowerCase() + "@" + cfg.USER_EMAIL_DOMAIN);
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  let cachedMe = null;

  async function me() {
    if (cachedMe) return cachedMe;
    const { data } = await sb.auth.getUser();
    if (!data || !data.user) return null;
    cachedMe = ok(await sb.from("profiles").select("id,name,username,role").eq("id", data.user.id).single());
    return cachedMe;
  }
  function shapeEvent(e) {
    return { ...e, group_ids: (e.event_groups || []).map((x) => x.group_id), organizer_ids: (e.event_organizers || []).map((x) => x.user_id) };
  }
  const EVENT_SELECT = "*, event_groups(group_id), event_organizers(user_id)";

  window.SupabaseStore = {
    mode: "supabase",
    async currentUser() { try { return await me(); } catch (e) { return null; } },
    async login(username, password) {
      const { error } = await sb.auth.signInWithPassword({ email: toEmail(username), password });
      if (error) throw new Error("שם משתמש או סיסמה שגויים");
      cachedMe = null; return me();
    },
    async logout() { cachedMe = null; await sb.auth.signOut(); },

    async listUsers() { return ok(await sb.from("profiles").select("id,name,username,role").order("name")); },
    async saveUser(u) {
      if (!u.id) throw new Error("במצב Supabase יוצרים משתמש חדש בלוח הבקרה של Supabase (ראו הוראות), ואז מגדירים לו כאן שם ותפקיד.");
      ok(await sb.from("profiles").update({ name: u.name, role: u.role }).eq("id", u.id));
    },
    async deleteUser() { throw new Error("מחיקת משתמש נעשית בלוח הבקרה של Supabase."); },

    async listGroups() { return ok(await sb.from("groups").select("*").order("name")); },
    async saveGroup(g) {
      if (g.id) { ok(await sb.from("groups").update({ name: g.name }).eq("id", g.id)); return g; }
      return ok(await sb.from("groups").insert({ name: g.name }).select().single());
    },
    async deleteGroup(id) {
      const { error } = await sb.from("groups").delete().eq("id", id);
      if (error) throw new Error("יש אנשים בקבוצה הזו. העבירו אותם קודם לקבוצה אחרת.");
    },

    async listPeople() {
      // Supabase מחזיר עד 1000 שורות בכל פעם, לכן קוראים בחלקים
      let all = [];
      for (let from = 0; ; from += 1000) {
        const part = ok(await sb.from("people").select("*").order("id").range(from, from + 999));
        all = all.concat(part);
        if (part.length < 1000) return all;
      }
    },
    async savePerson(p) {
      const row = { first_name: p.first_name, last_name: p.last_name, phone: p.phone, group_id: p.group_id || null, notes: p.notes };
      if (p.id) ok(await sb.from("people").update(row).eq("id", p.id)); else ok(await sb.from("people").insert(row));
    },
    async deletePerson(id) { ok(await sb.from("people").delete().eq("id", id)); },
    async importPeople(rows) {
      for (let i = 0; i < rows.length; i += 500) ok(await sb.from("people").insert(rows.slice(i, i + 500)));
    },

    async listEvents() { return ok(await sb.from("events").select(EVENT_SELECT)).map(shapeEvent); },
    async getEvent(id) { return shapeEvent(ok(await sb.from("events").select(EVENT_SELECT).eq("id", id).single())); },
    async saveEvent(e) {
      const row = { title: e.title, type: e.type, date: e.date || null, time: e.time, place: e.place, notes: e.notes };
      let id = e.id;
      if (id) ok(await sb.from("events").update(row).eq("id", id));
      else id = ok(await sb.from("events").insert(row).select("id").single()).id;
      ok(await sb.from("event_groups").delete().eq("event_id", id));
      ok(await sb.from("event_organizers").delete().eq("event_id", id));
      if (e.group_ids.length) ok(await sb.from("event_groups").insert(e.group_ids.map((g) => ({ event_id: id, group_id: g }))));
      if (e.organizer_ids.length) ok(await sb.from("event_organizers").insert(e.organizer_ids.map((u) => ({ event_id: id, user_id: u }))));
      return { ...e, id };
    },
    async deleteEvent(id) { ok(await sb.from("events").delete().eq("id", id)); },

    async invitees(event) {
      if (!event.group_ids.length) return [];
      return ok(await sb.from("people").select("*").in("group_id", event.group_ids));
    },
    async getAttendance(eventId) {
      const m = {}; ok(await sb.from("attendance").select("person_id,arrived_at").eq("event_id", eventId)).forEach((a) => m[a.person_id] = a.arrived_at); return m;
    },
    async setArrival(eventId, personId, arrived) {
      if (arrived) ok(await sb.from("attendance").upsert({ event_id: eventId, person_id: personId }));
      else ok(await sb.from("attendance").delete().eq("event_id", eventId).eq("person_id", personId));
    }
  };
})();
