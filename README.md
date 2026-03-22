# התראות פיקוד העורף – LG webOS Overlay App

אפליקציית overlay לטלוויזיות LG שמציגה התראות פיקוד העורף בזמן אמת, **מעל כל אפליקציה אחרת**.

---

## מבנה הפרויקט

```
├── appinfo.json          # מניפסט webOS
├── index.html            # ממשק המשתמש של ה-overlay
├── css/
│   └── style.css         # עיצוב הבאנר והאנימציות
├── js/
│   ├── webos-bridge.js   # עטיפה ל-Luna services ו-webOS APIs
│   ├── alert-service.js  # Polling מ-API פיקוד העורף
│   └── app.js            # לוגיקת אפליקציה ראשית
├── service/
│   ├── index.js          # שירות רקע webOS (JS Service)
│   ├── services.json     # הגדרות השירות
│   └── package.json
├── proxy/
│   ├── server.js         # שרת CORS proxy (Node.js – LAN)
│   └── package.json
└── assets/
    └── siren.svg         # אייקון סירנה
```

---

## איך זה עובד

```
┌─────────────────────────────────────────────────────┐
│  LG TV (webOS)                                       │
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │  Overlay App (HTML5)                          │   │
│  │  ┌─────────────┐   polls every 3s            │   │
│  │  │ alert-service│──────────────────────────► │   │
│  │  └─────────────┘                             │   │
│  │         │  fires event                        │   │
│  │         ▼                                     │   │
│  │  ┌─────────────┐                             │   │
│  │  │  app.js      │  shows/hides DOM banner    │   │
│  │  └─────────────┘                             │   │
│  └──────────────────────────────────────────────┘   │
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │  Background JS Service (optional)             │   │
│  │  polls independently, wakes overlay via Luna  │   │
│  └──────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
         │  HTTPS GET every 3s
         ▼
┌──────────────────────┐        ┌───────────────────┐
│  CORS Proxy (LAN)    │──────► │  Pikud HaOref API │
│  proxy/server.js     │        │  oref.org.il       │
└──────────────────────┘        └───────────────────┘
```

---

## התקנה

### דרישות מוקדמות

- LG TV עם webOS 3.x ומעלה
- [LG webOS TV SDK](https://webostv.developer.lge.com/develop/tools/sdk-installation)
- Node.js ≥14 (למחשב/שרת שמריץ את ה-proxy)
- TV Developer Mode מופעל על הטלוויזיה

### שלב 1 – הרצת ה-CORS Proxy (במחשב/Raspberry Pi ב-LAN)

```bash
cd proxy
node server.js
# מאזין על http://0.0.0.0:3456
```

מצא את ה-IP של המחשב ברשת המקומית (לדוגמה `192.168.1.100`).

### שלב 2 – עדכון כתובת ה-Proxy באפליקציה

באפשרות לעדכן ישירות ב-`js/alert-service.js`:

```js
PROXY_URL: 'http://192.168.1.100:3456/api/alerts',
```

או להעביר כפרמטר URL:

```
index.html?proxy=http://192.168.1.100:3456/api/alerts
```

### שלב 3 – אריזה ופריסה לטלוויזיה

```bash
# ארוז את האפליקציה
ares-package .

# התקן על הטלוויזיה
ares-install --device <tv-name> com.pikudhaoref.alertoverlay_1.0.0_all.ipk

# הפעל
ares-launch --device <tv-name> com.pikudhaoref.alertoverlay
```

### שלב 4 – (אופציונלי) שירות רקע

```bash
cd service
npm install
ares-package --app . --service service
ares-install --device <tv-name> com.pikudhaoref.alertoverlay_1.0.0_all.ipk
```

---

## בדיקה (ללא טלוויזיה)

פתח את `index.html` בדפדפן ובקונסולה הריץ:

```js
// בדיקת התראה
AlertService._testAlert(['תל אביב', 'רמת גן', 'גבעתיים']);

// בדיקת ניקוי
AlertService._testClear();
```

---

## הגדרות

ב-`js/alert-service.js` תחת `CONFIG`:

| מפתח | ברירת מחדל | תיאור |
|------|-----------|-------|
| `DIRECT_URL` | oref.org.il | כתובת ה-API הישירה |
| `PROXY_URL` | `null` | כתובת CORS proxy (אם נדרש) |
| `POLL_INTERVAL_MS` | `3000` | תדירות בדיקה (מ"ש) |
| `REQUEST_TIMEOUT_MS` | `5000` | timeout לבקשה (מ"ש) |

---

## הערות טכניות

- האפליקציה משתמשת ב-**window type overlay** של webOS כדי להיות מעל כל אפליקציה.
- ה-API של פיקוד העורף מחזיר גוף ריק כאשר אין אזעקה פעילה.
- קיים מנגנון **countdown** לפי קטגוריית האיום (רקטות=90s, טיל בליסטי=10s וכד').
- הטקסט מוצג בעברית עם RTL מלא.

---

## רישיון

MIT – לשימוש חינמי עם ציון מקור.
