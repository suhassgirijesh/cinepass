# CinePass Mobile (iOS & Android)

Cross-platform React Native (Expo SDK 58) app powered by the **exact same Supabase backend** as `cinepass.shop`.

## What's included (v1)

- **Shared logic** from `../../packages/shared` (`bookings`, `revenue`, `seatBlocks`, `showSchedule`).
- **Native Auth** with Google (`@react-native-google-signin/google-signin`) and Apple on iOS (`expo-apple-authentication`, SHA-256 nonce) via `supabase.auth.signInWithIdToken`.
- **Encrypted session storage** using chunked `expo-secure-store` (iOS Keychain / Android Keystore).
- **Live Home & Movie Details** synced via Supabase Realtime (`shows` and `ticket_pricing`) + live seat availability (`get_show_booked_seats`).
- **86-seat SRV auditorium map** with haptic feedback, 15s polling, and `AppState` refresh.
- **Razorpay checkout** reusing the existing `create-booking`, `verify-payment`, `cancel-payment`, and `razorpay-webhook` Edge Functions (zero breaking changes to web).
- **My M-Tickets** with offline cache (`AsyncStorage`), single QR per booking (`react-native-qrcode-svg`), and auto max screen brightness while expanded (`expo-brightness`).
- **Admin QR Ticket Scanner** (shown only when `app_metadata.role === "admin"`) using `expo-camera` + haptics + `scan-ticket` Edge Function, plus a link to open the full web Admin Dashboard for tables/VIP/CSV management.
- **Account & Support** including in-app **Delete Account** (`delete-account` Edge Function, required by Apple Guideline 5.1.1(v) & Google Play policy).

## 1. Local environment setup

```powershell
cd apps\mobile
copy .env.example .env
```

Fill in `.env`:
- `EXPO_PUBLIC_SUPABASE_URL` — same URL as `VITE_SUPABASE_URL`.
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — your Supabase **publishable** key (`sb_publishable_...`), never the secret/`service_role` key.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` — same Web OAuth Client ID already configured in Supabase Auth.
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` — iOS OAuth Client ID from Google Cloud Console.
- `EXPO_PUBLIC_WEB_URL` — defaults to `https://cinepass.shop`.

## 2. Configure native placeholders before building

1. **`apps/mobile/app.json`**: Replace `com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID_PREFIX` with the reversed iOS Client ID scheme from Google Cloud Console.
2. **`public/.well-known/apple-app-site-association`**: Replace `REPLACE_WITH_APPLE_TEAM_ID` with your Apple Developer Team ID.
3. **`public/.well-known/assetlinks.json`**: Replace `REPLACE_WITH_ANDROID_PLAY_SIGNING_SHA256` with your Android keystore / Play App Signing SHA-256 fingerprint.
4. **App icons**: Replace the template icons inside `apps/mobile/assets/` (`icon.png`, `android-icon-*.png`) with official CinePass artwork before store submission.

## 3. Supabase backend updates to apply

Nothing has been pushed to your live Supabase project automatically. When you are ready:

1. Apply the new migration:
   - `supabase/migrations/20261230184800_allow_apple_provider.sql`
   - Run `supabase db advisors` (or Supabase Dashboard Advisors) afterward.
2. Deploy the updated/new Edge Functions:
   - `create-booking`
   - `verify-payment`
   - `cancel-payment`
   - `delete-account`
3. In **Supabase Dashboard → Authentication → Providers**:
   - **Google**: Add your iOS and Android OAuth Client IDs to Authorized Client IDs.
   - **Apple**: Enable and add `shop.cinepass.app` (Bundle ID).
4. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Add `cinepass://auth/callback` and `https://cinepass.shop/bookings*`.

## 4. Build for iOS & Android from Windows (EAS Build)

Because native Google Sign-In and Sign in with Apple require custom native code, **use Expo Development Builds** (not Expo Go).

```powershell
npx eas-cli@latest login
npx eas-cli@latest build:configure

# Internal testing builds (cloud-built on Expo servers, no Mac required)
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile preview --platform ios

# Store release builds
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform all
```

## 5. Checks

```powershell
npm run typecheck
npx expo export --platform all
```

## Upgrade path to native Razorpay UPI intent (Phase 2)

If you later want direct GPay / PhonePe / Paytm bottom sheets inside the app without opening `expo-web-browser`:
1. Install `react-native-razorpay` (v3.0.0+ supports New Architecture) via `npx expo install react-native-razorpay`.
2. Add a `create-booking-order` Edge Function calling Razorpay Orders API (`POST /v1/orders`) while keeping `create-booking` intact for web.
3. Extend `verify-payment` and `razorpay-webhook` to handle `order_id` bookings alongside `payment_link_id` bookings.
