// תאריך עברי באותיות (למשל: כ״ב בכסלו תשפ״ז), על בסיס יכולות התאריך של הדפדפן
(function () {
  const ONES = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
  const TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
  const HUNDREDS = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"];
  function gematria(n) {
    let s = HUNDREDS[Math.floor(n / 100)] || "";
    let r = n % 100;
    if (r === 15) s += "טו";
    else if (r === 16) s += "טז";
    else s += TENS[Math.floor(r / 10)] + ONES[r % 10];
    if (s.length === 1) return s + "׳";
    return s.slice(0, -1) + "״" + s.slice(-1);
  }
  const fmt = new Intl.DateTimeFormat("he-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  window.hebrewDate = function (isoDate) {
    if (!isoDate) return "";
    const d = new Date(isoDate + "T12:00:00Z");
    if (isNaN(d)) return "";
    const parts = fmt.formatToParts(d);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
    const day = parseInt(get("day"), 10);
    const year = parseInt(get("year"), 10) % 1000;
    let month = get("month");
    return gematria(day) + " " + (month.startsWith("ב") ? month : "ב" + month) + " " + gematria(year);
  };
})();
