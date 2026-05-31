# SafeNest Dashboard — Setup Guide

## 📁 Files Included
- `index.html`  — Dashboard UI
- `style.css`   — Styles
- `app.js`      — Firebase polling logic
- `ESP32_SmartHome_Firebase.ino` — Updated ESP32 code

---

## 🔧 ESP32 Setup

### 1. Install Libraries (Arduino Library Manager)
- **Firebase ESP Client** by Mobizt (v4.x)
  - Install: Sketch → Include Library → Manage Libraries → search "Firebase ESP Client"

### 2. Edit `ESP32_SmartHome_Firebase.ino`
Fill in your credentials at the top:
```cpp
#define WIFI_SSID     "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define FIREBASE_AUTH "YOUR_DATABASE_SECRET"
```

### 3. Get Your Database Secret
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project `flutter-5e721`
3. ⚙ Project Settings → Service Accounts → **Database secrets**
4. Copy the secret and paste it as `FIREBASE_AUTH`

### 4. Set Firebase Rules (for testing)
In Firebase Console → Realtime Database → Rules:
```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```
> ⚠ Change rules to authenticated-only before production use.

### 5. Upload to ESP32
- Board: **ESP32 Dev Module**
- Flash & open Serial Monitor at 115200 baud
- You should see `Firebase: Upload OK` messages

---

## 🌐 Website Setup

### Option A: Open Locally
Just open `index.html` in any browser. No server needed — it reads Firebase directly.

### Option B: Host on GitHub Pages / Netlify / Vercel
Upload the three files (`index.html`, `style.css`, `app.js`) to your hosting platform.

---

## 📊 Firebase Data Structure
The ESP32 writes to `/sensors` with this structure:
```json
{
  "sensors": {
    "waterDistance": 23.4,
    "tankFull": false,
    "motorState": true,
    "pirMotion": false,
    "gasValue": 312,
    "gasDanger": false,
    "timestamp": 15230
  }
}
```

---

## 🚨 Alert Thresholds
| Sensor | Threshold |
|--------|-----------|
| Tank full | distance ≤ 10 cm |
| Gas danger | ADC value > 500 |
| Motion | PIR HIGH |

These match the values in your ESP32 code and can be adjusted in both files.
