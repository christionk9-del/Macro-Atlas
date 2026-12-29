# Getting Macro Atlas into the App Store

Checked against Apple's pages on December 28, 2026. Rules change, so read the linked page before acting on a line here.

## Where things stand

| Needed | State |
| --- | --- |
| Privacy policy page | `/privacy` |
| Support page | `/support`. Set `SUPPORT_EMAIL` to show an address |
| Store text and privacy answers | Drafted below |
| Apple Developer Program | Owner: join at https://developer.apple.com/programs/enroll/ (99 USD a year) |
| iPhone app project | Not started. See "What the app must add" |
| A Mac with Xcode 26, or a paid cloud Mac | Owner to choose |
| Screenshots and 1024 x 1024 icon | From the finished app |

An individual account shows the owner's legal name as the seller. A company account needs a D-U-N-S number, a legal entity and a work email on the company's own domain.

## What could get it rejected
1. **It must be more than the website.** Guideline 4.2 asks for features and content that lift an app above a repackaged website. A plain wrapper is likely to fail.
2. **Selling Pro.** Guideline 3.1.1 asks for Apple's in-app purchase when something is unlocked inside the app. US rules now allow links to outside checkout, but other countries differ. Simplest first version: free, with no mention of Pro or a price.
3. **Accounts.** Once there are accounts, people must be able to delete theirs inside the app (5.1.1(v)). Offering sign-in through another company can bring extra login rules (4.8).
4. **Other people's content.** Guideline 5.2.2 asks for the right to use third-party services. Get TradingView's permission in writing, or leave its charts out of the app.
5. **Notifications** must be optional (4.5.4). The site's notifications do not work inside an app, so the app needs Apple's own.

Guidelines: https://developer.apple.com/app-store/review/guidelines/

## What the app must add
- Alerts sent through Apple's notification service
- A home screen widget with one watched country or currency
- The phone's own share sheet for images and views
- A clear screen when there is no connection
- Uploads built with the iOS 26 SDK or later, required since April 28, 2026

## Store text (draft)
- **Name** (30 characters at most): Macro Atlas
- **Subtitle** (30 at most): World economy on a 3D globe
- **Category**: Education. Second: Finance
- **Keywords** (100 at most): `economy,gdp,inflation,globe,map,countries,history,macro,currency,population,rankings,learn`
- **Description**:

  Explore the world economy on a 3D globe. Tap a country or US state to see its economy, people, history and homes. Color the map by GDP, inflation, unemployment and more, move through the years, and compare places side by side.

  Every figure shows its source and year. When an official source has no number, Macro Atlas says "No data".

  Macro Atlas is for learning. It does not give investment advice.
- **Privacy URL**: https://www.macromaps.tech/privacy
- **Support URL**: https://www.macromaps.tech/support

## Privacy answers (draft)
Check these against the finished app.

| Data | Collected | Linked to a person | Used for tracking |
| --- | --- | --- | --- |
| Notification address (device ID) | Only if alerts are on | No | No |
| Alerts the visitor sets (other user content) | Only if alerts are on | No | No |
| Questions to agents (other user content) | Sent to Anthropic when asked, not stored by us | No | No |
| Page visits (product interaction) | Counted by Vercel | No | No |

TradingView and Google load inside the app if kept, so their own collection must be declared too.

## Note for Apple's reviewer (draft)
No sign-in is needed. Tap any country on the globe to open its figures. Alerts are optional and start from the bell. The app is educational: it places no trades and gives no investment advice.
