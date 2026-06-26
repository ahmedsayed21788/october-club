import React, { useState, useEffect, useRef } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, getDoc } from "firebase/firestore";

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyC1F3aETpuGBJorBy34o1KfdSxigp9j67E",
  authDomain: "october-d3742.firebaseapp.com",
  databaseURL: "https://october-d3742-default-rtdb.firebaseio.com",
  projectId: "october-d3742",
  storageBucket: "october-d3742.firebasestorage.app",
  messagingSenderId: "315290474594",
  appId: "1:315290474594:web:d08eed52de63c8567c193b",
  measurementId: "G-1TS699Q0RG"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const getToday = () => new Date().toISOString().split("T")[0];

const BELTS = [
  { label: "أبيض", color: "#f0f0f0", textColor: "#000" },
  { label: "(10)أصفر", color: "#FFD700", textColor: "#000" },
    { label: "أصفر(9)", color: "#FFD702", textColor: "#000" },
  { label: "برتقالي(8)", color: "#FF8C00", textColor: "#fff" },
  { label: "برتقالي(7)", color: "#FF8C02", textColor: "#fff" },
  { label: "أخضر(6)", color: "#228B22", textColor: "#fff" },
  { label: "أخضر(5)", color: "#228B25", textColor: "#fff" },
  { label: "أزرق(4)", color: "#1E90FF", textColor: "#fff" },
  { label: "أزرق(3)", color: "#1E95FF", textColor: "#fff" },
  { label: "بني(2)", color: "#8B4513", textColor: "#fff" },
  { label: "بني(1)", color: "#8B4517", textColor: "#fff" },
  { label: "أسود", color: "#1a1a1a", textColor: "#fff" },
];


const SUB_TYPES = [
  { label: "اكاديمية", price: 550, color: "#0099ff", icon: "🏅" },
  { label: "تجهيزى", price: 450, color: "#00d4aa", icon: "🥋" },
];

const BADGES = [
  { id: "streak10", label: "ملتزم 🔥", desc: "10 أيام متتالية", color: "#ff7a00", icon: "🔥" },
  { id: "streak20", label: "أسطورة ⚡", desc: "20 يوم متتالي", color: "#ffc300", icon: "⚡" },
  { id: "perfect", label: "مثالي 💎", desc: "حضور 100% الشهر", color: "#00d4aa", icon: "💎" },
  { id: "top", label: "الأفضل 🏆", desc: "لاعب الشهر", color: "#FFD700", icon: "🏆" },
];

// تحليل مفتاح الحضور لمعرفة المدرب والفرقة والتاريخ
const parseAttKey = (key) => {
  const parts = key.split("_");
  const date = parts[parts.length - 1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (parts.length === 2) return { coachId: parts[0], teamId: parts[0], date };
  if (parts.length === 3) return { coachId: parts[0], teamId: parts[1], date };
  return null;
};

const getPlayerBadges = (pId, coachId, attendance, teamId) => {
  const earned = [];
  const keys = teamId !== undefined
    ? Object.keys(attendance).filter(k => { const pk = parseAttKey(k); return pk && String(pk.coachId) === String(coachId) && String(pk.teamId) === String(teamId); }).sort()
    : Object.keys(attendance).filter(k => k.startsWith(`${coachId}_`)).sort();
  
  // streak checker
  let streak = 0; let maxStreak = 0;
  keys.forEach(k => {
    if (attendance[k]?.[pId] === "present") { streak++; maxStreak = Math.max(maxStreak, streak); }
    else streak = 0;
  });
  if (maxStreak >= 10) earned.push(BADGES[0]);
  if (maxStreak >= 20) earned.push(BADGES[1]);
  
  // perfect month
  const att = getDetailedAttendance(pId, coachId, attendance, teamId);
  if (att.percentage === 100 && att.count > 0) earned.push(BADGES[2]);
  
  return earned;
};

const checkSubStatus = (startDate) => {
  if (!startDate) return { valid: false, msg: "غير مشترك" };
  const now = new Date();
  const start = new Date(startDate);
  const isValid = now.getMonth() === start.getMonth() && now.getFullYear() === start.getFullYear();
  return { valid: isValid, msg: isValid ? "نشط" : "انتهى (مطلوب اشتراك جديد)" };
};

const getDetailedAttendance = (pId, coachId, attendance, teamId) => {
  const coachKeys = teamId !== undefined
    ? Object.keys(attendance).filter(k => { const pk = parseAttKey(k); return pk && String(pk.coachId) === String(coachId) && String(pk.teamId) === String(teamId); })
    : Object.keys(attendance).filter(k => k.startsWith(`${coachId}_`));
  const count = coachKeys.filter(k => attendance[k]?.[pId] === "present").length;
  const percentage = Math.min(100, Math.round((count / 12) * 100));
  return { count, percentage };
};

// ─────────── Helpers: الفرق المتعددة للمدرب ───────────
// كل مدرب عنده فرقة واحدة على الأقل. الفرقة الأولى دايماً بنفس كود المدرب (للتوافق مع البيانات القديمة)
const getCoachTeams = (coach) => {
  if (coach?.teams && coach.teams.length > 0) return coach.teams;
  return [{ id: coach?.id, name: coach?.team || "الفرقة الأساسية" }];
};

// مفتاح جدول التدريب لفرقة معينة (الفرقة الأولى = نفس كود المدرب القديم)
const getScheduleKey = (coachId, teamId) =>
  (teamId === undefined || teamId === null || String(teamId) === String(coachId)) ? String(coachId) : `${coachId}_${teamId}`;

// مفتاح الحضور لفرقة معينة في تاريخ معين (الفرقة الأولى = الصيغة القديمة)
const getAttKey = (coachId, teamId, date) =>
  (teamId === undefined || teamId === null || String(teamId) === String(coachId)) ? `${coachId}_${date}` : `${coachId}_${teamId}_${date}`;

// التيم اللي اللاعب فيه (افتراضي = الفرقة الأولى للمدرب)
const getPlayerTeamId = (player, playerDetails, coach) => {
  const t = playerDetails?.[player?.id]?.teamId;
  return t !== undefined && t !== null ? t : getCoachTeams(coach)[0]?.id;
};




// ─────────── تصدير PDF ───────────
const exportPDF = (title, rows, filename) => {
  const html = `
    <!DOCTYPE html>
    <html dir="rtl">
    <head>
      <meta charset="UTF-8"/>
      <style>
        body { font-family: Arial, sans-serif; direction: rtl; padding: 20px; color: #1a2540; }
        h1 { color: #00d4aa; text-align: center; font-size: 22px; margin-bottom: 4px; }
        .subtitle { text-align: center; color: #6a7a9a; font-size: 13px; margin-bottom: 20px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #0c1525; color: #00d4aa; padding: 10px 8px; text-align: right; }
        tr:nth-child(even) { background: #f0f4f8; }
        td { padding: 8px; border-bottom: 1px solid #d0d8e8; }
        .footer { text-align: center; color: #aaa; font-size: 10px; margin-top: 20px; }
        @media print { body { padding: 10px; } }
      </style>
    </head>
    <body>
      <h1>🥋 نادي 6 أكتوبر</h1>
      <div class="subtitle">${title} — ${new Date().toLocaleDateString("ar-EG")}</div>
      <table>
        <tr>${Object.keys(rows[0]).map(k => `<th>${k}</th>`).join("")}</tr>
        ${rows.map(r => `<tr>${Object.values(r).map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}
      </table>
      <div class="footer">نظام إدارة نادي 6 أكتوبر</div>
    </body>
    </html>
  `;
  const w = window.open("", "_blank");
  w.document.write(html);
  w.document.close();
  setTimeout(() => { w.print(); }, 500);
};


// ─────────── نسخة احتياطية تلقائية ───────────
const checkAndAutoBackup = (players, coaches, attendance, payments, playerDetails, logs) => {
  const lastBackup = localStorage.getItem("lastBackupDate");
  const today = getToday();
  const lastMonth = localStorage.getItem("lastMonthlyReport");
  const currentMonth = today.slice(0, 7); // YYYY-MM

  // نسخة احتياطية أسبوعية
  const shouldWeeklyBackup = !lastBackup || 
    (new Date(today) - new Date(lastBackup)) / (1000 * 60 * 60 * 24) >= 7;
  
  if (shouldWeeklyBackup) {
    const backup = { date: today, players, coaches, attendance, payments, playerDetails };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup_6october_${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    localStorage.setItem("lastBackupDate", today);
    showToast("📦 تم تحميل النسخة الاحتياطية الأسبوعية تلقائياً", "success");
  }

  // تقرير شهري
  if (!lastMonth || lastMonth !== currentMonth) {
    const now = new Date();
    const isLastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() === now.getDate();
    if (isLastDayOfMonth) {
      generateMonthlyReport(players, coaches, attendance, payments, playerDetails, currentMonth);
      localStorage.setItem("lastMonthlyReport", currentMonth);
    }
  }
};

const generateMonthlyReport = (players, coaches, attendance, payments, playerDetails, month) => {
  const activeP = players.filter(p => checkSubStatus(payments[p.id]?.date).valid);
  const totalRevenue = activeP.reduce((sum, p) => {
    const st = SUB_TYPES.find(s => s.label === (playerDetails[p.id]?.subType));
    return sum + (st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price);
  }, 0);

  const reportData = {
    month,
    generatedAt: new Date().toISOString(),
    summary: {
      totalPlayers: players.length,
      activePlayers: activeP.length,
      expiredPlayers: players.length - activeP.length,
      totalRevenue,
    },
    coaches: coaches.filter(c => !c.isAdmin).map(c => {
      const myP = players.filter(p => String(p.coachId) === String(c.id));
      const totalAtt = myP.reduce((s, p) => s + getDetailedAttendance(p.id, c.id, attendance).count, 0);
      return {
        name: c.name,
        players: myP.length,
        avgAttendance: myP.length ? Math.round(totalAtt / myP.length) : 0,
      };
    }),
    players: players.map(p => {
      const att = getDetailedAttendance(p.id, p.coachId, attendance);
      const coach = coaches.find(c => c.id === p.coachId);
      const pd = playerDetails[p.id] || {};
      return {
        name: p.name,
        coach: coach?.name || "---",
        belt: pd.belt || "---",
        attendance: att.count,
        percentage: att.percentage,
        subscription: checkSubStatus(payments[p.id]?.date).msg,
        subType: pd.subType || "---",
      };
    }),
  };

  // حفظ التقرير في localStorage
  const reports = JSON.parse(localStorage.getItem("monthlyReports") || "[]");
  reports.unshift(reportData);
  localStorage.setItem("monthlyReports", JSON.stringify(reports.slice(0, 24))); // آخر 24 شهر

  // تحميل التقرير
  const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `تقرير_شهر_${month}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`📊 تم تحميل تقرير شهر ${month} ✅`, "success");
};


// ─────────── شهادة رقمية ───────────
// eslint-disable-next-line no-unused-vars
const generateCertificate = (playerName, belt, coachName, eventName) => {
  const html = `
    <!DOCTYPE html>
    <html dir="rtl">
    <head>
      <meta charset="UTF-8"/>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap');
        body { margin: 0; background: #060b14; display: flex; align-items: center; justify-content: center; min-height: 100vh; font-family: 'Tajawal', sans-serif; }
        .cert { width: 800px; padding: 60px; background: linear-gradient(135deg, #0c1525, #152040); border: 3px solid #ffc300; border-radius: 20px; text-align: center; color: white; position: relative; }
        .cert::before { content: ''; position: absolute; inset: 8px; border: 1px solid rgba(255,195,0,0.3); border-radius: 14px; pointer-events: none; }
        .logo { font-size: 60px; margin-bottom: 10px; }
        .club { font-size: 28px; font-weight: 900; color: #00d4aa; margin-bottom: 4px; }
        .title { font-size: 20px; color: #ffc300; margin: 20px 0; letter-spacing: 3px; }
        .name { font-size: 42px; font-weight: 900; color: white; margin: 10px 0; text-shadow: 0 0 20px rgba(0,212,170,0.5); }
        .belt { font-size: 18px; color: #0099ff; margin: 10px 0; }
        .event { font-size: 16px; color: #e8edf5; margin: 20px 0; opacity: 0.8; }
        .coach { font-size: 14px; color: #4a6080; margin-top: 30px; }
        .date { font-size: 13px; color: #4a6080; margin-top: 8px; }
        .stars { color: #ffc300; font-size: 24px; margin: 10px 0; }
        @media print { body { background: white; } .cert { border-color: #gold; } }
      </style>
    </head>
    <body>
      <div class="cert">
        <div class="logo">🥋</div>
        <div class="club">نادي 6 أكتوبر</div>
        <div class="title">شـهـادة تـقـدير</div>
        <div class="stars">★ ★ ★ ★ ★</div>
        <p style="color:#4a6080;font-size:16px">يُشهد بأن</p>
        <div class="name">${playerName}</div>
        <div class="belt">🥋 حزام ${belt}</div>
        <div class="event">قد اجتاز بنجاح ${eventName}</div>
        <div class="coach">تحت إشراف المدرب: ${coachName}</div>
        <div class="date">📅 ${new Date().toLocaleDateString('ar-EG', {year:'numeric',month:'long',day:'numeric'})}</div>
      </div>
    </body>
    </html>
  `;
  const w = window.open("", "_blank");
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 800);
};

// ─────────── ذكرى الانضمام ───────────


// ─────────── إشعار غياب واتساب ───────────
// eslint-disable-next-line no-unused-vars
const notifyAbsence = (player, pd, coachName, daysAbsent) => {
  if (!pd.phone) return showToast("مفيش رقم لولي أمر " + player.name, "error");
  const msg = `السلام عليكم،
هذا إشعار من نادي 6 أكتوبر
اللاعب: ${player.name}
غائب منذ ${daysAbsent} أيام متتالية
يرجى التواصل مع المدرب ${coachName}
📞 نادي 6 أكتوبر`;
  window.open(`https://wa.me/2${pd.phone}?text=${encodeURIComponent(msg)}`, "_blank");
};


// ─────────── رسالة تهنئة نجاح الاختبار ───────────
const sendExamCongrats = (player, pd, belt, eventName, coachName) => {
  if (!pd.phone) return showToast(`مفيش رقم لولي أمر ${player.name}`, "error");
  const msg = `🎉 مبروك يا ${player.name}!

يسعدنا في نادي 6 أكتوبر أن نبشركم بأن نجمنا
🥋 ${player.name}
قد اجتاز اختبار ${eventName} بنجاح

🏅 الحزام الجديد: ${belt || "---"}
👨‍🏫 تحت إشراف: ${coachName}

كل التهانئ وإلى الأمام دائماً! 💪

🏫 نادي 6 أكتوبر`;
  window.open(`https://wa.me/2${pd.phone}?text=${encodeURIComponent(msg)}`, "_blank");
  showToast(`تم إرسال تهنئة لولي أمر ${player.name} 🎉`, "success");
};


// ─────────── تنسيق التاريخ ───────────
const formatDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== "string") return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
};


// ─────────── واتساب شير ───────────
const shareWhatsApp = (text) => {
  const encoded = encodeURIComponent(text);
  window.open(`https://wa.me/?text=${encoded}`, "_blank");
};

// ─────────── PWA — تسجيل Service Worker ───────────
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {});
  });
}

// زرار تثبيت التطبيق
let pwaInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  pwaInstallPrompt = e;
  // أظهر أي زرار تثبيت موجود
  document.querySelectorAll(".pwa-install-btn").forEach(b => b.style.display = "flex");
});
window.addEventListener("appinstalled", () => {
  pwaInstallPrompt = null;
  document.querySelectorAll(".pwa-install-btn").forEach(b => b.style.display = "none");
});

function PWAInstallButton() {
  const [visible, setVisible] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  useEffect(() => {
    const handler = (e) => { e.preventDefault(); pwaInstallPrompt = e; setVisible(true); };
    const onInstalled = () => { setIsInstalled(true); setVisible(false); };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", isInstalled);
    // لو الجهاز يدعم PWA وفيه prompt محفوظ
    if (pwaInstallPrompt) setVisible(true);
    return () => { window.removeEventListener("beforeinstallprompt", handler); window.removeEventListener("appinstalled", isInstalled); };
  }, []);
  if (!visible) return null;
  return (
    <button onClick={() => {
      if (!pwaInstallPrompt) return;
      pwaInstallPrompt.prompt();
      pwaInstallPrompt.userChoice.then((result) => {
        if (result.outcome === "accepted") { setVisible(false); showToast("✅ تم تثبيت التطبيق! ابحث عنه على شاشتك", "success"); }
        pwaInstallPrompt = null;
      });
    }} className="pwa-install-btn" style={{ display: "flex", alignItems: "center", gap: 6, background: "linear-gradient(135deg,#c9a84c,#a07830)", color: "white", border: "none", borderRadius: 10, padding: "8px 14px", cursor: "pointer", fontWeight: 700, fontSize: 13, fontFamily: "Tajawal,sans-serif" }}>
      📲 نزّل التطبيق
    </button>
  );
}



// ─────────── إشعارات داخلية ───────────
// نظام إشعارات بسيط: badge + صوت
let notifSetters = [];
const addNotif = (msg, type = "info") => {
  const notif = { id: Date.now(), msg, type, read: false, time: new Date().toLocaleTimeString("ar-EG") };
  notifSetters.forEach(fn => fn(prev => [notif, ...prev].slice(0, 20)));
  // صوت بسيط
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(type === "success" ? 880 : type === "error" ? 300 : 660, ctx.currentTime);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.3);
  } catch(e) {}
};

function NotificationBell({ isAdmin }) {
  const [notifs, setNotifs] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { notifSetters.push(setNotifs); return () => { notifSetters = notifSetters.filter(f=>f!==setNotifs); }; }, []);
  const unread = notifs.filter(n=>!n.read).length;
  const markRead = () => setNotifs(prev => prev.map(n=>({...n, read: true})));
  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => { setOpen(!open); if(!open) markRead(); }}
        style={{ background: "none", border: "none", cursor: "pointer", fontSize: 22, position: "relative", padding: "4px 8px" }}>
        🔔
        {unread > 0 && (
          <span style={{ position: "absolute", top: 0, right: 0, background: "var(--red)", color: "white", borderRadius: "50%", width: 17, height: 17, fontSize: 10, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div onClick={e=>e.stopPropagation()} style={{ position: "absolute", top: "100%", left: 0, width: 280, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, boxShadow: "0 8px 32px rgba(0,0,0,0.4)", zIndex: 999, maxHeight: 320, overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid var(--border)" }}>
            <span style={{ fontWeight: 800, fontSize: 13 }}>🔔 الإشعارات</span>
            <button onClick={() => { setNotifs([]); setOpen(false); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 11, color: "var(--muted)" }}>مسح الكل</button>
          </div>
          {notifs.length === 0
            ? <div style={{ textAlign: "center", padding: 20, color: "var(--muted2)", fontSize: 13 }}>لا توجد إشعارات</div>
            : notifs.map(n => (
              <div key={n.id} style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", background: n.read ? "transparent" : "rgba(201,168,76,0.06)" }}>
                <div style={{ fontSize: 13, fontWeight: n.read ? 400 : 700 }}>{n.msg}</div>
                <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 3 }}>{n.time}</div>
              </div>
            ))
          }
        </div>
      )}
    </div>
  );
}

// واتساب تذكير التدريب
// eslint-disable-next-line no-unused-vars
const buildTrainingReminder = (coach, teamName, session, players, playerDetails) => {
  const days = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
  const today = new Date();
  const start = session?.startHour ?? 17;
  const dur   = session?.duration ?? 60;
  return [
    `🥋 *تذكير تدريب ${teamName ? `— ${teamName}` : ""}*`,
    `📅 ${days[today.getDay()]} ${today.toLocaleDateString("ar-EG")}`,
    `⏰ الموعد: ${start}:00 (${dur} دقيقة)`,
    `👥 عدد اللاعبين: ${players.length}`,
    ``,
    `*يلا يا شباب، موعدنا اليوم 💪*`,
    `نادي 6 أكتوبر للكاراتيه 🏅`,
  ].join("\n");
};


// ─────────── لاعب الشهر ───────────
const getPlayerOfMonth = (players, coachId, attendance, payments) => {
  const myPlayers = coachId 
    ? players.filter(p => String(p.coachId) === String(coachId))
    : players;
  if (!myPlayers.length) return null;
  return myPlayers.reduce((best, p) => {
    const att = getDetailedAttendance(p.id, coachId || p.coachId, attendance);
    const bestAtt = getDetailedAttendance(best.id, coachId || best.coachId, attendance);
    return att.count > bestAtt.count ? p : best;
  });
};


// ─────────── تنبيهات ذكية ───────────
const getSmartAlerts = (players, attendance, payments, coaches, playerDetails = {}) => {
  const alerts = [];
  const today = new Date();

  players.forEach(p => {
    const coach = coaches.find(c => c.id === p.coachId);
    const pd = playerDetails[p.id] || {};

    // لاعب غاب أكتر من 2 أسبوع
    const recentKeys = Object.keys(attendance)
      .filter(k => k.startsWith(`${p.coachId}_`))
      .sort().slice(-14);
    const recentAbsent = recentKeys.filter(k => attendance[k]?.[p.id] !== "present").length;
    if (recentAbsent >= 10) {
      alerts.push({ type: "absence", msg: `${p.name} غاب أكتر من أسبوعين متتاليين`, coach: coach?.name, color: "var(--red)", icon: "⚠️" });
    }

    // اشتراك منتهي
    if (!checkSubStatus(payments[p.id]?.date).valid && payments[p.id]?.date) {
      alerts.push({ type: "subscription", msg: `اشتراك ${p.name} منتهي`, coach: coach?.name, color: "var(--yellow)", icon: "💳" });
    }

    // عيد ميلاد النهارده
    if (pd.birthdate) {
      const bd = pd.birthdate && typeof pd.birthdate === "string" ? new Date(pd.birthdate) : new Date();
      if (bd.getDate() === today.getDate() && bd.getMonth() === today.getMonth()) {
        const age = today.getFullYear() - bd.getFullYear();
        alerts.push({ type: "birthday", msg: `🎂 عيد ميلاد ${p.name} النهارده! (${age} سنة)`, coach: coach?.name, color: "var(--yellow)", icon: "🎂" });
      }
    }

    // قيد غير مسدد مع وجود فعالية
    if (pd.examRegistered && !pd.feePaid) {
      alerts.push({ type: "fee", msg: `${p.name} مسجل في فعالية ولم يسدد القيد`, coach: coach?.name, color: "var(--orange)", icon: "💰" });
    }
  });

  return alerts.slice(0, 15);
};

// Toast notification system
let toastSetters = [];
const showToast = (msg, type = "success") => {
  toastSetters.forEach(fn => fn(prev => [...prev, { id: Date.now(), msg, type }]));
};

function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => { toastSetters.push(setToasts); return () => { toastSetters = toastSetters.filter(f => f !== setToasts); }; }, []);
  useEffect(() => {
    if (toasts.length > 0) {
      const t = setTimeout(() => setToasts(prev => prev.slice(1)), 3000);
      return () => clearTimeout(t);
    }
  }, [toasts]);
  return (
    <div style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 9999, display: "flex", flexDirection: "column", gap: 8, minWidth: 260, maxWidth: 380 }}>
      {toasts.map(t => (
        <div key={t.id} style={{
          background: t.type === "success" ? "linear-gradient(135deg,#00d4aa,#009980)" : t.type === "error" ? "linear-gradient(135deg,#ff4560,#cc0000)" : "linear-gradient(135deg,#ffc300,#e6a800)",
          color: "#fff", padding: "12px 20px", borderRadius: 12, fontFamily: "'Tajawal',sans-serif", fontWeight: 700,
          fontSize: 14, boxShadow: "0 8px 30px rgba(0,0,0,0.4)", animation: "slideDown 0.3s ease", textAlign: "center", direction: "rtl"
        }}>
          {t.type === "success" ? "✅ " : t.type === "error" ? "❌ " : "ℹ️ "}{t.msg}
        </div>
      ))}
    </div>
  );
}

// Confirm Modal
function ConfirmModal({ open, msg, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 8888, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 20, padding: 28, maxWidth: 320, width: "90%", textAlign: "center", direction: "rtl" }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>⚠️</div>
        <p style={{ fontWeight: 700, fontSize: 16, marginBottom: 20, color: "var(--text)" }}>{msg}</p>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={onConfirm} className="btn btn-red" style={{ flex: 1 }}>تأكيد</button>
          <button onClick={onCancel} className="btn btn-ghost" style={{ flex: 1 }}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}

const globalCSS = `
@import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700;800;900&display=swap');
* { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  /* Premium Blue & Gold Theme */
  --bg: #04080f;
  --surface: #080f1e;
  --surface2: #0c1628;
  --surface3: #101e34;
  --border: #1a2d4a;
  --border2: #243d60;
  --accent: #c9a84c;      /* Gold */
  --accent2: #1e6fbf;     /* Royal Blue */
  --accent3: #2d8ae0;     /* Bright Blue */
  --gold: #c9a84c;
  --gold2: #e8c96d;
  --blue: #1e6fbf;
  --blue2: #2d8ae0;
  --red: #e05555;
  --yellow: #c9a84c;
  --orange: #e07a30;
  --text: #eef2f8;
  --muted: #4a6080;
  --muted2: #6a85a8;
  --card-glow: 0 0 0 1px rgba(201,168,76,0.15), 0 4px 24px rgba(0,0,0,0.6);
  --card-glow-active: 0 0 0 1px rgba(201,168,76,0.4), 0 8px 32px rgba(201,168,76,0.12);
}
.light-mode {
  --bg: #f0f4fa;
  --surface: #ffffff;
  --surface2: #e8eef8;
  --surface3: #dde5f5;
  --border: #c8d8f0;
  --border2: #b0c4e8;
  --text: #0a1628;
  --muted: #5a7090;
  --muted2: #7a90b0;
  --card-glow: 0 0 0 1px var(--border), 0 4px 16px rgba(0,0,0,0.06);
  --card-glow-active: 0 0 0 1px var(--accent), 0 4px 20px rgba(201,168,76,0.15);
}
.light-mode body { background: var(--bg); color: var(--text); }
.light-mode .card { background: var(--surface); border-color: var(--border); }
.light-mode .input-field { background: var(--surface2); color: var(--text); border-color: var(--border); }
.light-mode .player-row { background: var(--surface); border-color: var(--border); }
.light-mode .header-bar { background: var(--surface) !important; border-color: var(--border) !important; }
.light-mode .bottom-nav { background: var(--surface) !important; border-color: var(--border) !important; }
.light-mode .tab-bar { background: var(--surface2); border-color: var(--border); }
.light-mode .stat-card { background: var(--surface); border-color: var(--border); }
.light-mode .glass { background: rgba(240,244,250,0.92); border-color: var(--border); }
.light-mode select.input-field { background: var(--surface2) !important; }
.light-mode .tab-item:not(.active) { color: var(--muted); background: transparent; }
.light-mode .badge { opacity: 0.9; }
.light-mode .btn-ghost { background: var(--surface2); color: var(--muted); }
.light-mode .splash-screen { background: var(--bg) !important; }
@keyframes slideDown { from { opacity:0; transform: translateY(-10px); } to { opacity:1; transform: translateY(0); } }
@keyframes fadeIn { from { opacity:0; } to { opacity:1; } }
@keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.6; } }
@keyframes shimmer { 0% { background-position: -200px 0; } 100% { background-position: 200px 0; } }
@keyframes barGrow { from { width: 0%; } to { width: var(--target-w); } }

body { background: var(--bg); font-family: 'Tajawal', sans-serif; direction: rtl; color: var(--text); min-height: 100vh; }

.card {
  background: var(--surface);
  border-radius: 18px;
  border: 1px solid var(--border);
  box-shadow: var(--card-glow);
  padding: 18px;
  margin-bottom: 14px;
  transition: box-shadow 0.2s;
}
.card:hover { box-shadow: var(--card-glow-active); border-color: rgba(201,168,76,0.25); }

.glass {
  background: rgba(12,21,37,0.8);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255,255,255,0.06);
}

.input-field {
  width: 100%;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: rgba(6,11,20,0.8);
  color: var(--text);
  outline: none;
  transition: border 0.2s, box-shadow 0.2s;
  margin-bottom: 8px;
  font-family: 'Tajawal', sans-serif;
  font-size: 14px;
}
.input-field:focus { border-color: var(--accent2); box-shadow: 0 0 0 3px rgba(0,153,255,0.12); }
select.input-field option { background: var(--surface); }

.btn {
  padding: 11px 22px;
  border-radius: 12px;
  border: none;
  color: white;
  cursor: pointer;
  font-weight: 700;
  font-family: 'Tajawal', sans-serif;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
  font-size: 14px;
}
.btn:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(0,0,0,0.4); }
.btn:active { transform: translateY(0); }
.btn-primary { background: linear-gradient(135deg, #c9a84c, #a07830); box-shadow: 0 2px 16px rgba(201,168,76,0.3); color: #fff; }
.btn-blue { background: linear-gradient(135deg, #1e6fbf, #155090); box-shadow: 0 2px 16px rgba(30,111,191,0.3); }
.btn-red { background: linear-gradient(135deg, #e05555, #b03030); box-shadow: 0 2px 12px rgba(224,85,85,0.25); }
.btn-yellow { background: linear-gradient(135deg, #c9a84c, #a07830); color: #fff; }
.btn-ghost {
  background: var(--surface2);
  border: 1px solid var(--border2);
  color: var(--text);
}
.btn-ghost:hover { border-color: var(--accent2); }
.btn-full { width: 100%; }
.btn-sm { padding: 7px 14px; font-size: 12px; border-radius: 9px; }
.btn-xs { padding: 5px 10px; font-size: 11px; border-radius: 8px; }

.tab-bar {
  display: flex;
  gap: 4px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 4px;
  margin-bottom: 16px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: rgba(201,168,76,0.3) transparent;
  flex-wrap: nowrap;
}
.tab-bar::-webkit-scrollbar { height: 3px; }
.tab-bar::-webkit-scrollbar-track { background: transparent; }
.tab-bar::-webkit-scrollbar-thumb { background: rgba(201,168,76,0.3); border-radius: 3px; }
.tab-item {
  flex: 0 0 auto;
  min-width: fit-content;
  padding: 9px 12px;
  border-radius: 10px;
  border: none;
  cursor: pointer;
  color: var(--muted);
  font-weight: 700;
  background: transparent;
  font-family: 'Tajawal', sans-serif;
  font-size: 12px;
  transition: all 0.2s;
  white-space: nowrap;
}
.tab-item.active { background: linear-gradient(135deg, #c9a84c, #a07830); color: #fff; box-shadow: 0 2px 14px rgba(201,168,76,0.35); letter-spacing: 0.3px; }
.tab-item:not(.active):hover { background: var(--surface2); color: var(--text); }

.player-row {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 14px 16px;
  margin-bottom: 8px;
  position: relative;
  overflow: hidden;
  transition: border-color 0.2s, transform 0.15s;
  animation: fadeIn 0.3s ease;
}
.player-row:hover { transform: translateX(-2px); border-color: var(--border2); }

.header-bar {
  background: rgba(4,8,15,0.97);
  border-bottom: 1px solid rgba(201,168,76,0.2);
  padding: 14px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  position: sticky;
  top: 0;
  z-index: 100;
  backdrop-filter: blur(16px);
}
.logo-text {
  font-size: 20px;
  font-weight: 900;
  background: linear-gradient(135deg, #e8c96d, #c9a84c, #2d8ae0);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  letter-spacing: 1px;
  text-shadow: none;
  filter: drop-shadow(0 0 8px rgba(201,168,76,0.3));
}

.att-btn {
  padding: 8px 16px;
  border-radius: 10px;
  border: 1.5px solid var(--border);
  cursor: pointer;
  background: var(--surface2);
  color: var(--muted);
  font-family: 'Tajawal', sans-serif;
  font-weight: 700;
  font-size: 13px;
  transition: all 0.15s;
}
.att-btn:hover { border-color: var(--accent); }
.att-btn-present {
  background: rgba(201,168,76,0.12);
  border-color: var(--gold);
  color: var(--gold);
  box-shadow: 0 0 8px rgba(201,168,76,0.2);
}

.progress-bar {
  position: absolute;
  bottom: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, #1e6fbf, #c9a84c);
  border-radius: 0 0 16px 16px;
  transition: width 0.6s ease;
  box-shadow: 0 0 6px rgba(201,168,76,0.4);
}

.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 18px 16px;
  text-align: center;
  position: relative;
  overflow: hidden;
  transition: transform 0.2s, box-shadow 0.2s;
}
.stat-card:hover { transform: translateY(-2px); box-shadow: 0 8px 30px rgba(0,0,0,0.4); }
.stat-card::after {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 2px;
  background: var(--accent-line, linear-gradient(90deg, #c9a84c, #2d8ae0));
  border-radius: 18px 18px 0 0;
}
.stat-value { font-size: 26px; font-weight: 900; line-height: 1; }
.stat-label { font-size: 11px; color: var(--muted); margin-top: 4px; }

.belt-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.3px;
}

.section-title {
  font-size: 13px;
  font-weight: 800;
  color: var(--muted2);
  text-transform: uppercase;
  letter-spacing: 1px;
  margin-bottom: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-title::after { content: ''; flex: 1; height: 1px; background: var(--border); }

.donut-ring {
  transform: rotate(-90deg);
  transition: stroke-dashoffset 0.8s ease;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
}
.badge-green { background: rgba(0,212,170,0.15); color: var(--accent); border: 1px solid rgba(0,212,170,0.3); }
.badge-red { background: rgba(255,69,96,0.15); color: var(--red); border: 1px solid rgba(255,69,96,0.3); }
.badge-yellow { background: rgba(255,195,0,0.15); color: var(--yellow); border: 1px solid rgba(255,195,0,0.3); }
.badge-blue { background: rgba(0,153,255,0.15); color: var(--accent2); border: 1px solid rgba(0,153,255,0.3); }

.chart-bar {
  transition: height 0.6s ease;
  border-radius: 4px 4px 0 0;
  cursor: pointer;
}
.chart-bar:hover { opacity: 0.85; }

.divider { height: 1px; background: var(--border); margin: 14px 0; }

.checkbox-custom {
  width: 20px; height: 20px;
  border-radius: 6px;
  border: 2px solid var(--border2);
  background: var(--bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s;
  flex-shrink: 0;
}
.checkbox-custom.checked {
  background: var(--accent);
  border-color: var(--accent);
  box-shadow: 0 0 8px rgba(0,212,170,0.4);
}

.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }

@media (max-width: 500px) {
  .grid-3 { grid-template-columns: 1fr 1fr; }
}

/* Swipe tabs on mobile */


/* Smooth transitions */
.player-row, .card, .stat-card { animation: fadeIn 0.3s ease; }

/* Mobile optimizations */
@media (max-width: 500px) {
  .btn { padding: 10px 14px; font-size: 13px; }
  .stat-value { font-size: 20px; }
  .player-row { padding: 12px 14px; }
  .header-bar { padding: 12px 16px; }
}

/* Calendar styles */
.calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.cal-day { aspect-ratio: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 8px; font-size: 12px; cursor: pointer; transition: all 0.2s; }
.cal-day:hover { background: var(--surface2); }
.cal-day.training { background: rgba(0,212,170,0.15); border: 1px solid var(--accent); color: var(--accent); font-weight: 800; }
.cal-day.event { background: rgba(255,195,0,0.15); border: 1px solid var(--yellow); color: var(--yellow); font-weight: 800; }
.cal-day.today { background: var(--accent2); color: white; font-weight: 900; }
.cal-day.other-month { opacity: 0.3; }

/* Message notification dot */
.notif-dot { width: 8px; height: 8px; background: var(--red); border-radius: 50%; position: absolute; top: -2px; left: -2px; animation: pulse 1.5s infinite; }

/* Glassmorphism for cards */
.glass-card {
  background: rgba(12,21,37,0.7);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 18px;
}

/* Neon glow effects */
.glow-green { box-shadow: 0 0 15px rgba(0,212,170,0.3); }
.glow-blue { box-shadow: 0 0 15px rgba(0,153,255,0.3); }
.glow-red { box-shadow: 0 0 15px rgba(255,69,96,0.3); }

/* ─── Page Transition Animation ─── */
@keyframes pageSlideIn {
  from { opacity: 0; transform: translateY(18px) scale(0.98); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes countUp {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes shimmerGold {
  0%   { background-position: -300px 0; }
  100% { background-position: 300px 0; }
}
.page-transition { animation: pageSlideIn 0.35s cubic-bezier(0.22,1,0.36,1); }

/* ─── Enhanced Stat Cards ─── */
.stat-card-lg {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 20px 16px;
  text-align: center;
  position: relative;
  overflow: hidden;
  transition: transform 0.2s, box-shadow 0.2s;
}
.stat-card-lg:hover { transform: translateY(-3px); box-shadow: 0 12px 40px rgba(0,0,0,0.5); }
.stat-card-lg::before {
  content: '';
  position: absolute;
  top: 0; left: -100%;
  width: 300%; height: 2px;
  background: linear-gradient(90deg, transparent, var(--card-accent, #c9a84c), transparent);
  animation: shimmerGold 2.5s ease infinite;
}
.stat-card-lg .stat-icon { font-size: 26px; margin-bottom: 6px; }
.stat-card-lg .stat-val  { font-size: 30px; font-weight: 900; line-height: 1; animation: countUp 0.5s ease; }
.stat-card-lg .stat-lbl  { font-size: 11px; color: var(--muted); margin-top: 5px; }

/* ─── Profile Card ─── */
.profile-card {
  background: linear-gradient(135deg, var(--surface2), var(--surface));
  border: 1px solid var(--border);
  border-radius: 22px;
  overflow: hidden;
  animation: pageSlideIn 0.3s ease;
  margin-bottom: 14px;
}
.profile-header {
  background: linear-gradient(135deg, #0c1525 0%, #1a2d4a 100%);
  padding: 24px 20px 20px;
  text-align: center;
}
.profile-avatar {
  width: 80px; height: 80px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 36px;
  margin: 0 auto 12px;
  border: 3px solid rgba(201,168,76,0.4);
  box-shadow: 0 0 20px rgba(201,168,76,0.2);
}
.profile-body { padding: 16px; }
.profile-stat-row {
  display: grid; grid-template-columns: 1fr 1fr 1fr;
  gap: 8px; margin-bottom: 14px;
}
.profile-stat-box {
  background: var(--surface2);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 12px 8px;
  text-align: center;
}

/* ─── Mobile Responsive Dashboard ─── */
.dash-stats-grid { display: grid; gap: 8px; grid-template-columns: repeat(2, 1fr); }
.dash-charts-grid { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
@media (max-width: 480px) {
  .dash-stats-grid { grid-template-columns: 1fr 1fr; }
  .dash-charts-grid { grid-template-columns: 1fr; }
  .stat-card-lg .stat-val { font-size: 24px; }
  .profile-stat-row { grid-template-columns: 1fr 1fr; }
}
@media (min-width: 600px) {
  .dash-stats-grid { grid-template-columns: repeat(4, 1fr); }
}
`;

// ───────────── Donut Chart ─────────────
function DonutChart({ value, max, color, size = 60, label }) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / max) * circ;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--border)" strokeWidth={6} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color || "var(--accent)"}
          strokeWidth={6} strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round" className="donut-ring" />
        <text x={size/2} y={size/2 + 1} textAnchor="middle" dominantBaseline="middle"
          fill={color || "var(--accent)"} fontSize={size * 0.22} fontWeight="900" fontFamily="Tajawal">
          {value}
        </text>
      </svg>
      {label && <div style={{ fontSize: 10, color: "var(--muted)", textAlign: "center" }}>{label}</div>}
    </div>
  );
}

// ───────────── Bar Chart ─────────────
// eslint-disable-next-line no-unused-vars
function BarChart({ data, height = 120 }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height, paddingBottom: 20, position: "relative" }}>
      {data.map((d, i) => (
        <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2, height: "100%", justifyContent: "flex-end" }}>
          <div style={{ fontSize: 10, color: "var(--muted2)", fontWeight: 700 }}>{d.value}</div>
          <div className="chart-bar" title={d.label}
            style={{ width: "100%", height: `${(d.value / max) * (height - 30)}px`, background: d.color || "linear-gradient(180deg, var(--accent2), var(--accent3))", minHeight: d.value ? 4 : 0 }} />
          <div style={{ fontSize: 9, color: "var(--muted)", textAlign: "center", position: "absolute", bottom: 0 }}>{d.label?.slice(0, 4)}</div>
        </div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// 🎙️ نظام التحيات الكوميدية
// ═══════════════════════════════════════════════════
// eslint-disable-next-line no-unused-vars
const coachTaunts = {
  "SHIBL": [
    "آلووو يا شبل! كنت فاكرك نسيت البابسورد تاني! ماشي ماشي جيت!",
    "يا عم شبل والله وحشتنا! فين كنت؟ ماشي ماشي متقولش!",
    "شبل بيه! التطبيق فتح لوحده... يعني إيه ده؟ يعني انت إيه... مش مهم يلا!",
  ],
  "ALAA": [
    "علاء! علاء! علاء! آه آه آه انت فاتح التطبيق... تمام اتمسح عيني!",
    "يا عم علاء... انا كنت فاكرك نسيتنا! طب ماشي... يلا يلا!",
    "علاء أفندي! التطبيق بيقولك مرحبتين وبوسة على راسك... بس من بعيد!",
  ],
  "SAYED": [
    "سيد! يا سيد! أيوه انت اللي بتبص في التليفون ده... إيه رأيك تفتح؟ آه فتحت... تمام!",
    "يا عم سيد والله انت راجل محترم... بس التطبيق مش هيقولك كده كل يوم!",
    "سيد بيه! فين الكابتن ده؟ آه... ها هو! يلا بسم الله!",
  ],
  "ahmed": [
    "أحمد عبدالحفيظ! الاسم ده لوحده بياخد نص بطارية التليفون لما بنكتبه!",
    "يا عم أحمد... عبدالحفيظ... الجزء التاني ده ليه؟ ماشي ماشي مش وقته!",
    "أحمد! عبد! الحفيظ! تلات كلمات... تلات تحيات... يلا بسم الله!",
  ],
  "ahmed2": [
    "أحمد عبدالحفيظ! الاسم ده لوحده بياخد نص بطارية التليفون لما بنكتبه!",
    "يا عم أحمد... عبدالحفيظ... الجزء التاني ده ليه؟ ماشي ماشي مش وقته!",
    "أحمد! عبد! الحفيظ! تلات كلمات... تلات تحيات... يلا بسم الله!",
  ],
  "EMAN": [
    "إيمان هانم! التطبيق بيقولك أهلاً... وبيقولك كمان إنتي النهارده تحفة!",
    "يا ستي إيمان... فتحتي التطبيق؟ تمام... انتي دايماً الأحسن!",
    "إيمان! إيمان! إيمان! تلاتة عشان نتأكد إنك صحية وبخير... يلا!",
  ],
  "OMAR": [
    "عمر! يا عمر! قوم قوم قوم... آه انت صاحي؟ تمام إذن فتح التطبيق صح!",
    "يا عم عمر... انت عارف إنك حبيبنا؟ بس متقولش لحد قلنالك!",
    "عمر أفندي! التطبيق بيقولك أهلاً وسهلاً... وبيقولك كمان اعمل القهوة الأول!",
  ],
  "OMAR2": [
    "عمر! يا عمر! قوم قوم قوم... آه انت صاحي؟ تمام إذن فتح التطبيق صح!",
    "يا عم عمر... انت عارف إنك حبيبنا؟ بس متقولش لحد قلنالك!",
    "عمر أفندي! التطبيق بيقولك أهلاً وسهلاً... وبيقولك كمان اعمل القهوة الأول!",
  ],
  "ANAS": [
    "أنس! يا أنس! آه انت هنا... كنت فاكر التليفون فتح لوحده!",
    "يا عم أنس... انت عارف إن اسمك قصير؟ ده بيريّح... شكراً!",
    "أنس أفندي! التطبيق بيقولك أهلاً... وبيقولك كمان تشرب مية!",
  ],
};



// ─────────── Heatmap الحضور ───────────
function AttendanceHeatmap({ playerId, coachId, teamId, attendance }) {
  const today = new Date();
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = getAttKey(coachId, teamId, d.toISOString().split("T")[0]);
    const present = attendance[key]?.[playerId] === "present";
    days.push({ date: d.toISOString().split("T")[0], present });
  }
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 10, color: "var(--muted)", marginBottom: 4 }}>آخر 30 يوم</div>
      <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
        {days.map((d, i) => (
          <div key={i} title={d.date}
            style={{ width: 14, height: 14, borderRadius: 3, background: d.present ? "var(--accent)" : "var(--border)", opacity: d.present ? 1 : 0.5, transition: "all 0.2s" }} />
        ))}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 4, alignItems: "center" }}>
        <div style={{ width: 10, height: 10, borderRadius: 2, background: "var(--accent)" }}/>
        <span style={{ fontSize: 9, color: "var(--muted)" }}>حاضر</span>
        <div style={{ width: 10, height: 10, borderRadius: 2, background: "var(--border)" }}/>
        <span style={{ fontSize: 9, color: "var(--muted)" }}>غائب</span>
      </div>
    </div>
  );
}

// ─────────── Dark/Light Mode Toggle ───────────
function ThemeToggle({ darkMode, setDarkMode }) {
  return (
    <button onClick={() => setDarkMode(!darkMode)} style={{
      background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: 20,
      padding: "4px 12px", cursor: "pointer", fontSize: 16, transition: "all 0.3s"
    }}>
      {darkMode ? "☀️" : "🌙"}
    </button>
  );
}


// ─────────── مقارنة شهرية ───────────
function MonthlyComparison({ players, coaches, attendance, payments, coachId }) {
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("ar-EG", { month: "short", year: "2-digit" });
    const myPlayers = coachId
      ? players.filter(p => String(p.coachId) === String(coachId))
      : players;
    const totalAtt = myPlayers.reduce((sum, p) => {
      const keys = Object.keys(attendance).filter(k => k.includes(monthKey) && k.startsWith(`${p.coachId}_`));
      return sum + keys.filter(k => attendance[k]?.[p.id] === "present").length;
    }, 0);
    const avg = myPlayers.length ? Math.round(totalAtt / myPlayers.length) : 0;
    months.push({ label, avg, total: totalAtt });
  }
  const maxVal = Math.max(...months.map(m => m.avg), 1);
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="section-title">📈 مقارنة الحضور (آخر 6 شهور)</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 120, paddingBottom: 24, position: "relative" }}>
        {months.map((m, i) => (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", height: "100%", justifyContent: "flex-end" }}>
            <div style={{ fontSize: 10, color: "var(--accent)", fontWeight: 700, marginBottom: 2 }}>{m.avg}</div>
            <div style={{ width: "100%", background: `linear-gradient(180deg, var(--accent2), var(--accent3))`,
              height: `${(m.avg / maxVal) * 80}px`, borderRadius: "4px 4px 0 0", minHeight: m.avg ? 4 : 0,
              opacity: i === 5 ? 1 : 0.6 + (i * 0.08), transition: "height 0.5s" }} />
            <div style={{ fontSize: 9, color: "var(--muted)", marginTop: 4, position: "absolute", bottom: 0 }}>{m.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────── كارت اللاعب للطباعة ───────────
const printPlayerCard = (player, pd, coach) => {
  const beltObj = (pd.belt && [{label:"أبيض",color:"#f0f0f0"},{label:"أصفر",color:"#FFD700"},{label:"برتقالي",color:"#FF8C00"},{label:"أخضر",color:"#228B22"},{label:"أزرق",color:"#1E90FF"},{label:"بنفسجي",color:"#800080"},{label:"بني",color:"#8B4513"},{label:"أحمر",color:"#DC143C"},{label:"أسود",color:"#1a1a1a"}].find(b => b.label === pd.belt)) || {color:"#f0f0f0"};
  const html = `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"/>
  <style>
    body{margin:0;background:#f0f4f8;display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:Arial,sans-serif;}
    .card{width:340px;background:linear-gradient(135deg,#0c1525,#1a2d4a);border-radius:20px;padding:28px;color:white;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.4);}
    .logo{font-size:40px;margin-bottom:8px;}
    .club{font-size:16px;color:#00d4aa;font-weight:900;margin-bottom:16px;}
    .avatar{width:80px;height:80px;border-radius:50%;background:${beltObj.color};display:flex;align-items:center;justify-content:center;font-size:36px;margin:0 auto 12px;border:3px solid rgba(255,255,255,0.2);}
    .name{font-size:22px;font-weight:900;margin-bottom:4px;}
    .belt{font-size:13px;color:#ffc300;margin-bottom:12px;}
    .info{background:rgba(255,255,255,0.06);border-radius:12px;padding:12px;text-align:right;font-size:12px;line-height:2;}
    .label{color:#4a6080;}
    .val{color:white;font-weight:700;}
    .footer{margin-top:14px;font-size:10px;color:#4a6080;}
    @media print{body{background:white;}}
  </style></head><body>
  <div class="card">
    <div class="logo">🥋</div>
    <div class="club">نادي 6 أكتوبر</div>
    <div class="avatar">🥋</div>
    <div class="name">${player.name}</div>
    <div class="belt">🥋 حزام ${pd.belt || "أبيض"}</div>
    <div class="info">
      <div><span class="label">المدرب: </span><span class="val">${coach?.name || "---"}</span></div>
      ${pd.birthdate ? `<div><span class="label">مواليد: </span><span class="val">${new Date(pd.birthdate).getFullYear()}</span></div>` : ""}
      ${pd.phone ? `<div><span class="label">التليفون: </span><span class="val">${pd.phone}</span></div>` : ""}
      ${pd.subType ? `<div><span class="label">الاشتراك: </span><span class="val">${pd.subType}</span></div>` : ""}
      ${pd.joinDate ? `<div><span class="label">الانضمام: </span><span class="val">${pd.joinDate}</span></div>` : ""}
    </div>
    <div class="footer">نادي 6 أكتوبر · تطوير Ahmed Sayed</div>
  </div></body></html>`;
  const w = window.open("", "_blank");
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 600);
};

// ───────────── Coach Avatar ─────────────
function CoachAvatar({ coach, size = 36, showUpload = false, onUpload }) {
  const initials = (coach?.name || "؟").split(" ").map(w => w[0]).slice(0, 2).join("");
  const colors = ["#c9a84c","#2d8ae0","#e05c2d","#2dc96e","#9b2de0","#e02d6e"];
  const color = colors[(coach?.id || 0) % colors.length];

  return (
    <div style={{ position: "relative", display: "inline-block", flexShrink: 0 }}>
      {coach?.photo
        ? <img src={coach.photo} alt={coach.name} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", border: `2px solid ${color}` }} />
        : <div style={{ width: size, height: size, borderRadius: "50%", background: `${color}22`, border: `2px solid ${color}`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: size * 0.38, color }}>
            {initials}
          </div>
      }
      {showUpload && (
        <>
          <input type="file" accept="image/*" id={`coach_photo_${coach?.id}`} style={{ display: "none" }}
            onChange={e => {
              const file = e.target.files[0];
              if (!file) return;
              if (file.size > 1024 * 1024) { showToast("الصورة أكبر من 1MB — اختار صورة أصغر", "error"); return; }
              const reader = new FileReader();
              reader.onload = ev => { if (onUpload) onUpload(ev.target.result); };
              reader.readAsDataURL(file);
            }} />
          <label htmlFor={`coach_photo_${coach?.id}`}
            style={{ position: "absolute", bottom: -2, left: -2, background: "var(--accent)", borderRadius: "50%", width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 10 }}>
            📷
          </label>
        </>
      )}
    </div>
  );
}

// ───────────── Belt Badge ─────────────
function BeltBadge({ belt }) {
  const b = BELTS.find(x => x.label === belt) || BELTS[0];
  return (
    <span className="belt-badge" style={{ background: b.color, color: b.textColor, border: `1px solid ${b.color}88` }}>
      🥋 {b.label}
    </span>
  );
}

// ═══════════════════════════════════════════════════
export default function App() {
  const [user, setUser] = useState(null);
  const [coaches, setCoaches] = useState([]);
  const [players, setPlayers] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [payments, setPayments] = useState({});
  const [notes, setNotes] = useState({});
  const [playerDetails, setPlayerDetails] = useState({});
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState([]);
  const [playerExtra, setPlayerExtra] = useState({});
  const [trainingSettings, setTrainingSettings] = useState({ startHour: 17, duration: 90 });
  const [darkMode, setDarkMode] = useState(true);
  const [messages, setMessages] = useState([]);
  const [trainingPlan, setTrainingPlan] = useState({});
  const [coachAttendance, setCoachAttendance] = useState({});
  const [editRequests, setEditRequests] = useState([]);
  const [archivedPlayers, setArchivedPlayers] = useState([]);
  const [currentSeason, setCurrentSeason] = useState("الموسم 2025/2026");
  const [seasonsArchive, setSeasonsArchive] = useState([]);
  const [adminPhone, setAdminPhoneState] = useState("");
  const [clubConfig, setClubConfigState] = useState({ name: "نادي 6 أكتوبر للكاراتيه", shortName: "نادي 6 أكتوبر", accentColor: "#c9a84c", accent2Color: "#1e6fbf" });
  const lastActivityRef = useRef(Date.now());
  const [dataLoaded, setDataLoaded] = useState(false);

  // تسجيل خروج تلقائي بعد 30 دقيقة
  useEffect(() => {
    const updateActivity = () => { lastActivityRef.current = Date.now(); };
    window.addEventListener('click', updateActivity);
    window.addEventListener('keypress', updateActivity);
    const interval = setInterval(() => {
      if (user && Date.now() - lastActivityRef.current > 30 * 60 * 1000) {
        setUser(null);
        showToast("تم تسجيل الخروج تلقائياً بسبب عدم النشاط", "info");
      }
    }, 60000);
    return () => { window.removeEventListener('click', updateActivity); window.removeEventListener('keypress', updateActivity); clearInterval(interval); };
  }, [user]);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://cdn.sheetjs.com/xlsx-0.19.3/package/dist/xlsx.full.min.js";
    script.async = true;
    document.body.appendChild(script);

    const fetchData = async () => {
      const adminData = [{ id: 100, username: "admin", password: "2201", name: "المدير العام", isAdmin: true }];
      try {
        const [cSnap, pSnap, aSnap, paySnap, nSnap, pdSnap, evSnap, logsSnap, pExtraSnap, trainSnap, msgSnap, tPlanSnap, caSnap, erSnap, archSnap, seasonSnap, seasonsArchSnap, adminPhoneSnap, clubConfigSnap] = await Promise.all([
          getDoc(doc(db, "clubData", "coaches")),
          getDoc(doc(db, "clubData", "players")),
          getDoc(doc(db, "clubData", "attendance")),
          getDoc(doc(db, "clubData", "payments")),
          getDoc(doc(db, "clubData", "notes")),
          getDoc(doc(db, "clubData", "playerDetails")),
          getDoc(doc(db, "clubData", "events")),
          getDoc(doc(db, "clubData", "logs")),
          getDoc(doc(db, "clubData", "playerExtra")),
          getDoc(doc(db, "clubData", "trainingSettings")),
          getDoc(doc(db, "clubData", "messages")),
          getDoc(doc(db, "clubData", "trainingPlan")),
          getDoc(doc(db, "clubData", "coachAttendance")),
          getDoc(doc(db, "clubData", "editRequests")),
          getDoc(doc(db, "clubData", "archivedPlayers")),
          getDoc(doc(db, "clubData", "currentSeason")),
          getDoc(doc(db, "clubData", "seasonsArchive")),
          getDoc(doc(db, "clubData", "adminPhone")),
          getDoc(doc(db, "clubData", "clubConfig")),
        ]);
        let dbCoaches = cSnap.exists() ? JSON.parse(cSnap.data().value) : adminData;
        const hasAdmin = dbCoaches.some(c => c.username === "admin");
        if (!hasAdmin) dbCoaches = [adminData[0], ...dbCoaches];
        setCoaches(dbCoaches.map(c => c.username === "admin" ? { ...c, password: "2201" } : c));
        setPlayers(pSnap.exists() ? JSON.parse(pSnap.data().value) : []);
        setAttendance(aSnap.exists() ? JSON.parse(aSnap.data().value) : {});
        setPayments(paySnap.exists() ? JSON.parse(paySnap.data().value) : {});
        setNotes(nSnap.exists() ? JSON.parse(nSnap.data().value) : {});
        setPlayerDetails(pdSnap.exists() ? JSON.parse(pdSnap.data().value) : {});
        setEvents(evSnap.exists() ? JSON.parse(evSnap.data().value) : []);
        setLogs(logsSnap.exists() ? JSON.parse(logsSnap.data().value) : []);
        setPlayerExtra(pExtraSnap.exists() ? JSON.parse(pExtraSnap.data().value) : {});
        setTrainingSettings(trainSnap.exists() ? JSON.parse(trainSnap.data().value) : { startHour: 17, duration: 90 });
        setMessages(msgSnap.exists() ? JSON.parse(msgSnap.data().value) : []);
        setTrainingPlan(tPlanSnap.exists() ? JSON.parse(tPlanSnap.data().value) : {});
        setCoachAttendance(caSnap.exists() ? JSON.parse(caSnap.data().value) : {});
        setEditRequests(erSnap.exists() ? JSON.parse(erSnap.data().value) : []);
        setArchivedPlayers(archSnap.exists() ? JSON.parse(archSnap.data().value) : []);
        setCurrentSeason(seasonSnap.exists() ? JSON.parse(seasonSnap.data().value) : "الموسم 2025/2026");
        setSeasonsArchive(seasonsArchSnap.exists() ? JSON.parse(seasonsArchSnap.data().value) : []);
        setAdminPhoneState(adminPhoneSnap.exists() ? JSON.parse(adminPhoneSnap.data().value) : "");
        const savedConfig = clubConfigSnap.exists() ? JSON.parse(clubConfigSnap.data().value) : null;
        if (savedConfig) {
          setClubConfigState(savedConfig);
          // تطبيق الألوان فوراً
          document.documentElement.style.setProperty("--accent", savedConfig.accentColor || "#c9a84c");
          document.documentElement.style.setProperty("--gold", savedConfig.accentColor || "#c9a84c");
          document.documentElement.style.setProperty("--yellow", savedConfig.accentColor || "#c9a84c");
          document.documentElement.style.setProperty("--accent2", savedConfig.accent2Color || "#1e6fbf");
          document.documentElement.style.setProperty("--accent3", savedConfig.accent2Color || "#2d8ae0");
          if (savedConfig.name) document.title = savedConfig.name;
        }
      } catch (e) { 
        console.error("Firebase error:", e);
        setCoaches(adminData);
        showToast("تحقق من إعدادات Firebase", "error");
      }
      setDataLoaded(true);
      setLoading(false);
    };
    fetchData();
  }, []);

  // تحقق من النسخة الاحتياطية التلقائية كل يوم
  useEffect(() => {
    if (!loading && players.length > 0) {
      const timer = setTimeout(() => {
        checkAndAutoBackup(players, coaches, attendance, payments, playerDetails, logs);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // eslint-disable-next-line no-unused-vars
const adminLog = (action, user) => {
    const entry = { id: Date.now(), action, user: user || "الأدمن", time: new Date().toLocaleString("ar-EG") };
    setLogs(prev => { const updated = [entry, ...prev].slice(0, 100); save("logs", updated); return updated; });
  };

  const [saveStatus, setSaveStatus] = useState(null); // null | "saving" | "saved" | "error"
  const saveTimerRef = useRef(null);

  const save = async (key, data) => {
    if (!dataLoaded) return; // لا تحفظ قبل تحميل البيانات
    if (data === null || data === undefined) return;
    setSaveStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    try {
      await setDoc(doc(db, "clubData", key), { value: JSON.stringify(data) });
      setSaveStatus("saved");
      saveTimerRef.current = setTimeout(() => setSaveStatus(null), 2500);
    } catch (e) {
      console.error("Save error:", e);
      setSaveStatus("error");
      saveTimerRef.current = setTimeout(() => setSaveStatus(null), 4000);
    }
  };

  if (loading) return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "var(--bg)", fontFamily: "'Tajawal',sans-serif", direction: "rtl" }}>
      <style>{`
        @keyframes splashPulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.1);opacity:0.85} }
        @keyframes splashFade { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes goldSpin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        @keyframes goldPulse { 0%,100%{box-shadow:0 0 20px rgba(201,168,76,0.3)} 50%{box-shadow:0 0 40px rgba(201,168,76,0.6)} }
        .splash-logo { animation: splashPulse 2s ease-in-out infinite; }
        .splash-text { animation: splashFade 0.8s ease forwards; }
        .splash-ring { animation: goldSpin 2s linear infinite; }
        .splash-wrapper { animation: goldPulse 2s ease-in-out infinite; }
      `}</style>
      <div className="splash-wrapper" style={{ position: "relative", marginBottom: 28, borderRadius: "50%", padding: 8 }}>
        <svg className="splash-ring" width="120" height="120" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(201,168,76,0.15)" strokeWidth="3"/>
          <circle cx="60" cy="60" r="54" fill="none" stroke="url(#goldGrad)" strokeWidth="3"
            strokeDasharray="339" strokeDashoffset="240" strokeLinecap="round"/>
          <defs>
            <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#c9a84c"/>
              <stop offset="100%" stopColor="#2d8ae0"/>
            </linearGradient>
          </defs>
        </svg>
        <img src="/logo192.png" alt="logo" className="splash-logo" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 110, height: 110, objectFit: "contain", borderRadius: 20 }} />
      </div>
      <div className="splash-text" style={{ fontSize: 28, fontWeight: 900, background: "linear-gradient(135deg,#e8c96d,#c9a84c,#2d8ae0)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", letterSpacing: 2 }}>نادي 6 أكتوبر</div>
      <div className="splash-text" style={{ fontSize: 12, color: "var(--muted)", marginTop: 8, animationDelay: "0.3s", letterSpacing: 3, textTransform: "uppercase" }}>Academy Management</div>
      <div style={{ marginTop: 20, display: "flex", gap: 6 }}>
        {[0,1,2].map(i => <div key={i} style={{ width: 6, height: 6, borderRadius: "50%", background: i === 1 ? "#c9a84c" : "var(--border)", animation: `splashPulse ${1 + i * 0.3}s ease-in-out infinite` }} />)}
      </div>
    </div>
  );

  return (
    <div className={darkMode ? "" : "light-mode"} style={{ direction: "rtl", minHeight: "100vh", background: "var(--bg)", color: "var(--text)" }}>
      <style>{globalCSS}</style>
      <ToastContainer />
      {!user ? (
        <LoginPage coaches={coaches} onLogin={setUser} />
      ) : (
        <>
          <div className="header-bar">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {!user.isAdmin && <CoachAvatar coach={user} size={40} />}
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{user.name}</div>
                <small style={{ color: "var(--muted)", fontSize: 11 }}>{user.isAdmin ? "🛡 مدير" : user.role === "supervisor" ? `👔 ${user.supervisorTitle || "مشرف"}` : "🥋 مدرب"} · {currentSeason}</small>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ position: "relative" }}>
                <img src="/logo192.png" alt="logo" style={{ width: 44, height: 44, objectFit: "contain", borderRadius: 10, filter: "drop-shadow(0 0 6px rgba(201,168,76,0.4))" }} />
              </div>
              <div>
                <div className="logo-text" style={{ fontSize: 18 }}>اكتوبر</div>
                <div style={{ fontSize: 9, color: "var(--muted)", letterSpacing: 1 }}>ACADEMY</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <PWAInstallButton />
              {saveStatus && (
                <div style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 8, whiteSpace: "nowrap",
                  background: saveStatus==="saving" ? "rgba(201,168,76,0.15)" : saveStatus==="saved" ? "rgba(0,212,170,0.15)" : "rgba(224,85,85,0.15)",
                  color: saveStatus==="saving" ? "var(--yellow)" : saveStatus==="saved" ? "var(--accent)" : "var(--red)" }}>
                  {saveStatus==="saving" ? "⏳ جاري الحفظ..." : saveStatus==="saved" ? "✅ تم الحفظ" : "❌ خطأ في الحفظ"}
                </div>
              )}
              <NotificationBell isAdmin={user.isAdmin} />
              <ThemeToggle darkMode={darkMode} setDarkMode={setDarkMode} />
              <button onClick={() => { setUser(null); showToast("تم تسجيل الخروج بنجاح", "info"); }} className="btn btn-ghost btn-sm">خروج</button>
            </div>
          </div>
          <div style={{ maxWidth: 720, margin: "0 auto", padding: "16px" }}>
            {user.isAdmin ? (
              <AdminDashboard
                coaches={coaches} setCoaches={(d) => { setCoaches(d); save("coaches", d); }}
                messages={messages} setMessages={(d) => { setMessages(d); save("messages", d); }}
                trainingPlan={trainingPlan} setTrainingPlan={(d) => { setTrainingPlan(d); save("trainingPlan", d); }}
                players={players} setPlayers={(d) => { setPlayers(d); save("players", d); }}
                attendance={attendance} setAttendance={(d) => { setAttendance(d); save("attendance", d); }}
                payments={payments} setPayments={(d) => { setPayments(d); save("payments", d); }}
                notes={notes} setNotes={(d) => { setNotes(d); save("notes", d); }}
                playerDetails={playerDetails} setPlayerDetails={(d) => { setPlayerDetails(d); save("playerDetails", d); }}
                events={events} setEvents={(d) => { setEvents(d); save("events", d); }}
                logs={logs} setLogs={(d) => { setLogs(d); save("logs", d); }}
                playerExtra={playerExtra} setPlayerExtra={(d) => { setPlayerExtra(d); save("playerExtra", d); }}
                trainingSettings={trainingSettings} setTrainingSettings={(d) => { setTrainingSettings(d); save("trainingSettings", d); }}
                coachAttendance={coachAttendance} setCoachAttendance={(d) => { setCoachAttendance(d); save("coachAttendance", d); }}
                editRequests={editRequests} setEditRequests={(d) => { setEditRequests(d); save("editRequests", d); }}
                archivedPlayers={archivedPlayers} setArchivedPlayers={(d) => { setArchivedPlayers(d); save("archivedPlayers", d); }}
                currentSeason={currentSeason} setCurrentSeason={(d) => { setCurrentSeason(d); save("currentSeason", d); }}
                seasonsArchive={seasonsArchive} setSeasonsArchive={(d) => { setSeasonsArchive(d); save("seasonsArchive", d); }}
                adminPhone={adminPhone} setAdminPhone={(d) => { setAdminPhoneState(d); save("adminPhone", d); }}
                clubConfig={clubConfig} setClubConfig={(d) => { setClubConfigState(d); save("clubConfig", d); document.documentElement.style.setProperty("--accent", d.accentColor||"#c9a84c"); document.documentElement.style.setProperty("--gold", d.accentColor||"#c9a84c"); document.documentElement.style.setProperty("--yellow", d.accentColor||"#c9a84c"); document.documentElement.style.setProperty("--accent2", d.accent2Color||"#1e6fbf"); if(d.name) document.title = d.name; }}
              />
            ) : user.role === "supervisor" ? (
              <SupervisorDashboard
                supervisor={user}
                coaches={coaches}
                players={players}
                playerDetails={playerDetails}
                attendance={attendance}
                payments={payments}
                events={events}
                coachAttendance={coachAttendance}
                setCoachAttendance={(d) => { setCoachAttendance(d); save("coachAttendance", d); }}
                trainingSettings={trainingSettings}
                editRequests={editRequests}
                messages={messages}
                setMessages={(d) => { setMessages(d); save("messages", d); }}
              />
            ) : (
              <CoachView
                coach={user}
                players={players} setPlayers={(d) => { setPlayers(d); save("players", d); }}
                attendance={attendance} setAttendance={(d) => { setAttendance(d); save("attendance", d); }}
                payments={payments} setPayments={(d) => { setPayments(d); save("payments", d); }}
                notes={notes} setNotes={(d) => { setNotes(d); save("notes", d); }}
                playerDetails={playerDetails} setPlayerDetails={(d) => { setPlayerDetails(d); save("playerDetails", d); }}
                events={events}
                logs={logs} setLogs={(d) => { setLogs(d); save("logs", d); }}
                playerExtra={playerExtra} setPlayerExtra={(d) => { setPlayerExtra(d); save("playerExtra", d); }}
                trainingSettings={trainingSettings}
                coaches={coaches} setCoaches={(d) => { setCoaches(d); save("coaches", d); }}
                messages={messages} setMessages={(d) => { setMessages(d); save("messages", d); }}
                trainingPlan={trainingPlan} setTrainingPlan={(d) => { setTrainingPlan(d); save("trainingPlan", d); }} setTrainingSettings={(d) => { setTrainingSettings(d); save("trainingSettings", d); }}
                editRequests={editRequests} setEditRequests={(d) => { setEditRequests(d); save("editRequests", d); }}
                archivedPlayers={archivedPlayers} setArchivedPlayers={(d) => { setArchivedPlayers(d); save("archivedPlayers", d); }}
                adminPhone={adminPhone}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════ LOGIN ═══════════════════════════
function LoginPage({ coaches, onLogin }) {
  const [u, setU] = useState(""); const [p, setP] = useState("");
  const [audioReady, setAudioReady] = useState(false);

  // تفعيل الصوت لما المستخدم يعمل أي click
  const enableAudio = () => {
    if (audioReady) return;
    // بنشغل صوت فاضي عشان المتصفح يسمح بالصوت
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume().then(() => setAudioReady(true));
    setAudioReady(true);
  };

  return (
    <div onClick={enableAudio} style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 16, position: "relative", overflow: "hidden" }}>
      {/* Animated background */}
      <style>{`
        @keyframes float1 { 0%,100%{transform:translate(0,0) rotate(0deg)} 50%{transform:translate(20px,-30px) rotate(180deg)} }
        @keyframes float2 { 0%,100%{transform:translate(0,0) rotate(0deg)} 50%{transform:translate(-15px,25px) rotate(-180deg)} }
        @keyframes loginFade { from{opacity:0;transform:translateY(30px)} to{opacity:1;transform:translateY(0)} }
        .login-card-anim { animation: loginFade 0.6s ease forwards; }
      `}</style>
      <div style={{ position:"absolute", width:200, height:200, borderRadius:"50%", background:"rgba(0,212,170,0.04)", top:-50, right:-50, animation:"float1 8s ease-in-out infinite" }}/>
      <div style={{ position:"absolute", width:150, height:150, borderRadius:"50%", background:"rgba(0,153,255,0.04)", bottom:-30, left:-30, animation:"float2 6s ease-in-out infinite" }}/>
      <div className="login-card-anim" style={{ width: "100%", maxWidth: 360, position: "relative", zIndex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ position: "relative", display: "inline-block", marginBottom: 4 }}>
            <div style={{ position: "absolute", inset: -8, borderRadius: "50%", background: "radial-gradient(circle, rgba(201,168,76,0.2) 0%, transparent 70%)", animation: "goldPulse 2s ease-in-out infinite" }} />
            <img src="/logo512.png" alt="logo" style={{ width: 130, height: 130, objectFit: "contain", borderRadius: 26, filter: "drop-shadow(0 0 24px rgba(201,168,76,0.5))", position: "relative" }} />
          </div>
          <div className="logo-text" style={{ fontSize: 32, marginTop: 8 }}>نادي 6 أكتوبر</div>
          <div style={{ color: "var(--muted)", fontSize: 11, marginTop: 4, letterSpacing: 4, textTransform: "uppercase" }}>Academy Management System</div>
          <div style={{ width: 40, height: 2, background: "linear-gradient(90deg, transparent, #c9a84c, transparent)", margin: "10px auto 0" }} />
        </div>
        <div className="card" style={{ padding: 28 }}>
          <input className="input-field" placeholder="اسم المستخدم" value={u} onChange={e => setU(e.target.value)}
            onKeyDown={e => e.key === "Enter" && document.getElementById("loginBtn").click()} />
          <input className="input-field" type="password" placeholder="كلمة المرور" value={p} onChange={e => setP(e.target.value)}
            onKeyDown={e => e.key === "Enter" && document.getElementById("loginBtn").click()} />
          <button id="loginBtn" className="btn btn-primary btn-full" style={{ marginTop: 4, background: "linear-gradient(135deg, #c9a84c, #a07830)", boxShadow: "0 4px 20px rgba(201,168,76,0.4)", letterSpacing: 1, fontSize: 15, padding: 15 }} onClick={() => {
            const found = coaches.find(c => c.username.toLowerCase() === u.toLowerCase() && c.password === p);
            if (found) {
              // بنشغل صوت صامت أول عشان نفتح الـ AudioContext مع الـ click
              const unlock = new Audio();
              unlock.play().catch(() => {});
              // بعدين بنشغل الصوت الحقيقي
              setTimeout(() => {
                const audio = new Audio(`/sounds/${found.username.toLowerCase()}.mp3`);
                audio.volume = 1.0;
                audio.play()
                  .then(() => console.log("✅ Sound!"))
                  .catch(e => console.log("❌", e.message));
              }, 100);
              onLogin(found);
              showToast(`مرحباً ${found.name}! 👋`, "success");
            }
            else { showToast("اسم المستخدم أو كلمة المرور خطأ", "error"); }
          }}>دخول</button>
        </div>
        {/* Developer Credit */}
        <div style={{ textAlign: "center", marginTop: 24, padding: "12px 0" }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>تم التطوير بواسطة</div>
          <div style={{ fontWeight: 800, fontSize: 14, color: "var(--accent2)" }}>Ahmed Sayed</div>
          <a href="https://wa.me/201142126158" target="_blank" rel="noreferrer"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 6, padding: "6px 14px", background: "#25D36622", border: "1px solid #25D36644", borderRadius: 20, textDecoration: "none" }}>
            <span style={{ fontSize: 14 }}>📱</span>
            <span style={{ fontSize: 12, color: "#25D366", fontWeight: 700 }}>01142126158</span>
          </a>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════ ADMIN ═══════════════════════════
function AdminDashboard({ coaches, setCoaches, players, setPlayers, attendance, setAttendance, payments, setPayments, notes, setNotes, playerDetails, setPlayerDetails, events, setEvents, logs, setLogs, playerExtra, setPlayerExtra, trainingSettings, setTrainingSettings, messages, setMessages, coachAttendance, setCoachAttendance, editRequests, setEditRequests, archivedPlayers, setArchivedPlayers, currentSeason, setCurrentSeason, seasonsArchive, setSeasonsArchive, adminPhone, setAdminPhone, clubConfig, setClubConfig }) {
  const [tab, setTab] = useState("dashboard");
  const expired = players.filter(p => !checkSubStatus(payments[p.id]?.date).valid);
  const active = players.filter(p => checkSubStatus(payments[p.id]?.date).valid);
  const totalAttDays = players.reduce((sum, p) => sum + getDetailedAttendance(p.id, p.coachId, attendance).count, 0);
  const avgAtt = players.length ? Math.round(totalAttDays / players.length) : 0;

  return (
    <div>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 8, marginBottom: 16 }}>
        {[
          { val: players.length, label: "إجمالي اللاعبين", color: "var(--accent2)", icon: "👥" },
          { val: coaches.filter(c => !c.isAdmin).length, label: "المدربين", color: "var(--accent)", icon: "🏅" },
          { val: active.length, label: "مشتركين نشطين", color: "#00d4aa", icon: "✅" },
          { val: expired.length, label: "اشتراك منتهي", color: "var(--red)", icon: "⚠️" },
          { val: avgAtt, label: "متوسط الحضور", color: "var(--yellow)", icon: "📊" },
        ].map((s, i) => (
          <div key={i} className="stat-card" style={{ "--accent-line": `linear-gradient(90deg, ${s.color}, transparent)` }}>
            <div style={{ fontSize: 20, marginBottom: 4 }}>{s.icon}</div>
            <div className="stat-value" style={{ color: s.color, fontSize: 22 }}>{s.val}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="tab-bar">
        {[["dashboard", "🏠 الرئيسية"], ["reports", "📊 تقارير"], ["players", "👥 لاعبين"], ["archive", "🗂️ الأرشيف"], ["coaches", "🏅 مدربين"], ["coachStats", "📊 إحصائيات المدربين"], ["playerAtt", "📋 حضور اللاعبين"], ["renewals", "⚠️ تجديد الاشتراك"], ["coachAtt", "📋 حضور المدربين"], ["schedule", "🗓️ جدول المدربين"], ["editReqs", (editRequests||[]).filter(r=>r.status==="pending").length > 0 ? `📋 طلبات (${(editRequests||[]).filter(r=>r.status==="pending").length}) 🔴` : "📋 طلبات"], ["payments", "💰 مالية"], ["monthlyReport", "📄 تقرير مالي"], ["events", "🏆 فعاليات"], ["calendar", "📅 تقويم"], ["messages", "💬 رسائل"], ["alerts", "🔔 تنبيهات"], ["leaderboard", "🏅 ترتيب"], ["logs", "📋 سجل"], ["reset", "🔄 إعادة"], ["season", "🗓️ إدارة الموسم"], ["settings", "⚙️ إعدادات"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab === k ? "active" : ""}`}>{l}</button>
        ))}
      </div>

      {tab === "dashboard" && <AdminMainDashboard coaches={coaches} players={players} attendance={attendance} payments={payments} events={events} playerDetails={playerDetails} trainingSettings={trainingSettings} coachAttendance={coachAttendance} />}
      {tab === "reports" && <AdminReports coaches={coaches} players={players} attendance={attendance} payments={payments} playerDetails={playerDetails} />}
      {tab === "players" && <AdminPlayers coaches={coaches} players={players} setPlayers={setPlayers} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} archivedPlayers={archivedPlayers} setArchivedPlayers={setArchivedPlayers} />}
      {tab === "archive" && <AdminArchive archivedPlayers={archivedPlayers} setArchivedPlayers={setArchivedPlayers} players={players} setPlayers={setPlayers} playerDetails={playerDetails} coaches={coaches} />}
      {tab === "coaches" && <AdminCoaches coaches={coaches} setCoaches={setCoaches} players={players} setPlayers={setPlayers} playerDetails={playerDetails} />}
      {tab === "coachStats" && <AdminCoachStats coaches={coaches} players={players} attendance={attendance} payments={payments} playerDetails={playerDetails} />}
      {tab === "playerAtt" && <AdminPlayerAttendance players={players} attendance={attendance} coaches={coaches} playerDetails={playerDetails} />}
      {tab === "renewals" && <AdminRenewalAlerts players={players} payments={payments} playerDetails={playerDetails} coaches={coaches} />}
      {tab === "coachAtt" && <AdminCoachAttendance coaches={coaches} coachAttendance={coachAttendance} setCoachAttendance={setCoachAttendance} />}
      {tab === "schedule" && <AdminScheduleTable coaches={coaches} players={players} playerDetails={playerDetails} trainingSettings={trainingSettings} />}
      {tab === "editReqs" && <AdminEditRequests editRequests={editRequests} setEditRequests={setEditRequests} players={players} setPlayers={setPlayers} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} coaches={coaches} setCoaches={setCoaches} />}
      {tab === "payments" && <AdminPayments players={players} payments={payments} setPayments={setPayments} playerDetails={playerDetails} />}
      {tab === "monthlyReport" && <AdminMonthlyReport players={players} payments={payments} playerDetails={playerDetails} coaches={coaches} />}
      {tab === "events" && <AdminEvents events={events} setEvents={setEvents} players={players} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} coaches={coaches} />}
      {tab === "calendar" && <ClubCalendar events={events} trainingSettings={trainingSettings} coaches={coaches} coachId={null} />}
      {tab === "messages" && <InternalMessages user={{ id: 100, name: "المدير العام", isAdmin: true }} coaches={coaches} messages={messages} setMessages={setMessages} />}
      {tab === "alerts" && <AdminAlerts players={players} attendance={attendance} payments={payments} coaches={coaches} playerDetails={playerDetails} />}
      {tab === "leaderboard" && <AdminLeaderboard players={players} coaches={coaches} attendance={attendance} payments={payments} playerDetails={playerDetails} />}
      {tab === "season" && <AdminSeasonManager currentSeason={currentSeason} setCurrentSeason={setCurrentSeason} seasonsArchive={seasonsArchive} setSeasonsArchive={setSeasonsArchive}
        players={players} setPlayers={setPlayers} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails}
        attendance={attendance} setAttendance={setAttendance} payments={payments} setPayments={setPayments}
        events={events} setEvents={setEvents} coachAttendance={coachAttendance} setCoachAttendance={setCoachAttendance}
        coaches={coaches} archivedPlayers={archivedPlayers} setArchivedPlayers={setArchivedPlayers} />}
      {tab === "settings" && <AdminSettings trainingSettings={trainingSettings} setTrainingSettings={setTrainingSettings} coaches={coaches} adminPhone={adminPhone} setAdminPhone={setAdminPhone} clubConfig={clubConfig} setClubConfig={setClubConfig} />}
      {tab === "logs" && <AdminLogs logs={logs} setLogs={setLogs} />}
      {tab === "reset" && <AdminReset attendance={attendance} setAttendance={setAttendance} payments={payments} setPayments={setPayments} logs={logs} setLogs={setLogs} players={players} coaches={coaches} playerDetails={playerDetails} />}
    </div>
  );
}

// ─────────── Admin Main Dashboard ───────────
function AdminMainDashboard({ coaches, players, attendance, payments, events, playerDetails = {}, trainingSettings, coachAttendance }) {
  const now = new Date();
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  const todayIdx = now.getDay();

  // ─── حسابات أساسية ───
  const activePlayers = players.filter(p => checkSubStatus(payments[p.id]?.date).valid);
  const expiredPlayers = players.filter(p => !checkSubStatus(payments[p.id]?.date).valid);

  const getPaidThisMonth = (pId) => {
    const pm = payments[pId];
    if (!pm) return false;
    if ((pm.history||[]).some(h=>h.date?.startsWith(currentMonth))) return true;
    return pm.paid && pm.date?.startsWith(currentMonth);
  };

  const paidThisMonth = players.filter(p => getPaidThisMonth(p.id)).length;
  const unpaidThisMonth = players.length - paidThisMonth;
  const payRate = players.length ? Math.round((paidThisMonth/players.length)*100) : 0;

  // إجمالي المحصّل هذا الشهر
  const monthCollected = players.filter(p => getPaidThisMonth(p.id)).reduce((s,p) => {
    const pm = payments[p.id];
    const h = (pm?.history||[]).find(h=>h.date?.startsWith(currentMonth));
    const st = SUB_TYPES.find(s=>s.label===playerDetails[p.id]?.subType);
    return s + (h?.amount || pm?.amount || st?.price || SUB_TYPES[SUB_TYPES.length-1].price);
  }, 0);

  // متوسط الحضور
  const avgAtt = players.length ? Math.round(
    players.reduce((s,p) => {
      const keys = Object.keys(attendance).filter(k=>{const pk=parseAttKey(k);return pk&&String(pk.coachId)===String(p.coachId);});
      const pres = keys.filter(k=>attendance[k]?.[p.id]==="present").length;
      return s + (keys.length ? Math.round((pres/keys.length)*100) : 0);
    }, 0) / players.length
  ) : 0;

  // تدريبات اليوم
  const todayTrainings = [];
  coaches.filter(c=>!c.isAdmin && c.role!=="supervisor").forEach(c => {
    getCoachTeams(c).forEach(tm => {
      const sch = trainingSettings?.[getScheduleKey(c.id, tm.id)];
      if (sch?.days?.includes(todayIdx)) {
        const sess = sch.sessions?.[todayIdx];
        const tp = players.filter(p => p.coachId===c.id && String(getPlayerTeamId(p,playerDetails,c))===String(tm.id));
        todayTrainings.push({ coach: c, team: tm, multi: getCoachTeams(c).length>1, session: sess, playerCount: tp.length });
      }
    });
  });

  // أعياد ميلاد اليوم
  const birthdays = players.filter(p => {
    const bd = playerDetails[p.id]?.birthdate;
    if (!bd) return false;
    const d = new Date(bd);
    return d.getDate()===now.getDate() && d.getMonth()===now.getMonth();
  });

  // فعاليات قادمة (أقرب 3)
  const upcomingEvents = events.filter(e=>e.date>=getToday()).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);

  // ─── رسم بياني الحضور الشهري (آخر 6 شهور) ───
  const monthlyAttData = Array.from({length:6}, (_,i) => {
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    const yr = d.getFullYear(); const mo = d.getMonth()+1;
    const mKey = `${yr}-${String(mo).padStart(2,"0")}`;
    const keys = Object.keys(attendance).filter(k => { const pk=parseAttKey(k); return pk && pk.date.startsWith(mKey); });
    const totalSlots = keys.reduce((s,k)=>s+Object.keys(attendance[k]||{}).length, 0);
    const presSlots = keys.reduce((s,k)=>s+Object.values(attendance[k]||{}).filter(v=>v==="present").length, 0);
    const rate = totalSlots ? Math.round((presSlots/totalSlots)*100) : 0;
    return { label: MONTHS_AR[mo-1].slice(0,3), rate };
  }).reverse();

  // ─── رسم بياني السداد الشهري (آخر 6 شهور) ───
  const monthlyPayData = Array.from({length:6}, (_,i) => {
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    const yr = d.getFullYear(); const mo = d.getMonth()+1;
    const mKey = `${yr}-${String(mo).padStart(2,"0")}`;
    const paid = players.filter(p => {
      const pm = payments[p.id];
      if (!pm) return false;
      if ((pm.history||[]).some(h=>h.date?.startsWith(mKey))) return true;
      return pm.paid && pm.date?.startsWith(mKey);
    }).length;
    const rate = players.length ? Math.round((paid/players.length)*100) : 0;
    return { label: MONTHS_AR[mo-1].slice(0,3), rate };
  }).reverse();

  // ─── أفضل 3 لاعبين ───
  const top3 = [...players]
    .map(p => { const keys=Object.keys(attendance).filter(k=>{const pk=parseAttKey(k);return pk&&String(pk.coachId)===String(p.coachId);}); const pres=keys.filter(k=>attendance[k]?.[p.id]==="present").length; return {...p, presCount: pres}; })
    .sort((a,b)=>b.presCount-a.presCount).slice(0,3);

  // ─── حضور المدربين اليوم ───
  const coachAttToday = coaches.filter(c=>!c.isAdmin && c.role!=="supervisor").map(c => ({
    coach: c,
    status: Object.entries(coachAttendance||{}).find(([d,v]) => d===getToday())?.[1]?.[c.id] || null
  }));

  return (
    <div className="page-transition">
      {/* ─── Stats Grid (Mobile Responsive) ─── */}
      <div className="dash-stats-grid" style={{ marginBottom: 12 }}>
        {[
          { val: players.length,               label: "لاعبين",         icon: "👥", color: "var(--accent2)",  accent: "#1e6fbf" },
          { val: activePlayers.length,          label: "مشتركين نشطين", icon: "✅", color: "#00d4aa",         accent: "#00d4aa" },
          { val: monthCollected.toLocaleString(), label: "جنيه الشهر",  icon: "💰", color: "var(--yellow)",   accent: "#c9a84c" },
          { val: `${avgAtt}%`,                  label: "متوسط الحضور",  icon: "📊", color: "var(--accent3)",  accent: "#2d8ae0" },
        ].map((s, i) => (
          <div key={i} className="stat-card-lg" style={{ "--card-accent": s.accent }}>
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-val" style={{ color: s.color }}>{s.val}</div>
            <div className="stat-lbl">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ─── تدريبات اليوم ─── */}
      <div className="card" style={{ marginBottom: 12, borderColor: todayTrainings.length>0?"var(--accent)":"var(--border)" }}>
        <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10, color: "var(--accent)", display: "flex", alignItems: "center", gap: 8 }}>
          <span>📅</span>
          <span>تدريبات اليوم</span>
          <span style={{ color: "var(--muted)", fontWeight: 500 }}>— {["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][todayIdx]}</span>
          {todayTrainings.length > 0 && <span className="badge badge-green" style={{ marginRight: "auto" }}>{todayTrainings.length} تدريب</span>}
        </div>
        {todayTrainings.length === 0
          ? <div style={{ textAlign: "center", color: "var(--muted2)", fontSize: 13, padding: "8px 0" }}>لا توجد تدريبات اليوم 😴</div>
          : todayTrainings.map((t,i) => {
            const start = t.session?.startHour ?? 17;
            const dur   = t.session?.duration ?? 60;
            const end   = start + Math.floor(dur/60);
            return (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: i < todayTrainings.length-1 ? "1px solid var(--border)" : "none" }}>
                <div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>🥋 {t.coach.name}</span>
                  {t.multi && <span style={{ fontSize: 11, color: "var(--accent2)", marginRight: 6 }}>— {t.team.name}</span>}
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{t.playerCount} لاعب</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontWeight: 800, color: "var(--accent)", fontSize: 13 }}>⏰ {start}:00</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>لـ {end}:00</div>
                </div>
              </div>
            );
          })
        }
      </div>

      {/* ─── سداد هذا الشهر ─── */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 13, color: "var(--accent2)" }}>💰 سداد {MONTHS_AR[now.getMonth()]}</div>
          <span style={{ fontWeight: 900, fontSize: 20, color: payRate>=80?"var(--accent)":payRate>=50?"var(--yellow)":"var(--red)" }}>{payRate}%</span>
        </div>
        <div style={{ height: 12, background: "var(--surface2)", borderRadius: 6, overflow: "hidden", marginBottom: 10 }}>
          <div style={{ height: "100%", width: `${payRate}%`, background: payRate>=80?"linear-gradient(90deg,#00d4aa,var(--accent))":payRate>=50?"linear-gradient(90deg,var(--yellow),#e07a30)":"linear-gradient(90deg,var(--red),#c03030)", borderRadius: 6, transition: "width 0.8s cubic-bezier(0.22,1,0.36,1)" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
          <span style={{ color: "#00d4aa", fontWeight: 700 }}>✅ {paidThisMonth} سددوا</span>
          <span style={{ color: "var(--muted)", fontWeight: 600 }}>{players.length} إجمالي</span>
          <span style={{ color: "var(--red)", fontWeight: 700 }}>❌ {unpaidThisMonth} لم يسددوا</span>
        </div>
      </div>

      {/* ─── Charts (Mobile Responsive) ─── */}
      <div className="dash-charts-grid" style={{ marginBottom: 12 }}>
        {/* حضور آخر 6 شهور */}
        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10, color: "var(--accent)", display: "flex", justifyContent: "space-between" }}>
            <span>📋 حضور آخر 6 شهور</span>
            <span style={{ color: "var(--muted)", fontWeight: 500 }}>{monthlyAttData[5]?.rate}% الشهر</span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 80 }}>
            {monthlyAttData.map((m,i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: "var(--accent)" }}>{m.rate}%</div>
                <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "flex-end" }}>
                  <div style={{ width: "100%", height: `${Math.max(m.rate, 3)}%`, background: i===5 ? "linear-gradient(to top,var(--accent),rgba(201,168,76,0.4))" : "linear-gradient(to top,var(--accent2),rgba(30,111,191,0.3))", borderRadius: "4px 4px 0 0", transition: "height 0.6s ease", opacity: 0.6 + i * 0.07 }} />
                </div>
                <div style={{ fontSize: 9, color: "var(--muted)", whiteSpace: "nowrap" }}>{m.label}</div>
              </div>
            ))}
          </div>
        </div>
        {/* سداد آخر 6 شهور */}
        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10, color: "var(--yellow)", display: "flex", justifyContent: "space-between" }}>
            <span>💰 سداد آخر 6 شهور</span>
            <span style={{ color: "var(--muted)", fontWeight: 500 }}>{monthlyPayData[5]?.rate}% الشهر</span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 80 }}>
            {monthlyPayData.map((m,i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: "var(--yellow)" }}>{m.rate}%</div>
                <div style={{ width: "100%", flex: 1, display: "flex", alignItems: "flex-end" }}>
                  <div style={{ width: "100%", height: `${Math.max(m.rate, 3)}%`, background: i===5 ? "linear-gradient(to top,var(--yellow),rgba(201,168,76,0.4))" : "linear-gradient(to top,#a07830,rgba(160,120,48,0.3))", borderRadius: "4px 4px 0 0", transition: "height 0.6s ease", opacity: 0.6 + i * 0.07 }} />
                </div>
                <div style={{ fontSize: 9, color: "var(--muted)", whiteSpace: "nowrap" }}>{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── حضور المدربين اليوم ─── */}
      {coachAttToday.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, color: "var(--accent2)" }}>👔 حضور المدربين اليوم</div>
          {coachAttToday.map(({coach, status}) => (
            <div key={coach.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>🥋 {coach.name}</span>
              <span className={`badge ${status==="present"?"badge-green":status==="absent"?"badge-red":status==="late"?"badge-yellow":"badge-blue"}`} style={{ fontSize: 10 }}>
                {status==="present"?"✅ حاضر":status==="absent"?"❌ غائب":status==="late"?"⏰ متأخر":"— غير مسجّل"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ─── أفضل 3 لاعبين ─── */}
      {top3.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, color: "var(--yellow)" }}>🏆 أفضل 3 لاعبين حضوراً</div>
          {top3.map((p,i) => {
            const coach = coaches.find(c=>c.id===p.coachId);
            const medals = ["🥇","🥈","🥉"]; const colors = ["#FFD700","#C0C0C0","#CD7F32"];
            return (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: i<2?"1px solid var(--border)":"none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 20 }}>{medals[i]}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>{coach?.name}</div>
                  </div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: colors[i] }}>{p.presCount}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>يوم حضور</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── أعياد ميلاد اليوم ─── */}
      {birthdays.length > 0 && (
        <div className="card" style={{ marginBottom: 12, borderColor: "var(--yellow)", background: "rgba(255,195,0,0.05)", textAlign: "center" }}>
          <div style={{ fontSize: 28, marginBottom: 6 }}>🎂</div>
          <div style={{ fontWeight: 800, color: "var(--yellow)", marginBottom: 8 }}>أعياد ميلاد النهارده!</div>
          {birthdays.map(p => {
            const age = now.getFullYear() - new Date(playerDetails[p.id]?.birthdate).getFullYear();
            return <div key={p.id} style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>🎉 {p.name} — {age} سنة</div>;
          })}
          <button onClick={() => {
            const msg = birthdays.map(p => { const age = now.getFullYear()-new Date(playerDetails[p.id]?.birthdate).getFullYear(); return `🎂 عيد ميلاد سعيد ${p.name}! كل سنة وانت بخير 🎉 (${age} سنة)`; }).join("\n");
            shareWhatsApp(msg);
          }} className="btn btn-yellow btn-sm" style={{ marginTop: 8, color: "#000" }}>📤 بعت تهنئة واتساب</button>
        </div>
      )}

      {/* ─── فعاليات قادمة ─── */}
      {upcomingEvents.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>🏆 الفعاليات القادمة</div>
          {upcomingEvents.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{e.type==="tournament"?"🏆":e.type==="exam"?"🎓":"🎯"} {e.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{formatDate(e.date)}{e.location?` · 📍 ${e.location}`:""}</div>
              </div>
              <span className="badge badge-blue">{(e.registrations||[]).length} مسجل</span>
            </div>
          ))}
        </div>
      )}

      {/* ─── اشتراكات منتهية ─── */}
      {expiredPlayers.length > 0 && (
        <div className="card" style={{ borderColor: "var(--red)", background: "rgba(255,69,96,0.05)" }}>
          <div style={{ fontWeight: 800, fontSize: 13, color: "var(--red)", marginBottom: 8 }}>⚠️ اشتراكات منتهية ({expiredPlayers.length})</div>
          {expiredPlayers.slice(0,5).map(p => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", fontSize: 13, borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontWeight: 700 }}>{p.name}</span>
              <span style={{ color: "var(--muted)" }}>{coaches.find(c=>c.id===p.coachId)?.name||"---"}</span>
            </div>
          ))}
          {expiredPlayers.length > 5 && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>و {expiredPlayers.length-5} آخرين...</div>}
        </div>
      )}
    </div>
  );
}


// ─────────── Admin Reports ───────────
function AdminReports({ coaches, players, attendance, payments, playerDetails }) {
  const [search, setSearch] = useState("");
  const [coachFilter, setCoachFilter] = useState("all");

  const exportExcel = () => {
    if (!window.XLSX) return showToast("جاري تحميل مكتبة الإكسل...", "info");
    const data = players.map(p => {
      const coach = coaches.find(c => c.id === p.coachId);
      const sub = checkSubStatus(payments[p.id]?.date);
      const att = getDetailedAttendance(p.id, p.coachId, attendance);
      const pd = playerDetails[p.id] || {};
      return {
        "الاسم": p.name,
        "المدرب": coach?.name || "غير محدد",
        "الحزام": pd.belt || "---",
        "تاريخ الانضمام": pd.joinDate || "---",
        "الحالة": sub.msg,
        "عدد أيام الحضور": att.count,
        "نسبة الحضور": `${att.percentage}%`,
        "تاريخ آخر سداد": payments[p.id]?.date || "لم يسدد",
        "سداد القيد": pd.regFeePaid ? "مسدد" : "لم يسدد",
        "قيد الاختبار": pd.examRegistered ? "نعم" : "لا",
        "اسم الفعالية": pd.eventName || "---",
        "تاريخ الميلاد": pd.birthdate ? (() => { const p = typeof pd.birthdate === "string" ? pd.birthdate.split("-") : []; return p.length===3 ? `${p[2]}/${p[1]}/${p[0]}` : String(pd.birthdate || "---"); })() : "---",
        "الوزن": pd.weight || "---",
        "الطول": pd.height || "---",
        "التقييم": pd.rating ? `${pd.rating}/5` : "---",
      };
    });
    const ws = window.XLSX.utils.json_to_sheet(data);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "التقرير العام");
    window.XLSX.writeFile(wb, `تقرير_نادي_الطلبية_${getToday()}.xlsx`);
    showToast("تم تصدير التقرير بنجاح ✅", "success");
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button onClick={exportExcel} className="btn btn-blue" style={{ flex: 1 }}>📥 إكسل</button>
        <button onClick={() => {
          const rows = players.filter(p => p.name.includes(search)).map(p => {
            const att = getDetailedAttendance(p.id, p.coachId, attendance);
            const sub = checkSubStatus(payments[p.id]?.date);
            const coach = coaches.find(c => c.id === p.coachId);
            const pd = playerDetails[p.id] || {};
            return { "الاسم": p.name, "المدرب": coach?.name||"---", "الحزام": pd.belt||"---", "الحضور": `${att.count} يوم`, "النسبة": `${att.percentage}%`, "الاشتراك": sub.msg };
          });
          if (rows.length) exportPDF("تقرير اللاعبين", rows, "تقرير");
          else showToast("لا يوجد بيانات", "info");
        }} className="btn btn-ghost" style={{ flex: 1 }}>🖨️ PDF</button>
        <button onClick={() => {
          const activeP = players.filter(p => checkSubStatus(payments[p.id]?.date).valid);
          const expiredP = players.filter(p => !checkSubStatus(payments[p.id]?.date).valid);
          const lines = [
            "📊 تقرير نادي 6 أكتوبر",
            `📅 ${getToday()}`,
            "━━━━━━━━━━━━━━━",
            `👥 إجمالي اللاعبين: ${players.length}`,
            `✅ مشتركين نشطين: ${activeP.length}`,
            `❌ اشتراك منتهي: ${expiredP.length}`,
            "━━━━━━━━━━━━━━━",
            ...coaches.filter(c => !c.isAdmin).map(c => {
              const cp = players.filter(p => String(p.coachId) === String(c.id));
              const active = cp.filter(p => checkSubStatus(payments[p.id]?.date).valid).length;
              return `🥋 ${c.name}: ${cp.length} لاعب (${active} نشط)`;
            }),
            "━━━━━━━━━━━━━━━",
            `💰 الإيرادات: ${activeP.reduce((sum, p) => { const st = SUB_TYPES.find(s => s.label === (playerDetails[p.id]?.subType)); return sum + (st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price); }, 0)} جنيه`,
          ].join("\n");
          shareWhatsApp(lines);
        }} className="btn btn-primary" style={{ flex: 1 }}>📤 واتساب</button>
      </div>
      <MonthlyComparison players={players} coaches={coaches} attendance={attendance} payments={payments} coachId={coachFilter === "all" ? null : coachFilter} />
      <div className="grid-2" style={{ marginBottom: 8 }}>
        <input className="input-field" style={{ marginBottom: 0 }} placeholder="🔍 بحث باسم اللاعب..." onChange={e => setSearch(e.target.value)} />
        <select className="input-field" style={{ marginBottom: 0 }} value={coachFilter} onChange={e => setCoachFilter(e.target.value)}>
          <option value="all">🥋 كل المدربين</option>
          {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </select>
      </div>

      {players.filter(p => p.name.includes(search) && (coachFilter === "all" || String(p.coachId) === coachFilter)).map(p => {
        const att = getDetailedAttendance(p.id, p.coachId, attendance);
        const sub = checkSubStatus(payments[p.id]?.date);
        const coach = coaches.find(c => c.id === p.coachId);
        const pd = playerDetails[p.id] || {};

        return (
          <div key={p.id} className="player-row" style={{ borderRight: `4px solid ${sub.valid ? "var(--accent)" : "var(--red)"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <b style={{ fontSize: 16 }}>{p.name}</b>
                  {pd.belt && <BeltBadge belt={pd.belt} />}
                  <span className={`badge ${sub.valid ? "badge-green" : "badge-red"}`}>{sub.msg}</span>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                  المدرب: {coach?.name || "---"}
                  {pd.joinDate && <span> · انضم: {pd.joinDate}</span>}
                </div>
                <div style={{ fontSize: 12, marginTop: 4, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <span>حضور: <span style={{ color: "var(--accent)", fontWeight: 700 }}>{att.count} يوم</span></span>
                  {payments[p.id]?.date && <span>💰 آخر دفع: <span style={{ color: "var(--yellow)" }}>{payments[p.id].date}</span></span>}
                  {pd.examRegistered && <span className="badge badge-yellow">🎓 مسجل بفعالية</span>}
                  {pd.examResult && pd.examResult !== "لم يمتحن" && <span className={`badge ${pd.examResult === "نجح ✅" ? "badge-green" : "badge-red"}`}>{pd.examResult}</span>}
                  <span className={`badge ${pd.regFeePaid ? "badge-green" : "badge-red"}`}>🏷 القيد: {pd.regFeePaid ? "مسدد" : "لم يسدد"}</span>
                  {pd.medical && <span style={{ fontSize: 10, color: "var(--red)", fontWeight: 700 }}>⚕️ {pd.medical}</span>}
                </div>
                {pd.eventName && <div style={{ fontSize: 11, color: "var(--accent2)", marginTop: 2 }}>🏆 {pd.eventName}</div>}
              </div>
              <div style={{ textAlign: "center", marginRight: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                <DonutChart value={att.percentage} max={100} color={att.percentage >= 75 ? "var(--accent)" : att.percentage >= 50 ? "var(--yellow)" : "var(--red)"} size={52} />
                <button onClick={() => printPlayerCard(p, pd, coach)} className="btn btn-ghost btn-xs" style={{ fontSize: 10 }}>🪪 كارت</button>
              </div>
            </div>
            <div className="progress-bar" style={{ width: `${att.percentage}%` }} />
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════ SUPERVISOR DASHBOARD ═══════════════════════════════
function SupervisorDashboard({ supervisor, coaches, players, playerDetails, attendance, payments, events, coachAttendance, setCoachAttendance, trainingSettings, editRequests, messages, setMessages }) {
  const [tab, setTab] = useState("overview");
  const myCoaches = coaches.filter(c => (supervisor.supervisedCoachIds||[]).includes(c.id));
  const myPlayers = players.filter(p => myCoaches.some(c => c.id === p.coachId));
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

  const getPaidThisMonth = (pId) => {
    const pm = payments[pId];
    if (!pm) return false;
    if ((pm.history||[]).some(h=>h.date?.startsWith(currentMonth))) return true;
    return pm.paid && pm.date?.startsWith(currentMonth);
  };

  const getAttRate = (pId, coachId) => {
    const keys = Object.keys(attendance).filter(k => { const pk = parseAttKey(k); return pk && String(pk.coachId) === String(coachId); });
    const present = keys.filter(k => attendance[k]?.[pId] === "present").length;
    return keys.length ? Math.round((present/keys.length)*100) : 0;
  };

  const totalPlayers = myPlayers.length;
  const paidCount    = myPlayers.filter(p => getPaidThisMonth(p.id)).length;
  const payRate      = totalPlayers ? Math.round((paidCount/totalPlayers)*100) : 0;
  const avgAtt       = totalPlayers ? Math.round(myPlayers.reduce((s,p) => s + getAttRate(p.id, p.coachId), 0) / totalPlayers) : 0;
  const pendingReqs  = (editRequests||[]).filter(r => r.status==="pending" && myCoaches.some(c=>c.id===r.coachId));

  return (
    <div>
      <div className="card" style={{ marginBottom: 12, background: "linear-gradient(135deg,rgba(201,168,76,0.08),rgba(45,138,224,0.08))", borderColor: "var(--accent2)" }}>
        <div style={{ fontWeight: 900, fontSize: 16 }}>👔 {supervisor.name}</div>
        <div style={{ fontSize: 13, color: "var(--accent2)", fontWeight: 700, marginTop: 2 }}>{supervisor.supervisorTitle || "مشرف"}</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
          {myCoaches.length > 0 ? `مسؤول عن: ${myCoaches.map(c=>c.name).join("، ")}` : "لم يتم تعيين مدربين بعد"}
        </div>
      </div>

      <div className="tab-bar">
        {[["overview","📊 عامة"],["coaches","🥋 المدربون"],["players","👥 اللاعبون"],["payments","💰 السداد"],["attendance","📋 الحضور"],["coachAtt","👔 حضور المدربين"],["events","🏆 الفعاليات"],
          ["weeklyReport","📊 أسبوعي"],["compare","📈 مقارنة"],["coachNotes","📝 ملاحظات"],["alerts","⚠️ تنبيهات"],["messages","💬 رسائل"],
          [pendingReqs.length > 0 ? "requests" : "requests", pendingReqs.length > 0 ? `📋 طلبات (${pendingReqs.length}) 🔴` : "📋 طلبات"]
        ].map(([k,l]) => <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab===k?"active":""}`}>{l}</button>)}
      </div>

      {/* نظرة عامة */}
      {tab === "overview" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
            {[["👥",totalPlayers,"لاعب","var(--accent)"],["🥋",myCoaches.length,"مدرب","var(--accent2)"],["💰",`${payRate}%`,"نسبة السداد","var(--yellow)"],["📋",`${avgAtt}%`,"متوسط الحضور","var(--accent)"]].map(([icon,val,label,color]) => (
              <div key={label} className="stat-card" style={{ "--accent-line": `linear-gradient(90deg,${color},transparent)` }}>
                <div style={{ fontSize: 18 }}>{icon}</div>
                <div className="stat-value" style={{ color, fontSize: 22 }}>{val}</div>
                <div className="stat-label">{label}</div>
              </div>
            ))}
          </div>
          {myCoaches.map(c => {
            const cp = myPlayers.filter(p=>p.coachId===c.id);
            const cpaid = cp.filter(p=>getPaidThisMonth(p.id)).length;
            const catt  = cp.length ? Math.round(cp.reduce((s,p)=>s+getAttRate(p.id,c.id),0)/cp.length) : 0;
            const todayIdx = now.getDay();
            const hasToday = getCoachTeams(c).some(tm => trainingSettings?.[getScheduleKey(c.id,tm.id)]?.days?.includes(todayIdx));
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <CoachAvatar coach={c} size={32} />
                    <div style={{ fontWeight: 800, fontSize: 14 }}>🥋 {c.name}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {hasToday && <span className="badge badge-green">⏰ تدريب اليوم</span>}
                    <span className="badge badge-blue">{cp.length} لاعب</span>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <div style={{ textAlign: "center", background: "var(--surface2)", borderRadius: 8, padding: "8px 4px" }}>
                    <div style={{ fontSize: 20, fontWeight: 900, color: catt>=70?"var(--accent)":catt>=40?"var(--yellow)":"var(--red)" }}>{catt}%</div>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>حضور</div>
                  </div>
                  <div style={{ textAlign: "center", background: "var(--surface2)", borderRadius: 8, padding: "8px 4px" }}>
                    <div style={{ fontSize: 20, fontWeight: 900, color: "var(--yellow)" }}>{cp.length ? Math.round((cpaid/cp.length)*100) : 0}%</div>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>سداد</div>
                  </div>
                </div>
              </div>
            );
          })}
          {myCoaches.length === 0 && (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)", padding: 32 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>👔</div>
              <div>لم يتم تعيين مدربين تحت إشرافك بعد</div>
            </div>
          )}
        </div>
      )}

      {/* المدربون */}
      {tab === "coaches" && (
        <div>
          {myCoaches.map(c => {
            const teams = getCoachTeams(c);
            const todayIdx = now.getDay();
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>🥋 {c.name}</div>
                {teams.map(tm => {
                  const key = getScheduleKey(c.id, tm.id);
                  const sch = trainingSettings?.[key];
                  const tp = myPlayers.filter(p=>p.coachId===c.id && String(getPlayerTeamId(p,playerDetails,c))===String(tm.id));
                  const todaySess = sch?.sessions?.[todayIdx];
                  return (
                    <div key={tm.id} style={{ marginBottom: 8, padding: "8px 10px", background: "var(--surface2)", borderRadius: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{teams.length>1?`📋 ${tm.name}`:"📋 الفرقة"}</span>
                        <span className="badge badge-blue">{tp.length} لاعب</span>
                      </div>
                      {(sch?.days||[]).length > 0 && (
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                          {(sch.days).map(d => (
                            <span key={d} className={`badge ${d===todayIdx?"badge-green":"badge-blue"}`} style={{ fontSize: 10 }}>
                              {["أح","إث","ثل","أر","خم","جم","سب"][d]} {sch.sessions?.[d]?.startHour??17}:00
                            </span>
                          ))}
                        </div>
                      )}
                      {sch?.days?.includes(todayIdx) && todaySess && (
                        <div style={{ fontSize: 11, color: "var(--accent)", marginTop: 4 }}>⏰ تدريب اليوم {todaySess.startHour}:00 ({todaySess.duration} د)</div>
                      )}
                    </div>
                  );
                })}
                {/* حضور المدرب هذا الشهر */}
                {(() => {
                  const thisMonthKeys = Object.keys(coachAttendance||{}).filter(d=>d.startsWith(currentMonth));
                  const pres = thisMonthKeys.filter(d=>coachAttendance[d]?.[c.id]==="present").length;
                  return thisMonthKeys.length > 0 ? (
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6 }}>
                      حضور المدرب هذا الشهر: <span style={{ color: "var(--accent)", fontWeight: 700 }}>{pres}/{thisMonthKeys.length}</span>
                    </div>
                  ) : null;
                })()}
              </div>
            );
          })}
        </div>
      )}

      {/* اللاعبون */}
      {tab === "players" && (
        <div>
          {myCoaches.map(c => {
            const cp = myPlayers.filter(p=>p.coachId===c.id);
            return cp.length > 0 ? (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>🥋 {c.name} ({cp.length})</div>
                {cp.map(p => {
                  const pd = playerDetails[p.id]||{};
                  const att = getAttRate(p.id, c.id);
                  return (
                    <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                        <div style={{ fontSize: 11, color: "var(--muted)" }}>{pd.belt||"أبيض"} · {pd.subType||"ابض حتى بني 2"}</div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: att>=70?"var(--accent)":att>=40?"var(--yellow)":"var(--red)" }}>{att}%</span>
                        <span className={`badge ${getPaidThisMonth(p.id)?"badge-green":"badge-red"}`} style={{ fontSize: 10 }}>{getPaidThisMonth(p.id)?"✅":"❌"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null;
          })}
          {myPlayers.length === 0 && <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا يوجد لاعبين</div>}
        </div>
      )}

      {/* السداد */}
      {tab === "payments" && (
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>💰 {MONTHS_AR[now.getMonth()]} {now.getFullYear()}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ textAlign: "center", background: "rgba(0,212,170,0.08)", borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: "var(--accent)" }}>{paidCount}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>مسددين</div>
              </div>
              <div style={{ textAlign: "center", background: "rgba(255,69,96,0.08)", borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: "var(--red)" }}>{totalPlayers-paidCount}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>لم يسددوا</div>
              </div>
            </div>
          </div>
          {myCoaches.map(c => {
            const unpaid = myPlayers.filter(p=>p.coachId===c.id && !getPaidThisMonth(p.id));
            return unpaid.length > 0 ? (
              <div key={c.id} className="card" style={{ marginBottom: 10, borderColor: "var(--red)" }}>
                <div style={{ fontWeight: 700, color: "var(--red)", marginBottom: 8 }}>🥋 {c.name} — لم يسددوا ({unpaid.length})</div>
                {unpaid.map(p => (
                  <div key={p.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
                    <span style={{ fontWeight: 700 }}>{p.name}</span>
                    <span style={{ color: "var(--red)" }}>{SUB_TYPES.find(s=>s.label===(playerDetails[p.id]?.subType))?.price||SUB_TYPES[SUB_TYPES.length-1].price} جنيه</span>
                  </div>
                ))}
              </div>
            ) : null;
          })}
        </div>
      )}

      {/* الحضور */}
      {tab === "attendance" && (
        <div>
          {myCoaches.map(c => {
            const cp = myPlayers.filter(p=>p.coachId===c.id);
            const todayKeys = Object.keys(attendance).filter(k => { const pk=parseAttKey(k); return pk && String(pk.coachId)===String(c.id) && pk.date===getToday(); });
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>🥋 {c.name}</div>
                {todayKeys.length > 0 ? (
                  cp.map(p => {
                    const status = todayKeys.map(k=>attendance[k]?.[p.id]).find(v=>v)||null;
                    return (
                      <div key={p.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
                        <span style={{ fontWeight: 700 }}>{p.name}</span>
                        <span className={`badge ${status==="present"?"badge-green":status==="absent"?"badge-red":"badge-blue"}`} style={{ fontSize: 10 }}>
                          {status==="present"?"✅ حاضر":status==="absent"?"❌ غائب":"—"}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ fontSize: 12, color: "var(--muted2)" }}>لم يسجّل المدرب حضور اليوم بعد</div>
                )}
                <div style={{ marginTop: 8 }}>
                  {cp.map(p => {
                    const rate = getAttRate(p.id, c.id);
                    return (
                      <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                        <span style={{ fontSize: 12 }}>{p.name}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 60, height: 5, background: "var(--surface2)", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${rate}%`, background: rate>=70?"var(--accent)":rate>=40?"var(--yellow)":"var(--red)" }} />
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, width: 30, color: rate>=70?"var(--accent)":rate>=40?"var(--yellow)":"var(--red)" }}>{rate}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* حضور المدربين */}
      {tab === "coachAtt" && (
        <SupervisorCoachAttendance
          myCoaches={myCoaches}
          coachAttendance={coachAttendance}
          MONTHS_AR={MONTHS_AR}
        />
      )}

      {/* الفعاليات */}
      {tab === "events" && (
        <div>
          {events.length === 0 && <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد فعاليات</div>}
          {events.sort((a,b)=>b.date.localeCompare(a.date)).map(ev => {
            const regMine = (ev.registrations||[]).filter(pId => myPlayers.some(p=>p.id===pId));
            const myResults = (ev.results||[]).filter(r => myPlayers.some(p=>p.id===r.playerId));
            return (
              <div key={ev.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>{ev.type==="tournament"?"🏆":ev.type==="exam"?"🎓":"🎯"} {ev.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>📅 {formatDate(ev.date)}{ev.location?` · 📍 ${ev.location}`:""}</div>
                {regMine.length > 0 && <span className="badge badge-blue" style={{ marginTop: 6, display: "inline-block" }}>{regMine.length} لاعب مسجّل</span>}
                {myResults.map(r => (
                  <div key={r.id} style={{ fontSize: 12, padding: "4px 0", borderTop: "1px solid var(--border)", marginTop: 4 }}>
                    <span style={{ fontSize: 16 }}>{r.medal}</span>
                    <span style={{ fontWeight: 700, marginRight: 6 }}>{r.playerName}</span>
                    {r.category && <span style={{ color: "var(--muted)" }}>{r.category}</span>}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* الطلبات */}
      {tab === "requests" && (
        <div>
          {pendingReqs.length === 0
            ? <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد طلبات منتظرة ✅</div>
            : pendingReqs.map(r => (
              <div key={r.id} className="card" style={{ marginBottom: 10, borderColor: "var(--yellow)" }}>
                <div style={{ fontWeight: 700 }}>{r.type==="addPlayer"?`➕ إضافة: ${r.playerData?.name}`:`✏️ ${r.playerName} — ${r.fieldLabel}`}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{r.coachName} · {r.date}</div>
                {r.type !== "addPlayer" && (
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    <span style={{ color: "var(--red)" }}>{r.oldValueLabel||r.oldValue||"—"}</span>
                    <span style={{ margin: "0 6px", color: "var(--muted)" }}>←</span>
                    <span style={{ color: "var(--accent)", fontWeight: 700 }}>{r.newValueLabel||r.newValue}</span>
                  </div>
                )}
                <span className="badge badge-blue" style={{ marginTop: 6, fontSize: 10 }}>⏳ بانتظار الأدمن</span>
              </div>
          ))}
          <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "center", marginTop: 8 }}>الموافقة تتم من الأدمن فقط</div>
        </div>
      )}

      {/* تقرير أسبوعي */}
      {tab === "weeklyReport" && (() => {
        const today = new Date();
        const weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay());
        const weekDays = Array.from({length:7}, (_,i) => { const d=new Date(weekStart); d.setDate(weekStart.getDate()+i); return d.toISOString().split("T")[0]; });
        return (
          <div>
            <div className="card" style={{ marginBottom:12, borderColor:"var(--accent2)" }}>
              <div style={{ fontWeight:800, fontSize:14, color:"var(--accent2)", marginBottom:6 }}>📊 تقرير الأسبوع الحالي</div>
              <div style={{ fontSize:11, color:"var(--muted)" }}>{weekDays[0]} ← {weekDays[6]}</div>
            </div>
            {myCoaches.map(c => {
              const cp = myPlayers.filter(p=>p.coachId===c.id);
              // حضور اللاعبين هذا الأسبوع
              const weekKeys = Object.keys(attendance).filter(k=>{ const pk=parseAttKey(k); return pk && String(pk.coachId)===String(c.id) && weekDays.includes(pk.date); });
              const totalSlots = cp.length * weekKeys.length;
              const presentSlots = weekKeys.reduce((s,k)=>s+cp.filter(p=>attendance[k]?.[p.id]==="present").length,0);
              const weekAttRate = totalSlots ? Math.round((presentSlots/totalSlots)*100) : 0;
              // حضور المدرب هذا الأسبوع
              const coachPresentDays = weekDays.filter(d=>coachAttendance?.[d]?.[c.id]==="present").length;
              const coachAbsentDays  = weekDays.filter(d=>coachAttendance?.[d]?.[c.id]==="absent").length;
              // سداد اللاعبين
              const paidW = cp.filter(p=>getPaidThisMonth(p.id)).length;
              return (
                <div key={c.id} className="card" style={{ marginBottom:10 }}>
                  <div style={{ fontWeight:800, fontSize:14, marginBottom:10 }}>🥋 {c.name}</div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:6, marginBottom:8 }}>
                    <div style={{ textAlign:"center", background:"rgba(0,212,170,0.08)", borderRadius:10, padding:"8px 4px" }}>
                      <div style={{ fontSize:18, fontWeight:900, color:"var(--accent)" }}>{weekAttRate}%</div>
                      <div style={{ fontSize:10, color:"var(--muted)" }}>حضور اللاعبين</div>
                    </div>
                    <div style={{ textAlign:"center", background:"rgba(0,153,255,0.08)", borderRadius:10, padding:"8px 4px" }}>
                      <div style={{ fontSize:18, fontWeight:900, color:"var(--accent2)" }}>{coachPresentDays}/{weekDays.filter(d=>coachAttendance?.[d]?.[c.id]).length||"—"}</div>
                      <div style={{ fontSize:10, color:"var(--muted)" }}>حضور المدرب</div>
                    </div>
                    <div style={{ textAlign:"center", background:"rgba(255,195,0,0.08)", borderRadius:10, padding:"8px 4px" }}>
                      <div style={{ fontSize:18, fontWeight:900, color:"var(--yellow)" }}>{cp.length?Math.round((paidW/cp.length)*100):0}%</div>
                      <div style={{ fontSize:10, color:"var(--muted)" }}>السداد</div>
                    </div>
                  </div>
                  {coachAbsentDays > 0 && (
                    <div style={{ fontSize:11, color:"var(--red)", background:"rgba(255,69,96,0.07)", borderRadius:8, padding:"6px 10px" }}>
                      ⚠️ المدرب غاب {coachAbsentDays} {coachAbsentDays===1?"يوم":"أيام"} هذا الأسبوع
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* مقارنة المدربين */}
      {tab === "compare" && (() => {
        const coachStats = myCoaches.map(c => {
          const cp = myPlayers.filter(p=>p.coachId===c.id);
          const attKeys = Object.keys(attendance).filter(k=>{ const pk=parseAttKey(k); return pk && String(pk.coachId)===String(c.id); });
          const totalSlots = cp.length * attKeys.length;
          const presentSlots = attKeys.reduce((s,k)=>s+cp.filter(p=>attendance[k]?.[p.id]==="present").length,0);
          const attRate = totalSlots ? Math.round((presentSlots/totalSlots)*100) : 0;
          const paidCount2 = cp.filter(p=>getPaidThisMonth(p.id)).length;
          const payRate2 = cp.length ? Math.round((paidCount2/cp.length)*100) : 0;
          const coachDays = Object.keys(coachAttendance||{});
          const coachPres = coachDays.filter(d=>coachAttendance[d]?.[c.id]==="present").length;
          const coachTotal = coachDays.filter(d=>coachAttendance[d]?.[c.id]).length;
          const coachRate = coachTotal ? Math.round((coachPres/coachTotal)*100) : 0;
          return { c, cp, attRate, payRate:payRate2, coachRate };
        }).sort((a,b)=>b.attRate-a.attRate);

        const best = coachStats[0];
        return (
          <div>
            <div className="section-title">📈 مقارنة بين المدربين</div>
            {best && (
              <div className="card" style={{ marginBottom:12, borderColor:"var(--yellow)", background:"rgba(255,195,0,0.06)" }}>
                <div style={{ fontWeight:800, fontSize:13, color:"var(--yellow)" }}>🏆 الأفضل حضور اللاعبين</div>
                <div style={{ fontWeight:700, fontSize:15, marginTop:4 }}>🥋 {best.c.name} — {best.attRate}%</div>
              </div>
            )}
            {coachStats.map(({c, cp, attRate, payRate:pr, coachRate}, i) => (
              <div key={c.id} className="card" style={{ marginBottom:10 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:20 }}>{i===0?"🥇":i===1?"🥈":"🥉"}</span>
                    <div style={{ fontWeight:800, fontSize:14 }}>🥋 {c.name}</div>
                  </div>
                  <span className="badge badge-blue">{cp.length} لاعب</span>
                </div>
                {[
                  { label:"حضور اللاعبين", val:attRate, color:attRate>=70?"var(--accent)":attRate>=40?"var(--yellow)":"var(--red)" },
                  { label:"السداد", val:pr, color:pr>=70?"var(--accent)":pr>=40?"var(--yellow)":"var(--red)" },
                  { label:"حضور المدرب", val:coachRate, color:coachRate>=80?"var(--accent)":coachRate>=50?"var(--yellow)":"var(--red)" },
                ].map(({label,val,color}) => (
                  <div key={label} style={{ marginBottom:6 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginBottom:3 }}>
                      <span style={{ color:"var(--muted)" }}>{label}</span>
                      <span style={{ fontWeight:700, color }}>{val}%</span>
                    </div>
                    <div style={{ height:6, background:"var(--surface2)", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ height:"100%", width:`${val}%`, background:color, borderRadius:3, transition:"width 0.6s ease" }} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
      })()}

      {/* ملاحظات على المدربين */}
      {tab === "coachNotes" && (
        <SupervisorCoachNotes supervisorId={supervisor.id} myCoaches={myCoaches} />
      )}

      {/* تنبيهات ذكية */}
      {tab === "alerts" && (() => {
        const alerts = [];
        const today = new Date();
        const todayStr = getToday();
        myCoaches.forEach(c => {
          // المدرب غاب اليوم
          const todayStatus = coachAttendance?.[todayStr]?.[c.id];
          if (todayStatus === "absent") {
            alerts.push({ color:"var(--red)", icon:"❌", msg:`${c.name} غائب اليوم` });
          }
          // المدرب غاب أكتر من مرتين الأسبوع
          const weekStart = new Date(today); weekStart.setDate(today.getDate()-today.getDay());
          const weekDays2 = Array.from({length:7},(_,i)=>{ const d=new Date(weekStart); d.setDate(weekStart.getDate()+i); return d.toISOString().split("T")[0]; });
          const absentThisWeek = weekDays2.filter(d=>coachAttendance?.[d]?.[c.id]==="absent").length;
          if (absentThisWeek >= 2) {
            alerts.push({ color:"var(--red)", icon:"⚠️", msg:`${c.name} غاب ${absentThisWeek} أيام هذا الأسبوع` });
          }
          // لاعبين حضورهم أقل من 50%
          const cp = myPlayers.filter(p=>p.coachId===c.id);
          const lowAtt = cp.filter(p=>getAttRate(p.id,c.id)<50);
          if (lowAtt.length > 0) {
            alerts.push({ color:"var(--yellow)", icon:"📋", msg:`${lowAtt.length} لاعب عند ${c.name} حضورهم أقل من 50%` });
          }
          // لاعبين مش مسددين
          const unpaid = cp.filter(p=>!getPaidThisMonth(p.id));
          if (unpaid.length > 0) {
            alerts.push({ color:"var(--yellow)", icon:"💰", msg:`${unpaid.length} لاعب عند ${c.name} لم يسددوا هذا الشهر` });
          }
        });
        return (
          <div>
            <div className="section-title">⚠️ تنبيهات ذكية</div>
            {alerts.length === 0
              ? <div className="card" style={{ textAlign:"center", color:"var(--muted2)", padding:32 }}>✅ كل شيء على ما يرام!</div>
              : alerts.map((a,i) => (
                <div key={i} className="card" style={{ marginBottom:8, borderColor:a.color, background:`${a.color}11` }}>
                  <div style={{ fontWeight:700, fontSize:13 }}>{a.icon} {a.msg}</div>
                </div>
              ))
            }
          </div>
        );
      })()}

      {/* رسائل */}
      {tab === "messages" && (
        <InternalMessages user={supervisor} coaches={coaches} messages={messages} setMessages={setMessages} />
      )}
    </div>
  );
}

// ─────────── SupervisorCoachNotes ───────────
function SupervisorCoachNotes({ supervisorId, myCoaches }) {
  const [coachNotes, setCoachNotes] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`supNotes_${supervisorId}`) || "{}"); } catch { return {}; }
  });
  const saveNote = (coachId, val) => {
    const updated = { ...coachNotes, [coachId]: val };
    setCoachNotes(updated);
    localStorage.setItem(`supNotes_${supervisorId}`, JSON.stringify(updated));
  };
  return (
    <div>
      <div className="section-title">📝 ملاحظات على المدربين</div>
      {myCoaches.map(c => (
        <div key={c.id} className="card" style={{ marginBottom:10 }}>
          <div style={{ fontWeight:700, fontSize:14, marginBottom:8 }}>🥋 {c.name}</div>
          <textarea className="input-field" style={{ height:80, resize:"none", marginBottom:0 }}
            placeholder="اكتب ملاحظاتك على المدرب..."
            value={coachNotes[c.id]||""}
            onChange={e=>saveNote(c.id, e.target.value)} />
        </div>
      ))}
    </div>
  );
}

// ─────────── SupervisorCoachAttendance (عرض فقط) ───────────
function SupervisorCoachAttendance({ myCoaches, coachAttendance, MONTHS_AR }) {
  const now = new Date();
  const [innerTab, setInnerTab] = useState("record");
  const [selectedDate, setSelectedDate] = useState(getToday());
  const [selectedMonth, setSelectedMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);

  const getStatus = (coachId, date) => coachAttendance?.[date]?.[coachId] || null;

  const getMonthStats = (coachId) => {
    const [yr, mo] = selectedMonth.split("-").map(Number);
    const days = Object.keys(coachAttendance || {}).filter(d => {
      const dd = new Date(d);
      return dd.getFullYear() === yr && dd.getMonth() + 1 === mo;
    });
    const present = days.filter(d => coachAttendance[d]?.[coachId] === "present").length;
    const absent  = days.filter(d => coachAttendance[d]?.[coachId] === "absent").length;
    const late    = days.filter(d => coachAttendance[d]?.[coachId] === "late").length;
    return { present, absent, late, total: days.length };
  };

  if (myCoaches.length === 0) {
    return (
      <div className="card" style={{ textAlign: "center", color: "var(--muted2)", padding: 32 }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>👔</div>
        <div>لا يوجد مدربين تحت إشرافك</div>
      </div>
    );
  }

  return (
    <div>
      <div className="tab-bar">
        {[["record","📋 حضور اليوم"],["report","📊 تقرير شهري"]].map(([k,l]) => (
          <button key={k} onClick={() => setInnerTab(k)} className={`tab-item ${innerTab===k?"active":""}`}>{l}</button>
        ))}
      </div>

      {innerTab === "record" && (
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 6 }}>📅 اختار اليوم</label>
            <input type="date" className="input-field" style={{ marginBottom: 0 }} value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)} max={getToday()} />
          </div>
          {myCoaches.map(c => {
            const status = getStatus(c.id, selectedDate);
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>🥋 {c.name}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>
                    {status === "present" ? "✅ حاضر" : status === "absent" ? "❌ غائب" : status === "late" ? "⏰ متأخر" : "— لم يسجّل الأدمن بعد"}
                  </div>
                </div>
                <span className={`badge ${status==="present"?"badge-green":status==="absent"?"badge-red":status==="late"?"badge-yellow":"badge-blue"}`} style={{ fontSize: 12 }}>
                  {status==="present"?"✅ حاضر":status==="absent"?"❌ غائب":status==="late"?"⏰ متأخر":"—"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {innerTab === "report" && (
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 6 }}>📅 اختار الشهر</label>
            <input type="month" className="input-field" style={{ marginBottom: 0 }} value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)} />
          </div>
          {myCoaches.map(c => {
            const s = getMonthStats(c.id);
            const rate = s.total ? Math.round((s.present / s.total) * 100) : 0;
            const [yr, mo] = selectedMonth.split("-").map(Number);
            const absentDays = Object.keys(coachAttendance || {}).filter(d => {
              const dd = new Date(d);
              return dd.getFullYear() === yr && dd.getMonth()+1 === mo && coachAttendance[d]?.[c.id] === "absent";
            });
            return (
              <div key={c.id} className="card" style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>🥋 {c.name}</div>
                  <span className={`badge ${rate>=80?"badge-green":rate>=50?"badge-blue":"badge-red"}`}>{rate}% حضور</span>
                </div>
                <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  {[
                    { val: s.present, label: "حاضر",  color: "var(--accent)", bg: "rgba(0,212,170,0.1)" },
                    { val: s.absent,  label: "غائب",   color: "var(--red)",    bg: "rgba(255,69,96,0.1)" },
                    { val: s.late,    label: "متأخر",  color: "var(--yellow)", bg: "rgba(255,165,0,0.1)" },
                    { val: s.total,   label: "إجمالي", color: "var(--muted2)", bg: "rgba(255,255,255,0.05)" },
                  ].map((item, i) => (
                    <div key={i} style={{ flex: 1, textAlign: "center", background: item.bg, borderRadius: 10, padding: "8px 4px" }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: item.color }}>{item.val}</div>
                      <div style={{ fontSize: 10, color: "var(--muted)" }}>{item.label}</div>
                    </div>
                  ))}
                </div>
                {absentDays.length > 0 && (
                  <div style={{ fontSize: 11, color: "var(--red)", background: "rgba(255,69,96,0.07)", borderRadius: 8, padding: "6px 10px" }}>
                    📅 أيام الغياب: {absentDays.join(" ، ")}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


// ─────────── Admin Coaches ───────────
function AdminCoaches({ coaches, setCoaches, players, setPlayers, playerDetails }) {
  const [n, setN] = useState(""); const [t, setT] = useState(""); const [u, setU] = useState(""); const [p, setP] = useState("");
  const [role, setRole] = useState("coach"); // coach | supervisor
  const [supervisorTitle, setSupervisorTitle] = useState("مدرب عام");
  const [supPhone, setSupPhone] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [newTeamName, setNewTeamName] = useState({});

  const SUPERVISOR_TITLES = ["رئيس جهاز", "مدير فني", "مدرب عام كاتا", "مدرب عام كوميتية", "مدير أكاديمية", "مدرب عام"];

  const add = () => {
    if (n && u && p) {
      if (role === "supervisor") {
        setCoaches([...coaches, { id: Date.now(), name: n, username: u, password: p, role: "supervisor", supervisorTitle, supervisedCoachIds: [], phone: supPhone }]);
        showToast(`تم إضافة المشرف ${n} بنجاح 👔`, "success");
      } else {
        if (!t) { showToast("يرجى كتابة اسم الفرقة", "error"); return; }
        setCoaches([...coaches, { id: Date.now(), name: n, team: t, username: u, password: p, isAdmin: false, role: "coach" }]);
        showToast(`تم إضافة المدرب ${n} بنجاح`, "success");
      }
      setN(""); setT(""); setU(""); setP(""); setSupervisorTitle("مدرب عام"); setSupPhone("");
    } else showToast("يرجى ملء الاسم واسم المستخدم وكلمة المرور", "error");
  };
  const update = (id, field, val) => setCoaches(coaches.map(c => c.id === id ? { ...c, [field]: val } : c));

  // تعيين مدرب لمشرف
  const toggleSupervisedCoach = (supervisorId, coachId) => {
    setCoaches(coaches.map(c => {
      if (c.id !== supervisorId) return c;
      const ids = c.supervisedCoachIds || [];
      const updated = ids.includes(coachId) ? ids.filter(id => id !== coachId) : [...ids, coachId];
      return { ...c, supervisedCoachIds: updated };
    }));
  };

  // إضافة فرقة جديدة لمدرب
  const addTeam = (coach) => {
    const name = (newTeamName[coach.id] || "").trim();
    if (!name) { showToast("اكتب اسم الفرقة", "error"); return; }
    const currentTeams = getCoachTeams(coach);
    const newTeam = { id: Date.now(), name };
    setCoaches(coaches.map(c => c.id === coach.id ? { ...c, teams: [...currentTeams, newTeam] } : c));
    setNewTeamName(prev => ({ ...prev, [coach.id]: "" }));
    showToast(`✅ تم إضافة فرقة "${name}" لـ ${coach.name}`, "success");
  };

  // تعديل اسم فرقة
  const renameTeam = (coach, teamId, newName) => {
    const currentTeams = getCoachTeams(coach);
    const updatedTeams = currentTeams.map(tm => tm.id === teamId ? { ...tm, name: newName } : tm);
    setCoaches(coaches.map(c => c.id === coach.id ? { ...c, teams: updatedTeams } : c));
  };

  // حذف فرقة (لو فيها لاعبين، يتم تحويلهم للفرقة الأولى)
  const deleteTeam = (coach, teamId) => {
    const currentTeams = getCoachTeams(coach);
    if (currentTeams.length <= 1) { showToast("لا يمكن حذف الفرقة الوحيدة", "error"); return; }
    const remainingTeams = currentTeams.filter(tm => tm.id !== teamId);
    setCoaches(coaches.map(c => c.id === coach.id ? { ...c, teams: remainingTeams } : c));
    showToast("🗑️ تم حذف الفرقة", "info");
  };

  const teamPlayerCount = (coachId, teamId) =>
    players.filter(p => String(p.coachId) === String(coachId) && String(getPlayerTeamId(p, playerDetails, coaches.find(c=>c.id===coachId))) === String(teamId)).length;

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />
      <div className="card">
        <div style={{ fontWeight: 800, marginBottom: 12, fontSize: 15 }}>➕ إضافة عضو جديد</div>
        {/* اختيار الدور */}
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button onClick={() => setRole("coach")} className={`btn btn-sm ${role==="coach"?"btn-primary":"btn-ghost"}`}>🥋 مدرب</button>
          <button onClick={() => setRole("supervisor")} className={`btn btn-sm ${role==="supervisor"?"btn-primary":"btn-ghost"}`}>👔 مشرف / مدرب عام</button>
        </div>
        <div className="grid-2">
          <input className="input-field" placeholder="الاسم الكامل" value={n} onChange={e => setN(e.target.value)} />
          {role === "coach"
            ? <input className="input-field" placeholder="اسم الفرقة" value={t} onChange={e => setT(e.target.value)} />
            : <select className="input-field" value={supervisorTitle} onChange={e => setSupervisorTitle(e.target.value)}>
                {SUPERVISOR_TITLES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
          }
          <input className="input-field" placeholder="اسم المستخدم" value={u} onChange={e => setU(e.target.value)} />
          <input className="input-field" placeholder="كلمة المرور" value={p} onChange={e => setP(e.target.value)} />
          {role === "supervisor" && (
            <input className="input-field" placeholder="📞 رقم التليفون (للتواصل)" value={supPhone} onChange={e => setSupPhone(e.target.value)} />
          )}
        </div>
        <button onClick={add} className="btn btn-blue btn-full">➕ إضافة</button>
      </div>

      {/* ─── المشرفون ─── */}
      {coaches.filter(c => c.role === "supervisor").length > 0 && (
        <div style={{ fontWeight: 800, fontSize: 14, color: "var(--accent2)", margin: "14px 0 8px" }}>👔 المشرفون</div>
      )}
      {coaches.filter(c => c.role === "supervisor").map(sup => {
        const supervisedCoaches = coaches.filter(c => (sup.supervisedCoachIds||[]).includes(c.id));
        const availableCoaches = coaches.filter(c => !c.isAdmin && c.role !== "supervisor");
        return (
          <div key={sup.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <CoachAvatar coach={sup} size={44} showUpload onUpload={photo => { update(sup.id, "photo", photo); showToast("✅ تم رفع الصورة", "success"); }} />
                <div>
                  <span style={{ fontWeight: 800, fontSize: 15 }}>👔 {sup.name}</span>
                  <span className="badge badge-blue" style={{ marginRight: 8 }}>{sup.supervisorTitle}</span>
                </div>
              </div>
              <button onClick={() => setConfirm({ msg: `حذف "${sup.name}"؟`, fn: () => setCoaches(coaches.filter(c => c.id !== sup.id)) })} className="btn btn-red btn-sm">🗑</button>
            </div>
            <div className="grid-2">
              <input className="input-field" value={sup.name} onChange={e => update(sup.id, "name", e.target.value)} placeholder="الاسم" />
              <input className="input-field" value={sup.password} onChange={e => update(sup.id, "password", e.target.value)} placeholder="الباسورد" />
            </div>
            <select className="input-field" value={sup.supervisorTitle||""} onChange={e => update(sup.id, "supervisorTitle", e.target.value)}>
              {SUPERVISOR_TITLES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <input className="input-field" placeholder="📞 رقم التليفون" value={sup.phone||""} onChange={e => update(sup.id, "phone", e.target.value)} />
            <div style={{ fontWeight: 700, fontSize: 13, margin: "10px 0 6px", color: "var(--muted2)" }}>🥋 المدربون التابعون ({supervisedCoaches.length})</div>
            {availableCoaches.map(c => (
              <div key={c.id} onClick={() => toggleSupervisedCoach(sup.id, c.id)}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", cursor: "pointer", borderBottom: "1px solid var(--border)" }}>
                <div className={`checkbox-custom ${(sup.supervisedCoachIds||[]).includes(c.id) ? "checked" : ""}`}>
                  {(sup.supervisedCoachIds||[]).includes(c.id) && <span style={{ color: "white", fontSize: 12 }}>✓</span>}
                </div>
                <span style={{ fontWeight: 700, fontSize: 13 }}>{c.name}</span>
                <span style={{ fontSize: 11, color: "var(--muted)" }}>{getCoachTeams(c).map(t=>t.name).join(" / ")}</span>
              </div>
            ))}
            <button onClick={() => showToast(`تم حفظ بيانات ${sup.name}`, "success")} className="btn btn-ghost btn-sm btn-full" style={{ marginTop: 10 }}>💾 حفظ</button>
          </div>
        );
      })}

      {/* ─── المدربون ─── */}
      <div style={{ fontWeight: 800, fontSize: 14, color: "var(--accent2)", margin: "14px 0 8px" }}>🥋 المدربون</div>

      {coaches.filter(c => !c.isAdmin).map(c => {
        const teams = getCoachTeams(c);
        return (
        <div key={c.id} className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <CoachAvatar coach={c} size={44} showUpload onUpload={photo => { update(c.id, "photo", photo); showToast("✅ تم رفع الصورة", "success"); }} />
              <span style={{ fontWeight: 800 }}>🏅 {c.name}</span>
            </div>
            <button onClick={() => setConfirm({ msg: `هل تريد حذف المدرب "${c.name}"؟`, fn: () => { setCoaches(coaches.filter(x => x.id !== c.id)); showToast(`تم حذف المدرب ${c.name}`, "info"); } })} className="btn btn-red btn-sm">🗑 حذف</button>
          </div>
          <input className="input-field" value={c.name} onChange={e => update(c.id, "name", e.target.value)} placeholder="الاسم" />
          <div className="grid-2">
            <input className="input-field" value={c.username || ""} onChange={e => update(c.id, "username", e.target.value)} placeholder="اسم المستخدم" />
            <input className="input-field" value={c.password} onChange={e => update(c.id, "password", e.target.value)} placeholder="الباسورد" />
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📞 التليفون</label>
              <input className="input-field" value={c.phone || ""} onChange={e => update(c.id, "phone", e.target.value)} placeholder="01xxxxxxxxx" />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🎂 سنة الميلاد</label>
              <input type="number" className="input-field" value={c.birthYear || ""} onChange={e => update(c.id, "birthYear", e.target.value)} placeholder="1990" />
            </div>
          </div>

          {/* ─── إدارة الفرق ─── */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: "var(--accent2)" }}>🥋 الفرق ({teams.length})</div>
            {teams.map(tm => (
              <div key={tm.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <input className="input-field" style={{ marginBottom: 0, flex: 1 }} value={tm.name} onChange={e => renameTeam(c, tm.id, e.target.value)} />
                <span className="badge badge-blue" style={{ fontSize: 10, whiteSpace: "nowrap" }}>{teamPlayerCount(c.id, tm.id)} لاعب</span>
                {teams.length > 1 && (
                  <button onClick={() => setConfirm({ msg: `حذف فرقة "${tm.name}"؟ سيُنقل لاعبيها للفرقة الأولى`, fn: () => deleteTeam(c, tm.id) })} className="btn btn-red btn-xs">🗑</button>
                )}
              </div>
            ))}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <input className="input-field" style={{ marginBottom: 0, flex: 1 }} placeholder="اسم فرقة جديدة..." value={newTeamName[c.id] || ""} onChange={e => setNewTeamName(prev => ({ ...prev, [c.id]: e.target.value }))} />
              <button onClick={() => addTeam(c)} className="btn btn-sm btn-primary">➕ إضافة فرقة</button>
            </div>
          </div>

          <button onClick={() => showToast(`تم حفظ بيانات ${c.name}`, "success")} className="btn btn-ghost btn-sm btn-full" style={{ marginTop: 10 }}>💾 حفظ التغييرات</button>
        </div>
        );
      })}
    </div>
  );
}

// ─────────── Admin Players ───────────
function AdminPlayers({ coaches, players, setPlayers, playerDetails, setPlayerDetails, archivedPlayers, setArchivedPlayers }) {
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [filterCoach, setFilterCoach] = useState("all");
  const [transferMode, setTransferMode] = useState(false);
  const [selectedPlayers, setSelectedPlayers] = useState([]);
  const [targetCoach, setTargetCoach] = useState("");
  const [copyMode, setCopyMode] = useState(false);

  const filtered = players.filter(p => p.name.includes(search) && (filterCoach === "all" || String(p.coachId) === filterCoach));

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />

      <AdminAddPlayerForm coaches={coaches} players={players} setPlayers={setPlayers} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} />

      {/* فلتر + بحث */}
      <div className="grid-2" style={{ marginBottom: 8 }}>
        <input className="input-field" style={{ marginBottom: 0 }} placeholder="🔍 بحث..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input-field" style={{ marginBottom: 0 }} value={filterCoach} onChange={e => setFilterCoach(e.target.value)}>
          <option value="all">🥋 كل المدربين</option>
          {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name} ({players.filter(p => String(p.coachId) === String(c.id)).length})</option>)}
        </select>
      </div>

      {/* نقل ونسخ لاعبين */}
      <div className="card" style={{ marginBottom: 12, borderColor: (transferMode || copyMode) ? "var(--accent2)" : "var(--border)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: (transferMode || copyMode) ? 12 : 0 }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>🔄 نقل / نسخ لاعبين</div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={() => { setTransferMode(!transferMode); setCopyMode(false); setSelectedPlayers([]); setTargetCoach(""); }}
              className={`btn btn-sm ${transferMode ? "btn-red" : "btn-blue"}`}>
              {transferMode ? "إلغاء" : "🔄 نقل"}
            </button>
            <button onClick={() => { setCopyMode(!copyMode); setTransferMode(false); setSelectedPlayers([]); setTargetCoach(""); }}
              className={`btn btn-sm ${copyMode ? "btn-red" : "btn-ghost"}`}>
              {copyMode ? "إلغاء" : "📋 نسخ"}
            </button>
          </div>
        </div>
        {(transferMode || copyMode) && (
          <div>
            <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
              {transferMode ? "اختر اللاعبين للنقل" : "اختر اللاعبين للنسخ"} ثم اختر المدرب
            </div>
            <select className="input-field" value={targetCoach} onChange={e => setTargetCoach(e.target.value)}>
              <option value="">اختر المدرب</option>
              {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {selectedPlayers.length > 0 && targetCoach && (
              <button onClick={() => {
                const targetName = coaches.find(c => String(c.id) === targetCoach)?.name;
                setConfirm({
                  msg: `${transferMode ? "نقل" : "نسخ"} ${selectedPlayers.length} لاعب للمدرب ${targetName}؟`,
                  fn: () => {
                    if (transferMode) {
                      setPlayers(players.map(p => selectedPlayers.includes(p.id) ? { ...p, coachId: Number(targetCoach) } : p));
                      showToast(`تم نقل ${selectedPlayers.length} لاعب ✅`, "success");
                    } else {
                      const newPlayers = selectedPlayers.map(id => {
                        const original = players.find(p => p.id === id);
                        const newId = Date.now() + Math.random();
                        return { ...original, id: newId, coachId: Number(targetCoach) };
                      });
                      setPlayers([...players, ...newPlayers]);
                      showToast(`تم نسخ ${selectedPlayers.length} لاعب ✅`, "success");
                    }
                    setSelectedPlayers([]); setTargetCoach(""); setTransferMode(false); setCopyMode(false);
                  }
                });
              }} className="btn btn-primary btn-full">
                {transferMode ? "🔄" : "📋"} {transferMode ? "نقل" : "نسخ"} {selectedPlayers.length} لاعب
              </button>
            )}
            {selectedPlayers.length > 0 && <div style={{ fontSize: 12, color: "var(--accent)", marginTop: 6 }}>✅ تم اختيار {selectedPlayers.length} لاعب</div>}
          </div>
        )}
      </div>

      {/* استيراد وتصدير Excel */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>📊 استيراد / تصدير Excel</div>

        {/* تصدير بيانات اللاعبين الحاليين */}
        <button onClick={() => {
          if (!window.XLSX) return showToast("جاري تحميل مكتبة الإكسل...", "info");
          const data = players.map((p, idx) => {
            const pd = playerDetails[p.id] || {};
            const coach = coaches.find(c => c.id === p.coachId);
            const teams = coach ? getCoachTeams(coach) : [];
            const teamId = pd.teamId ?? teams[0]?.id;
            const teamName = teams.find(t => String(t.id) === String(teamId))?.name || "";
            const now = new Date();
            const age = pd.birthdate ? now.getFullYear() - new Date(pd.birthdate).getFullYear() : "";
            return {
              "م": idx + 1,
              "الاسم": p.name,
              "المدرب": coach?.name || "",
              "الفرقة": teamName,
              "الحزام": pd.belt || "أبيض",
              "نوع الاشتراك": pd.subType || "ابيض حتي بني 2",
              "تاريخ الميلاد": pd.birthdate || "",
              "السن": age,
              "تاريخ الانضمام": pd.joinDate || "",
              "الوزن (كجم)": pd.weight || "",
              "الطول (سم)": pd.height || "",
              "تليفون ولي الأمر": pd.phone || "",
              "ملاحظة طبية": pd.medical || "",
              "سداد القيد": pd.regFeePaid ? "نعم" : "لا",
            };
          });
          const ws = window.XLSX.utils.json_to_sheet(data);
          ws["!cols"] = [{wch:4},{wch:20},{wch:14},{wch:14},{wch:12},{wch:14},{wch:14},{wch:5},{wch:14},{wch:10},{wch:10},{wch:14},{wch:18},{wch:10}];
          const wb = window.XLSX.utils.book_new();
          window.XLSX.utils.book_append_sheet(wb, ws, "لاعبين");
          window.XLSX.writeFile(wb, `لاعبين_${getToday()}.xlsx`);
          showToast(`تم تصدير ${players.length} لاعب ✅`, "success");
        }} className="btn btn-ghost btn-sm btn-full" style={{ marginBottom: 8 }}>📤 تصدير كل اللاعبين (Excel)</button>

        {/* تحميل نموذج الاستيراد */}
        <button onClick={() => {
          if (!window.XLSX) return showToast("جاري تحميل مكتبة الإكسل...", "info");
          // eslint-disable-next-line no-unused-vars
          const coachRow = coaches.filter(c => !c.isAdmin).map(c => {
            const teams = getCoachTeams(c);
            return teams.map(tm => `${c.name} (${tm.name})`).join(" / ");
          }).join(" | ");
          const beltList = ["أبيض","أصفر","برتقالي","أخضر","أزرق","بني","أسود"].join(" | ");
          const subList = ["ابيض حتي بني 2","شهري","ربع سنوي","نصف سنوي","سنوي"].join(" | ");
          const template = [
            {
              "الاسم": "اسم اللاعب كاملاً",
              "المدرب": `اسم المدرب بالظبط — مثال: ${coaches.filter(c=>!c.isAdmin)[0]?.name || "محمد"}`,
              "الفرقة": "اسم الفرقة (اتركه فارغاً للفرقة الأساسية)",
              "الحزام": `الحزام — مثال: ${beltList}`,
              "نوع الاشتراك": `نوع الاشتراك — مثال: ${subList}`,
              "تاريخ الميلاد": "yyyy-mm-dd — مثال: 2005-03-15",
              "تاريخ الانضمام": `yyyy-mm-dd — مثال: ${getToday()}`,
              "الوزن (كجم)": "الوزن بالكيلو — مثال: 65",
              "الطول (سم)": "الطول بالسم — مثال: 170",
              "تليفون ولي الأمر": "01xxxxxxxxx",
              "ملاحظة طبية": "أي ملاحظة طبية / فراغ لو مفيش",
              "سداد القيد": "نعم أو لا",
            },
            ...coaches.filter(c => !c.isAdmin).flatMap(c => {
              const teams = getCoachTeams(c);
              return teams.map(tm => ({
                "الاسم": "مثال لاعب",
                "المدرب": c.name,
                "الفرقة": tm.name,
                "الحزام": "أبيض",
                "نوع الاشتراك": "شهري",
                "تاريخ الميلاد": "2008-01-01",
                "تاريخ الانضمام": getToday(),
                "الوزن (كجم)": "50",
                "الطول (سم)": "160",
                "تليفون ولي الأمر": "01000000000",
                "ملاحظة طبية": "",
                "سداد القيد": "لا",
              }));
            })
          ];
          const ws = window.XLSX.utils.json_to_sheet(template);
          ws["!cols"] = [{wch:20},{wch:20},{wch:14},{wch:12},{wch:14},{wch:16},{wch:16},{wch:10},{wch:10},{wch:14},{wch:18},{wch:10}];
          // تلوين الصف الأول (التعليمات) باللون الأصفر
          const range = window.XLSX.utils.decode_range(ws["!ref"]);
          for (let c = range.s.c; c <= range.e.c; c++) {
            const cell = ws[window.XLSX.utils.encode_cell({r:0,c})];
            if (cell) cell.s = { fill: { fgColor: { rgb: "FFF9C4" } }, font: { bold: true } };
          }
          const wb = window.XLSX.utils.book_new();
          window.XLSX.utils.book_append_sheet(wb, ws, "لاعبين");
          // ورقة مساعدة فيها المدربين والفرق
          const helpData = coaches.filter(c=>!c.isAdmin).flatMap(c =>
            getCoachTeams(c).map(tm => ({ "المدرب": c.name, "الفرقة": tm.name }))
          );
          if (helpData.length > 0) {
            const helpWs = window.XLSX.utils.json_to_sheet(helpData);
            window.XLSX.utils.book_append_sheet(wb, helpWs, "المدربين والفرق");
          }
          window.XLSX.writeFile(wb, `نموذج_لاعبين_${getToday()}.xlsx`);
          showToast("تم تحميل النموذج ✅ — شوف ورقة المدربين والفرق", "success");
        }} className="btn btn-blue btn-sm btn-full" style={{ marginBottom: 8 }}>📋 تحميل نموذج Excel فارغ</button>

        {/* استيراد */}
        <input type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} id="importFile"
          onChange={async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (!window.XLSX) return showToast("جاري تحميل مكتبة الإكسل...", "info");
            try {
              const data = await file.arrayBuffer();
              const wb = window.XLSX.read(data);
              const ws = wb.Sheets[wb.SheetNames[0]];
              const rows = window.XLSX.utils.sheet_to_json(ws);
              let added = 0; let skipped = 0;
              const newPlayers = [];
              const newDetails = { ...playerDetails };
              rows.forEach(row => {
                const name = String(row["الاسم"] || row["Name"] || "").trim();
                if (!name || name.startsWith("اسم اللاعب")) { skipped++; return; } // تخطي صفوف التعليمات
                const coachName = String(row["المدرب"] || "").trim();
                const teamName  = String(row["الفرقة"] || "").trim();
                const coach = coaches.find(c => c.name === coachName && !c.isAdmin)
                           || coaches.find(c => !c.isAdmin);
                if (!coach) { skipped++; return; }
                // تحديد الفرقة
                const teams = getCoachTeams(coach);
                const team = teamName
                  ? (teams.find(tm => tm.name === teamName) || teams[0])
                  : teams[0];
                const newId = Date.now() + Math.random();
                newPlayers.push({ id: newId, name, coachId: coach.id });
                newDetails[newId] = {
                  belt:       String(row["الحزام"] || "أبيض").trim(),
                  subType:    String(row["نوع الاشتراك"] || "ابيض حتي بني 2").trim(),
                  birthdate:  String(row["تاريخ الميلاد"] || "").trim(),
                  joinDate:   String(row["تاريخ الانضمام"] || getToday()).trim(),
                  weight:     String(row["الوزن (كجم)"] || "").trim(),
                  height:     String(row["الطول (سم)"] || "").trim(),
                  phone:      String(row["تليفون ولي الأمر"] || "").trim(),
                  medical:    String(row["ملاحظة طبية"] || "").trim(),
                  regFeePaid: String(row["سداد القيد"] || "").trim() === "نعم",
                  teamId:     team?.id,
                };
                added++;
              });
              if (added > 0) {
                setPlayers([...players, ...newPlayers]);
                setPlayerDetails(newDetails);
                showToast(`✅ تم استيراد ${added} لاعب بنجاح${skipped > 0 ? ` (تم تخطي ${skipped} صف)` : ""}`, "success");
              } else {
                showToast(`لم يُضف أي لاعب — تأكد من صحة الأعمدة (تم تخطي ${skipped} صف)`, "error");
              }
              e.target.value = "";
            } catch(err) {
              showToast("خطأ في قراءة الملف — تأكد من الصيغة", "error");
            }
          }} />
        <button onClick={() => document.getElementById("importFile").click()} className="btn btn-primary btn-sm btn-full">📥 استيراد من Excel</button>
        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6 }}>
          💡 حمّل النموذج أولاً، اتبع التعليمات، ثم ارفع الملف — كل الحقول موجودة في النموذج
        </div>
      </div>

      {filtered.map(p => {
        const coach = coaches.find(c => c.id === p.coachId);
        const pd = playerDetails[p.id] || {};
        const isEdit = editId === p.id;

        return (
          <div key={p.id} className="player-row">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
                {/* Checkbox للنقل والنسخ */}
                {(transferMode || copyMode) && (
                  <div className={`checkbox-custom ${selectedPlayers.includes(p.id) ? "checked" : ""}`}
                    onClick={() => setSelectedPlayers(prev => prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id])}>
                    {selectedPlayers.includes(p.id) && <span style={{ color: "white", fontSize: 13 }}>✓</span>}
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <b>{p.name}</b>
                    {pd.belt && <BeltBadge belt={pd.belt} />}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span>{coach?.name || "---"}</span>
                    {(() => { const lastBelt = pd.beltHistory?.[pd.beltHistory?.length - 1]; const beltDate = lastBelt?.date || pd.joinDate; return beltDate ? <span>· حزام منذ: {formatDate(beltDate)}</span> : null; })()}
                    {pd.subType && (() => { const st = SUB_TYPES.find(s => s.label === pd.subType); return st ? <span style={{ color: st.color, fontWeight: 700, fontSize: 11 }}>{st.icon} {st.price} جنيه</span> : null; })()}
                    <span className={`badge ${pd.regFeePaid ? "badge-green" : "badge-red"}`} style={{ fontSize: 10 }}>🏷 {pd.regFeePaid ? "قيد مسدد" : "قيد غير مسدد"}</span>
                    {pd.birthdate && (() => { const bd = pd.birthdate && typeof pd.birthdate === "string" ? new Date(pd.birthdate) : new Date(); const today = new Date(); const isToday = bd.getDate() === today.getDate() && bd.getMonth() === today.getMonth(); return <span style={{ fontSize: 10, color: isToday ? "var(--yellow)" : "var(--muted)" }}>{isToday ? "🎂 عيد ميلاده النهارده!" : formatDate(pd.birthdate)}</span>; })()}
                    {pd.phone && <span style={{ fontSize: 11, color: "var(--accent2)" }}>📞 {pd.phone}</span>}
                    {pd.phone && <a href={`tel:${pd.phone}`} style={{ fontSize: 10, color: "var(--accent2)" }}>📞 {pd.phone}</a>}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {!transferMode && !copyMode && <>
                  <button onClick={() => setEditId(isEdit ? null : p.id)} className="btn btn-ghost btn-xs">✏️</button>
                  <button onClick={() => setConfirm({ msg: `أرشفة اللاعب "${p.name}"؟ يمكن إرجاعه لاحقاً من الأرشيف`, fn: () => { const archived = { id: p.id, name: p.name, coachId: p.coachId, archivedDate: getToday() }; setArchivedPlayers([archived, ...(archivedPlayers||[])]); setPlayers(players.filter(x => x.id !== p.id)); showToast(`تم أرشفة ${p.name} 🗂️`, "info"); } })} className="btn btn-xs" style={{ background: "rgba(255,165,0,0.15)", color: "var(--yellow)", border: "1px solid rgba(255,165,0,0.3)", fontSize: 11 }}>🗂️</button>
                </>}
              </div>
            </div>
            {isEdit && (
              <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <div className="grid-2">
                  <div>
                    <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>الحزام</label>
                    <select className="input-field" value={pd.belt || "أبيض"} onChange={e => {
                      const newBelt = e.target.value;
                      const history = pd.beltHistory || [];
                      const newHistory = [...history, { belt: newBelt, date: getToday() }];
                      setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, belt: newBelt, beltHistory: newHistory } });
                      showToast(`تم تحديث حزام ${p.name} إلى ${newBelt} 🥋`, "success");
                    }}>
                      {BELTS.map(b => <option key={b.label} value={b.label}>{b.label}</option>)}
                    </select>
                    {pd.beltHistory && pd.beltHistory.length > 0 && (
                      <div style={{ marginTop: 8, background: "var(--surface2)", borderRadius: 10, padding: 10 }}>
                        <div style={{ fontSize: 11, color: "var(--muted2)", marginBottom: 8, fontWeight: 700 }}>📅 تاريخ الأحزمة — اضغط للتعديل:</div>
                        {pd.beltHistory.map((h, i) => {
                          const beltObj = BELTS.find(b => b.label === h.belt);

                          const isLast = i === pd.beltHistory.length - 1;
                          return (
                            <div key={i} style={{ padding: "8px 0", borderBottom: i < pd.beltHistory.length - 1 ? "1px solid var(--border)" : "none" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <div style={{ width: 12, height: 12, borderRadius: "50%", background: beltObj?.color || "#888", border: "1px solid rgba(255,255,255,0.2)", flexShrink: 0 }} />
                                  <select value={h.belt} onChange={e => {
                                    const newHistory = pd.beltHistory.map((bh, bi) => bi === i ? { ...bh, belt: e.target.value } : bh);
                                    const newBelt = isLast ? e.target.value : pd.belt;
                                    setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, beltHistory: newHistory, belt: newBelt } });
                                    showToast("تم تحديث الحزام ✅", "success");
                                  }} style={{ fontSize: 12, background: "var(--bg)", color: isLast ? "var(--text)" : "var(--muted2)", border: "1px solid var(--border)", borderRadius: 6, padding: "2px 6px", fontWeight: isLast ? 800 : 400, fontFamily: "Tajawal" }}>
                                    {BELTS.map(b => <option key={b.label} value={b.label}>{b.label}</option>)}
                                  </select>
                                  {isLast && <span style={{ fontSize: 10, color: "var(--accent)", fontWeight: 700 }}>الحالي</span>}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <input type="date" value={h.date || ""} onChange={e => {
                                    const newHistory = pd.beltHistory.map((bh, bi) => bi === i ? { ...bh, date: e.target.value } : bh);
                                    setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, beltHistory: newHistory } });
                                    showToast("تم تحديث تاريخ الحزام ✅", "success");
                                  }} style={{ fontSize: 11, background: "var(--bg)", color: "var(--muted)", border: "1px solid var(--border)", borderRadius: 6, padding: "2px 6px", fontFamily: "Tajawal" }} />
                                  <button onClick={() => {
                                    if (pd.beltHistory.length <= 1) return showToast("لازم يفضل حزام واحد على الأقل", "error");
                                    setConfirm({ msg: `حذف حزام ${h.belt}؟`, fn: () => {
                                      const newHistory = pd.beltHistory.filter((_, bi) => bi !== i);
                                      const newBelt = newHistory[newHistory.length - 1]?.belt || "أبيض";
                                      setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, beltHistory: newHistory, belt: newBelt } });
                                      showToast("تم حذف الحزام", "info");
                                    }});
                                  }} className="btn btn-red btn-xs">🗑</button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {/* إضافة حزام جديد */}
                        <button onClick={() => {
                          const newHistory = [...(pd.beltHistory || []), { belt: "أبيض", date: getToday() }];
                          setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, beltHistory: newHistory } });
                          showToast("تم إضافة حزام جديد ✅", "success");
                        }} className="btn btn-ghost btn-sm btn-full" style={{ marginTop: 8 }}>➕ إضافة حزام</button>
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الحزام الحالي</label>
                    <input type="date" className="input-field" value={(() => { const last = pd.beltHistory?.[pd.beltHistory.length - 1]; return last?.date || pd.joinDate || ""; })()} onChange={e => {
                      const newHistory = pd.beltHistory?.length > 0
                        ? pd.beltHistory.map((h, i) => i === pd.beltHistory.length - 1 ? { ...h, date: e.target.value } : h)
                        : [{ belt: pd.belt || "أبيض", date: e.target.value }];
                      setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, beltHistory: newHistory, joinDate: e.target.value } });
                    }} />
                    {pd.joinDate && <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 2 }}>تاريخ الانضمام: {formatDate(pd.joinDate)}</div>}
                  </div>
                </div>
                {/* سداد القيد الموسمي */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--surface2)", borderRadius: 12, padding: "10px 14px", marginBottom: 10, border: `1px solid ${pd.regFeePaid ? "var(--accent)" : "var(--border)"}` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div className={`checkbox-custom ${pd.regFeePaid ? "checked" : ""}`}
                      onClick={() => {
                        setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, regFeePaid: !pd.regFeePaid } });
                        showToast(!pd.regFeePaid ? `تم تسجيل سداد قيد ${p.name} ✅` : `تم إلغاء سداد قيد ${p.name}`, !pd.regFeePaid ? "success" : "info");
                      }}>
                      {pd.regFeePaid && <span style={{ color: "white", fontSize: 13 }}>✓</span>}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>سداد القيد</div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>رسوم القيد الموسمي</div>
                    </div>
                  </div>
                  <span className={`badge ${pd.regFeePaid ? "badge-green" : "badge-red"}`}>
                    {pd.regFeePaid ? "مسدد ✅" : "لم يسدد"}
                  </span>
                </div>
                {/* نوع الاشتراك */}
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>نوع الاشتراك</label>
                  <select className="input-field" value={pd.subType || "ابيض حتي بني 2"} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, subType: e.target.value } })}>
                    {SUB_TYPES.map(s => <option key={s.label} value={s.label}>{s.icon} {s.label} - {s.price} جنيه</option>)}
                  </select>
                </div>
                {/* تاريخ الميلاد */}
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🎂 تاريخ الميلاد</label>
                  <input type="date" className="input-field" value={pd.birthdate || ""} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, birthdate: e.target.value } })} />
                </div>
                {/* تليفون ولي الأمر */}
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📞 تليفون ولي الأمر</label>
                  <input className="input-field" placeholder="01xxxxxxxxx" value={pd.phone || ""} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, phone: e.target.value } })} />
                </div>
                {/* قياسات */}
                <div className="grid-2">
                  <div>
                    <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>⚖️ الوزن (كجم)</label>
                    <input type="number" className="input-field" placeholder="65" value={pd.weight || ""} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, weight: e.target.value } })} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📏 الطول (سم)</label>
                    <input type="number" className="input-field" placeholder="170" value={pd.height || ""} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, height: e.target.value } })} />
                  </div>
                </div>
                {/* ملاحظة طبية */}
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>⚕️ ملاحظة طبية</label>
                  <input className="input-field" placeholder="إصابة / حالة خاصة..." value={pd.medical || ""} onChange={e => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, medical: e.target.value } })} />
                </div>
                <button onClick={() => { setEditId(null); showToast(`تم حفظ بيانات ${p.name}`, "success"); }} className="btn btn-primary btn-sm btn-full">💾 حفظ</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─────────── Admin Payments ───────────
function AdminPayments({ players, payments, setPayments, playerDetails = {}, coaches = [] }) {
  const now = new Date();
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const [selectedMonth, setSelectedMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [filterCoach, setFilterCoach] = useState("all");
  const [viewReceipt, setViewReceipt] = useState(null);
  const [payDate, setPayDate] = useState(getToday());
  const [receiptNo, setReceiptNo] = useState("");
  const [receiptImgTemp, setReceiptImgTemp] = useState({});

  const [yr, mo] = selectedMonth.split("-").map(Number);

  // عند تغيير الشهر المختار: لو الشهر الحالي خليه النهاردة، غير ذلك أول يوم في الشهر
  useEffect(() => {
    const isCurrentMonth = yr === now.getFullYear() && mo === now.getMonth() + 1;
    setPayDate(isCurrentMonth ? getToday() : `${yr}-${String(mo).padStart(2,"0")}-01`);
  }, [selectedMonth]); // eslint-disable-line react-hooks/exhaustive-deps

  // هل اللاعب سدد في الشهر المختار؟
  const getPaidInMonth = (pId) => {
    const pm = payments[pId];
    if (!pm) return null;
    // نبحث في الـ history عن دفعة في نفس الشهر
    const histEntry = (pm.history || []).find(h => {
      if (!h.date) return false;
      const [hy, hm] = h.date.split("-").map(Number);
      return hy === yr && hm === mo;
    });
    if (histEntry) return { ...histEntry, receiptImg: pm.receiptImg, receiptNo: pm.receiptNo, paidBy: histEntry.by || pm.paidBy || "—" };
    // fallback: لو paid ومفيش history، نشوف لو التاريخ في نفس الشهر
    if (pm.paid && pm.date) {
      const [py, pm2] = pm.date.split("-").map(Number);
      if (py === yr && pm2 === mo) return { date: pm.date, amount: pm.amount, receiptImg: pm.receiptImg, receiptNo: pm.receiptNo, paidBy: pm.paidBy || "—" };
    }
    return null;
  };

  const getSubPrice = (pId) => {
    const st = SUB_TYPES.find(s => s.label === playerDetails[pId]?.subType);
    return st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price;
  };

  const filtered = players.filter(p => {
    const entry = getPaidInMonth(p.id);
    const nameMatch = p.name.includes(search);
    const coachMatch = filterCoach === "all" || String(p.coachId) === filterCoach;
    if (filter === "paid")   return nameMatch && coachMatch && !!entry;
    if (filter === "unpaid") return nameMatch && coachMatch && !entry;
    return nameMatch && coachMatch;
  });

  const paidList   = players.filter(p => !!getPaidInMonth(p.id));
  const unpaidList = players.filter(p => !getPaidInMonth(p.id));
  const totalCollected = paidList.reduce((s, p) => s + (getPaidInMonth(p.id)?.amount || getSubPrice(p.id)), 0);

  // تسجيل سداد لاعب للشهر المختار (بواسطة الأدمن)
  const registerPayment = (pId) => {
    const price = getSubPrice(pId);
    const currentHistory = (payments[pId]?.history || []).filter(h => {
      if (!h.date) return true;
      const [hy, hm] = h.date.split("-").map(Number);
      return !(hy === yr && hm === mo); // نشيل أي دفعة سابقة لنفس الشهر قبل ما نضيف الجديدة
    });
    const newEntry = { date: payDate, amount: price, by: "الأدمن", receiptNo: receiptNo || null, receiptImg: receiptImgTemp[pId] || null };
    const newHistory = [...currentHistory, newEntry];
    setPayments({
      ...payments,
      [pId]: { ...payments[pId], paid: true, date: payDate, history: newHistory, receiptNo: receiptNo || payments[pId]?.receiptNo || null, receiptImg: receiptImgTemp[pId] || payments[pId]?.receiptImg || null, paidBy: "الأدمن" }
    });
    showToast(`✅ تم تسجيل سداد ${players.find(p=>p.id===pId)?.name} — ${price} جنيه`, "success");
    setReceiptNo("");
    setReceiptImgTemp(prev => { const c = { ...prev }; delete c[pId]; return c; });
  };

  // إلغاء سداد الشهر المختار للاعب
  const cancelPaymentForMonth = (pId) => {
    const pm = payments[pId];
    if (!pm) return;
    const newHistory = (pm.history || []).filter(h => {
      if (!h.date) return true;
      const [hy, hm] = h.date.split("-").map(Number);
      return !(hy === yr && hm === mo);
    });
    let updated = { ...pm, history: newHistory };
    if (pm.paid && pm.date) {
      const [py, pmM] = pm.date.split("-").map(Number);
      if (py === yr && pmM === mo) {
        const last = newHistory[newHistory.length - 1];
        updated.paid = !!last;
        updated.date = last ? last.date : null;
        updated.receiptNo = last ? last.receiptNo : null;
        updated.receiptImg = last ? last.receiptImg : null;
      }
    }
    setPayments({ ...payments, [pId]: updated });
    showToast(`↩️ تم إلغاء سداد ${players.find(p=>p.id===pId)?.name} لهذا الشهر`, "info");
  };

  return (
    <div>
      {/* عارض صورة الإيصال */}
      {viewReceipt && (
        <div onClick={() => setViewReceipt(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.92)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <div style={{ position: "relative", maxWidth: "92vw", maxHeight: "90vh" }}>
            <img src={viewReceipt} alt="إيصال" style={{ maxWidth: "100%", maxHeight: "85vh", borderRadius: 14, boxShadow: "0 0 40px rgba(201,168,76,0.4)" }} />
            <button onClick={e => { e.stopPropagation(); setViewReceipt(null); }} className="btn btn-red btn-sm" style={{ position: "absolute", top: -12, left: -12 }}>✕</button>
          </div>
        </div>
      )}

      {/* اختيار الشهر */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 الشهر</label>
            <input type="month" className="input-field" style={{ marginBottom: 0 }} value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} />
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 13, color: "var(--muted2)", marginBottom: 2 }}>{MONTHS_AR[mo-1]} {yr}</div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>{paidList.length} / {players.length} سددوا</div>
          </div>
        </div>
      </div>

      {/* بيانات السداد الجديد (تستخدم عند الضغط على "تسجيل سداد") */}
      <div className="card" style={{ marginBottom: 12, borderColor: "var(--accent)" }}>
        <div style={{ fontWeight: 700, fontSize: 12, color: "var(--muted2)", marginBottom: 8 }}>📝 بيانات السداد الجديد (تُستخدم عند تسجيل سداد لاعب)</div>
        <div className="grid-2">
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الدفع</label>
            <input type="date" className="input-field" style={{ marginBottom: 0 }} value={payDate} onChange={e => setPayDate(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🧾 رقم الإيصال (اختياري)</label>
            <input className="input-field" style={{ marginBottom: 0 }} placeholder="مثال: 00123" value={receiptNo} onChange={e => setReceiptNo(e.target.value)} />
          </div>
        </div>
      </div>

      {/* ملخص */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
          <div style={{ fontSize: 18 }}>✅</div>
          <div className="stat-value" style={{ color: "var(--accent)", fontSize: 22 }}>{paidList.length}</div>
          <div className="stat-label">سددوا</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--red),transparent)" }}>
          <div style={{ fontSize: 18 }}>⏳</div>
          <div className="stat-value" style={{ color: "var(--red)", fontSize: 22 }}>{unpaidList.length}</div>
          <div className="stat-label">لم يسددوا</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
          <div style={{ fontSize: 18 }}>💰</div>
          <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 18 }}>{totalCollected.toLocaleString()}</div>
          <div className="stat-label">جنيه محصّل</div>
        </div>
      </div>

      {/* فلاتر */}
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
        {[["all","الكل"],["paid","سددوا ✅"],["unpaid","لم يسددوا ❌"]].map(([k,l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`btn btn-sm ${filter===k?"btn-primary":"btn-ghost"}`}>{l}</button>
        ))}
      </div>
      <div className="grid-2" style={{ marginBottom: 10 }}>
        <input className="input-field" style={{ marginBottom: 0 }} placeholder="🔍 بحث باسم اللاعب..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input-field" style={{ marginBottom: 0 }} value={filterCoach} onChange={e => setFilterCoach(e.target.value)}>
          <option value="all">🥋 كل المدربين</option>
          {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </select>
      </div>

      {/* قائمة اللاعبين */}
      {filtered.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد نتائج</div>
      )}

      {filtered.map(p => {
        const entry  = getPaidInMonth(p.id);
        const pd     = playerDetails[p.id] || {};
        const coach  = coaches.find(c => c.id === p.coachId);
        const price  = getSubPrice(p.id);
        const paid   = !!entry;

        return (
          <div key={p.id} className="player-row" style={{ borderRight: `3px solid ${paid ? "var(--accent)" : "var(--red)"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              {/* بيانات اللاعب */}
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 800, fontSize: 14 }}>{p.name}</span>
                  {pd.belt && <BeltBadge belt={pd.belt} />}
                  <span className={`badge ${paid ? "badge-green" : "badge-red"}`} style={{ fontSize: 10 }}>
                    {paid ? "✅ مسدد" : "❌ لم يسدد"}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <span>🥋 {coach?.name || "—"}</span>
                  <span style={{ color: "var(--accent2)", fontWeight: 700 }}>{pd.subType || "ابيض حتي بني 2"} · {price} جنيه</span>
                </div>

                {paid && (
                  <div style={{ marginTop: 6, background: "rgba(0,212,170,0.06)", borderRadius: 10, padding: "7px 10px", border: "1px solid rgba(0,212,170,0.15)" }}>
                    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11 }}>
                      <span>📅 {formatDate(entry.date)}</span>
                      {entry.receiptNo && <span style={{ color: "var(--accent2)" }}>🧾 {entry.receiptNo}</span>}
                      {entry.paidBy && entry.paidBy !== "—" && <span style={{ color: "var(--muted)" }}>بواسطة: {entry.paidBy}</span>}
                      <span style={{ color: "var(--accent)", fontWeight: 800 }}>{(entry.amount || price).toLocaleString()} جنيه</span>
                    </div>
                    {/* صورة الإيصال */}
                    {entry.receiptImg && (
                      <button onClick={() => setViewReceipt(entry.receiptImg)}
                        className="btn btn-xs" style={{ marginTop: 6, background: "rgba(201,168,76,0.15)", color: "var(--gold)", border: "1px solid rgba(201,168,76,0.3)" }}>
                        🧾 عرض صورة الإيصال
                      </button>
                    )}
                  </div>
                )}

                {!paid && (
                  <div style={{ marginTop: 4, fontSize: 11, color: "var(--red)" }}>
                    المبلغ المطلوب: <span style={{ fontWeight: 800 }}>{price} جنيه</span>
                  </div>
                )}

                {/* رفع إيصال (قبل التسجيل) */}
                {!paid && (
                  <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
                    <input type="file" accept="image/*" id={`admin_receipt_${p.id}`} style={{ display: "none" }}
                      onChange={e => {
                        const file = e.target.files[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = ev => {
                          setReceiptImgTemp(prev => ({ ...prev, [p.id]: ev.target.result }));
                          showToast("تم إرفاق صورة الإيصال — اضغط تسجيل سداد للحفظ", "success");
                        };
                        reader.readAsDataURL(file);
                      }} />
                    <button onClick={() => document.getElementById(`admin_receipt_${p.id}`).click()}
                      className="btn btn-ghost btn-xs">📸 رفع إيصال</button>
                    {receiptImgTemp[p.id] && <span style={{ fontSize: 11, color: "var(--accent)" }}>✓ مرفق</span>}
                  </div>
                )}
              </div>

              {/* أزرار التسجيل / الإلغاء */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
                {paid ? (
                  <button onClick={() => cancelPaymentForMonth(p.id)} className="btn btn-sm btn-ghost" style={{ color: "var(--red)", whiteSpace: "nowrap" }}>↩️ إلغاء</button>
                ) : (
                  <button onClick={() => registerPayment(p.id)} className="btn btn-sm btn-primary" style={{ whiteSpace: "nowrap" }}>💰 تسجيل سداد</button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── AdminCoachStats (إحصائيات المدربين) ───────────
function AdminCoachStats({ coaches, players, attendance, payments, playerDetails }) {
  const activeCoaches = coaches.filter(c => !c.isAdmin);
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;

  const getCoachData = (coach) => {
    const myPlayers = players.filter(p => p.coachId === coach.id);
    // حضور
    const attendKeys = Object.keys(attendance).filter(k => k.startsWith(`${coach.id}_`));
    const totalSessions = attendKeys.length;
    const totalPresent  = myPlayers.reduce((s, p) => s + attendKeys.filter(k => attendance[k]?.[p.id] === "present").length, 0);
    const maxPresent    = myPlayers.length * (totalSessions || 1);
    const attRate       = maxPresent ? Math.round((totalPresent / maxPresent) * 100) : 0;
    // سداد الشهر الحالي
    const paidThisMonth = myPlayers.filter(p => {
      const pm = payments[p.id];
      if (!pm?.history) return pm?.paid && pm?.date?.startsWith(currentMonth);
      return (pm.history || []).some(h => h.date?.startsWith(currentMonth));
    }).length;
    const payRate = myPlayers.length ? Math.round((paidThisMonth / myPlayers.length) * 100) : 0;
    // الأحزمة
    const belts = {};
    myPlayers.forEach(p => { const b = playerDetails[p.id]?.belt || "أبيض"; belts[b] = (belts[b] || 0) + 1; });
    return { myPlayers, totalSessions, attRate, paidThisMonth, payRate, belts };
  };

  if (activeCoaches.length === 0) return (
    <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا يوجد مدربين مضافين</div>
  );

  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14, color: "var(--accent2)" }}>📊 إحصائيات المدربين</div>
      {activeCoaches.map(coach => {
        const d = getCoachData(coach);
        return (
          <div key={coach.id} className="card" style={{ marginBottom: 14 }}>
            {/* هيدر المدرب */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontWeight: 900, fontSize: 16 }}>🥋 {coach.name}</div>
              <span className="badge badge-blue">{d.myPlayers.length} لاعب</span>
            </div>

            {/* أرقام */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
              <div style={{ textAlign: "center", background: "var(--surface2)", borderRadius: 10, padding: "10px 4px" }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: "var(--accent)" }}>{d.attRate}%</div>
                <div style={{ fontSize: 10, color: "var(--muted)" }}>نسبة الحضور</div>
              </div>
              <div style={{ textAlign: "center", background: "var(--surface2)", borderRadius: 10, padding: "10px 4px" }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: "var(--yellow)" }}>{d.payRate}%</div>
                <div style={{ fontSize: 10, color: "var(--muted)" }}>سداد الشهر</div>
              </div>
              <div style={{ textAlign: "center", background: "var(--surface2)", borderRadius: 10, padding: "10px 4px" }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: "var(--accent2)" }}>{d.totalSessions}</div>
                <div style={{ fontSize: 10, color: "var(--muted)" }}>جلسة مسجّلة</div>
              </div>
            </div>

            {/* شريط حضور */}
            <div style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                <span>نسبة حضور اللاعبين</span><span>{d.attRate}%</span>
              </div>
              <div style={{ height: 8, background: "var(--surface2)", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${d.attRate}%`, background: d.attRate >= 70 ? "var(--accent)" : d.attRate >= 40 ? "var(--yellow)" : "var(--red)", borderRadius: 4, transition: "width 0.5s" }} />
              </div>
            </div>

            {/* شريط سداد */}
            <div style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                <span>سداد الشهر الحالي ({d.paidThisMonth}/{d.myPlayers.length})</span><span>{d.payRate}%</span>
              </div>
              <div style={{ height: 8, background: "var(--surface2)", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${d.payRate}%`, background: d.payRate >= 80 ? "var(--accent)" : d.payRate >= 50 ? "var(--yellow)" : "var(--red)", borderRadius: 4, transition: "width 0.5s" }} />
              </div>
            </div>

            {/* توزيع الأحزمة */}
            {Object.keys(d.belts).length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {Object.entries(d.belts).map(([belt, count]) => {
                  const bObj = BELTS.find(b => b.label === belt);
                  return (
                    <span key={belt} style={{ fontSize: 11, padding: "3px 8px", borderRadius: 8, background: `${bObj?.color || "#888"}22`, color: bObj?.color || "#888", border: `1px solid ${bObj?.color || "#888"}44`, fontWeight: 700 }}>
                      {belt} ×{count}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─────────── AdminRenewalAlerts (تنبيهات تجديد الاشتراك) ───────────
function AdminRenewalAlerts({ players, payments, playerDetails, coaches }) {
  const now     = new Date();
  const nextMo  = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const curKey  = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  const nextKey = `${nextMo.getFullYear()}-${String(nextMo.getMonth()+1).padStart(2,"0")}`;
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

  const isPaidMonth = (pId, monthKey) => {
    const pm = payments[pId];
    if (!pm) return false;
    if ((pm.history||[]).some(h => h.date?.startsWith(monthKey))) return true;
    return pm.paid && pm.date?.startsWith(monthKey);
  };

  // لم يسددوا الشهر الحالي
  const unpaidNow  = players.filter(p => !isPaidMonth(p.id, curKey));
  // سددوا الشهر الحالي بس لسه ما سددوش الشهر الجاي (تذكير مسبق)
  const renewNext  = players.filter(p => isPaidMonth(p.id, curKey) && !isPaidMonth(p.id, nextKey));

  const getCoach = (coachId) => coaches.find(c => c.id === coachId)?.name || "—";
  const getPrice = (pId) => { const st = SUB_TYPES.find(s => s.label === playerDetails[pId]?.subType); return st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price; };

  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14, color: "var(--accent2)" }}>⚠️ تنبيهات الاشتراكات</div>

      {/* لم يسددوا الشهر الحالي */}
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--red)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontWeight: 800, color: "var(--red)", fontSize: 14 }}>❌ لم يسددوا {MONTHS_AR[now.getMonth()]} ({unpaidNow.length})</div>
          <span className="badge badge-red">{unpaidNow.reduce((s,p)=>s+getPrice(p.id),0).toLocaleString()} جنيه</span>
        </div>
        {unpaidNow.length === 0
          ? <div style={{ textAlign: "center", color: "var(--accent)", fontSize: 13 }}>✅ الكل سدّد!</div>
          : unpaidNow.map(p => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>🥋 {getCoach(p.coachId)} · {playerDetails[p.id]?.subType || "ابيض حتي بني 2"}</div>
              </div>
              <span style={{ color: "var(--red)", fontWeight: 800, fontSize: 13 }}>{getPrice(p.id)} جنيه</span>
            </div>
          ))
        }
      </div>

      {/* تذكير تجديد الشهر الجاي */}
      <div className="card" style={{ borderColor: "var(--yellow)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontWeight: 800, color: "var(--yellow)", fontSize: 14 }}>🔔 تجديد {MONTHS_AR[nextMo.getMonth()]} ({renewNext.length})</div>
          <span className="badge" style={{ background: "rgba(255,165,0,0.15)", color: "var(--yellow)", border: "1px solid rgba(255,165,0,0.3)" }}>الشهر الجاي</span>
        </div>
        {renewNext.length === 0
          ? <div style={{ textAlign: "center", color: "var(--muted2)", fontSize: 13 }}>لا يوجد تذكيرات</div>
          : renewNext.map(p => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>🥋 {getCoach(p.coachId)} · {playerDetails[p.id]?.subType || "ابيض حتي بني 2"}</div>
              </div>
              <span style={{ color: "var(--yellow)", fontWeight: 800, fontSize: 13 }}>{getPrice(p.id)} جنيه</span>
            </div>
          ))
        }
      </div>
    </div>
  );
}

// ─────────── AdminPlayerAttendance (سجل حضور اللاعبين) ───────────
function AdminPlayerAttendance({ players, attendance, coaches, playerDetails }) {
  const [search, setSearch]       = useState("");
  const [filterCoach, setFilterCoach] = useState("all");
  const [selected, setSelected]   = useState(null);
  const now = new Date();
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const [reportMonth, setReportMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);

  const exportAttPDF = () => {
    const [yr, mo] = reportMonth.split("-").map(Number);
    const monthLabel = `${MONTHS_AR[mo-1]} ${yr}`;
    const filteredP = players.filter(p => filterCoach === "all" || String(p.coachId) === filterCoach);

    const rows = filteredP.map(p => {
      const coachObj = coaches.find(c => c.id === p.coachId);
      const teamId = getPlayerTeamId(p, playerDetails, coachObj);
      const keys = Object.keys(attendance).filter(k => {
        const pk = parseAttKey(k);
        return pk && String(pk.coachId) === String(p.coachId) && String(pk.teamId) === String(teamId) && pk.date.startsWith(reportMonth);
      });
      const present = keys.filter(k => attendance[k]?.[p.id] === "present").length;
      const absent  = keys.filter(k => attendance[k]?.[p.id] === "absent").length;
      const total   = keys.length;
      const rate    = total ? Math.round((present/total)*100) : 0;
      const pd      = playerDetails[p.id] || {};
      return { name: p.name, coach: coachObj?.name||"—", belt: pd.belt||"—", present, absent, total, rate };
    });

    const trs = rows.map((r,i) => `
      <tr style="background:${i%2===0?"#f9f9f9":"white"}">
        <td>${i+1}</td><td><b>${r.name}</b></td><td>${r.coach}</td><td>${r.belt}</td>
        <td style="color:green;font-weight:700">${r.present}</td>
        <td style="color:red">${r.absent}</td>
        <td>${r.total}</td>
        <td style="font-weight:900;color:${r.rate>=70?"green":r.rate>=40?"orange":"red"}">${r.rate}%</td>
      </tr>`).join("");

    const avgRate = rows.length ? Math.round(rows.reduce((s,r)=>s+r.rate,0)/rows.length) : 0;
    const html = `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>تقرير حضور ${monthLabel}</title>
    <style>
      body{font-family:'Segoe UI',Tahoma,Arial,sans-serif;padding:24px;direction:rtl;color:#222;}
      h1{color:#c9a84c;border-bottom:3px solid #c9a84c;padding-bottom:8px;}
      table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px;}
      th{background:#0a1628;color:#c9a84c;padding:10px 8px;text-align:right;}
      td{padding:8px;border-bottom:1px solid #eee;}
      .summary{display:flex;gap:20px;margin:12px 0;flex-wrap:wrap;}
      .box{background:#f0f4fa;border-radius:10px;padding:12px 20px;text-align:center;}
      .box .n{font-size:26px;font-weight:900;} .box .l{font-size:11px;color:#666;}
      @media print{body{padding:0;}}
    </style></head><body>
    <h1>📋 تقرير الحضور الشهري</h1>
    <div style="color:#666;margin-bottom:12px">
      <b>الشهر:</b> ${monthLabel} &nbsp;|&nbsp;
      <b>المدرب:</b> ${filterCoach==="all"?"كل المدربين":(coaches.find(c=>String(c.id)===filterCoach)?.name||"—")} &nbsp;|&nbsp;
      <b>تاريخ الطباعة:</b> ${new Date().toLocaleDateString("ar-EG")}
    </div>
    <div class="summary">
      <div class="box"><div class="n">${rows.length}</div><div class="l">لاعب</div></div>
      <div class="box"><div class="n" style="color:green">${rows.filter(r=>r.rate>=70).length}</div><div class="l">حضور ممتاز (≥70%)</div></div>
      <div class="box"><div class="n" style="color:orange">${rows.filter(r=>r.rate>=40&&r.rate<70).length}</div><div class="l">حضور متوسط</div></div>
      <div class="box"><div class="n" style="color:red">${rows.filter(r=>r.rate<40).length}</div><div class="l">حضور ضعيف</div></div>
      <div class="box"><div class="n" style="color:#c9a84c">${avgRate}%</div><div class="l">متوسط الحضور</div></div>
    </div>
    <table><thead><tr><th>#</th><th>اللاعب</th><th>المدرب</th><th>الحزام</th><th>حضور</th><th>غياب</th><th>إجمالي</th><th>النسبة</th></tr></thead>
    <tbody>${trs}</tbody></table>
    </body></html>`;

    const w = window.open("","_blank");
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };


  // حساب إحصائيات لاعب في شهر معين
  const getPlayerMonthStats = (pId, coachId, teamId, yr, mo) => {
    const keys = Object.keys(attendance).filter(k => {
      const pk = parseAttKey(k);
      if (!pk || String(pk.coachId) !== String(coachId) || String(pk.teamId) !== String(teamId)) return false;
      const d = new Date(pk.date);
      return d.getFullYear() === yr && d.getMonth()+1 === mo;
    });
    const present = keys.filter(k => attendance[k]?.[pId] === "present").length;
    const absent  = keys.filter(k => attendance[k]?.[pId] === "absent").length;
    const total   = keys.length;
    return { present, absent, total, rate: total ? Math.round((present/total)*100) : 0 };
  };

  // إحصائيات الموسم كله
  const getSeasonStats = (pId, coachId, teamId) => {
    const keys = Object.keys(attendance).filter(k => {
      const pk = parseAttKey(k);
      return pk && String(pk.coachId) === String(coachId) && String(pk.teamId) === String(teamId);
    });
    const present = keys.filter(k => attendance[k]?.[pId] === "present").length;
    const total   = keys.length;
    return { present, total, rate: total ? Math.round((present/total)*100) : 0 };
  };

  const filtered = players.filter(p => {
    const nameMatch = p.name.includes(search);
    const coachMatch = filterCoach === "all" || String(p.coachId) === filterCoach;
    return nameMatch && coachMatch;
  });

  const getCoach = (coachId) => coaches.find(c => c.id === coachId)?.name || "—";

  // تفاصيل لاعب مختار
  const PlayerDetail = ({ p }) => {
    const months = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ yr: d.getFullYear(), mo: d.getMonth()+1, label: `${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}` });
    }
    const pTeamId = getPlayerTeamId(p, playerDetails, coaches.find(c => c.id === p.coachId));
    const season = getSeasonStats(p.id, p.coachId, pTeamId);
    const pd = playerDetails[p.id] || {};
    return (
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent2)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div>
            <div style={{ fontWeight: 900, fontSize: 16 }}>{p.name}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>🥋 {getCoach(p.coachId)} · {pd.belt || "أبيض"}</div>
          </div>
          <button onClick={() => setSelected(null)} className="btn btn-ghost btn-sm">✕</button>
        </div>
        {/* إجمالي الموسم */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
          <div style={{ textAlign: "center", background: "rgba(0,212,170,0.08)", borderRadius: 10, padding: "10px 4px" }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "var(--accent)" }}>{season.present}</div>
            <div style={{ fontSize: 10, color: "var(--muted)" }}>حضور الموسم</div>
          </div>
          <div style={{ textAlign: "center", background: "rgba(255,69,96,0.08)", borderRadius: 10, padding: "10px 4px" }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "var(--red)" }}>{season.total - season.present}</div>
            <div style={{ fontSize: 10, color: "var(--muted)" }}>غياب الموسم</div>
          </div>
          <div style={{ textAlign: "center", background: "rgba(201,168,76,0.08)", borderRadius: 10, padding: "10px 4px" }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "var(--yellow)" }}>{season.rate}%</div>
            <div style={{ fontSize: 10, color: "var(--muted)" }}>نسبة الموسم</div>
          </div>
        </div>
        {/* شهر بشهر */}
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: "var(--muted2)" }}>📅 آخر 6 شهور</div>
        {months.map(m => {
          const s = getPlayerMonthStats(p.id, p.coachId, pTeamId, m.yr, m.mo);
          return (
            <div key={`${m.yr}-${m.mo}`} style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                <span style={{ color: "var(--muted2)" }}>{m.label}</span>
                <span>{s.total > 0 ? `${s.present}/${s.total} · ${s.rate}%` : <span style={{ color: "var(--muted)" }}>لا يوجد تسجيل</span>}</span>
              </div>
              {s.total > 0 && (
                <div style={{ height: 7, background: "var(--surface2)", borderRadius: 4, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${s.rate}%`, background: s.rate >= 70 ? "var(--accent)" : s.rate >= 40 ? "var(--yellow)" : "var(--red)", borderRadius: 4 }} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 15, color: "var(--accent2)" }}>📋 سجل حضور اللاعبين</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="month" className="input-field" style={{ marginBottom: 0, width: 160 }} value={reportMonth} onChange={e => setReportMonth(e.target.value)} />
          <button onClick={exportAttPDF} className="btn btn-primary btn-sm">🖨️ PDF</button>
        </div>
      </div>

      {selected && <PlayerDetail p={selected} />}

      <div className="grid-2" style={{ marginBottom: 10 }}>
        <input className="input-field" style={{ marginBottom: 0 }} placeholder="🔍 بحث..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input-field" style={{ marginBottom: 0 }} value={filterCoach} onChange={e => setFilterCoach(e.target.value)}>
          <option value="all">🥋 كل المدربين</option>
          {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </select>
      </div>

      {filtered.map(p => {
        const pTeamId = getPlayerTeamId(p, playerDetails, coaches.find(c => c.id === p.coachId));
        const s = getSeasonStats(p.id, p.coachId, pTeamId);
        const curMonth = getPlayerMonthStats(p.id, p.coachId, pTeamId, now.getFullYear(), now.getMonth()+1);
        return (
          <div key={p.id} className="player-row" style={{ cursor: "pointer", borderRight: `3px solid ${s.rate >= 70 ? "var(--accent)" : s.rate >= 40 ? "var(--yellow)" : "var(--red)"}` }}
            onClick={() => setSelected(selected?.id === p.id ? null : p)}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>🥋 {getCoach(p.coachId)}</div>
              </div>
              <div style={{ textAlign: "center", gap: 12, display: "flex", alignItems: "center" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 11, color: "var(--muted)" }}>الشهر</div>
                  <div style={{ fontWeight: 800, color: curMonth.rate >= 70 ? "var(--accent)" : curMonth.rate >= 40 ? "var(--yellow)" : "var(--red)" }}>{curMonth.total > 0 ? `${curMonth.rate}%` : "—"}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 11, color: "var(--muted)" }}>الموسم</div>
                  <div style={{ fontWeight: 800, color: s.rate >= 70 ? "var(--accent)" : s.rate >= 40 ? "var(--yellow)" : "var(--red)" }}>{s.total > 0 ? `${s.rate}%` : "—"}</div>
                </div>
                <span style={{ fontSize: 16, color: "var(--muted)" }}>›</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── AdminArchive (أرشيف اللاعبين) ───────────
function AdminArchive({ archivedPlayers, setArchivedPlayers, players, setPlayers, playerDetails, coaches }) {
  const [search, setSearch] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = (archivedPlayers || []).filter(p => p.name.includes(search));

  const restore = (p) => {
    setPlayers([...players, { id: p.id, name: p.name, coachId: p.coachId }]);
    setArchivedPlayers((archivedPlayers || []).filter(a => a.id !== p.id));
    showToast(`✅ تم إرجاع ${p.name} للنادي`, "success");
  };

  const deletePermanent = (p) => {
    setArchivedPlayers((archivedPlayers || []).filter(a => a.id !== p.id));
    showToast(`🗑️ تم حذف ${p.name} نهائياً`, "info");
  };

  const deleteAll = () => {
    setArchivedPlayers([]);
    setConfirmClearAll(false);
    showToast("🗑️ تم حذف كل الأرشيف نهائياً", "info");
  };

  const getCoach = (coachId) => coaches.find(c => c.id === coachId)?.name || "—";

  return (
    <div>
      {confirmClearAll && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.7)", zIndex:8888, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div style={{ background:"var(--surface)", border:"1px solid var(--red)", borderRadius:20, padding:28, maxWidth:320, width:"90%", textAlign:"center", direction:"rtl" }}>
            <div style={{ fontSize:36, marginBottom:12 }}>⚠️</div>
            <p style={{ fontWeight:700, fontSize:15, marginBottom:6, color:"var(--text)" }}>حذف كل الأرشيف نهائياً؟</p>
            <p style={{ fontSize:12, color:"var(--red)", marginBottom:20 }}>({(archivedPlayers||[]).length} لاعب) — لا يمكن التراجع</p>
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={deleteAll} className="btn btn-red" style={{ flex:1 }}>نعم، احذف كل شيء</button>
              <button onClick={() => setConfirmClearAll(false)} className="btn btn-ghost" style={{ flex:1 }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
        <div style={{ fontWeight:800, fontSize:15, color:"var(--accent2)" }}>
          🗂️ أرشيف اللاعبين
          <span className="badge badge-blue" style={{ marginRight:8 }}>{(archivedPlayers||[]).length}</span>
        </div>
        {(archivedPlayers||[]).length > 0 && (
          <button onClick={() => setConfirmClearAll(true)} className="btn btn-sm btn-red">🗑️ حذف كل الأرشيف</button>
        )}
      </div>

      {(archivedPlayers||[]).length === 0 ? (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)", padding: 32 }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🗂️</div>
          <div>الأرشيف فاضي — اللاعبين اللي بيوقفوا هيظهروا هنا</div>
        </div>
      ) : (
        <>
          <input className="input-field" placeholder="🔍 بحث في الأرشيف..." value={search} onChange={e => setSearch(e.target.value)} />
          {filtered.map(p => {
            const pd = playerDetails[p.id] || {};
            return (
              <div key={p.id} className="player-row" style={{ opacity: 0.85 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3, display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <span>🥋 {getCoach(p.coachId)}</span>
                      {pd.belt && <span>{pd.belt}</span>}
                      {pd.subType && <span>{pd.subType}</span>}
                      {p.archivedDate && <span>📅 أُرشف: {formatDate(p.archivedDate)}</span>}
                    </div>
                    {p.archiveReason && (
                      <div style={{ fontSize: 11, color: "var(--yellow)", marginTop: 3 }}>📝 {p.archiveReason}</div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => restore(p)} className="btn btn-sm btn-primary">↩️ إرجاع</button>
                    <button onClick={() => { if(window.confirm(`حذف ${p.name} نهائياً؟`)) deletePermanent(p); }} className="btn btn-sm btn-red">🗑️</button>
                  </div>
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

// ─────────── AdminMonthlyReport (التقرير المالي الشهري) ───────────
function AdminMonthlyReport({ players, payments, playerDetails, coaches }) {
  const now = new Date();
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const [selectedMonth, setSelectedMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);
  const [filterCoach, setFilterCoach] = useState("all");

  const [yr, mo] = selectedMonth.split("-").map(Number);
  const monthLabel = `${MONTHS_AR[mo-1]} ${yr}`;

  const getSubPrice = (pId) => {
    const st = SUB_TYPES.find(s => s.label === playerDetails[pId]?.subType);
    return st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price;
  };

  const getPaidEntry = (pId) => {
    const pm = payments[pId];
    if (!pm) return null;
    const h = (pm.history||[]).find(h => h.date?.startsWith(selectedMonth));
    if (h) return { ...h, receiptNo: pm.receiptNo, paidBy: h.by || pm.paidBy };
    if (pm.paid && pm.date?.startsWith(selectedMonth)) return { date: pm.date, amount: pm.amount, receiptNo: pm.receiptNo, paidBy: pm.paidBy };
    return null;
  };

  const activeCoaches = coaches.filter(c => !c.isAdmin);
  const filteredPlayers = players.filter(p => filterCoach === "all" || String(p.coachId) === filterCoach);

  const paidPlayers   = filteredPlayers.filter(p => !!getPaidEntry(p.id));
  const unpaidPlayers = filteredPlayers.filter(p => !getPaidEntry(p.id));
  const totalExpected = filteredPlayers.reduce((s, p) => s + getSubPrice(p.id), 0);
  const totalCollected= paidPlayers.reduce((s, p) => s + (getPaidEntry(p.id)?.amount || getSubPrice(p.id)), 0);
  const totalRemaining= totalExpected - totalCollected;

  const printReport = () => {
    const coachName = filterCoach === "all" ? "كل المدربين" : coaches.find(c=>String(c.id)===filterCoach)?.name || "";
    const rows = filteredPlayers.map(p => {
      const entry = getPaidEntry(p.id);
      const pd = playerDetails[p.id] || {};
      const coach = coaches.find(c=>c.id===p.coachId)?.name || "—";
      return `<tr style="border-bottom:1px solid #ddd">
        <td style="padding:8px 12px;font-weight:600">${p.name}</td>
        <td style="padding:8px 12px;color:#666">${coach}</td>
        <td style="padding:8px 12px;color:#666">${pd.subType||"ابيض حتي بني 2"}</td>
        <td style="padding:8px 12px;font-weight:700;color:#1a7">${getSubPrice(p.id).toLocaleString()} جنيه</td>
        <td style="padding:8px 12px;text-align:center">${entry ? `<span style="color:green;font-weight:700">✅ ${(entry.amount||getSubPrice(p.id)).toLocaleString()} جنيه</span>` : '<span style="color:red">❌ لم يسدد</span>'}</td>
        <td style="padding:8px 12px;color:#888">${entry?.date ? formatDate(entry.date) : "—"}</td>
        <td style="padding:8px 12px;color:#888">${entry?.paidBy||"—"}</td>
      </tr>`;
    }).join("");

    const html = `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8">
    <title>تقرير مالي - ${monthLabel}</title>
    <style>
      body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 24px; direction: rtl; color: #222; }
      h1 { color: #c9a84c; border-bottom: 2px solid #c9a84c; padding-bottom: 8px; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px; }
      th { background: #1a1a2e; color: #c9a84c; padding: 10px 12px; text-align: right; }
      tr:nth-child(even) { background: #f9f9f9; }
      .summary { display: flex; gap: 24px; margin: 16px 0; flex-wrap: wrap; }
      .summary-box { background: #f0f0f0; border-radius: 10px; padding: 12px 20px; text-align: center; }
      .summary-box .num { font-size: 24px; font-weight: 900; }
      .summary-box .lbl { font-size: 12px; color: #666; margin-top: 4px; }
      @media print { body { padding: 0; } }
    </style></head><body>
    <h1>📄 التقرير المالي الشهري</h1>
    <div style="color:#666;margin-bottom:12px">
      <strong>الشهر:</strong> ${monthLabel} &nbsp;|&nbsp;
      <strong>المدرب:</strong> ${coachName} &nbsp;|&nbsp;
      <strong>تاريخ الطباعة:</strong> ${formatDate(getToday())}
    </div>
    <div class="summary">
      <div class="summary-box"><div class="num" style="color:green">${paidPlayers.length}</div><div class="lbl">سددوا</div></div>
      <div class="summary-box"><div class="num" style="color:red">${unpaidPlayers.length}</div><div class="lbl">لم يسددوا</div></div>
      <div class="summary-box"><div class="num" style="color:#c9a84c">${totalCollected.toLocaleString()}</div><div class="lbl">جنيه محصّل</div></div>
      <div class="summary-box"><div class="num" style="color:red">${totalRemaining.toLocaleString()}</div><div class="lbl">جنيه متبقي</div></div>
      <div class="summary-box"><div class="num">${totalExpected.toLocaleString()}</div><div class="lbl">إجمالي متوقع</div></div>
    </div>
    <table>
      <thead><tr>
        <th>اسم اللاعب</th><th>المدرب</th><th>نوع الاشتراك</th><th>المبلغ</th><th>الحالة</th><th>تاريخ السداد</th><th>سجّل بواسطة</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    </body></html>`;

    const w = window.open("", "_blank");
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };

  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14, color: "var(--accent2)" }}>📄 التقرير المالي الشهري</div>

      {/* فلاتر */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="grid-2">
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 الشهر</label>
            <input type="month" className="input-field" style={{ marginBottom: 0 }} value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🥋 المدرب</label>
            <select className="input-field" style={{ marginBottom: 0 }} value={filterCoach} onChange={e => setFilterCoach(e.target.value)}>
              <option value="all">كل المدربين</option>
              {activeCoaches.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* ملخص */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
          <div style={{ fontSize: 16 }}>✅</div>
          <div className="stat-value" style={{ color: "var(--accent)", fontSize: 20 }}>{paidPlayers.length}</div>
          <div className="stat-label">سددوا</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--red),transparent)" }}>
          <div style={{ fontSize: 16 }}>❌</div>
          <div className="stat-value" style={{ color: "var(--red)", fontSize: 20 }}>{unpaidPlayers.length}</div>
          <div className="stat-label">لم يسددوا</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
          <div style={{ fontSize: 16 }}>💰</div>
          <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 16 }}>{totalCollected.toLocaleString()}</div>
          <div className="stat-label">محصّل</div>
        </div>
      </div>

      {/* إجمالي ومتبقي */}
      <div className="card" style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ fontSize: 13 }}>
          <span style={{ color: "var(--muted)" }}>إجمالي متوقع: </span>
          <span style={{ fontWeight: 800, color: "var(--accent2)" }}>{totalExpected.toLocaleString()} جنيه</span>
        </div>
        <div style={{ fontSize: 13 }}>
          <span style={{ color: "var(--muted)" }}>متبقي: </span>
          <span style={{ fontWeight: 800, color: "var(--red)" }}>{totalRemaining.toLocaleString()} جنيه</span>
        </div>
        <div style={{ fontSize: 13 }}>
          <span style={{ color: "var(--muted)" }}>نسبة التحصيل: </span>
          <span style={{ fontWeight: 800, color: filteredPlayers.length && totalCollected/totalExpected>=0.8 ? "var(--accent)" : "var(--yellow)" }}>
            {filteredPlayers.length ? Math.round((totalCollected/totalExpected)*100) : 0}%
          </span>
        </div>
        <button onClick={printReport} className="btn btn-primary">🖨️ طباعة التقرير</button>
      </div>

      {/* قائمة السددوا */}
      {paidPlayers.length > 0 && (
        <div className="card" style={{ marginBottom: 12, borderColor: "var(--accent)" }}>
          <div style={{ fontWeight: 800, color: "var(--accent)", marginBottom: 10, fontSize: 13 }}>✅ سددوا ({paidPlayers.length})</div>
          {paidPlayers.map(p => {
            const entry = getPaidEntry(p.id);
            const pd = playerDetails[p.id] || {};
            const coach = coaches.find(c=>c.id===p.coachId)?.name || "—";
            return (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    🥋 {coach} · {pd.subType||"ابيض حتي بني 2"}
                    {entry?.date && <span style={{ marginRight: 8 }}>📅 {formatDate(entry.date)}</span>}
                    {entry?.paidBy && <span style={{ color: "var(--muted2)" }}>· {entry.paidBy}</span>}
                  </div>
                </div>
                <span style={{ color: "var(--accent)", fontWeight: 800, fontSize: 14 }}>{(entry?.amount||getSubPrice(p.id)).toLocaleString()} جنيه</span>
              </div>
            );
          })}
        </div>
      )}

      {/* قائمة لم يسددوا */}
      {unpaidPlayers.length > 0 && (
        <div className="card" style={{ borderColor: "var(--red)" }}>
          <div style={{ fontWeight: 800, color: "var(--red)", marginBottom: 10, fontSize: 13 }}>❌ لم يسددوا ({unpaidPlayers.length})</div>
          {unpaidPlayers.map(p => {
            const pd = playerDetails[p.id] || {};
            const coach = coaches.find(c=>c.id===p.coachId)?.name || "—";
            return (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>🥋 {coach} · {pd.subType||"ابيض حتي بني 2"}</div>
                </div>
                <span style={{ color: "var(--red)", fontWeight: 800, fontSize: 14 }}>{getSubPrice(p.id).toLocaleString()} جنيه</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────── نظام المسابقات الكامل ───────────
function AdminEvents({ events, setEvents, players, playerDetails, setPlayerDetails, coaches }) {
  const [tab, setTab] = useState("list");
  const [confirm, setConfirm] = useState(null);

  // فورم إضافة
  const [name, setName]       = useState("");
  const [date, setDate]       = useState(getToday());
  const [endDate, setEndDate] = useState("");
  const [type, setType]       = useState("tournament");
  const [location, setLocation] = useState("");
  const [notes, setNotes]     = useState("");

  const add = () => {
    if (!name || !date) { showToast("يرجى ملء الاسم والتاريخ", "error"); return; }
    const newEv = { id: Date.now(), name, date, endDate, type, location, notes, results: [], registrations: [] };
    setEvents([...events, newEv]);
    showToast(`تم إضافة "${name}" 🏆`, "success");
    setName(""); setDate(getToday()); setEndDate(""); setLocation(""); setNotes("");
  };

  const TYPE_LABELS = { tournament: "🏆 بطولة", exam: "🎓 اختبار", event: "🎯 فعالية" };

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />

      <div className="tab-bar">
        {[["list","📋 القائمة"],["add","➕ إضافة"],["results","🥇 النتائج"]].map(([k,l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab===k?"active":""}`}>{l}</button>
        ))}
      </div>

      {/* ─── إضافة فعالية ─── */}
      {tab === "add" && (
        <div className="card">
          <div style={{ fontWeight: 800, marginBottom: 14, fontSize: 15 }}>➕ إضافة فعالية / بطولة</div>
          <input className="input-field" placeholder="اسم الفعالية أو البطولة" value={name} onChange={e => setName(e.target.value)} />
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>النوع</label>
              <select className="input-field" value={type} onChange={e => setType(e.target.value)}>
                <option value="tournament">🏆 بطولة</option>
                <option value="exam">🎓 اختبار</option>
                <option value="event">🎯 فعالية</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📍 المكان</label>
              <input className="input-field" placeholder="اسم المكان" value={location} onChange={e => setLocation(e.target.value)} />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ البدء</label>
              <input type="date" className="input-field" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الانتهاء</label>
              <input type="date" className="input-field" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📝 ملاحظات</label>
            <textarea className="input-field" style={{ height: 60, resize: "none" }} placeholder="تفاصيل إضافية..." value={notes} onChange={e => setNotes(e.target.value)} />
          </div>
          <button onClick={add} className="btn btn-primary btn-full">➕ إضافة</button>
        </div>
      )}

      {/* ─── قائمة الفعاليات مع تسجيل اللاعبين ─── */}
      {tab === "list" && (
        <div>
          {events.length === 0 && (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)", padding: 32 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🏆</div>
              <div>لا توجد فعاليات — اضغط "إضافة" لإنشاء بطولة أو اختبار</div>
            </div>
          )}
          {events.sort((a,b) => b.date.localeCompare(a.date)).map(ev => {
            const regPlayers = players.filter(p =>
              (ev.registrations||[]).includes(p.id) ||
              (playerDetails[p.id]?.examRegistered && playerDetails[p.id]?.eventName === ev.name)
            );
            return (
              <TournamentCard key={ev.id} ev={ev} setEvents={setEvents} events={events}
                players={players} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails}
                coaches={coaches} regPlayers={regPlayers}
                onDelete={() => setConfirm({ msg: `حذف "${ev.name}"؟`, fn: () => { setEvents(events.filter(e => e.id !== ev.id)); showToast("تم الحذف", "info"); } })}
                TYPE_LABELS={TYPE_LABELS} />
            );
          })}
        </div>
      )}

      {/* ─── النتائج والميداليات ─── */}
      {tab === "results" && (
        <TournamentResults events={events} setEvents={setEvents} players={players} playerDetails={playerDetails} coaches={coaches} />
      )}
    </div>
  );
}

// ─── كارت بطولة مع التسجيل ───
function TournamentCard({ ev, setEvents, events, players, playerDetails, setPlayerDetails, coaches, regPlayers, onDelete, TYPE_LABELS }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const isReg = (pId) => (ev.registrations||[]).includes(pId) || (playerDetails[pId]?.examRegistered && playerDetails[pId]?.eventName === ev.name);

  const toggleReg = (pId) => {
    const already = isReg(pId);
    const newRegs = already
      ? (ev.registrations||[]).filter(id => id !== pId)
      : [...(ev.registrations||[]), pId];
    setEvents(events.map(e => e.id === ev.id ? { ...e, registrations: newRegs } : e));
    showToast(already ? `تم إلغاء تسجيل ${players.find(p=>p.id===pId)?.name}` : `تم تسجيل ${players.find(p=>p.id===pId)?.name} ✅`, already ? "info" : "success");
  };

  const filteredPlayers = players.filter(p => p.name.includes(search));
  const isPast = new Date(ev.date) < new Date();

  return (
    <div className="card" style={{ marginBottom: 12, borderColor: open ? "var(--yellow)" : "var(--border)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ flex: 1, cursor: "pointer" }} onClick={() => setOpen(!open)}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>
            {ev.type === "exam" ? "🎓" : ev.type === "tournament" ? "🏆" : "🎯"} {ev.name}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <span>📅 {formatDate(ev.date)}{ev.endDate ? ` — ${formatDate(ev.endDate)}` : ""}</span>
            {ev.location && <span>📍 {ev.location}</span>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span className={`badge ${isPast ? "badge-blue" : "badge-green"}`}>{isPast ? "منتهية" : "قادمة"}</span>
          <span className="badge badge-yellow">{regPlayers.length} مسجل</span>
          <button onClick={onDelete} className="btn btn-red btn-xs">🗑</button>
        </div>
      </div>

      {open && (
        <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
          {ev.notes && <div style={{ fontSize: 12, color: "var(--muted2)", marginBottom: 10, padding: "8px 12px", background: "var(--surface2)", borderRadius: 8 }}>📝 {ev.notes}</div>}

          {/* المسجلون */}
          {regPlayers.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, color: "var(--accent)" }}>المسجلون ({regPlayers.length}):</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {regPlayers.map(p => {
                  const pd = playerDetails[p.id] || {};
                  return (
                    <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 4, background: "rgba(0,212,170,0.1)", border: "1px solid rgba(0,212,170,0.2)", borderRadius: 8, padding: "4px 8px" }}>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>{p.name}</span>
                      {pd.belt && <BeltBadge belt={pd.belt} />}
                      <button onClick={() => toggleReg(p.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--red)", fontSize: 12, padding: 0 }}>✕</button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* إضافة لاعبين */}
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, color: "var(--muted2)" }}>إضافة / إزالة لاعبين:</div>
          <input className="input-field" placeholder="🔍 بحث..." value={search} onChange={e => setSearch(e.target.value)} />
          <div style={{ maxHeight: 220, overflowY: "auto" }}>
            {filteredPlayers.map(p => {
              const pd = playerDetails[p.id] || {};
              const reg = isReg(p.id);
              const coach = coaches.find(c => c.id === p.coachId)?.name || "—";
              return (
                <div key={p.id} onClick={() => toggleReg(p.id)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 4px", borderBottom: "1px solid var(--border)", cursor: "pointer", background: reg ? "rgba(0,212,170,0.05)" : "transparent", borderRadius: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className={`checkbox-custom ${reg ? "checked" : ""}`}>
                      {reg && <span style={{ color: "white", fontSize: 12 }}>✓</span>}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>🥋 {coach} · {pd.belt||"أبيض"}</div>
                    </div>
                  </div>
                  {pd.weight && <span style={{ fontSize: 11, color: "var(--accent2)" }}>{pd.weight} كجم</span>}
                </div>
              );
            })}
          </div>

          {/* تصدير Excel */}
          {regPlayers.length > 0 && (
            <button onClick={() => {
              if (!window.XLSX) return showToast("جاري تحميل مكتبة الإكسل...", "info");
              const today = new Date();
              const data = regPlayers.map((p, idx) => {
                const pd = playerDetails[p.id] || {};
                const coach = coaches?.find(c => c.id === p.coachId);
                const age = pd.birthdate ? today.getFullYear() - new Date(pd.birthdate).getFullYear() : "---";
                return { "م": idx+1, "اسم اللاعب": p.name, "المدرب": coach?.name||"---", "الحزام": pd.belt||"---", "تاريخ الميلاد": formatDate(pd.birthdate)||"---", "السن": age, "الوزن (كجم)": pd.weight||"---", "الطول (سم)": pd.height||"---", "نوع الاشتراك": pd.subType||"---" };
              });
              const ws = window.XLSX.utils.json_to_sheet(data);
              ws["!cols"] = [{wch:4},{wch:20},{wch:15},{wch:12},{wch:14},{wch:6},{wch:10},{wch:10},{wch:14}];
              const wb = window.XLSX.utils.book_new();
              window.XLSX.utils.book_append_sheet(wb, ws, "المشاركون");
              window.XLSX.writeFile(wb, `${ev.name}.xlsx`);
            }} className="btn btn-ghost btn-full" style={{ marginTop: 8, fontSize: 12 }}>📊 تصدير Excel</button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── نتائج البطولات ───
function TournamentResults({ events, setEvents, players, playerDetails, coaches }) {
  const [selectedEv, setSelectedEv] = useState("");
  const [playerId, setPlayerId]     = useState("");
  const [medal, setMedal]           = useState("🥇");
  const [category, setCategory]     = useState("");
  const [note, setNote]             = useState("");

  const ev = events.find(e => String(e.id) === selectedEv);
  const regPlayers = ev
    ? players.filter(p => (ev.registrations||[]).includes(p.id) || (playerDetails[p.id]?.examRegistered && playerDetails[p.id]?.eventName === ev.name))
    : [];

  const addResult = () => {
    if (!selectedEv || !playerId) { showToast("اختر البطولة واللاعب", "error"); return; }
    const player = players.find(p => String(p.id) === playerId);
    const result = { id: Date.now(), playerId: Number(playerId), playerName: player?.name||"", medal, category, note, date: getToday() };
    setEvents(events.map(e => String(e.id) === selectedEv ? { ...e, results: [...(e.results||[]), result] } : e));
    showToast(`تم تسجيل ${medal} لـ ${player?.name} 🎉`, "success");
    setPlayerId(""); setCategory(""); setNote("");
  };

  const removeResult = (evId, rId) => {
    setEvents(events.map(e => String(e.id) === String(evId) ? { ...e, results: (e.results||[]).filter(r => r.id !== rId) } : e));
    showToast("تم حذف النتيجة", "info");
  };

  // إجمالي الميداليات لكل لاعب
  const medalTotals = {};
  events.forEach(ev => (ev.results||[]).forEach(r => {
    if (!medalTotals[r.playerId]) medalTotals[r.playerId] = { gold: 0, silver: 0, bronze: 0, name: r.playerName };
    if (r.medal === "🥇") medalTotals[r.playerId].gold++;
    else if (r.medal === "🥈") medalTotals[r.playerId].silver++;
    else if (r.medal === "🥉") medalTotals[r.playerId].bronze++;
  }));
  const topPlayers = Object.entries(medalTotals)
    .map(([id, d]) => ({ id: Number(id), ...d }))
    .sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze);

  return (
    <div>
      {/* إدخال نتيجة */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 800, marginBottom: 12, fontSize: 14 }}>🥇 تسجيل نتيجة</div>
        <div>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>البطولة / الفعالية</label>
          <select className="input-field" value={selectedEv} onChange={e => setSelectedEv(e.target.value)}>
            <option value="">اختر الفعالية</option>
            {events.map(e => <option key={e.id} value={String(e.id)}>{e.type==="tournament"?"🏆":e.type==="exam"?"🎓":"🎯"} {e.name} — {formatDate(e.date)}</option>)}
          </select>
        </div>
        <div className="grid-2">
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>اللاعب</label>
            <select className="input-field" value={playerId} onChange={e => setPlayerId(e.target.value)}>
              <option value="">اختر اللاعب</option>
              {(selectedEv ? regPlayers : players).map(p => {
                const pd = playerDetails[p.id]||{};
                return <option key={p.id} value={String(p.id)}>{p.name}{pd.belt?` · ${pd.belt}`:""}</option>;
              })}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>الميدالية / النتيجة</label>
            <select className="input-field" value={medal} onChange={e => setMedal(e.target.value)}>
              <option value="🥇">🥇 ذهب</option>
              <option value="🥈">🥈 فضة</option>
              <option value="🥉">🥉 برونز</option>
              <option value="🏅">🏅 مشاركة</option>
              <option value="✅">✅ نجح</option>
              <option value="❌">❌ رسب</option>
            </select>
          </div>
        </div>
        <div className="grid-2">
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>الفئة / الوزن</label>
            <input className="input-field" placeholder="مثال: -60 كجم ناشئين" value={category} onChange={e => setCategory(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>ملاحظة</label>
            <input className="input-field" placeholder="تفاصيل..." value={note} onChange={e => setNote(e.target.value)} />
          </div>
        </div>
        <button onClick={addResult} className="btn btn-primary btn-full">💾 حفظ النتيجة</button>
      </div>

      {/* لوحة الشرف */}
      {topPlayers.length > 0 && (
        <div className="card" style={{ marginBottom: 14, borderColor: "var(--yellow)" }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 12, color: "var(--yellow)" }}>🏅 لوحة الشرف</div>
          {topPlayers.slice(0, 10).map((p, i) => {
            const pd = playerDetails[p.id]||{};
            const coach = coaches.find(c => c.id === players.find(pl=>pl.id===p.id)?.coachId)?.name||"—";
            return (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ fontWeight: 900, fontSize: 18, color: i===0?"#FFD700":i===1?"#C0C0C0":i===2?"#CD7F32":"var(--muted)", width: 28, textAlign: "center" }}>{i+1}</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>🥋 {coach}{pd.belt ? ` · ${pd.belt}` : ""}</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, fontSize: 14 }}>
                  {p.gold   > 0 && <span>🥇×{p.gold}</span>}
                  {p.silver > 0 && <span>🥈×{p.silver}</span>}
                  {p.bronze > 0 && <span>🥉×{p.bronze}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* نتائج كل فعالية */}
      {events.filter(e => (e.results||[]).length > 0).map(ev => (
        <div key={ev.id} className="card" style={{ marginBottom: 10 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>
            {ev.type==="tournament"?"🏆":ev.type==="exam"?"🎓":"🎯"} {ev.name}
            <span style={{ fontSize: 11, color: "var(--muted)", marginRight: 8, fontWeight: 400 }}>{formatDate(ev.date)}</span>
          </div>
          {(ev.results||[]).map(r => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <span style={{ fontSize: 20 }}>{r.medal}</span>
                <span style={{ fontWeight: 700, fontSize: 13, marginRight: 8 }}>{r.playerName}</span>
                {r.category && <span style={{ fontSize: 11, color: "var(--accent2)" }}>{r.category}</span>}
                {r.note && <div style={{ fontSize: 11, color: "var(--muted)" }}>📝 {r.note}</div>}
              </div>
              <button onClick={() => removeResult(ev.id, r.id)} className="btn btn-xs btn-red">✕</button>
            </div>
          ))}
        </div>
      ))}

      {events.every(e => !(e.results||[]).length) && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لم يتم تسجيل نتائج بعد</div>
      )}
    </div>
  );
}


// ─────────── Admin Alerts ───────────
function AdminAlerts({ players, attendance, payments, coaches, playerDetails }) {
  const alerts = getSmartAlerts(players, attendance, payments, coaches, playerDetails);
  return (
    <div>
      <div className="section-title">🔔 التنبيهات الذكية</div>
      {alerts.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "var(--accent)", padding: 30 }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>✅</div>
          <div style={{ fontWeight: 700 }}>كل حاجة تمام! مفيش تنبيهات</div>
        </div>
      )}
      {alerts.map((a, i) => (
        <div key={i} className="card" style={{ borderRight: `4px solid ${a.color}`, borderColor: a.color }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <span style={{ fontSize: 24 }}>{a.icon}</span>
            <div>
              <div style={{ fontWeight: 700, color: a.color }}>{a.msg}</div>
              {a.coach && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>المدرب: {a.coach}</div>}
            </div>
          </div>
        </div>
      ))}

      {/* إحصائيات متقدمة */}
      <div className="section-title" style={{ marginTop: 16 }}>📊 إحصائيات الشهر</div>
      <div className="grid-2">
        {/* أكتر لاعب غياباً */}
        {(() => {
          const worst = players.length ? players.reduce((w, p) => {
            const att = getDetailedAttendance(p.id, p.coachId, attendance);
            const wAtt = getDetailedAttendance(w.id, w.coachId, attendance);
            return att.count < wAtt.count ? p : w;
          }) : null;
          const worstAtt = worst ? getDetailedAttendance(worst.id, worst.coachId, attendance) : null;
          return worst ? (
            <div className="card" style={{ textAlign: "center", borderColor: "var(--red)" }}>
              <div style={{ fontSize: 11, color: "var(--red)", fontWeight: 800, marginBottom: 6 }}>🔴 أكتر غياباً</div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>{worst.name}</div>
              <div style={{ color: "var(--red)", fontWeight: 700, fontSize: 20, marginTop: 4 }}>{worstAtt.count} يوم</div>
            </div>
          ) : null;
        })()}
        {/* أكتر التزاماً */}
        {(() => {
          const best = players.length ? players.reduce((b, p) => {
            const att = getDetailedAttendance(p.id, p.coachId, attendance);
            const bAtt = getDetailedAttendance(b.id, b.coachId, attendance);
            return att.count > bAtt.count ? p : b;
          }) : null;
          const bestAtt = best ? getDetailedAttendance(best.id, best.coachId, attendance) : null;
          return best ? (
            <div className="card" style={{ textAlign: "center", borderColor: "var(--accent)" }}>
              <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 800, marginBottom: 6 }}>🏆 الأكثر التزاماً</div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>{best.name}</div>
              <div style={{ color: "var(--accent)", fontWeight: 700, fontSize: 20, marginTop: 4 }}>{bestAtt.count} يوم</div>
            </div>
          ) : null;
        })()}
      </div>

      {/* مقارنة المدربين */}
      <div className="section-title">🥋 مقارنة المدربين</div>
      {coaches.filter(c => !c.isAdmin).map(c => {
        const myP = players.filter(p => String(p.coachId) === String(c.id));
        const totalAtt = myP.reduce((s, p) => s + getDetailedAttendance(p.id, c.id, attendance).count, 0);
        const avgAtt = myP.length ? Math.round(totalAtt / myP.length) : 0;
        const active = myP.filter(p => checkSubStatus(payments[p.id]?.date).valid).length;
        return (
          <div key={c.id} className="player-row">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 700 }}>🥋 {c.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                  {myP.length} لاعب · {active} نشط · متوسط حضور: {avgAtt} يوم
                </div>
              </div>
              <DonutChart value={avgAtt} max={12} color="var(--accent2)" size={50} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── Admin Logs ───────────
function AdminLogs({ logs, setLogs }) {
  const [confirm, setConfirm] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const LOG_TYPES = [
    { key: "all",      label: "الكل",         icon: "📋" },
    { key: "payment",  label: "سداد",         icon: "💰" },
    { key: "attend",   label: "حضور",         icon: "📅" },
    { key: "player",   label: "لاعبين",       icon: "👥" },
    { key: "request",  label: "طلبات",        icon: "📨" },
    { key: "system",   label: "النظام",       icon: "⚙️" },
  ];

  const getLogIcon = (action) => {
    if (!action) return "📌";
    if (action.includes("سداد") || action.includes("دفع") || action.includes("💰")) return "💰";
    if (action.includes("حضور") || action.includes("غياب") || action.includes("📅")) return "📅";
    if (action.includes("لاعب") || action.includes("أضاف") || action.includes("أرشف")) return "👥";
    if (action.includes("طلب") || action.includes("موافق") || action.includes("رفض")) return "📨";
    if (action.includes("موسم") || action.includes("إعداد") || action.includes("باسورد")) return "⚙️";
    return "📌";
  };

  const getLogCategory = (action) => {
    if (!action) return "system";
    if (action.includes("سداد") || action.includes("دفع") || action.includes("💰")) return "payment";
    if (action.includes("حضور") || action.includes("غياب") || action.includes("📅")) return "attend";
    if (action.includes("لاعب") || action.includes("أضاف") || action.includes("أرشف")) return "player";
    if (action.includes("طلب") || action.includes("موافق") || action.includes("رفض")) return "request";
    return "system";
  };

  const filtered = logs.filter(l => {
    const cat = getLogCategory(l.action);
    const matchFilter = filter === "all" || cat === filter;
    const matchSearch = !search || l.action?.includes(search) || l.user?.includes(search);
    return matchFilter && matchSearch;
  });

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div className="section-title" style={{ margin: 0 }}>📋 سجل النشاط</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "var(--muted)" }}>{logs.length} عملية</span>
          <button onClick={() => setConfirm({ msg: "مسح سجل العمليات كله؟", fn: () => { setLogs([]); showToast("تم مسح السجل", "info"); } })} className="btn btn-red btn-sm">🗑 مسح</button>
        </div>
      </div>

      {/* فلترة */}
      <div className="tab-bar" style={{ marginBottom: 10 }}>
        {LOG_TYPES.map(t => (
          <button key={t.key} onClick={() => setFilter(t.key)} className={`tab-item ${filter===t.key?"active":""}`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      <input className="input-field" placeholder="🔍 بحث في السجل..." value={search} onChange={e => setSearch(e.target.value)} />

      {filtered.length === 0 && <div style={{ textAlign: "center", color: "var(--muted)", padding: 30 }}>لا يوجد عمليات</div>}
      {filtered.map((l, i) => (
        <div key={l.id || i} className="player-row" style={{ padding: "10px 14px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <div style={{ fontSize: 20, flexShrink: 0 }}>{getLogIcon(l.action)}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{l.action}</div>
              <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>👤 {l.user} · 🕐 {l.time}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─────────── AdminSeasonManager (إدارة الموسم) ───────────
function AdminSeasonManager({ currentSeason, setCurrentSeason, seasonsArchive, setSeasonsArchive,
  players, setPlayers, playerDetails, setPlayerDetails, attendance, setAttendance, payments, setPayments,
  events, setEvents, coachAttendance, setCoachAttendance, coaches, archivedPlayers, setArchivedPlayers }) {

  const [confirm, setConfirm] = useState(null);
  const [newSeasonName, setNewSeasonName] = useState("");
  const [viewSeason, setViewSeason] = useState(null);

  // إحصائيات الموسم الحالي
  const totalSessions = new Set(Object.keys(attendance).map(k => k.split("_").slice(1).join("_"))).size;
  const totalPresent  = Object.values(attendance).reduce((s, day) => s + Object.values(day).filter(v => v === "present").length, 0);
  const totalSlots    = Object.values(attendance).reduce((s, day) => s + Object.values(day).length, 0);
  const attRate       = totalSlots ? Math.round((totalPresent / totalSlots) * 100) : 0;

  const totalCollected = Object.values(payments).reduce((s, p) => s + (p.history||[]).reduce((a, h) => a + (h.amount||0), 0), 0);

  const medalTotals = events.reduce((sum, ev) => sum + (ev.results||[]).filter(r => ["🥇","🥈","🥉"].includes(r.medal)).length, 0);
  const totalEvents = events.length;

  const startNewSeason = () => {
    if (!newSeasonName.trim()) { showToast("اكتب اسم الموسم الجديد", "error"); return; }

    // 1) خذ snapshot من الموسم الحالي
    const snapshot = {
      id: Date.now(),
      name: currentSeason,
      endedDate: getToday(),
      stats: {
        playersCount: players.length,
        sessionsCount: totalSessions,
        attendanceRate: attRate,
        totalCollected,
        eventsCount: totalEvents,
        medalsCount: medalTotals,
      },
      players: players.map(p => ({ ...p, details: playerDetails[p.id] || {} })),
      attendance,
      payments,
      events,
      coachAttendance,
    };

    setSeasonsArchive([snapshot, ...(seasonsArchive || [])]);

    // 2) صفّر بيانات الموسم الجديد بس خلي اللاعبين موجودين (بياناتهم تفضل) مع تصفير السداد والحضور
    setAttendance({});
    setCoachAttendance({});
    const resetPayments = {};
    setPayments(resetPayments);
    // الاحتفاظ بالفعاليات والنتائج كأرشيف منفصل، نبدأ قائمة فعاليات جديدة
    setEvents([]);

    setCurrentSeason(newSeasonName.trim());
    setNewSeasonName("");
    showToast(`🎉 تم بدء "${newSeasonName.trim()}" وأرشفة "${currentSeason}"`, "success");
  };

  const SeasonDetail = ({ s }) => {
    return (
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent2)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontWeight: 900, fontSize: 16 }}>🗓️ {s.name}</div>
          <button onClick={() => setViewSeason(null)} className="btn btn-ghost btn-sm">✕</button>
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>انتهى في: {formatDate(s.endedDate)}</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
            <div style={{ fontSize: 16 }}>👥</div>
            <div className="stat-value" style={{ color: "var(--accent)", fontSize: 20 }}>{s.stats.playersCount}</div>
            <div className="stat-label">لاعب</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent2),transparent)" }}>
            <div style={{ fontSize: 16 }}>📋</div>
            <div className="stat-value" style={{ color: "var(--accent2)", fontSize: 20 }}>{s.stats.sessionsCount}</div>
            <div className="stat-label">جلسة</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
            <div style={{ fontSize: 16 }}>📊</div>
            <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 20 }}>{s.stats.attendanceRate}%</div>
            <div className="stat-label">حضور</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
            <div style={{ fontSize: 16 }}>💰</div>
            <div className="stat-value" style={{ color: "var(--accent)", fontSize: 16 }}>{(s.stats.totalCollected||0).toLocaleString()}</div>
            <div className="stat-label">جنيه محصّل</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
            <div style={{ fontSize: 16 }}>🏆</div>
            <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 20 }}>{s.stats.eventsCount}</div>
            <div className="stat-label">فعالية</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,#FFD700,transparent)" }}>
            <div style={{ fontSize: 16 }}>🥇</div>
            <div className="stat-value" style={{ color: "#FFD700", fontSize: 20 }}>{s.stats.medalsCount}</div>
            <div className="stat-label">ميدالية</div>
          </div>
        </div>

        {/* قائمة اللاعبين وقت قفل الموسم */}
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: "var(--muted2)" }}>👥 لاعبين الموسم ({s.players.length}):</div>
        <div style={{ maxHeight: 240, overflowY: "auto" }}>
          {s.players.map(p => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</span>
              <span style={{ fontSize: 11, color: "var(--muted)" }}>{p.details?.belt || "—"} · {p.details?.subType || "—"}</span>
            </div>
          ))}
        </div>

        {/* بطولات الموسم */}
        {(s.events||[]).length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: "var(--muted2)" }}>🏆 فعاليات الموسم:</div>
            {s.events.map(ev => (
              <div key={ev.id} style={{ fontSize: 12, padding: "5px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ fontWeight: 700 }}>{ev.type==="tournament"?"🏆":ev.type==="exam"?"🎓":"🎯"} {ev.name}</span>
                <span style={{ color: "var(--muted)", marginRight: 8 }}>{formatDate(ev.date)}</span>
                {(ev.results||[]).length > 0 && <span style={{ color: "var(--yellow)", marginRight: 8 }}>{(ev.results||[]).filter(r=>["🥇","🥈","🥉"].includes(r.medal)).length} ميدالية</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />

      {viewSeason && <SeasonDetail s={viewSeason} />}

      {/* الموسم الحالي */}
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent)" }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 12, color: "var(--accent)" }}>🗓️ الموسم الحالي: {currentSeason}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 8 }}>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
            <div style={{ fontSize: 16 }}>👥</div>
            <div className="stat-value" style={{ color: "var(--accent)", fontSize: 20 }}>{players.length}</div>
            <div className="stat-label">لاعب نشط</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent2),transparent)" }}>
            <div style={{ fontSize: 16 }}>📋</div>
            <div className="stat-value" style={{ color: "var(--accent2)", fontSize: 20 }}>{totalSessions}</div>
            <div className="stat-label">جلسة مسجّلة</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
            <div style={{ fontSize: 16 }}>📊</div>
            <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 20 }}>{attRate}%</div>
            <div className="stat-label">نسبة حضور</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
            <div style={{ fontSize: 16 }}>💰</div>
            <div className="stat-value" style={{ color: "var(--accent)", fontSize: 16 }}>{totalCollected.toLocaleString()}</div>
            <div className="stat-label">جنيه محصّل</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--yellow),transparent)" }}>
            <div style={{ fontSize: 16 }}>🏆</div>
            <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 20 }}>{totalEvents}</div>
            <div className="stat-label">فعالية</div>
          </div>
          <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,#FFD700,transparent)" }}>
            <div style={{ fontSize: 16 }}>🥇</div>
            <div className="stat-value" style={{ color: "#FFD700", fontSize: 20 }}>{medalTotals}</div>
            <div className="stat-label">ميدالية</div>
          </div>
        </div>
      </div>

      {/* بدء موسم جديد */}
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--red)" }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8, color: "var(--red)" }}>🔄 قفل الموسم وبدء موسم جديد</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12, lineHeight: 1.6 }}>
          سيتم حفظ كل إحصائيات وبيانات "{currentSeason}" في الأرشيف (يمكن الرجوع لها لاحقاً)، ثم تصفير سجلات الحضور والسداد والفعاليات لبدء الموسم الجديد.
          <br/>
          <strong style={{ color: "var(--yellow)" }}>ملاحظة:</strong> اللاعبين وبياناتهم (الحزام، الاشتراك، إلخ) تفضل كما هي.
        </div>
        <input className="input-field" placeholder='مثال: الموسم 2026/2027' value={newSeasonName} onChange={e => setNewSeasonName(e.target.value)} />
        <button onClick={() => setConfirm({
          msg: `قفل "${currentSeason}" وبدء "${newSeasonName.trim() || "موسم جديد"}"؟ سيتم تصفير الحضور والسداد والفعاليات (مع الاحتفاظ بأرشيف كامل للموسم الحالي).`,
          fn: startNewSeason
        })} className="btn btn-red btn-full" disabled={!newSeasonName.trim()}>
          🔒 قفل الموسم الحالي وبدء الجديد
        </button>
      </div>

      {/* أرشيف المواسم */}
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 10, color: "var(--accent2)" }}>
        📂 أرشيف المواسم السابقة
        <span className="badge badge-blue" style={{ marginRight: 8 }}>{(seasonsArchive||[]).length}</span>
      </div>
      {(seasonsArchive||[]).length === 0 ? (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد مواسم سابقة محفوظة</div>
      ) : (
        (seasonsArchive||[]).map(s => (
          <div key={s.id} className="player-row" style={{ cursor: "pointer" }} onClick={() => setViewSeason(s)}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 14 }}>🗓️ {s.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                  {s.stats.playersCount} لاعب · {s.stats.attendanceRate}% حضور · {(s.stats.totalCollected||0).toLocaleString()} جنيه · انتهى {formatDate(s.endedDate)}
                </div>
              </div>
              <span style={{ fontSize: 16, color: "var(--muted)" }}>›</span>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ─────────── Admin Reset ───────────
function AdminReset({ attendance, setAttendance, payments, setPayments, logs, setLogs, players, coaches, playerDetails }) {
  const [confirm, setConfirm] = useState(null);

  const logAction = (action) => {
    const entry = { id: Date.now(), action, user: "الأدمن", time: new Date().toLocaleString("ar-EG") };
    const updated = [entry, ...logs].slice(0, 50);
    setLogs(updated);
  };

  return (
    <div>
      <ConfirmModal open={!!confirm} msg={confirm?.msg} onConfirm={() => { confirm?.fn(); setConfirm(null); }} onCancel={() => setConfirm(null)} />

      <div className="card" style={{ borderColor: "var(--red)", background: "rgba(255,69,96,0.05)" }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4, color: "var(--red)" }}>⚠️ منطقة إعادة التعيين</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>تأكد قبل أي عملية — لا يمكن التراجع!</div>

        {/* إعادة عداد الحضور */}
        <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>🔄 إعادة عداد الحضور الشهري</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>بيمسح كل سجلات الحضور ويبدأ من الصفر للشهر الجديد</div>
          <button onClick={() => setConfirm({
            msg: "هتمسح كل سجلات الحضور! متأكد؟",
            fn: () => {
              setAttendance({});
              logAction(`تم إعادة تعيين عداد الحضور الشهري — ${Object.keys(attendance).length} سجل اتمسح`);
              showToast("تم إعادة تعيين الحضور ✅", "success");
            }
          })} className="btn btn-red btn-full">🔄 إعادة تعيين الحضور</button>
        </div>

        {/* إعادة سجلات الدفع */}
        <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>💳 إعادة سجلات الدفع الشهرية</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>بيمسح حالة الدفع لكل اللاعبين للشهر الجديد</div>
          <button onClick={() => setConfirm({
            msg: "هتمسح كل سجلات الدفع! متأكد؟",
            fn: () => {
              setPayments({});
              logAction(`تم إعادة تعيين سجلات الدفع — ${players.length} لاعب`);
              showToast("تم إعادة تعيين الدفع ✅", "success");
            }
          })} className="btn btn-red btn-full">🔄 إعادة تعيين الدفع</button>
        </div>

        {/* إعادة الاتنين مع بعض */}
        <div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>🔄 إعادة تعيين شهر جديد (الكل)</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>بيمسح الحضور والدفع مع بعض — لبداية شهر جديد</div>
          <button onClick={() => setConfirm({
            msg: "هتبدأ شهر جديد وتمسح الحضور والدفع كلهم! متأكد؟",
            fn: () => {
              setAttendance({});
              setPayments({});
              logAction(`تم بدء شهر جديد — مسح الحضور والدفع لـ ${players.length} لاعب`);
              showToast("🎉 تم بدء الشهر الجديد بنجاح!", "success");
            }
          })} className="btn btn-yellow btn-full" style={{ color: "#000" }}>🌟 بدء شهر جديد</button>
        </div>
      </div>

      {/* عن المطور */}
      <div className="card" style={{ marginTop: 14, textAlign: "center", borderColor: "var(--accent2)", background: "rgba(0,153,255,0.04)" }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>👨‍💻</div>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>عن التطبيق</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>
          تم تطوير هذا التطبيق خصيصاً لنادي 6 أكتوبر
        </div>
        <div style={{ fontWeight: 800, color: "var(--accent2)", fontSize: 16, marginBottom: 8 }}>Ahmed Sayed</div>
        <a href="https://wa.me/201142126158" target="_blank" rel="noreferrer"
          style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", background: "#25D36622", border: "1px solid #25D36644", borderRadius: 12, textDecoration: "none" }}>
          <span style={{ fontSize: 18 }}>📱</span>
          <span style={{ color: "#25D366", fontWeight: 800, fontSize: 14 }}>01142126158</span>
        </a>
        <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 10 }}>للتواصل والدعم الفني</div>
      </div>

      {/* نسخة احتياطية */}
      <div className="card" style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>💾 نسخة احتياطية يدوية</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>
          احفظ بيانات النادي كاملة على جهازك
          <br/><span style={{ color: "var(--accent)", fontSize: 11 }}>✅ النسخة الاحتياطية الأسبوعية تنزل تلقائياً كل 7 أيام</span>
        </div>
        <button onClick={() => {
          const backup = { date: new Date().toISOString(), players, coaches, attendance, payments, playerDetails };
          const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `backup_6october_${getToday()}.json`;
          a.click();
          URL.revokeObjectURL(url);
          logAction("تم تصدير نسخة احتياطية يدوية");
          showToast("تم تحميل النسخة الاحتياطية ✅", "success");
        }} className="btn btn-blue btn-full" style={{ marginBottom: 8 }}>💾 تحميل نسخة احتياطية الآن</button>

        <button onClick={() => {
          const month = getToday().slice(0, 7);
          generateMonthlyReport(players, coaches, attendance, payments, playerDetails, month);
        }} className="btn btn-ghost btn-full" style={{ marginBottom: 8 }}>📊 تحميل تقرير الشهر الحالي</button>
      </div>

      {/* التقارير الشهرية السابقة */}
      {(() => {
        const reports = JSON.parse(localStorage.getItem("monthlyReports") || "[]");
        if (!reports.length) return null;
        return (
          <div className="card" style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 12 }}>📁 التقارير الشهرية السابقة</div>
            {reports.map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <div style={{ fontWeight: 700 }}>📊 تقرير {r.month}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {r.summary?.totalPlayers} لاعب · {r.summary?.activePlayers} نشط · {r.summary?.totalRevenue} جنيه
                  </div>
                </div>
                <button onClick={() => {
                  const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `تقرير_${r.month}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast(`تم تحميل تقرير ${r.month}`, "success");
                }} className="btn btn-ghost btn-sm">📥 تحميل</button>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}


// ─────────── Leaderboard ───────────
function AdminLeaderboard({ players, coaches, attendance, payments, playerDetails }) {
  const [filter, setFilter] = useState("all");
  
  const ranked = players
    .map(p => {
      const att = getDetailedAttendance(p.id, p.coachId, attendance);
      const coach = coaches.find(c => c.id === p.coachId);
      const pd = playerDetails[p.id] || {};
      const badges = getPlayerBadges(p.id, p.coachId, attendance);
      const sub = checkSubStatus(payments[p.id]?.date);
      return { ...p, att, coach, pd, badges, sub };
    })
    .filter(p => filter === "all" || String(p.coachId) === filter)
    .sort((a, b) => b.att.count - a.att.count);

  const medals = ["🥇", "🥈", "🥉"];

  return (
    <div>
      <div className="section-title">🏅 ترتيب اللاعبين</div>
      <select className="input-field" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">كل اللاعبين</option>
        {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
      </select>

      {ranked.map((p, i) => (
        <div key={p.id} className="player-row" style={{ borderRight: `4px solid ${i === 0 ? "#FFD700" : i === 1 ? "#C0C0C0" : i === 2 ? "#CD7F32" : "var(--border)"}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: i < 3 ? "#FFD700" : "var(--muted)", minWidth: 32 }}>
                {medals[i] || `#${i + 1}`}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <b style={{ fontSize: 15 }}>{p.name}</b>
                  {p.pd.belt && <BeltBadge belt={p.pd.belt} />}
                  {p.badges.map(b => (
                    <span key={b.id} style={{ fontSize: 10, background: b.color + "22", color: b.color, border: `1px solid ${b.color}44`, borderRadius: 6, padding: "2px 6px", fontWeight: 800 }}>{b.icon} {b.label}</span>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{p.coach?.name || "---"}</div>
              </div>
            </div>
            <DonutChart value={p.att.count} max={12} color={i === 0 ? "#FFD700" : i === 1 ? "#C0C0C0" : i === 2 ? "#CD7F32" : "var(--accent2)"} size={52} label="يوم" />
          </div>
          <div className="progress-bar" style={{ width: `${p.att.percentage}%` }} />
        </div>
      ))}
    </div>
  );
}

// ─────────── ContactManagement (تواصل المدرب مع الإدارة عبر واتساب) ───────────
function ContactManagement({ coach, coaches, adminPhone }) {
  const [open, setOpen] = useState(false);
  const [msgText, setMsgText] = useState("");

  // الأدمن دايماً موجود
  const adminContact = { name: "الإدارة / الأدمن", phone: adminPhone, role: "admin" };

  // المشرفون المسؤولون عن هذا المدرب
  const mySupervisors = coaches.filter(c =>
    c.role === "supervisor" && (c.supervisedCoachIds||[]).includes(coach.id) && c.phone
  );

  const contacts = [
    ...(adminPhone ? [adminContact] : []),
    ...mySupervisors.map(s => ({ name: s.name, phone: s.phone, role: s.supervisorTitle || "مشرف" })),
  ];

  const sendMsg = (contact) => {
    if (!contact.phone) { showToast("رقم التليفون غير مسجّل", "error"); return; }
    const finalMsg = msgText.trim() || `السلام عليكم،\nأنا ${coach.name} (مدرب)\nعندي استفسار...`;
    const phone = contact.phone.startsWith("0") ? `2${contact.phone}` : contact.phone;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(finalMsg)}`, "_blank");
  };

  if (contacts.length === 0 && !adminPhone) {
    return null; // لو الأدمن ما حطش تليفونه، ما نظهرش الكارت
  }

  return (
    <div className="card" style={{ marginBottom: 10, borderColor: "rgba(37,211,102,0.3)", background: "rgba(37,211,102,0.03)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>📲 تواصل مع الإدارة</div>
        <button onClick={() => setOpen(!open)} className="btn btn-ghost btn-sm">{open ? "إغلاق ▲" : "إرسال رسالة ▼"}</button>
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📝 الرسالة (اختياري)</label>
            <textarea className="input-field" style={{ height: 70, resize: "none" }}
              placeholder={`السلام عليكم،\nأنا ${coach.name} (مدرب)\nعندي استفسار...`}
              value={msgText} onChange={e => setMsgText(e.target.value)} />
          </div>
          <div style={{ fontWeight: 700, fontSize: 13, margin: "10px 0 6px", color: "var(--muted2)" }}>اختار المستلم:</div>
          {contacts.length === 0 && (
            <div style={{ fontSize: 12, color: "var(--muted2)", textAlign: "center" }}>لم يتم تسجيل أرقام التواصل بعد</div>
          )}
          {contacts.map((c, i) => (
            <button key={i} onClick={() => sendMsg(c)}
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", background: "rgba(37,211,102,0.08)", border: "1px solid rgba(37,211,102,0.25)", borderRadius: 10, padding: "10px 14px", cursor: "pointer", marginBottom: 8, fontFamily: "Tajawal,sans-serif" }}>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>🥋 {c.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{c.role}</div>
              </div>
              <div style={{ background: "#25D366", color: "white", borderRadius: 8, padding: "6px 14px", fontWeight: 700, fontSize: 13 }}>
                📲 واتساب
              </div>
            </button>
          ))}
          <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
            💡 سيفتح تطبيق واتساب مباشرة مع الرسالة جاهزة للإرسال
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────── Admin Settings ───────────
const DAYS_AR = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];

function AdminSettings({ trainingSettings, setTrainingSettings, coaches, adminPhone, setAdminPhone, clubConfig, setClubConfig }) {
  const [localConfig, setLocalConfig] = useState(clubConfig || { name: "نادي 6 أكتوبر للكاراتيه", shortName: "نادي 6 أكتوبر", accentColor: "#c9a84c", accent2Color: "#1e6fbf" });

  const applyConfig = () => {
    setClubConfig(localConfig);
    showToast("✅ تم حفظ إعدادات النادي", "success");
  };
  const [localSettings, setLocalSettings] = useState(trainingSettings || {});
  const activeCoaches = coaches.filter(c=>!c.isAdmin);
  const [selectedCoach, setSelectedCoach] = useState(activeCoaches[0]?.id || "");
  const coach = coaches.find(c => String(c.id) === String(selectedCoach));
  const teams = coach ? getCoachTeams(coach) : [];
  const [selectedTeam, setSelectedTeam] = useState(teams[0]?.id || "");

  const scheduleKey = (selectedCoach && selectedTeam !== "") ? getScheduleKey(selectedCoach, selectedTeam) : null;
  const getSchedule = (key) => localSettings[key] || { days: [], sessions: {} };

  const toggleDay = (key, dayIdx) => {
    const schedule = getSchedule(key);
    const days = schedule.days.includes(dayIdx)
      ? schedule.days.filter(d => d !== dayIdx)
      : [...schedule.days, dayIdx].sort();
    setLocalSettings({ ...localSettings, [key]: { ...schedule, days } });
  };

  const setSessionTime = (key, dayIdx, field, val) => {
    const schedule = getSchedule(key);
    const sessions = { ...schedule.sessions, [dayIdx]: { ...(schedule.sessions[dayIdx] || {}), [field]: val } };
    setLocalSettings({ ...localSettings, [key]: { ...schedule, sessions } });
  };

  const schedule = scheduleKey ? getSchedule(scheduleKey) : null;
  const selectedTeamObj = teams.find(t => String(t.id) === String(selectedTeam));

  return (
    <div>
      {/* ─── تخصيص النادي ─── */}
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent)" }}>
        <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 12 }}>🎨 تخصيص النادي</div>
        <div>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🏛️ اسم النادي الكامل</label>
          <input className="input-field" value={localConfig.name||""} onChange={e => setLocalConfig({...localConfig, name: e.target.value})} placeholder="نادي 6 أكتوبر للكاراتيه" />
        </div>
        <div>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📛 الاسم المختصر (للهيدر)</label>
          <input className="input-field" value={localConfig.shortName||""} onChange={e => setLocalConfig({...localConfig, shortName: e.target.value})} placeholder="نادي 6 أكتوبر" />
        </div>
        <div className="grid-2">
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🟡 اللون الرئيسي</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="color" value={localConfig.accentColor||"#c9a84c"} onChange={e => setLocalConfig({...localConfig, accentColor: e.target.value})} style={{ width: 44, height: 36, border: "none", borderRadius: 8, cursor: "pointer", padding: 2, background: "var(--surface2)" }} />
              <input className="input-field" style={{ marginBottom: 0, flex: 1 }} value={localConfig.accentColor||"#c9a84c"} onChange={e => setLocalConfig({...localConfig, accentColor: e.target.value})} placeholder="#c9a84c" />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🔵 اللون الثانوي</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="color" value={localConfig.accent2Color||"#1e6fbf"} onChange={e => setLocalConfig({...localConfig, accent2Color: e.target.value})} style={{ width: 44, height: 36, border: "none", borderRadius: 8, cursor: "pointer", padding: 2, background: "var(--surface2)" }} />
              <input className="input-field" style={{ marginBottom: 0, flex: 1 }} value={localConfig.accent2Color||"#1e6fbf"} onChange={e => setLocalConfig({...localConfig, accent2Color: e.target.value})} placeholder="#1e6fbf" />
            </div>
          </div>
        </div>
        {/* معاينة */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {[["الذهبي الأصلي","#c9a84c","#1e6fbf"],["الأزرق الملكي","#2d8ae0","#c9a84c"],["الأخضر الزمردي","#00b894","#2d3436"],["الأحمر","#e05555","#2d3436"],["البنفسجي","#9b59b6","#1abc9c"]].map(([name,c1,c2]) => (
            <button key={name} onClick={() => setLocalConfig({...localConfig, accentColor: c1, accent2Color: c2})}
              style={{ fontSize: 11, padding: "4px 10px", borderRadius: 8, border: `1px solid ${c1}`, background: `${c1}22`, color: c1, cursor: "pointer", fontFamily: "Tajawal,sans-serif" }}>
              {name}
            </button>
          ))}
        </div>
        <button onClick={applyConfig} className="btn btn-primary btn-full" style={{ marginTop: 10 }}>💾 حفظ وتطبيق</button>
      </div>

      {/* رقم تليفون الأدمن للتواصل */}
      <div className="card" style={{ marginBottom: 14, borderColor: "rgba(37,211,102,0.3)" }}>
        <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>📞 رقم تليفون الإدارة (للتواصل عبر واتساب)</div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
          الرقم ده بيظهر للمدربين عشان يقدروا يتواصلوا معاك مباشرة عبر واتساب
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input className="input-field" style={{ marginBottom: 0, flex: 1 }}
            placeholder="01xxxxxxxxx" value={adminPhone || ""} onChange={e => setAdminPhone(e.target.value)} />
          <button onClick={() => showToast("✅ تم حفظ الرقم", "success")} className="btn btn-primary btn-sm">💾</button>
        </div>
        {adminPhone && (
          <div style={{ fontSize: 11, color: "var(--accent)", marginTop: 6 }}>✅ الرقم مسجّل — المدربون يقدروا يتواصلوا معاك</div>
        )}
      </div>

      <div className="section-title">⚙️ جداول التدريب</div>
      <div className="grid-2">
        <select className="input-field" value={selectedCoach} onChange={e => {
          const cid = e.target.value;
          setSelectedCoach(cid);
          const newCoach = coaches.find(c => String(c.id) === String(cid));
          setSelectedTeam(getCoachTeams(newCoach)[0]?.id || "");
        }}>
          {activeCoaches.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {teams.length > 1 && (
          <select className="input-field" value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)}>
            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </div>

      {coach && schedule && (
        <div className="card">
          <div style={{ fontWeight: 800, marginBottom: 12 }}>📅 أيام تدريب {coach.name}{teams.length > 1 ? ` — ${selectedTeamObj?.name}` : ""}</div>
          {/* اختيار الأيام */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            {DAYS_AR.map((day, idx) => (
              <button key={idx} onClick={() => toggleDay(scheduleKey, idx)}
                className={`btn btn-sm ${schedule.days.includes(idx) ? "btn-primary" : "btn-ghost"}`}>
                {day}
              </button>
            ))}
          </div>
          {/* وقت كل يوم */}
          {schedule.days.map(dayIdx => (
            <div key={dayIdx} className="card" style={{ marginBottom: 8, padding: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, color: "var(--accent)" }}>📅 {DAYS_AR[dayIdx]}</div>
              <div className="grid-2">
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>وقت البداية</label>
                  <select className="input-field" style={{ marginBottom: 0 }}
                    value={schedule.sessions[dayIdx]?.startHour ?? 17}
                    onChange={e => setSessionTime(scheduleKey, dayIdx, "startHour", Number(e.target.value))}>
                    {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i}:00</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>المدة</label>
                  <select className="input-field" style={{ marginBottom: 0 }}
                    value={schedule.sessions[dayIdx]?.duration ?? 60}
                    onChange={e => setSessionTime(scheduleKey, dayIdx, "duration", Number(e.target.value))}>
                    {[60, 90, 120].map(d => <option key={d} value={d}>{d} دقيقة</option>)}
                  </select>
                </div>
              </div>
            </div>
          ))}
          <button onClick={() => { setTrainingSettings(localSettings); showToast(`تم حفظ جدول ${coach.name}${teams.length > 1 ? ` (${selectedTeamObj?.name})` : ""} ✅`, "success"); }} className="btn btn-primary btn-full">💾 حفظ الجدول</button>
        </div>
      )}

      {/* عرض جداول كل المدربين والفرق */}
      <div className="section-title" style={{ marginTop: 16 }}>📋 ملخص الجداول</div>
      {activeCoaches.map(c => {
        const cTeams = getCoachTeams(c);
        return cTeams.map(tm => {
          const key = getScheduleKey(c.id, tm.id);
          const sch = getSchedule(key);
          return sch.days.length > 0 ? (
            <div key={key} className="player-row" style={{ padding: "10px 14px" }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>🥋 {c.name}{cTeams.length > 1 ? ` — ${tm.name}` : ""}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {sch.days.map(d => (
                  <span key={d} className="badge badge-blue">
                    {DAYS_AR[d]} {sch.sessions[d]?.startHour ?? 17}:00
                  </span>
                ))}
              </div>
            </div>
          ) : null;
        });
      })}
    </div>
  );
}


// ─────────── AdminAddPlayerForm (إضافة لاعب جديد من الأدمن) ───────────
function AdminAddPlayerForm({ coaches, players, setPlayers, playerDetails, setPlayerDetails }) {
  const [open, setOpen] = useState(false);
  const [n, setN]             = useState("");
  const [cId, setCId]         = useState("");
  const [teamId, setTeamId]   = useState("");
  const [belt, setBelt]       = useState("أبيض");
  const [subType, setSubType] = useState("ابيض حتي بني 2");
  const [birthdate, setBirthdate] = useState("");
  const [joinDate, setJoinDate]   = useState(getToday());
  const [medical, setMedical]     = useState("");
  const [weight, setWeight]       = useState("");
  const [height, setHeight]       = useState("");
  const [regFeePaid, setRegFeePaid] = useState(false);
  const [phone, setPhone] = useState("");

  const selectedCoach = coaches.find(c => String(c.id) === String(cId));
  const coachTeams = selectedCoach ? getCoachTeams(selectedCoach) : [];

  const add = () => {
    if (!n.trim() || !cId) { showToast("يرجى ملء الاسم واختيار المدرب", "error"); return; }
    const newId = Date.now();
    const finalTeamId = teamId || coachTeams[0]?.id || Number(cId);
    setPlayers([...players, { id: newId, name: n.trim(), coachId: Number(cId) }]);
    setPlayerDetails({ ...playerDetails, [newId]: { belt, joinDate, subType, birthdate, medical, weight, height, regFeePaid, phone, teamId: finalTeamId } });
    showToast(`تم إضافة اللاعب ${n.trim()} بنجاح 🎉`, "success");
    setN(""); setCId(""); setTeamId(""); setBelt("أبيض"); setSubType("ابيض حتي بني 2");
    setBirthdate(""); setJoinDate(getToday()); setMedical(""); setWeight(""); setHeight(""); setRegFeePaid(false); setPhone("");
    setOpen(false);
  };

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>➕ إضافة لاعب جديد</div>
        <button onClick={() => setOpen(!open)} className="btn btn-sm btn-primary">{open ? "إغلاق ▲" : "إضافة ▼"}</button>
      </div>
      {open && (
        <div style={{ marginTop: 14 }}>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>اسم اللاعب *</label>
              <input className="input-field" placeholder="الاسم كاملاً" value={n} onChange={e => setN(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>المدرب *</label>
              <select className="input-field" value={cId} onChange={e => { setCId(e.target.value); setTeamId(""); }}>
                <option value="">اختر المدرب</option>
                {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>
          {coachTeams.length > 1 && (
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🥋 الفرقة</label>
              <select className="input-field" value={teamId} onChange={e => setTeamId(e.target.value)}>
                {coachTeams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
            </div>
          )}
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>الحزام</label>
              <select className="input-field" value={belt} onChange={e => setBelt(e.target.value)}>
                {BELTS.map(b => <option key={b.label} value={b.label}>{b.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>نوع الاشتراك</label>
              <select className="input-field" value={subType} onChange={e => setSubType(e.target.value)}>
                {SUB_TYPES.map(s => <option key={s.label} value={s.label}>{s.icon} {s.label} - {s.price} جنيه</option>)}
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🎂 تاريخ الميلاد</label>
              <input type="date" className="input-field" value={birthdate} onChange={e => setBirthdate(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الانضمام</label>
              <input type="date" className="input-field" value={joinDate} onChange={e => setJoinDate(e.target.value)} />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>⚖️ الوزن (كجم)</label>
              <input type="number" className="input-field" placeholder="65" value={weight} onChange={e => setWeight(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📏 الطول (سم)</label>
              <input type="number" className="input-field" placeholder="170" value={height} onChange={e => setHeight(e.target.value)} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📝 ملاحظة طبية</label>
            <input className="input-field" placeholder="إصابة / حالة خاصة..." value={medical} onChange={e => setMedical(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📞 تليفون ولي الأمر</label>
            <input className="input-field" placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--surface2)", borderRadius: 12, padding: "10px 14px", marginBottom: 8 }}>
            <div className={`checkbox-custom ${regFeePaid ? "checked" : ""}`} onClick={() => setRegFeePaid(!regFeePaid)}>
              {regFeePaid && <span style={{ color: "white", fontSize: 13 }}>✓</span>}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>سداد القيد الموسمي</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }}>هل سدد رسوم القيد؟</div>
            </div>
            <span className={`badge ${regFeePaid ? "badge-green" : "badge-red"}`} style={{ marginRight: "auto" }}>
              {regFeePaid ? "مسدد ✅" : "لم يسدد"}
            </span>
          </div>
          <button onClick={add} className="btn btn-primary btn-full" style={{ marginTop: 4 }}>➕ إضافة اللاعب</button>
        </div>
      )}
    </div>
  );
}

// ─────────── AdminScheduleTable (جدول المدربين الشامل بالمواعيد والفرق) ───────────
function AdminScheduleTable({ coaches, players, playerDetails, trainingSettings }) {
  const activeCoaches = coaches.filter(c => !c.isAdmin);

  const teamPlayerCount = (coachId, teamId, coach) =>
    players.filter(p => String(p.coachId) === String(coachId) && String(getPlayerTeamId(p, playerDetails, coach)) === String(teamId)).length;

  // كل صفوف الجدول: مدرب + فرقة + جدول
  const rows = [];
  activeCoaches.forEach(c => {
    const teams = getCoachTeams(c);
    teams.forEach(tm => {
      const key = getScheduleKey(c.id, tm.id);
      const sch = trainingSettings?.[key] || { days: [], sessions: {} };
      rows.push({ coach: c, team: tm, multi: teams.length > 1, schedule: sch, count: teamPlayerCount(c.id, tm.id, c) });
    });
  });

  // تجميع حسب اليوم لعرض "من يتدرب النهارده؟"
  const today = new Date();
  const todayIdx = today.getDay();
  const todayRows = rows.filter(r => r.schedule.days?.includes(todayIdx));

  return (
    <div>
      <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14, color: "var(--accent2)" }}>🗓️ جدول المدربين والفرق</div>

      {/* تدريبات النهاردة */}
      <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent)" }}>
        <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10, color: "var(--accent)" }}>
          📅 تدريبات اليوم ({DAYS_AR[todayIdx]})
        </div>
        {todayRows.length === 0 ? (
          <div style={{ textAlign: "center", color: "var(--muted2)", fontSize: 13 }}>لا توجد تدريبات اليوم</div>
        ) : (
          todayRows.map(r => {
            const session = r.schedule.sessions?.[todayIdx];
            const start = session?.startHour ?? 17;
            const dur = session?.duration ?? 60;
            const endH = start + Math.floor(dur / 60);
            return (
              <div key={`${r.coach.id}_${r.team.id}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>🥋 {r.coach.name}</span>
                  {r.multi && <span style={{ fontSize: 11, color: "var(--accent2)", marginRight: 6 }}>— {r.team.name}</span>}
                  <span style={{ fontSize: 11, color: "var(--muted)", marginRight: 8 }}>{r.count} لاعب</span>
                </div>
                <span style={{ fontWeight: 800, color: "var(--accent)", fontSize: 13 }}>⏰ {start}:00 — {endH}:00 ({dur} د)</span>
              </div>
            );
          })
        )}
      </div>

      {/* جدول شامل أسبوعي */}
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: "var(--muted2)" }}>📋 الجدول الأسبوعي الكامل</div>
      {rows.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد جداول مضافة بعد — أضفها من تبويب الإعدادات</div>
      )}
      {rows.map(r => (
        <div key={`${r.coach.id}_${r.team.id}_row`} className="card" style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 14 }}>
              🥋 {r.coach.name}{r.multi ? <span style={{ color: "var(--accent2)" }}> — {r.team.name}</span> : ""}
            </div>
            <span className="badge badge-blue">{r.count} لاعب</span>
          </div>
          {r.schedule.days?.length > 0 ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {r.schedule.days.map(d => {
                const session = r.schedule.sessions?.[d];
                const start = session?.startHour ?? 17;
                const dur = session?.duration ?? 60;
                return (
                  <span key={d} className="badge" style={{ background: "rgba(0,212,170,0.1)", color: "var(--accent)", border: "1px solid rgba(0,212,170,0.25)" }}>
                    {DAYS_AR[d]} {start}:00 ({dur} د)
                  </span>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: "var(--muted2)" }}>لا يوجد جدول محدد</div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─────────── AdminCoachAttendance (غياب وحضور المدربين - أدمن فقط) ───────────
function AdminCoachAttendance({ coaches, coachAttendance, setCoachAttendance }) {
  const now = new Date();
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const [selectedMonth, setSelectedMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);
  const [selectedDate, setSelectedDate] = useState(getToday());
  const [tab, setTab] = useState("record");

  const activeCoaches = coaches.filter(c => !c.isAdmin);

  const getStatus = (coachId, date) => coachAttendance?.[date]?.[coachId] || null;

  const setStatus = (coachId, date, status) => {
    const updated = {
      ...coachAttendance,
      [date]: { ...(coachAttendance?.[date] || {}), [coachId]: status }
    };
    setCoachAttendance(updated);
  };

  // إحصائيات الشهر
  const getMonthStats = (coachId) => {
    const [yr, mo] = selectedMonth.split("-").map(Number);
    const days = Object.keys(coachAttendance || {}).filter(d => {
      const dd = new Date(d);
      return dd.getFullYear() === yr && dd.getMonth() + 1 === mo;
    });
    const present = days.filter(d => coachAttendance[d]?.[coachId] === "present").length;
    const absent  = days.filter(d => coachAttendance[d]?.[coachId] === "absent").length;
    const late    = days.filter(d => coachAttendance[d]?.[coachId] === "late").length;
    return { present, absent, late, total: days.length };
  };

  // تقرير الشهر المختار
  const MonthReport = () => {
    const [yr, mo] = selectedMonth.split("-").map(Number);
    return (
      <div>
        <div style={{ fontWeight: 800, marginBottom: 14, color: "var(--accent2)", fontSize: 14 }}>
          📊 تقرير {MONTHS_AR[mo-1]} {yr}
        </div>
        {activeCoaches.map(c => {
          const s = getMonthStats(c.id);
          const rate = s.total ? Math.round((s.present / s.total) * 100) : 0;
          return (
            <div key={c.id} className="card" style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>🥋 {c.name}</div>
                <span className={`badge ${rate >= 80 ? "badge-green" : rate >= 50 ? "badge-blue" : "badge-red"}`}>
                  {rate}% حضور
                </span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <div style={{ flex: 1, textAlign: "center", background: "rgba(0,212,170,0.1)", borderRadius: 10, padding: "8px 4px" }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "var(--accent)" }}>{s.present}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>حاضر</div>
                </div>
                <div style={{ flex: 1, textAlign: "center", background: "rgba(255,69,96,0.1)", borderRadius: 10, padding: "8px 4px" }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "var(--red)" }}>{s.absent}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>غائب</div>
                </div>
                <div style={{ flex: 1, textAlign: "center", background: "rgba(255,165,0,0.1)", borderRadius: 10, padding: "8px 4px" }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "var(--yellow)" }}>{s.late}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>متأخر</div>
                </div>
                <div style={{ flex: 1, textAlign: "center", background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: "8px 4px" }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "var(--muted2)" }}>{s.total}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>إجمالي</div>
                </div>
              </div>
              {/* تفاصيل الأيام */}
              {(() => {
                const [yr2, mo2] = selectedMonth.split("-").map(Number);
                const absentDays = Object.keys(coachAttendance || {}).filter(d => {
                  const dd = new Date(d);
                  return dd.getFullYear() === yr2 && dd.getMonth()+1 === mo2 && coachAttendance[d]?.[c.id] === "absent";
                });
                return absentDays.length > 0 ? (
                  <div style={{ marginTop: 8, fontSize: 11, color: "var(--red)" }}>
                    أيام الغياب: {absentDays.join(" ، ")}
                  </div>
                ) : null;
              })()}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <div className="tab-bar">
        {[["record", "📋 تسجيل يومي"], ["report", "📊 تقرير شهري"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab === k ? "active" : ""}`}>{l}</button>
        ))}
      </div>

      {tab === "record" && (
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 6 }}>📅 اختار اليوم</label>
            <input type="date" className="input-field" style={{ marginBottom: 0 }} value={selectedDate} onChange={e => setSelectedDate(e.target.value)} max={getToday()} />
          </div>

          {activeCoaches.length === 0 ? (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا يوجد مدربين مضافين</div>
          ) : (
            activeCoaches.map(c => {
              const status = getStatus(c.id, selectedDate);
              return (
                <div key={c.id} className="card" style={{ marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>🥋 {c.name}</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {[["present","✅ حاضر","var(--accent)"],["late","⏰ متأخر","var(--yellow)"],["absent","❌ غائب","var(--red)"]].map(([val, label, color]) => (
                      <button key={val} onClick={() => setStatus(c.id, selectedDate, val)}
                        className="btn btn-sm"
                        style={{
                          background: status === val ? color : "var(--surface2)",
                          color: status === val ? "white" : "var(--muted2)",
                          border: `1px solid ${status === val ? color : "var(--border)"}`,
                          fontWeight: status === val ? 800 : 400,
                          fontSize: 11
                        }}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
          {activeCoaches.length > 0 && (
            <button onClick={() => showToast("تم حفظ الحضور ✅", "success")} className="btn btn-primary btn-full" style={{ marginTop: 4 }}>💾 حفظ</button>
          )}
        </div>
      )}

      {tab === "report" && (
        <div>
          <div className="card" style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 6 }}>📅 اختار الشهر</label>
            <input type="month" className="input-field" style={{ marginBottom: 0 }} value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} />
          </div>
          <MonthReport />
        </div>
      )}
    </div>
  );
}

// ─────────── تغيير الباسورد ───────────
// ─────────── CoachAddPlayerRequest (المدرب يطلب إضافة لاعب جديد) ───────────
function CoachAddPlayerRequest({ coach, editRequests, setEditRequests, defaultTeamId }) {
  const [open, setOpen] = useState(false);
  const myTeams = getCoachTeams(coach);
  const [teamId, setTeamId]       = useState(defaultTeamId ?? myTeams[0]?.id);
  const [name, setName]           = useState("");
  const [belt, setBelt]           = useState("أبيض");
  const [subType, setSubType]     = useState("ابيض حتي بني 2");
  const [birthdate, setBirthdate] = useState("");
  const [joinDate, setJoinDate]   = useState(getToday());
  const [medical, setMedical]     = useState("");
  const [weight, setWeight]       = useState("");
  const [height, setHeight]       = useState("");
  const [phone, setPhone]         = useState("");

  const submit = () => {
    if (!name.trim()) { showToast("من فضلك اكتب اسم اللاعب", "error"); return; }
    const req = {
      id: Date.now(),
      type: "addPlayer",
      coachId: coach.id,
      coachName: coach.name,
      status: "pending",
      date: getToday(),
      time: new Date().toLocaleTimeString("ar-EG"),
      playerData: { name: name.trim(), belt, subType, birthdate, joinDate, medical, weight, height, phone, teamId }
    };
    setEditRequests([req, ...(editRequests || [])]);
    showToast(`✅ تم إرسال طلب إضافة ${name.trim()} للأدمن`, "success");
    addNotif(`📋 طلب إضافة جديد: ${name.trim()} (${coach.name})`, "info");
    setName(""); setBelt("أبيض"); setSubType("ابيض حتي بني 2");
    setBirthdate(""); setJoinDate(getToday()); setMedical(""); setWeight(""); setHeight(""); setPhone("");
    setOpen(false);
  };

  const myPending  = (editRequests || []).filter(r => r.type === "addPlayer" && r.coachId === coach.id && r.status === "pending");
  const myApproved = (editRequests || []).filter(r => r.type === "addPlayer" && r.coachId === coach.id && r.status === "approved").slice(0, 5);
  const myRejected = (editRequests || []).filter(r => r.type === "addPlayer" && r.coachId === coach.id && r.status === "rejected").slice(0, 5);

  return (
    <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>
          ➕ طلب إضافة لاعب جديد
          {myPending.length > 0 && <span className="badge badge-blue" style={{ marginRight: 8, fontSize: 11 }}>{myPending.length} منتظر</span>}
        </div>
        <button onClick={() => setOpen(!open)} className="btn btn-sm btn-primary">{open ? "إغلاق ▲" : "طلب ▼"}</button>
      </div>

      {open && (
        <div style={{ marginTop: 14 }}>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>اسم اللاعب *</label>
            <input className="input-field" placeholder="الاسم كاملاً" value={name} onChange={e => setName(e.target.value)} />
          </div>
          {myTeams.length > 1 && (
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🥋 الفرقة</label>
              <select className="input-field" value={teamId} onChange={e => setTeamId(Number(e.target.value))}>
                {myTeams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
            </div>
          )}
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>الحزام</label>
              <select className="input-field" value={belt} onChange={e => setBelt(e.target.value)}>
                {BELTS.map(b => <option key={b.label} value={b.label}>{b.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>نوع الاشتراك</label>
              <select className="input-field" value={subType} onChange={e => setSubType(e.target.value)}>
                {SUB_TYPES.map(s => <option key={s.label} value={s.label}>{s.icon} {s.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>🎂 تاريخ الميلاد</label>
              <input type="date" className="input-field" value={birthdate} onChange={e => setBirthdate(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الانضمام</label>
              <input type="date" className="input-field" value={joinDate} onChange={e => setJoinDate(e.target.value)} />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>⚖️ الوزن (كجم)</label>
              <input type="number" className="input-field" placeholder="65" value={weight} onChange={e => setWeight(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📏 الطول (سم)</label>
              <input type="number" className="input-field" placeholder="170" value={height} onChange={e => setHeight(e.target.value)} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📞 تليفون ولي الأمر</label>
            <input className="input-field" placeholder="01xxxxxxxxx" value={phone} onChange={e => setPhone(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>📝 ملاحظة طبية</label>
            <input className="input-field" placeholder="إصابة / حالة خاصة..." value={medical} onChange={e => setMedical(e.target.value)} />
          </div>
          <button onClick={submit} className="btn btn-primary btn-full" style={{ marginTop: 4 }}>📤 إرسال الطلب للأدمن</button>
        </div>
      )}

      {/* طلبات منتظرة */}
      {myPending.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: "var(--yellow)", fontWeight: 700, marginBottom: 6 }}>⏳ منتظرة موافقة الأدمن</div>
          {myPending.map(r => (
            <div key={r.id} style={{ fontSize: 12, padding: "6px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
              <span>👤 <b>{r.playerData?.name}</b> — {r.playerData?.belt}</span>
              <span style={{ fontSize: 10, color: "var(--muted)" }}>{r.date}</span>
            </div>
          ))}
        </div>
      )}

      {/* موافق عليها */}
      {myApproved.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700, marginBottom: 6 }}>✅ تمت الموافقة</div>
          {myApproved.map(r => (
            <div key={r.id} style={{ fontSize: 11, padding: "5px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--muted2)" }}>👤 {r.playerData?.name}</span>
              <span className="badge badge-green" style={{ fontSize: 10 }}>✅ مضاف</span>
            </div>
          ))}
        </div>
      )}

      {/* مرفوضة */}
      {myRejected.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: "var(--red)", fontWeight: 700, marginBottom: 6 }}>❌ مرفوضة</div>
          {myRejected.map(r => (
            <div key={r.id} style={{ fontSize: 11, padding: "5px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--muted2)" }}>👤 {r.playerData?.name}</span>
              <span className="badge badge-red" style={{ fontSize: 10 }}>❌ مرفوض</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────── CoachEditRequest (المدرب يطلب تعديل) ───────────
function CoachEditRequest({ coach, myPlayers, playerDetails, editRequests, setEditRequests }) {
  const [open, setOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState("");
  const [field, setField] = useState("belt");
  const [newValue, setNewValue] = useState("");
  const [note, setNote] = useState("");

  const myTeams = getCoachTeams(coach);
  const FIELDS = [
    { key: "belt",      label: "الحزام",         type: "belt" },
    { key: "subType",   label: "نوع الاشتراك",   type: "subType" },
    { key: "birthdate", label: "تاريخ الميلاد",  type: "date" },
    { key: "weight",    label: "الوزن",           type: "number" },
    { key: "height",    label: "الطول",           type: "number" },
    { key: "medical",   label: "ملاحظة طبية",    type: "text" },
    { key: "name",      label: "الاسم",           type: "text" },
    ...(myTeams.length > 1 ? [{ key: "teamId", label: "الفرقة", type: "team" }] : []),
  ];

  const currentField = FIELDS.find(f => f.key === field);
  const pd = playerDetails[selectedPlayer] || {};
  const player = myPlayers.find(p => String(p.id) === String(selectedPlayer));
  const currentTeamId = pd.teamId !== undefined ? pd.teamId : myTeams[0]?.id;
  const currentTeamName = myTeams.find(t => String(t.id) === String(currentTeamId))?.name || "—";

  const submit = () => {
    if (!selectedPlayer || !newValue.trim()) { showToast("اختر اللاعب وادخل القيمة الجديدة", "error"); return; }
    const isTeamField = field === "teamId";
    const req = {
      id: Date.now(),
      coachId: coach.id,
      coachName: coach.name,
      playerId: Number(selectedPlayer),
      playerName: player?.name || "",
      field,
      fieldLabel: currentField?.label || field,
      oldValue: isTeamField ? String(currentTeamId) : (pd[field] || ""),
      newValue: newValue.trim(),
      oldValueLabel: isTeamField ? currentTeamName : null,
      newValueLabel: isTeamField ? (myTeams.find(t => String(t.id) === String(newValue.trim()))?.name || newValue.trim()) : null,
      note: note.trim(),
      status: "pending",
      date: getToday(),
      time: new Date().toLocaleTimeString("ar-EG"),
    };
    setEditRequests([req, ...(editRequests || [])]);
    showToast("تم إرسال طلب التعديل للأدمن ✅", "success");
    addNotif(`✏️ طلب تعديل: ${player?.name || ""} (${coach.name})`, "info");
    setSelectedPlayer(""); setField("belt"); setNewValue(""); setNote(""); setOpen(false);
  };

  const myPending = (editRequests || []).filter(r => r.coachId === coach.id && r.status === "pending");
  const myDone    = (editRequests || []).filter(r => r.coachId === coach.id && r.status !== "pending").slice(0, 5);

  return (
    <div className="card" style={{ marginBottom: 14, borderColor: "var(--accent2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>
          ✏️ طلب تعديل بيانات لاعب
          {myPending.length > 0 && <span className="badge badge-blue" style={{ marginRight: 8, fontSize: 11 }}>{myPending.length} منتظر</span>}
        </div>
        <button onClick={() => setOpen(!open)} className="btn btn-sm btn-ghost">{open ? "إغلاق ▲" : "طلب ▼"}</button>
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>اللاعب</label>
            <select className="input-field" value={selectedPlayer} onChange={e => setSelectedPlayer(e.target.value)}>
              <option value="">اختر اللاعب</option>
              {myPlayers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>البيان المراد تعديله</label>
            <select className="input-field" value={field} onChange={e => { setField(e.target.value); setNewValue(""); }}>
              {FIELDS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          </div>
          {selectedPlayer && (
            <div style={{ fontSize: 11, color: "var(--muted)", background: "var(--surface2)", borderRadius: 8, padding: "6px 10px", marginBottom: 8 }}>
              القيمة الحالية: <span style={{ color: "var(--accent2)", fontWeight: 700 }}>{field === "teamId" ? currentTeamName : (pd[field] || "—")}</span>
            </div>
          )}
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>القيمة الجديدة</label>
            {currentField?.type === "belt" ? (
              <select className="input-field" value={newValue} onChange={e => setNewValue(e.target.value)}>
                <option value="">اختر الحزام</option>
                {BELTS.map(b => <option key={b.label} value={b.label}>{b.label}</option>)}
              </select>
            ) : currentField?.type === "subType" ? (
              <select className="input-field" value={newValue} onChange={e => setNewValue(e.target.value)}>
                <option value="">اختر الاشتراك</option>
                {SUB_TYPES.map(s => <option key={s.label} value={s.label}>{s.icon} {s.label}</option>)}
              </select>
            ) : currentField?.type === "team" ? (
              <select className="input-field" value={newValue} onChange={e => setNewValue(e.target.value)}>
                <option value="">اختر الفرقة</option>
                {myTeams.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
            ) : currentField?.type === "date" ? (
              <input type="date" className="input-field" value={newValue} onChange={e => setNewValue(e.target.value)} />
            ) : currentField?.type === "number" ? (
              <input type="number" className="input-field" placeholder="أدخل القيمة" value={newValue} onChange={e => setNewValue(e.target.value)} />
            ) : (
              <input className="input-field" placeholder="أدخل القيمة الجديدة" value={newValue} onChange={e => setNewValue(e.target.value)} />
            )}
          </div>
          <div>
            <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>ملاحظة (اختياري)</label>
            <input className="input-field" placeholder="سبب التعديل..." value={note} onChange={e => setNote(e.target.value)} />
          </div>
          <button onClick={submit} className="btn btn-primary btn-full">📤 إرسال الطلب</button>
        </div>
      )}

      {/* الطلبات المنتظرة */}
      {myPending.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: "var(--yellow)", fontWeight: 700, marginBottom: 6 }}>⏳ طلبات منتظرة موافقة الأدمن</div>
          {myPending.map(r => (
            <div key={r.id} style={{ fontSize: 12, padding: "6px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
              <span><b>{r.playerName}</b> — {r.fieldLabel}: <span style={{ color: "var(--accent)" }}>{r.newValueLabel || r.newValue}</span></span>
              <span style={{ fontSize: 10, color: "var(--muted)" }}>{r.date}</span>
            </div>
          ))}
        </div>
      )}

      {/* آخر الطلبات المنتهية */}
      {myDone.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: "var(--muted2)", fontWeight: 700, marginBottom: 6 }}>📋 آخر الطلبات</div>
          {myDone.map(r => (
            <div key={r.id} style={{ fontSize: 11, padding: "5px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--muted2)" }}><b>{r.playerName}</b> — {r.fieldLabel}</span>
              <span className={`badge ${r.status === "approved" ? "badge-green" : "badge-red"}`} style={{ fontSize: 10 }}>
                {r.status === "approved" ? "✅ موافق" : "❌ مرفوض"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────── AdminEditRequests (الأدمن يشوف ويوافق على الطلبات) ───────────
function AdminEditRequests({ editRequests, setEditRequests, players, setPlayers, playerDetails, setPlayerDetails, coaches = [], setCoaches = () => {} }) {
  const [tab, setTab] = useState("add");

  const addPending   = (editRequests || []).filter(r => r.type === "addPlayer"      && r.status === "pending");
  const editPending  = (editRequests || []).filter(r => r.type !== "addPlayer" && r.type !== "resetPassword" && r.status === "pending");
  const passPending  = (editRequests || []).filter(r => r.type === "resetPassword"  && r.status === "pending");
  const addResolved  = (editRequests || []).filter(r => r.type === "addPlayer"      && r.status !== "pending");
  const editResolved = (editRequests || []).filter(r => r.type !== "addPlayer" && r.type !== "resetPassword" && r.status !== "pending");
  const passResolved = (editRequests || []).filter(r => r.type === "resetPassword"  && r.status !== "pending");

  const totalPending = addPending.length + editPending.length;

  const approveAdd = (req) => {
    const newId = Date.now();
    setPlayers([...players, { id: newId, name: req.playerData.name, coachId: Number(req.coachId) }]);
    const { name, ...details } = req.playerData;
    setPlayerDetails({ ...playerDetails, [newId]: details });
    setEditRequests((editRequests || []).map(r => r.id === req.id ? { ...r, status: "approved", resolvedDate: getToday() } : r));
    showToast(`✅ تم إضافة ${req.playerData.name} لفريق ${req.coachName}`, "success");
    addNotif(`✅ تمت الموافقة على إضافة ${req.playerData.name}`, "success");
  };

  const approvePassReset = (req) => {
    setCoaches(coaches.map(c => c.id === req.coachId ? { ...c, password: req.newPassword } : c));
    setEditRequests((editRequests||[]).map(r => r.id === req.id ? { ...r, status: "approved", resolvedDate: getToday() } : r));
    addNotif(`✅ تم تغيير باسورد ${req.coachName}`, "success");
    showToast(`✅ تم تغيير باسورد ${req.coachName}`, "success");
  };

  const approveEdit = (req) => {
    if (req.field === "name") {
      setPlayers(players.map(p => p.id === req.playerId ? { ...p, name: req.newValue } : p));
    } else {
      const pd = playerDetails[req.playerId] || {};
      const extra = req.field === "belt"
        ? { beltHistory: [...(pd.beltHistory || []), { belt: req.newValue, date: getToday() }] }
        : req.field === "teamId"
          ? {}
          : {};
      const newVal = req.field === "teamId" ? Number(req.newValue) : req.newValue;
      setPlayerDetails({ ...playerDetails, [req.playerId]: { ...pd, [req.field]: newVal, ...extra } });
    }
    setEditRequests((editRequests || []).map(r => r.id === req.id ? { ...r, status: "approved", resolvedDate: getToday() } : r));
    showToast(`✅ تم تطبيق تعديل ${req.playerName} — ${req.fieldLabel}`, "success");
  };

  const reject = (req) => {
    setEditRequests((editRequests || []).map(r => r.id === req.id ? { ...r, status: "rejected", resolvedDate: getToday() } : r));
    showToast(`❌ تم رفض الطلب`, "info");
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontWeight: 800, fontSize: 15, color: "var(--accent2)" }}>📋 طلبات المدربين</div>
        {totalPending > 0 && <span className="badge badge-red">{totalPending} جديد</span>}
      </div>

      <div className="tab-bar">
        {[
          ["add",  `➕ إضافة لاعبين${addPending.length > 0 ? ` (${addPending.length})` : ""}`],
          ["edit", `✏️ تعديل بيانات${editPending.length > 0 ? ` (${editPending.length})` : ""}`],
          ["pass", `🔐 باسورد${passPending.length > 0 ? ` (${passPending.length})` : ""}`],
        ].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab === k ? "active" : ""}`}>{l}</button>
        ))}
      </div>

      {/* ───── تبويب إضافة لاعبين ───── */}
      {tab === "add" && (
        <div>
          {addPending.length === 0 && addResolved.length === 0 && (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد طلبات إضافة ✅</div>
          )}

          {addPending.map(r => {
            const d = r.playerData || {};
            const coachObj = coaches.find(c => c.id === r.coachId);
            const coachName = coachObj?.name || r.coachName;
            const coachTeams = coachObj ? getCoachTeams(coachObj) : [];
            const teamName = coachTeams.length > 1 ? (coachTeams.find(tm => String(tm.id) === String(d.teamId))?.name || coachTeams[0]?.name) : null;
            return (
              <div key={r.id} className="card" style={{ marginBottom: 12, borderColor: "var(--yellow)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>👤 {d.name}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>🥋 {coachName} · {r.date}</div>
                  </div>
                  <span className="badge badge-blue">⏳ منتظر</span>
                </div>
                {/* بيانات اللاعب */}
                <div style={{ background: "var(--surface2)", borderRadius: 10, padding: "10px 12px", marginBottom: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 16px", fontSize: 12 }}>
                  {teamName && <span>🏷️ الفرقة: <b>{teamName}</b></span>}
                  {d.belt     && <span>🥋 الحزام: <b>{d.belt}</b></span>}
                  {d.subType  && <span>📋 الاشتراك: <b>{d.subType}</b></span>}
                  {d.birthdate&& <span>🎂 الميلاد: <b>{formatDate(d.birthdate)}</b></span>}
                  {d.joinDate && <span>📅 الانضمام: <b>{formatDate(d.joinDate)}</b></span>}
                  {d.weight   && <span>⚖️ الوزن: <b>{d.weight} كجم</b></span>}
                  {d.height   && <span>📏 الطول: <b>{d.height} سم</b></span>}
                  {d.phone    && <span>📞 التليفون: <b>{d.phone}</b></span>}
                  {d.medical  && <span style={{ gridColumn: "1/-1" }}>📝 طبي: <b>{d.medical}</b></span>}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => approveAdd(r)} className="btn btn-primary" style={{ flex: 1 }}>✅ موافقة وإضافة اللاعب</button>
                  <button onClick={() => reject(r)} className="btn btn-red" style={{ flex: 1 }}>❌ رفض</button>
                </div>
              </div>
            );
          })}

          {addResolved.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: "var(--muted2)", marginBottom: 8 }}>📂 السابقة ({addResolved.length})</div>
              {addResolved.slice(0, 15).map(r => (
                <div key={r.id} className="player-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px" }}>
                  <div>
                    <span style={{ fontWeight: 700 }}>👤 {r.playerData?.name}</span>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>🥋 {r.coachName} · {r.date}</div>
                  </div>
                  <span className={`badge ${r.status === "approved" ? "badge-green" : "badge-red"}`}>
                    {r.status === "approved" ? "✅ مضاف" : "❌ مرفوض"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ───── تبويب تعديل بيانات ───── */}
      {tab === "edit" && (
        <div>
          {editPending.length === 0 && editResolved.length === 0 && (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد طلبات تعديل ✅</div>
          )}

          {editPending.map(r => (
            <div key={r.id} className="card" style={{ marginBottom: 10, borderColor: "var(--yellow)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{r.playerName}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>المدرب: {r.coachName} · {r.date}</div>
                </div>
                <span className="badge badge-blue">⏳ منتظر</span>
              </div>
              <div style={{ background: "var(--surface2)", borderRadius: 10, padding: "8px 12px", marginBottom: 10 }}>
                <div style={{ fontSize: 12, marginBottom: 4 }}>
                  <span style={{ color: "var(--muted)" }}>{r.fieldLabel}: </span>
                  <span style={{ color: "var(--red)", textDecoration: "line-through", marginLeft: 6 }}>{r.oldValueLabel || r.oldValue || "—"}</span>
                  <span style={{ color: "var(--muted)", margin: "0 6px" }}>←</span>
                  <span style={{ color: "var(--accent)", fontWeight: 800 }}>{r.newValueLabel || r.newValue}</span>
                </div>
                {r.note && <div style={{ fontSize: 11, color: "var(--muted2)" }}>📝 {r.note}</div>}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => approveEdit(r)} className="btn btn-primary" style={{ flex: 1 }}>✅ موافقة وتطبيق</button>
                <button onClick={() => reject(r)} className="btn btn-red" style={{ flex: 1 }}>❌ رفض</button>
              </div>
            </div>
          ))}

          {editResolved.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: "var(--muted2)", marginBottom: 8 }}>📂 السابقة ({editResolved.length})</div>
              {editResolved.slice(0, 15).map(r => (
                <div key={r.id} className="player-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px" }}>
                  <div>
                    <span style={{ fontWeight: 700 }}>{r.playerName}</span>
                    <span style={{ fontSize: 11, color: "var(--muted)", marginRight: 8 }}>{r.fieldLabel}: <span style={{ color: "var(--accent2)" }}>{r.newValueLabel || r.newValue}</span></span>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>{r.coachName} · {r.date}</div>
                  </div>
                  <span className={`badge ${r.status === "approved" ? "badge-green" : "badge-red"}`}>
                    {r.status === "approved" ? "✅ موافق" : "❌ مرفوض"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ───── تبويب طلبات الباسورد ───── */}
      {tab === "pass" && (
        <div>
          {passPending.length === 0 && passResolved.length === 0 && (
            <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا توجد طلبات تغيير باسورد ✅</div>
          )}

          {passPending.map(r => (
            <div key={r.id} className="card" style={{ marginBottom: 10, borderColor: "rgba(100,150,255,0.4)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>🔐 {r.coachName}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{r.date} · {r.time}</div>
                </div>
                <span className="badge badge-blue">⏳ منتظر</span>
              </div>
              <div style={{ background: "var(--surface2)", borderRadius: 10, padding: "8px 12px", marginBottom: 10 }}>
                <div style={{ fontSize: 12 }}>
                  <span style={{ color: "var(--muted)" }}>الباسورد الجديد المقترح: </span>
                  <span style={{ color: "var(--accent)", fontWeight: 800 }}>{r.newPassword}</span>
                </div>
                {r.note && <div style={{ fontSize: 11, color: "var(--muted2)", marginTop: 4 }}>📝 {r.note}</div>}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => approvePassReset(r)} className="btn btn-primary" style={{ flex: 1 }}>✅ موافقة وتطبيق</button>
                <button onClick={() => reject(r)} className="btn btn-red" style={{ flex: 1 }}>❌ رفض</button>
              </div>
            </div>
          ))}

          {passResolved.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: "var(--muted2)", marginBottom: 8 }}>📂 السابقة</div>
              {passResolved.slice(0, 10).map(r => (
                <div key={r.id} className="player-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px" }}>
                  <div>
                    <span style={{ fontWeight: 700 }}>🔐 {r.coachName}</span>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>{r.date}</div>
                  </div>
                  <span className={`badge ${r.status === "approved" ? "badge-green" : "badge-red"}`}>
                    {r.status === "approved" ? "✅ مُغيَّر" : "❌ مرفوض"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChangePassword({ coach, coaches, setCoaches }) {
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);

  const handleChange = () => {
    if (oldPass !== coach.password) return showToast("كلمة المرور القديمة غلط ❌", "error");
    if (newPass.length < 4) return showToast("كلمة المرور الجديدة أقل من 4 أرقام", "error");
    if (newPass !== confirm) return showToast("كلمة المرور الجديدة مش متطابقة ❌", "error");
    setCoaches(coaches.map(c => c.id === coach.id ? { ...c, password: newPass } : c));
    showToast("تم تغيير كلمة المرور بنجاح ✅", "success");
    setOldPass(""); setNewPass(""); setConfirm(""); setShow(false);
  };

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>🔐 تغيير كلمة المرور</div>
        <button onClick={() => setShow(!show)} className="btn btn-ghost btn-sm">{show ? "إغلاق" : "تغيير"}</button>
      </div>
      {show && (
        <div style={{ marginTop: 12 }}>
          <input className="input-field" type="password" placeholder="كلمة المرور القديمة" value={oldPass} onChange={e => setOldPass(e.target.value)} />
          <input className="input-field" type="password" placeholder="كلمة المرور الجديدة" value={newPass} onChange={e => setNewPass(e.target.value)} />
          <input className="input-field" type="password" placeholder="تأكيد كلمة المرور" value={confirm} onChange={e => setConfirm(e.target.value)} />
          <button onClick={handleChange} className="btn btn-primary btn-full">💾 حفظ</button>
        </div>
      )}
    </div>
  );
}


// ─────────── CoachForgotPassword (المدرب يطلب reset الباسورد) ───────────
function CoachForgotPassword({ coach, editRequests, setEditRequests }) {
  const [open, setOpen] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [note, setNote] = useState("");

  const hasPendingReset = (editRequests||[]).some(r => r.type==="resetPassword" && r.coachId===coach.id && r.status==="pending");
  const lastApproved = (editRequests||[]).find(r => r.type==="resetPassword" && r.coachId===coach.id && r.status==="approved");

  const submit = () => {
    if (!newPass || newPass.length < 4) { showToast("كلمة المرور الجديدة أقل من 4 أحرف", "error"); return; }
    const req = {
      id: Date.now(),
      type: "resetPassword",
      coachId: coach.id,
      coachName: coach.name,
      newPassword: newPass,
      note: note.trim(),
      status: "pending",
      date: getToday(),
      time: new Date().toLocaleTimeString("ar-EG"),
    };
    setEditRequests([req, ...(editRequests||[])]);
    addNotif(`🔐 طلب تغيير باسورد: ${coach.name}`, "info");
    showToast("✅ تم إرسال طلب تغيير الباسورد للأدمن", "success");
    setNewPass(""); setNote(""); setOpen(false);
  };

  return (
    <div className="card" style={{ marginBottom: 14, borderColor: "rgba(100,150,255,0.3)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>🔑 نسيت الباسورد؟</div>
        {!hasPendingReset && <button onClick={() => setOpen(!open)} className="btn btn-ghost btn-sm">{open ? "إغلاق" : "طلب تغيير"}</button>}
      </div>
      {hasPendingReset && (
        <div style={{ fontSize: 13, color: "var(--yellow)", marginTop: 6 }}>⏳ طلبك منتظر موافقة الأدمن</div>
      )}
      {lastApproved && (
        <div style={{ fontSize: 13, color: "var(--accent)", marginTop: 6 }}>✅ تم تغيير الباسورد — يمكنك الدخول بالباسورد الجديد الآن</div>
      )}
      {open && !hasPendingReset && (
        <div style={{ marginTop: 12 }}>
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>كلمة المرور الجديدة المقترحة</label>
          <input className="input-field" type="password" placeholder="أدخل الباسورد الجديد" value={newPass} onChange={e => setNewPass(e.target.value)} />
          <label style={{ fontSize: 11, color: "var(--muted)", display: "block", marginBottom: 4 }}>ملاحظة للأدمن (اختياري)</label>
          <input className="input-field" placeholder="مثال: نسيت الباسورد القديم" value={note} onChange={e => setNote(e.target.value)} />
          <button onClick={submit} className="btn btn-primary btn-full">📤 إرسال طلب التغيير</button>
        </div>
      )}
    </div>
  );
}

// ─────────── Admin: الموافقة على طلبات reset الباسورد ───────────
// (مدمجة في AdminEditRequests — نضيف تبويب "🔐 باسورد")

// ─────────── تقويم التدريبات المحسّن ───────────
function ClubCalendar({ events, trainingSettings, coaches, coachId, teamId }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const today = new Date();
  const DAYS_AR_SHORT = ["أح","إث","ثل","أر","خم","جم","سب"];
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const isCoachView = coachId !== undefined && coachId !== null;

  const isTrainingDay = (dayNum) => {
    const dayIdx = new Date(year, month, dayNum).getDay();
    if (isCoachView) {
      return trainingSettings?.[getScheduleKey(coachId, teamId)]?.days?.includes(dayIdx) || false;
    }
    return coaches.filter(c => !c.isAdmin).some(c =>
      getCoachTeams(c).some(tm => trainingSettings?.[getScheduleKey(c.id, tm.id)]?.days?.includes(dayIdx))
    );
  };

  const getEventsForDay = (dayNum) => {
    const dateStr = `${year}-${String(month+1).padStart(2,"0")}-${String(dayNum).padStart(2,"0")}`;
    return events.filter(e => e.date === dateStr || (e.endDate && e.date <= dateStr && e.endDate >= dateStr));
  };

  // كل (مدرب + فرقة) عندهم تدريب في اليوم ده - يُستخدم في عرض الأدمن فقط
  const getTrainingTeams = (dayNum) => {
    if (isCoachView) return [];
    const dayIdx = new Date(year, month, dayNum).getDay();
    const result = [];
    coaches.filter(c => !c.isAdmin).forEach(c => {
      const cTeams = getCoachTeams(c);
      cTeams.forEach(tm => {
        const sch = trainingSettings?.[getScheduleKey(c.id, tm.id)];
        if (sch?.days?.includes(dayIdx)) result.push({ coach: c, team: tm, multi: cTeams.length > 1, sched: sch, dayIdx });
      });
    });
    return result;
  };

  const cells = [];
  for (let i = 0; i < new Date(year, month, 1).getDay(); i++) cells.push(null);
  for (let d = 1; d <= new Date(year, month+1, 0).getDate(); d++) cells.push(d);

  const selEvs = selectedDay ? getEventsForDay(selectedDay) : [];
  const selTeams = selectedDay ? getTrainingTeams(selectedDay) : [];
  const selTraining = selectedDay ? isTrainingDay(selectedDay) : false;
  const selDayIdx = selectedDay ? new Date(year, month, selectedDay).getDay() : null;
  const selCoachSession = (isCoachView && selectedDay) ? trainingSettings?.[getScheduleKey(coachId, teamId)]?.sessions?.[selDayIdx] : null;

  return (
    <div>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <button onClick={() => { setCurrentDate(new Date(year, month-1, 1)); setSelectedDay(null); }} className="btn btn-ghost btn-sm">◀</button>
          <div style={{ fontWeight: 800, fontSize: 15 }}>📅 {MONTHS_AR[month]} {year}</div>
          <button onClick={() => { setCurrentDate(new Date(year, month+1, 1)); setSelectedDay(null); }} className="btn btn-ghost btn-sm">▶</button>
        </div>

        {/* أيام الأسبوع */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2, marginBottom: 4 }}>
          {DAYS_AR_SHORT.map(d => <div key={d} style={{ textAlign: "center", fontSize: 11, color: "var(--muted)", fontWeight: 700, padding: "4px 0" }}>{d}</div>)}
        </div>

        {/* الخلايا */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 3 }}>
          {cells.map((day, i) => {
            if (!day) return <div key={i} />;
            const isToday   = day===today.getDate() && month===today.getMonth() && year===today.getFullYear();
            const training  = isTrainingDay(day);
            const dayEvents = getEventsForDay(day);
            const hasTournament = dayEvents.some(e => e.type==="tournament");
            const hasExam   = dayEvents.some(e => e.type==="exam");
            const isSelected = selectedDay === day;
            return (
              <div key={i} onClick={() => setSelectedDay(isSelected ? null : day)}
                style={{
                  minHeight: 42, borderRadius: 8, cursor: "pointer", padding: "4px 2px",
                  textAlign: "center", position: "relative", userSelect: "none",
                  background: isSelected ? "var(--accent2)" : isToday ? "var(--accent)" : hasTournament ? "rgba(201,168,76,0.2)" : hasExam ? "rgba(100,180,255,0.15)" : training ? "rgba(0,212,170,0.1)" : "var(--surface2)",
                  border: `1px solid ${isSelected ? "var(--accent2)" : isToday ? "var(--accent)" : hasTournament ? "var(--yellow)" : hasExam ? "var(--accent2)" : training ? "rgba(0,212,170,0.3)" : "transparent"}`,
                  color: isToday || isSelected ? "white" : "var(--text)",
                  transition: "all 0.15s"
                }}>
                <div style={{ fontWeight: isToday ? 900 : 700, fontSize: 13 }}>{day}</div>
                <div style={{ display: "flex", justifyContent: "center", gap: 1, flexWrap: "wrap", marginTop: 2 }}>
                  {training && !hasTournament && <span style={{ fontSize: 8 }}>🥋</span>}
                  {hasTournament && <span style={{ fontSize: 8 }}>🏆</span>}
                  {hasExam && !hasTournament && <span style={{ fontSize: 8 }}>🎓</span>}
                </div>
              </div>
            );
          })}
        </div>

        {/* مفتاح الألوان */}
        <div style={{ display: "flex", gap: 12, marginTop: 12, fontSize: 11, flexWrap: "wrap" }}>
          <span>🥋 تدريب</span>
          <span>🏆 بطولة</span>
          <span>🎓 اختبار</span>
          <span style={{ color: "var(--accent)" }}>● اليوم</span>
        </div>
      </div>

      {/* تفاصيل اليوم المختار */}
      {selectedDay && (
        <div className="card" style={{ marginTop: 10, borderColor: "var(--accent2)" }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>
            📅 {selectedDay} {MONTHS_AR[month]} {year}
          </div>

          {/* عرض المدرب: جدول الفرقة المختارة فقط */}
          {isCoachView && selTraining && (
            <div style={{ fontSize: 13, color: "var(--accent)", marginBottom: 8, display: "flex", gap: 10, alignItems: "center" }}>
              <span>🥋 يوم تدريب</span>
              {selCoachSession?.startHour !== undefined && <span style={{ color: "var(--accent2)" }}>⏰ {selCoachSession.startHour}:00</span>}
              {selCoachSession?.duration && <span style={{ color: "var(--muted)" }}>{selCoachSession.duration} دقيقة</span>}
            </div>
          )}

          {/* عرض الأدمن: كل مدرب وفرقه اللي عندهم تدريب */}
          {!isCoachView && selTeams.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>المدربون والفرق اليوم:</div>
              {selTeams.map(t => {
                const session = t.sched?.sessions?.[t.dayIdx];
                return (
                  <div key={`${t.coach.id}_${t.team.id}`} style={{ fontSize: 13, padding: "4px 0", display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700 }}>🥋 {t.coach.name}{t.multi ? ` — ${t.team.name}` : ""}</span>
                    {session?.startHour !== undefined && <span style={{ color: "var(--accent2)" }}>⏰ {session.startHour}:00</span>}
                    {session?.duration && <span style={{ color: "var(--muted)" }}>{session.duration} دقيقة</span>}
                  </div>
                );
              })}
            </div>
          )}

          {selEvs.length > 0 && (
            <div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>الفعاليات:</div>
              {selEvs.map(ev => (
                <div key={ev.id} style={{ fontSize: 13, padding: "6px 10px", background: "var(--surface2)", borderRadius: 8, marginBottom: 6 }}>
                  <span style={{ fontWeight: 700 }}>{ev.type==="tournament"?"🏆":ev.type==="exam"?"🎓":"🎯"} {ev.name}</span>
                  {ev.location && <span style={{ fontSize: 11, color: "var(--muted)", marginRight: 8 }}>📍 {ev.location}</span>}
                  {(ev.registrations||[]).length > 0 && <div style={{ fontSize: 11, color: "var(--accent)" }}>{(ev.registrations||[]).length} مشارك مسجّل</div>}
                </div>
              ))}
            </div>
          )}
          {!selTraining && selTeams.length === 0 && selEvs.length === 0 && (
            <div style={{ color: "var(--muted2)", fontSize: 13 }}>لا توجد تدريبات أو فعاليات هذا اليوم</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────── نظام الرسائل الداخلية ───────────
function InternalMessages({ user, coaches, messages, setMessages }) {
  const [newMsg, setNewMsg] = useState("");
  const [toCoach, setToCoach] = useState("");
  const myMessages = messages.filter(m => m.to === String(user.id) || (user.isAdmin && m.toAdmin));
  const unread = myMessages.filter(m => !m.read).length;

  const send = () => {
    if (!newMsg.trim()) return showToast("اكتب رسالة أولاً", "error");
    const target = user.isAdmin ? toCoach : "admin";
    const msg = {
      id: Date.now(), from: String(user.id), fromName: user.name,
      to: target, toAdmin: target === "admin",
      text: newMsg, time: new Date().toLocaleString("ar-EG"), read: false
    };
    setMessages([...messages, msg]);
    showToast("تم إرسال الرسالة ✅", "success");
    setNewMsg(""); setToCoach("");
  };

  const markRead = (msgId) => setMessages(messages.map(m => m.id === msgId ? { ...m, read: true } : m));

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <div className="section-title" style={{ margin: 0 }}>💬 الرسائل الداخلية</div>
        {unread > 0 && <span className="badge badge-red">{unread} جديد</span>}
      </div>

      {/* إرسال رسالة */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 14 }}>📤 رسالة جديدة</div>
        {user.isAdmin && (
          <select className="input-field" value={toCoach} onChange={e => setToCoach(e.target.value)}>
            <option value="">اختر المدرب</option>
            {coaches.filter(c => !c.isAdmin).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
          </select>
        )}
        <textarea className="input-field" style={{ height: 70, resize: "none" }} placeholder="اكتب رسالتك..." value={newMsg} onChange={e => setNewMsg(e.target.value)} />
        <button onClick={send} className="btn btn-primary btn-full">📤 إرسال</button>
      </div>

      {/* الرسائل الواردة */}
      <div className="section-title">📥 الرسائل الواردة</div>
      {myMessages.length === 0 && <div style={{ color: "var(--muted)", textAlign: "center", padding: 20 }}>لا توجد رسائل</div>}
      {myMessages.sort((a,b) => b.id - a.id).map(m => (
        <div key={m.id} className="player-row" style={{ borderRight: `4px solid ${m.read ? "var(--border)" : "var(--accent2)"}` }} onClick={() => markRead(m.id)}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>من: {m.fromName}</div>
            {!m.read && <span className="badge badge-blue">جديد</span>}
          </div>
          <div style={{ fontSize: 13, margin: "6px 0" }}>{m.text}</div>
          <div style={{ fontSize: 11, color: "var(--muted)" }}>🕐 {m.time}</div>
        </div>
      ))}
    </div>
  );
}

// ─────────── التقييم الأسبوعي ───────────
function WeeklyRating({ myPlayers, playerDetails, setPlayerDetails, coachName }) {
  const weekKey = `week_${Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000))}`;
  return (
    <div>
      <div className="section-title">⭐ التقييم الأسبوعي</div>
      {myPlayers.map(p => {
        const pd = playerDetails[p.id] || {};
        const ratings = pd.weeklyRatings || {};
        const currentRating = ratings[weekKey] || { stars: 0, note: "" };
        return (
          <div key={p.id} className="card" style={{ padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              <div style={{ display: "flex", gap: 2 }}>
                {[1,2,3,4,5].map(star => (
                  <span key={star} onClick={() => {
                    const newRatings = { ...ratings, [weekKey]: { ...currentRating, stars: star } };
                    setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, weeklyRatings: newRatings } });
                    showToast(`تم تقييم ${p.name} بـ ${star} نجوم`, "success");
                  }} style={{ fontSize: 22, cursor: "pointer", color: star <= currentRating.stars ? "var(--yellow)" : "var(--border2)" }}>★</span>
                ))}
              </div>
            </div>
            <input className="input-field" style={{ marginBottom: 0, fontSize: 12 }}
              placeholder="ملاحظة أسبوعية..." value={currentRating.note}
              onChange={e => {
                const newRatings = { ...ratings, [weekKey]: { ...currentRating, note: e.target.value } };
                setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, weeklyRatings: newRatings } });
              }} />
          </div>
        );
      })}
    </div>
  );
}

// ─────────── خطة التدريب ───────────
function TrainingPlan({ coach, trainingPlan, setTrainingPlan }) {
  const DAYS_AR_LOCAL = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
  const today = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState(today);
  const planKey = `${coach.id}_${selectedDay}`;
  const plan = trainingPlan[planKey] || { warmup: "", main: "", cool: "", notes: "" };

  const update = (field, val) => setTrainingPlan({ ...trainingPlan, [planKey]: { ...plan, [field]: val } });

  return (
    <div>
      <div className="section-title">📋 خطة التدريب</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {DAYS_AR_LOCAL.map((d, i) => (
          <button key={i} onClick={() => setSelectedDay(i)}
            className={`btn btn-sm ${selectedDay === i ? "btn-primary" : "btn-ghost"}`}>
            {d}
          </button>
        ))}
      </div>
      <div className="card">
        <div style={{ fontWeight: 800, marginBottom: 12, color: "var(--accent)" }}>📅 {DAYS_AR_LOCAL[selectedDay]}</div>
        {[["warmup", "🔥 الإحماء"], ["main", "💪 التدريب الأساسي"], ["cool", "🧘 التهدئة"], ["notes", "📝 ملاحظات"]].map(([field, label]) => (
          <div key={field} style={{ marginBottom: 10 }}>
            <label style={{ fontSize: 12, color: "var(--muted)", display: "block", marginBottom: 4 }}>{label}</label>
            <textarea className="input-field" style={{ height: 60, resize: "none", marginBottom: 0 }}
              placeholder={`اكتب ${label.replace(/[🔥💪🧘📝]/g, "")}...`}
              value={plan[field]} onChange={e => update(field, e.target.value)} />
          </div>
        ))}
        <button onClick={() => showToast("تم حفظ خطة التدريب ✅", "success")} className="btn btn-primary btn-full">💾 حفظ الخطة</button>
      </div>
    </div>
  );
}

// ─────────── CoachPayments (سداد الاشتراكات الشهرية - مطابق للأصل) ───────────
function CoachPayments({ myPlayers, payments, setPayments, playerDetails, coach }) {
  const [d, setD] = useState(getToday());
  const [receiptNo, setReceiptNo] = useState("");
  const [receiptImg, setReceiptImg] = useState({});
  const [viewReceipt, setViewReceipt] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const getSubPrice = (pId) => {
    const st = SUB_TYPES.find(s => s.label === (playerDetails?.[pId]?.subType));
    return st ? st.price : SUB_TYPES[SUB_TYPES.length-1].price;
  };

  const filtered = myPlayers.filter(p => {
    const nameMatch = p.name.includes(search);
    if (filter === "paid") return nameMatch && payments[p.id]?.paid;
    if (filter === "unpaid") return nameMatch && !payments[p.id]?.paid;
    return nameMatch;
  });


  return (
    <div>
      {/* عارض صورة الإيصال */}
      {viewReceipt && (
        <div onClick={() => setViewReceipt(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <div style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }}>
            <img src={viewReceipt} alt="إيصال" style={{ maxWidth: "100%", maxHeight: "85vh", borderRadius: 12, boxShadow: "0 0 40px rgba(201,168,76,0.3)" }} />
            <button onClick={() => setViewReceipt(null)} className="btn btn-red btn-sm" style={{ position: "absolute", top: -12, left: -12 }}>✕</button>
          </div>
        </div>
      )}

      {/* ملخص */}
      <div className="grid-2" style={{ marginBottom: 12 }}>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--accent),transparent)" }}>
          <div style={{ fontSize: 18 }}>✅</div>
          <div className="stat-value" style={{ color: "var(--accent)", fontSize: 22 }}>{myPlayers.filter(p => payments[p.id]?.paid).length}</div>
          <div className="stat-label">مسددين</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg,var(--red),transparent)" }}>
          <div style={{ fontSize: 18 }}>⏳</div>
          <div className="stat-value" style={{ color: "var(--red)", fontSize: 22 }}>{myPlayers.filter(p => !payments[p.id]?.paid).length}</div>
          <div className="stat-label">غير مسددين</div>
        </div>

      </div>

      <div className="card">
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: 12, color: "var(--muted)", display: "block", marginBottom: 4 }}>📅 تاريخ الدفع</label>
            <input type="date" className="input-field" style={{ marginBottom: 8 }} value={d} onChange={e => setD(e.target.value)} />
            <label style={{ fontSize: 12, color: "var(--muted)", display: "block", marginBottom: 4 }}>🧾 رقم الإيصال</label>
            <input className="input-field" style={{ marginBottom: 0 }} placeholder="مثال: 00123" value={receiptNo} onChange={e => setReceiptNo(e.target.value)} />
          </div>
          <div style={{ textAlign: "center", paddingTop: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "var(--accent)" }}>{myPlayers.filter(p => payments[p.id]?.paid).length}</div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>مسددين</div>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {[["all", "الكل"], ["paid", "مسددين ✅"], ["unpaid", "غير مسددين ❌"]].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`btn btn-sm ${filter === k ? "btn-primary" : "btn-ghost"}`}>{l}</button>
        ))}
      </div>
      <input className="input-field" placeholder="🔍 بحث..." value={search} onChange={e => setSearch(e.target.value)} />

      {filtered.map(p => (
        <div key={p.id} className="player-row">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{p.name}</div>

              {payments[p.id]?.date && <div style={{ fontSize: 11, color: "var(--yellow)", marginTop: 2 }}>📅 آخر دفع: {payments[p.id].date}</div>}
              {payments[p.id]?.receiptNo && <div style={{ fontSize: 11, color: "var(--accent2)", marginTop: 1 }}>🧾 إيصال رقم: {payments[p.id].receiptNo}</div>}

              {/* رفع صورة الإيصال */}
              <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                <input type="file" accept="image/*" id={`receipt_coach_${p.id}`} style={{ display: "none" }}
                  onChange={e => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = ev => {
                      setReceiptImg(prev => ({ ...prev, [p.id]: ev.target.result }));
                      setPayments({ ...payments, [p.id]: { ...payments[p.id], receiptImg: ev.target.result } });
                      showToast("تم رفع صورة الإيصال ✅", "success");
                    };
                    reader.readAsDataURL(file);
                  }} />
                <button onClick={() => document.getElementById(`receipt_coach_${p.id}`).click()}
                  className="btn btn-ghost btn-xs">📸 رفع إيصال</button>
                {payments[p.id]?.receiptImg && (
                  <button onClick={() => setViewReceipt(payments[p.id].receiptImg)}
                    className="btn btn-xs" style={{ background: "rgba(201,168,76,0.15)", color: "var(--gold)", border: "1px solid rgba(201,168,76,0.3)" }}>🧾 عرض</button>
                )}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`badge ${payments[p.id]?.paid ? "badge-green" : "badge-red"}`}>
                {payments[p.id]?.paid ? "مسدد ✅" : "غير مسدد"}
              </span>
              <button onClick={() => {
                const cur = payments[p.id]?.paid;
                const currentHistory = payments[p.id]?.history || [];
                const price = getSubPrice(p.id);
                const newHistory = !cur ? [...currentHistory, { date: d, amount: price, by: coach.name }] : currentHistory;
                setPayments({ ...payments, [p.id]: { paid: !cur, date: !cur ? d : null, history: newHistory, receiptNo: !cur ? receiptNo : null, receiptImg: !cur ? (receiptImg[p.id] || payments[p.id]?.receiptImg || null) : null } });
                showToast(!cur ? `تم تسجيل دفع ${p.name} — ${price} جنيه ✅` : `تم إلغاء دفع ${p.name}`, !cur ? "success" : "info");
                if (!cur) setReceiptNo("");
              }} className={`btn btn-sm ${payments[p.id]?.paid ? "btn-ghost" : "btn-primary"}`}>
                {payments[p.id]?.paid ? "إلغاء" : "تسجيل دفع"}
              </button>
            </div>
          </div>
        </div>
      ))}
      {myPlayers.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "var(--muted2)" }}>لا يوجد لاعبين في فريقك بعد</div>
      )}
    </div>
  );
}

// ═══════════════════════════════ COACH VIEW ═══════════════════════
function CoachView({ coach, players, setPlayers, attendance, setAttendance, payments, setPayments, notes, setNotes, playerDetails, setPlayerDetails, events, logs, setLogs, playerExtra, setPlayerExtra, trainingSettings, coaches, setCoaches, messages, setMessages, trainingPlan, setTrainingPlan, editRequests, setEditRequests, adminPhone }) {
  const [tab, setTab] = useState("today");
  const [selectedDate, setSelectedDate] = useState(getToday());
  const [absenceNotes, setAbsenceNotes] = useState({});

  // ─── الفرق المتعددة ───
  const myTeams = getCoachTeams(coach);
  const [selectedTeamId, setSelectedTeamId] = useState(myTeams[0]?.id);
  const hasMultiTeams = myTeams.length > 1;

  const myPlayers = players.filter(p =>
    String(p.coachId) === String(coach.id) &&
    String(getPlayerTeamId(p, playerDetails, coach)) === String(selectedTeamId)
  );

  // مفتاح الحضور والجدول للفرقة المختارة
  const teamScheduleKey = getScheduleKey(coach.id, selectedTeamId);
  const attKeyFor = (date) => getAttKey(coach.id, selectedTeamId, date);

  const logAction = (action) => {
    const entry = { id: Date.now(), action, user: coach.name, time: new Date().toLocaleString("ar-EG") };
    const updated = [entry, ...(logs||[])].slice(0, 50);
    setLogs(updated);
  };

  const totalAtt = myPlayers.reduce((s, p) => s + getDetailedAttendance(p.id, coach.id, attendance, selectedTeamId).count, 0);
  const avgAtt = myPlayers.length ? Math.round(totalAtt / myPlayers.length) : 0;
  const activeSubs = myPlayers.filter(p => checkSubStatus(payments[p.id]?.date).valid).length;

  return (
    <div>
      {/* منتقي الفرق - يظهر فقط لو المدرب عنده أكتر من فرقة */}
      {hasMultiTeams && (
        <div className="tab-bar" style={{ marginBottom: 10 }}>
          {myTeams.map(tm => (
            <button key={tm.id} onClick={() => setSelectedTeamId(tm.id)} className={`tab-item ${String(selectedTeamId)===String(tm.id) ? "active" : ""}`}>
              🥋 {tm.name}
            </button>
          ))}
        </div>
      )}

      {/* تذكير موعد التدريب - مخصص للفرقة المختارة */}
      {(() => {
        const now = new Date();
        const hour = now.getHours();
        const todayIdx = now.getDay();
        const coachSched = trainingSettings?.[teamScheduleKey];
        if (!coachSched) return null;
        const session = coachSched.sessions?.[todayIdx];
        if (!coachSched.days?.includes(todayIdx) || !session) return null;
        const startH = session.startHour ?? 17;
        const endH = startH + Math.floor((session.duration ?? 60) / 60);
        const isTrainingTime = hour >= startH - 1 && hour <= endH;
        if (!isTrainingTime) return null;
        const DAYS_AR_LOCAL = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
        return (
          <div className="card" style={{ borderColor: "var(--accent)", background: "rgba(0,212,170,0.05)", marginBottom: 10, textAlign: "center" }}>
            <div style={{ fontSize: 28, marginBottom: 4 }}>⏰</div>
            <div style={{ fontWeight: 800, color: "var(--accent)", fontSize: 15 }}>
              {hour < startH ? `تدريب ${DAYS_AR_LOCAL[todayIdx]} بعد شوية! (${startH}:00) 💪` : `وقت التدريب دلوقتي! يلا يا كابتن 🔥`}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>المدة: {session.duration ?? 60} دقيقة</div>
          </div>
        );
      })()}

      {/* اقتراحات ذكية */}
      {(() => {
        const suggestions = [];
        myPlayers.forEach(p => {
          const att = getDetailedAttendance(p.id, coach.id, attendance, selectedTeamId);
          const pd = playerDetails[p.id] || {};
          if (att.count <= 2 && att.count > 0) suggestions.push({ name: p.name, msg: "محتاج تشجيع — حضر أقل من 3 أيام 💪", color: "var(--orange)" });
          if (att.percentage === 100 && att.count >= 8) suggestions.push({ name: p.name, msg: "أداء ممتاز — يستاهل مكافأة ⭐", color: "var(--accent)" });
          if (!checkSubStatus(payments[p.id]?.date).valid && att.count > 5) suggestions.push({ name: p.name, msg: "منتظم في الحضور لكن الاشتراك منتهي — تذكيره 📞", color: "var(--yellow)" });
          if (pd.rating && pd.rating >= 4 && att.count < 5) suggestions.push({ name: p.name, msg: "تقييمه عالي بس حضوره قليل — يحتاج متابعة 🎯", color: "var(--accent2)" });
        });
        if (!suggestions.length) return null;
        return (
          <div className="card" style={{ marginBottom: 10, borderColor: "var(--accent2)", background: "rgba(0,153,255,0.04)" }}>
            <div style={{ fontWeight: 800, color: "var(--accent2)", marginBottom: 8, fontSize: 13 }}>🤖 اقتراحات ذكية</div>
            {suggestions.slice(0, 3).map((s, i) => (
              <div key={i} style={{ display: "flex", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--border)", alignItems: "center" }}>
                <span style={{ fontSize: 11, color: s.color, fontWeight: 700, minWidth: 70 }}>{s.name}</span>
                <span style={{ fontSize: 11, color: "var(--muted2)" }}>{s.msg}</span>
              </div>
            ))}
          </div>
        );
      })()}

      {/* تنبيه اشتراكات منتهية */}
      {myPlayers.filter(p => !checkSubStatus(payments[p.id]?.date).valid).length > 0 && (
        <div className="card" style={{ borderColor: "var(--red)", background: "rgba(255,69,96,0.05)", marginBottom: 10 }}>
          <div style={{ fontWeight: 800, color: "var(--red)", marginBottom: 6, fontSize: 13 }}>
            ⚠️ اشتراكات منتهية ({myPlayers.filter(p => !checkSubStatus(payments[p.id]?.date).valid).length} لاعبين)
          </div>
          {myPlayers.filter(p => !checkSubStatus(payments[p.id]?.date).valid).map(p => (
            <div key={p.id} style={{ fontSize: 13, padding: "4px 0", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>
              <span>{p.name}</span>
              <span style={{ fontSize: 11, color: "var(--muted)" }}>منتهي</span>
            </div>
          ))}
        </div>
      )}
      {/* Coach stats */}
      <div className="grid-3" style={{ marginBottom: 14 }}>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg, var(--accent2), transparent)" }}>
          <div style={{ fontSize: 18 }}>👥</div>
          <div className="stat-value" style={{ color: "var(--accent2)", fontSize: 20 }}>{myPlayers.length}</div>
          <div className="stat-label">لاعبيني</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg, var(--accent), transparent)" }}>
          <div style={{ fontSize: 18 }}>✅</div>
          <div className="stat-value" style={{ color: "var(--accent)", fontSize: 20 }}>{activeSubs}</div>
          <div className="stat-label">نشطين</div>
        </div>
        <div className="stat-card" style={{ "--accent-line": "linear-gradient(90deg, var(--yellow), transparent)" }}>
          <div style={{ fontSize: 18 }}>📊</div>
          <div className="stat-value" style={{ color: "var(--yellow)", fontSize: 20 }}>{avgAtt}</div>
          <div className="stat-label">متوسط الحضور</div>
        </div>
      </div>


      {/* تواصل مع الإدارة */}
      <ContactManagement coach={coach} coaches={coaches} adminPhone={adminPhone} />

      <CoachAddPlayerRequest coach={coach} editRequests={editRequests} setEditRequests={setEditRequests} defaultTeamId={selectedTeamId} />
      <CoachEditRequest coach={coach} myPlayers={myPlayers} playerDetails={playerDetails} editRequests={editRequests} setEditRequests={setEditRequests} />
      <CoachForgotPassword coach={coach} editRequests={editRequests} setEditRequests={setEditRequests} />
      <ChangePassword coach={coach} coaches={coaches} setCoaches={setCoaches} />

      <div className="tab-bar">
        {[["today", "📋 تحضير"], ["payments", "💰 سداد"], ["reports", "📊 تقارير"], ["notes", "📝 ملاحظات"], ["events", "🏆 فعاليات"], ["calendar", "📅 تقويم"], ["plan", "📋 خطة"], ["rating", "⭐ تقييم"], ["messages", "💬 رسائل"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`tab-item ${tab === k ? "active" : ""}`}>{l}</button>
        ))}
      </div>

      {tab === "today" && (
        <div>
          {/* اختيار التاريخ */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <input type="date" className="input-field" style={{ marginBottom: 0, flex: 1 }} value={selectedDate} onChange={e => setSelectedDate(e.target.value)} max={getToday()} />
            <button onClick={() => setSelectedDate(getToday())} className="btn btn-ghost btn-sm">اليوم</button>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>📅 {selectedDate}</div>
            <div style={{ fontSize: 13 }}>
              حضر: <span style={{ color: "var(--accent)", fontWeight: 700 }}>
                {myPlayers.filter(p => attendance[attKeyFor(selectedDate)]?.[p.id] === "present").length}
              </span> / {myPlayers.length}
            </div>
          </div>
          {/* أزرار تحضير سريع */}
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => {
              const key = attKeyFor(selectedDate);
              const allPresent = {};
              myPlayers.forEach(p => { allPresent[p.id] = "present"; });
              setAttendance({ ...attendance, [key]: allPresent });
              logAction(`تم تحضير كل اللاعبين (${myPlayers.length} لاعب) - ${selectedDate}`);
              showToast("تم تحضير كل اللاعبين ✅", "success");
            }}>✅ حضور الكل</button>
            <button className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => {
              const key = attKeyFor(selectedDate);
              const allAbsent = {};
              myPlayers.forEach(p => { allAbsent[p.id] = "absent"; });
              setAttendance({ ...attendance, [key]: allAbsent });
              showToast("تم تغيير الكل لغائب", "info");
            }}>❌ غياب الكل</button>
            <button className="btn btn-blue btn-sm" style={{ flex: 1 }} onClick={() => {
              const key = attKeyFor(selectedDate);
              const todayAtt = attendance[key] || {};
              const presentCount = myPlayers.filter(p => todayAtt[p.id] === "present").length;
              const lines = [
                `📋 تقرير حضور ${coach.name}`,
                `📅 ${selectedDate}`,
                `━━━━━━━━━━━━━━━`,
                ...myPlayers.map(p => `${todayAtt[p.id] === "present" ? "✅" : "❌"} ${p.name}`),
                `━━━━━━━━━━━━━━━`,
                `الحضور: ${presentCount} / ${myPlayers.length}`,
              ].join("\n");
              shareWhatsApp(lines);
            }}>📤 واتساب</button>
          </div>
          {myPlayers.map(p => {
            const sub = checkSubStatus(payments[p.id]?.date);
            const isP = attendance[attKeyFor(selectedDate)]?.[p.id] === "present";
            const pd = playerDetails[p.id] || {};
            return (
              <div key={p.id} className="player-row" style={{ opacity: sub.valid ? 1 : 0.7 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <b>{p.name}</b>
                      {pd.belt && <BeltBadge belt={pd.belt} />}
                      {pd.birthdate && typeof pd.birthdate === "string" && (() => { const d = new Date(pd.birthdate); const t = new Date(); return d.getDate()===t.getDate()&&d.getMonth()===t.getMonth() ? <span style={{fontSize:12}}>🎂</span> : null; })()}
                      {pd.medical && <span style={{ fontSize: 10, color: "var(--red)", fontWeight: 700, background: "rgba(255,69,96,0.1)", padding: "2px 6px", borderRadius: 6 }}>⚕️ {pd.medical}</span>}
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 2, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, color: sub.valid ? "var(--accent)" : "var(--red)" }}>{sub.msg}</span>

                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
                    <button onClick={() => {
                      const key = attKeyFor(selectedDate);
                      const wasP = attendance[key]?.[p.id] === "present";
                      setAttendance({ ...attendance, [key]: { ...attendance[key], [p.id]: wasP ? "absent" : "present" } });
                      if (!wasP) {
                        showToast(`تم تسجيل حضور ${p.name} ✅`, "success");
                        logAction(`حضور: ${p.name} - ${selectedDate}`);
                      }
                    }} className={`att-btn ${isP ? "att-btn-present" : ""}`}>
                      {isP ? "حاضر ✅" : "غائب ❌"}
                    </button>
                    {!isP && (
                      <input
                        placeholder="سبب الغياب..."
                        style={{ fontSize: 11, padding: "4px 8px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--muted)", width: 120 }}
                        value={absenceNotes[`${p.id}_${selectedDate}`] || ""}
                        onChange={e => setAbsenceNotes({ ...absenceNotes, [`${p.id}_${selectedDate}`]: e.target.value })}
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "payments" && <CoachPayments myPlayers={myPlayers} payments={payments} setPayments={setPayments} playerDetails={playerDetails} coach={coach} />}

      {tab === "reports" && <MonthlyComparison players={myPlayers} coaches={[coach]} attendance={attendance} payments={payments} coachId={coach.id} />}
      {tab === "reports" && (() => {
        const star = getPlayerOfMonth(myPlayers, coach.id, attendance, payments);
        const starAtt = star ? getDetailedAttendance(star.id, coach.id, attendance, selectedTeamId) : null;
        const starPd = star ? (playerDetails[star.id] || {}) : {};
        return star ? (
          <div className="card" style={{ marginBottom: 14, border: "1px solid var(--yellow)", background: "rgba(255,195,0,0.05)", textAlign: "center" }}>
            <div style={{ fontSize: 11, color: "var(--yellow)", fontWeight: 800, letterSpacing: 2, marginBottom: 8 }}>🏆 لاعب الشهر</div>
            <div style={{ fontSize: 22, fontWeight: 900, marginBottom: 4 }}>{star.name}</div>
            {starPd.belt && <BeltBadge belt={starPd.belt} />}
            <div style={{ marginTop: 8, display: "flex", justifyContent: "center", gap: 16 }}>
              <div><div style={{ fontSize: 20, fontWeight: 900, color: "var(--accent)" }}>{starAtt.count}</div><div style={{ fontSize: 11, color: "var(--muted)" }}>يوم حضور</div></div>
              <div><div style={{ fontSize: 20, fontWeight: 900, color: "var(--accent2)" }}>{starAtt.percentage}%</div><div style={{ fontSize: 11, color: "var(--muted)" }}>نسبة</div></div>
            </div>
          </div>
        ) : null;
      })()}
      {tab === "reports" && myPlayers.map(p => {
        const att = getDetailedAttendance(p.id, coach.id, attendance, selectedTeamId);
        const sub = checkSubStatus(payments[p.id]?.date);
        const pd = playerDetails[p.id] || {};
        const badges = getPlayerBadges(p.id, coach.id, attendance, selectedTeamId);
        const today = new Date();
        const isBirthday = pd.birthdate && (() => { const d = new Date(pd.birthdate); return d.getDate() === today.getDate() && d.getMonth() === today.getMonth(); })();
        return (
          <div key={p.id} className="player-row" style={{ borderRight: `4px solid ${sub.valid ? "var(--accent)" : "var(--red)"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <b>{p.name}</b>
                  {pd.belt && <BeltBadge belt={pd.belt} />}
                  {isBirthday && <span style={{ fontSize: 11, color: "var(--yellow)", fontWeight: 800 }}>🎂 عيد ميلاده!</span>}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                  حضور: <b style={{ color: "var(--accent)" }}>{att.count}</b> يوم · {sub.msg}
                  {pd.weight && pd.height && <span> · {pd.weight}كجم / {pd.height}سم</span>}
                </div>
                {payments[p.id]?.date && <div style={{ fontSize: 11, color: "var(--yellow)", marginTop: 2 }}>💰 آخر دفع: {payments[p.id].date}</div>}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  {pd.examRegistered && <span className="badge badge-yellow">🎓 {pd.eventName || "مسجل بفعالية"}</span>}
                  <span className={`badge ${pd.regFeePaid ? "badge-green" : "badge-red"}`}>🏷 القيد: {pd.regFeePaid ? "مسدد" : "لم يسدد"}</span>
                  {badges.map(b => <span key={b.id} style={{ fontSize: 10, background: b.color + "22", color: b.color, border: `1px solid ${b.color}44`, borderRadius: 6, padding: "2px 6px", fontWeight: 800 }}>{b.icon}</span>)}
                </div>
                {/* تقييم المدرب */}
                <div style={{ display: "flex", gap: 4, marginTop: 6, alignItems: "center" }}>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>تقييم:</span>
                  {[1,2,3,4,5].map(star => (
                    <span key={star} onClick={() => setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, rating: star } })}
                      style={{ fontSize: 18, cursor: "pointer", color: star <= (pd.rating || 0) ? "var(--yellow)" : "var(--border2)" }}>★</span>
                  ))}
                </div>
              </div>
              <DonutChart value={att.percentage} max={100} color={att.percentage >= 75 ? "var(--accent)" : att.percentage >= 50 ? "var(--yellow)" : "var(--red)"} size={54} />
            </div>
            <AttendanceHeatmap playerId={p.id} coachId={coach.id} teamId={selectedTeamId} attendance={attendance} />
            <div className="progress-bar" style={{ width: `${att.percentage}%` }} />
          </div>
        );
      })}

      {tab === "notes" && myPlayers.map(p => (
        <div key={p.id} className="card">
          <div style={{ fontWeight: 700, marginBottom: 8 }}>📝 {p.name}</div>
          <textarea className="input-field" style={{ marginBottom: 0, height: 70, resize: "none" }}
            value={notes[p.id] || ""}
            onChange={e => setNotes({ ...notes, [p.id]: e.target.value })}
            onBlur={() => showToast(`تم حفظ ملاحظات ${p.name}`, "success")}
            placeholder="اكتب ملاحظاتك هنا..." />
        </div>
      ))}

      {tab === "events" && (
        <CoachEvents myPlayers={myPlayers} events={events} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} />
      )}
      {tab === "calendar" && <ClubCalendar events={events} trainingSettings={trainingSettings} coaches={coaches} coachId={coach.id} teamId={selectedTeamId} />}
      {tab === "plan" && <TrainingPlan coach={coach} trainingPlan={trainingPlan} setTrainingPlan={setTrainingPlan} />}
      {tab === "rating" && <WeeklyRating myPlayers={myPlayers} playerDetails={playerDetails} setPlayerDetails={setPlayerDetails} coachName={coach.name} />}
      {tab === "messages" && (() => {
        const unread = messages.filter(m => m.to === String(coach.id) && !m.read).length;
        return (
          <div>
            {unread > 0 && <div className="card" style={{ borderColor: "var(--accent2)", background: "rgba(0,153,255,0.05)", marginBottom: 10, textAlign: "center" }}>
              <span className="badge badge-blue" style={{ fontSize: 14, padding: "6px 16px" }}>🔔 عندك {unread} رسالة جديدة!</span>
            </div>}
            <InternalMessages user={coach} coaches={coaches} messages={messages} setMessages={setMessages} />
          </div>
        );
      })()}
    </div>
  );
}

// ─────────── Coach Events Tab ───────────
function CoachEvents({ myPlayers, events, playerDetails, setPlayerDetails }) {
  const [selectedEvent, setSelectedEvent] = useState(null);

  return (
    <div>
      <div className="section-title">🏆 الفعاليات والاختبارات القادمة</div>
      {events.length === 0 && <div style={{ color: "var(--muted)", textAlign: "center", padding: 30, fontSize: 14 }}>لا توجد فعاليات مضافة حتى الآن</div>}

      {events.sort((a, b) => a.date.localeCompare(b.date)).map(ev => {
        const isSelected = selectedEvent === ev.id;
        return (
          <div key={ev.id} className="card" style={{ borderColor: isSelected ? "var(--yellow)" : "var(--border)" }}>
            <div onClick={() => setSelectedEvent(isSelected ? null : ev.id)} style={{ cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15 }}>
                  {ev.type === "exam" ? "🎓" : ev.type === "tournament" ? "🏆" : "🎯"} {ev.name}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>📅 {ev.date}</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="badge badge-yellow">{myPlayers.filter(p => playerDetails[p.id]?.examRegistered && playerDetails[p.id]?.eventName === ev.name).length} مسجل</span>
                <span style={{ color: "var(--muted)", fontSize: 18 }}>{isSelected ? "▲" : "▼"}</span>
              </div>
            </div>

            {isSelected && (
              <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <div style={{ fontSize: 13, color: "var(--muted2)", marginBottom: 8, fontWeight: 700 }}>اختر اللاعبين المشاركين:</div>
                {myPlayers.map(p => {
                  const pd = playerDetails[p.id] || {};
                  const isReg = pd.examRegistered && pd.eventName === ev.name;
                  const feePaid = pd.feePaid && pd.eventName === ev.name;

                  return (
                    <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className={`checkbox-custom ${isReg ? "checked" : ""}`} onClick={() => {
                          const newPd = { ...pd };
                          if (isReg) { newPd.examRegistered = false; newPd.eventName = null; newPd.feePaid = false; }
                          else { newPd.examRegistered = true; newPd.eventName = ev.name; }
                          setPlayerDetails({ ...playerDetails, [p.id]: newPd });
                          showToast(isReg ? `تم إلغاء تسجيل ${p.name}` : `تم تسجيل ${p.name} في ${ev.name} ✅`, isReg ? "info" : "success");
                        }}>
                          {isReg && <span style={{ color: "white", fontSize: 13 }}>✓</span>}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                          {pd.belt && <BeltBadge belt={pd.belt} />}
                        </div>
                      </div>
                      {isReg && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            <div className={`checkbox-custom ${feePaid ? "checked" : ""}`} style={{ borderColor: feePaid ? "var(--yellow)" : "var(--border2)", background: feePaid ? "var(--yellow)" : "var(--bg)" }} onClick={() => {
                              setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, feePaid: !feePaid } });
                              showToast(!feePaid ? `تم تأكيد سداد قيد ${p.name} 💰` : `تم إلغاء سداد قيد ${p.name}`, !feePaid ? "success" : "info");
                            }}>
                              {feePaid && <span style={{ color: "#000", fontSize: 13 }}>✓</span>}
                            </div>
                            <span style={{ fontSize: 12, color: feePaid ? "var(--yellow)" : "var(--muted)" }}>سدد القيد</span>
                          </div>
                          {/* نتيجة الاختبار */}
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {["لم يمتحن", "نجح ✅", "رسب ❌"].map(result => (
                              <button key={result} onClick={() => {
                                setPlayerDetails({ ...playerDetails, [p.id]: { ...pd, examResult: result } });
                                if (result === "نجح ✅") {
                                  showToast(`🎉 ${p.name} نجح في الاختبار!`, "success");
                                  // رسالة تهنئة تلقائية
                                  if (pd.phone) setTimeout(() => sendExamCongrats(p, pd, pd.belt, ev.name, "المدرب"), 500);
                                }
                              }} className={`btn btn-xs ${pd.examResult === result ? (result === "نجح ✅" ? "btn-primary" : result === "رسب ❌" ? "btn-red" : "btn-ghost") : "btn-ghost"}`}>
                                {result}
                              </button>
                            ))}
                            {pd.examResult === "نجح ✅" && pd.phone && (
                              <button onClick={() => sendExamCongrats(p, pd, pd.belt, ev.name, "المدرب")}
                                className="btn btn-xs" style={{ background: "#25D36622", color: "#25D366", border: "1px solid #25D36644", fontSize: 10 }}>
                                🎉 بعت تهنئة
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}