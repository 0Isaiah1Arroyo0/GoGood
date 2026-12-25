# App Store submission kit

Draft copy and answers for App Store Connect. Edit anything that doesn't sound like you.

## Listing copy

**Name** (30 max): Go Good: Food Waste Tracker

**Subtitle** (30 max): Track food, cut waste, save

**Promotional text** (170 max):
Know what's in your fridge, freezer and pantry, get a heads-up before it expires, and let Good Bot turn what you have into dinner.

**Keywords** (100 max, comma-separated, no spaces needed):
pantry,fridge,expiration,food waste,grocery list,meal planner,recipes,receipt scanner,inventory

**Description:**

Go Good helps you use the food you already have, so less ends up in the trash and more money stays in your pocket.

TRACK EVERYTHING
• Log items in your fridge, freezer and pantry with quantities and expiry dates
• Scan barcodes, food labels and grocery receipts to add items in seconds
• Color-coded badges show what's fresh, what's close and what's gone bad

NEVER MISS AN EXPIRY DATE
• Reminders before food goes bad
• A food report shows what you saved and what you wasted each month

COOK WITH WHAT YOU HAVE
• Ask Good Bot for recipe ideas built from your actual inventory
• Save recipes into collections, or import them from a link

SHOP TOGETHER
• Share your inventory and shopping list with your household
• Changes sync instantly across everyone's phones

GO GOOD PRO
Free includes up to 10 inventory items. Pro unlocks unlimited items and more scans and Good Bot use. Monthly and annual plans are available, plus a Household plan.

Payment is charged to your Apple ID at confirmation of purchase. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel in your App Store account settings.

Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://gogoodapp.com/privacy

## App Privacy ("nutrition label") answers

Data collected and linked to the user. None is used for tracking.

| Data type | Why | Source in the app |
|---|---|---|
| Contact info: email address | App functionality (account) | Supabase sign-up |
| Contact info: name | App functionality | Profile (display name, username) |
| User content: photos | App functionality | Label and receipt scans sent to the server for reading |
| User content: other (inventory, recipes, shopping list, dietary preferences) | App functionality | Supabase database |
| Purchases | App functionality | RevenueCat subscriptions |
| Identifiers: user ID | App functionality | Supabase user ID, RevenueCat app user ID |
| Identifiers: device ID | App functionality | Push notification token |

Check before submitting:
- If the profile photo is uploaded to the server, it also counts as **Photos**.
- Receipt scans, Good Bot and recipe import send content to Anthropic's Claude API through the Supabase edge functions. The app asks permission before the first one is sent (`app/lib/ai-consent.ts`, Apple guideline 5.1.2(i)), and people can turn it off in the menu under AI features. The privacy policy names Anthropic too.

## Review notes (paste into "App Review Information")

> Sign-in is required. Demo account:
> Email: ________ Password: ________
>
> The demo account has sample inventory so every screen has content. Subscriptions can be tested with a sandbox account; Restore Purchases is on the paywall. Account deletion: open the side menu, then Delete account.
>
> Camera is used to scan barcodes, food labels and receipts. Face ID is optional for quick sign-in.
>
> AI features (photo scans, Good Bot, recipe import) use Anthropic. The app says what is sent and asks permission the first time one is used. The choice can be changed in the side menu under AI features.

Create the demo account in production Supabase and add a few items to it before you submit.

## Remaining checklist

- [ ] `https://gogoodapp.com/privacy` loads and covers the AI processing above
- [ ] `go.good@outlook.com` receives mail (Support URL can be a page or a `mailto:` link)
- [ ] `eas.json` submit: real `appleId`, `ascAppId`, `appleTeamId`
- [ ] App Store Connect app, subscription products and RevenueCat iOS app all use bundle ID `com.isaiaharroyo.gogood`
- [ ] RevenueCat: monthly, annual and Household products attached to entitlement `premium` in the current offering
- [ ] `supabase db push` (new migrations: `cooking_prefs`, `scan_usage`)
- [ ] `supabase functions deploy` (including `delete-account` and `pro-status`)
- [ ] Production `EXPO_PUBLIC_*` keys set in EAS (`eas env:create --environment production`)
- [ ] Screenshots: 6.9" iPhone required (1320 × 2868); add iPad screenshots too, because `supportsTablet` is true
- [ ] Age rating questionnaire, category (Food & Drink), copyright line
- [ ] `eas build --platform ios --profile production`, then test in TestFlight: sandbox purchase, restore, delete account, scans
- [ ] `eas submit --platform ios`
