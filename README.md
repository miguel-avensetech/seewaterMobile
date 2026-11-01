# SeeWater — Homeowner Mobile App

React Native + Expo (SDK 58, JavaScript, Expo Router) app for homeowners who use the SeeWater IoT
water monitoring and leak detection device. It shares the backend and database with the admin
dashboard in `../website` (Express API, Firestore).

## Run it

```bash
# 1. Start the SeeWater API (see ../website/README.md)
cd ../website/server && npm run dev          # http://localhost:4000
npm run simulate                             # optional: sample devices send live (simulated) data

# 2. Start the app
cd ../../application
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS). Your phone and computer must be
on the same Wi-Fi. In development the app reaches the API at `http://<your-computer-ip>:4000`
automatically; set `EXPO_PUBLIC_API_URL` (see `.env.example`) to use another server.

**Demo homeowner** (created by `npm run seed` in `website/server`):
`maria.santos@example.com` / `SeeWater2026!` — linked to sample device SW-GW-001.

**Email verification codes:** without SMTP settings in `website/server/.env`, codes are printed in
the API terminal (development only). Configure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` for real email.

## Admin ↔ app workflow

1. MCWD registers a device in **Admin → Device Management**; an activation code is generated.
2. The homeowner signs up in the app (using the same email MCWD has on file, if any — the account
   then attaches to that record and its household) and verifies their email.
3. The homeowner enters the code on **Link device**. The server validates it, refuses codes already
   used or devices registered to another household, and attaches the device to the homeowner's
   household (creating one at the given address if MCWD hadn't assigned it).
4. The link appears on the admin device page ("Homeowner app link") and in the user's history.
5. The ESP32 activates separately with the same code through the device API and starts sending readings.
6. Readings, alerts, notifications and valve commands are shared: admins see homeowner valve commands
   in the device's command history and System Logs; homeowners are notified about admin commands.

## Structure

```
src/
  app/                 Expo Router routes
    _layout.js         providers + Stack.Protected (signed-in vs signed-out)
    auth/              sign-in, sign-up, email verification
    (tabs)/            Home, Monitoring, Insights, Notifications ("Alerts"), Profile
    activate.js        device activation / linking
    valve.js           valve control + emergency stop
    leaks/             leak detection list + alert detail
    notification/[id]  notification detail
    interruptions.js   MCWD water interruptions matched to the homeowner's area
    rates.js           current/upcoming residential rates, billing notices, month-to-date estimate
    profile/           edit profile, password, devices, notification settings
                       (per-type phone alerts + daily usage limit), feedback
  api/                 HTTP client (bearer token, timeouts, error mapping) + endpoint functions
  components/          UI kit, charts (react-native-svg), domain components, ConfirmSheet, HoldToConfirm
  context/             AuthContext (session in SecureStore), ToastContext
  hooks/               useApi (focus refetch, polling), useForm
  lib/                 formatting, status labels, notifications, secure storage
  theme/               design tokens shared with the admin dashboard
```

## Safety and data honesty

- **Units:** liters (L) and L/min everywhere, matching the backend.
- **Simulated data** is always tagged *Simulated*; offline devices show *Unavailable*, never `0.0 L/min`.
- **Leak location:** the app shows the sensor location and says the leak is *near* it — it never claims an exact leak position.
- **Valve states:** *Command sent → Device responded → Physical position verified*. The manuscript's
  ESP32 + relay has no valve-position sensor, so the last step is shown as unavailable. A valve is
  never shown as closed just because a command was sent.
- **Emergency stop** requires a 2-second press-and-hold; manual open/close requires confirmation.
  Network failures say clearly that the command was *not* sent; offline devices queue the command.

## Notifications

- Every alert is stored in the in-app inbox (Notifications tab).
- While the app is open, new alerts are shown as local phone notifications (works in Expo Go).
- Remote push when the app is closed uses the Expo push service and needs a **development or
  production build** with an EAS project ID (`npx eas-cli init`, then `eas build`). Expo Go on Android
  cannot receive remote push (Expo SDK 53+). The backend already sends push to registered tokens.

## Not verified here

Testing used the sample-device simulator and a web preview of the app; no physical ESP32, valve or
phone push delivery was available. Validate those with real hardware and a development build.
