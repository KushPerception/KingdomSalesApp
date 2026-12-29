# App health report (updated 29 Dec 2026, commit 500c066)

First written on 24 Dec 2026 against commit 1aa14d4.

## Verdict

**Ready for device testing, not yet ready to sign off.** The functional bugs found in this report are fixed in the code, and the app builds for iOS and Android. Nothing has been run on a real phone, so the fixes and the app's smoothness are still unconfirmed there. Open points: the login password is stored in plain text and automated tests cover only a few areas.

## How this was checked

| Check | Result |
|---|---|
| Release JS bundle, iOS and Android | Builds |
| ESLint | 32 errors (all hook dependency), 514 warnings (28 components defined during render; most are style-only). Duplicate keys and unused variables are cleared |
| Project's Jest test | Passes (`npm test`). 163 tests cover opening all 33 screens and tapping their buttons (with data, with an empty server, offline and on a server error), app start, ordering (add item and submit), login, delivery signing and the offline driver cache, with the server, database and native modules replaced by stand-ins |
| Fixes | Checked in code and, where practical, with temporary automated tests that use a simulated server and database. These tests were not kept in the project |
| Screen-by-screen code trace | Done on 24 Dec |
| Run on a device or simulator, profiling | **Not done** |

## Fix first

All 13 items are fixed and committed. They are not yet tested on a device. The "Where" line numbers refer to the code as first reviewed.

| # | Problem (what the user sees) | Where | Fix |
|---|---|---|---|
| 1 ✅ Fixed | Order lists never refresh in the background; signed or synced orders keep the old status | `StagingApis.js` list helpers + `utility/fetchPages.js` | `return response.json().then(...)` |
| 2 ✅ Fixed | Expired token: logout says "Something went wrong" and the user stays logged in | `StagingApis.js` `logoutUser` | Clear the session whatever the server returns |
| 3 ✅ Fixed | Schedule order: Back then NEXT sends wrong VAT arguments and blocks the user | `AddEditScheduleOrder.js:252` | Pass `toggleTransactionFee` as the first argument |
| 4 ✅ Fixed | Submit order or Resend can be sent twice on a slow network | `SubmitOrder`, `ResendDeliveryNote` | `return fetch(...)` and add error alerts |
| 5 ✅ Fixed | Loader stuck forever on network or server error (new order, add or edit item) | `AddNewItemToOrder`, `SendCustomerDetailtToServer`, `ValidateCustomers`, `AddEditProductModal.js:315` | Clear loading on every failure path |
| 6 ✅ Fixed | Edit Cash Receipt: Submit may freeze the screen if the server returns Amount as a number | `EditCashReceipt.js:76,199` | `String(amount)` |
| 7 ✅ Fixed | Schedule order: changing customer keeps the old customer's site | `AddEditScheduleOrder.js:278,388` | Reset the site fields |
| 8 ✅ Fixed | Delivery cannot be signed online if the customer has no primary email (field is locked) | `DelieveryNote.js:201,414` | Make editable when empty |
| 9 ✅ Fixed | After signing or finishing, Back returns to the old form (second signature or order possible) | `DelieveryNote.js`, `AddEditScheduleOrder.js` | Use `popTo` |
| 10 ✅ Fixed | Material Request can be submitted twice if an attachment upload fails | `MaterialRequestAttachment.js:263` | Block going back once saved |
| 11 ✅ Fixed | Material Request and Landing Cost edit: a failed load leaves a blank form that can overwrite saved data | `MaterialRequestForm.js:134`, `CreateLandingCost.js:122` | Block save until loaded |
| 12 ✅ Fixed | Every purchase order card shows "Approved By" lines, even when not approved | `PurchaseOrderTab.js:64` | Filter to approved entries |
| 13 ✅ Fixed | "Ice" stays ticked for the next item | `ProductList.js:306` (`IceSpecs` should be `IceSpec`) | Rename |


## Screen by screen

"Fixed" means fixed in the code, not yet confirmed on a device.

| Area | Status | What is left |
|---|---|---|
| Splash, MPIN, Reset MPIN | Good | Minor extra effect |
| Login | Minor | Network failure now shows a message. Password is still stored in plain text |
| Home order list | Fixed | None found |
| Cash receipts, Invoices | Fixed | None found |
| Invoice, receipt and delivery note PDFs | Fixed | iPhone Download needs a device check |
| Product list, add/edit item | Fixed | None found |
| Schedule order | Fixed | Extra state and effects |
| Delivery note, Resend | Fixed | None found |
| Driver lists | Fixed | Offline list and Load More smoothness need a device check |
| Material Request | Fixed | None found |
| Cost Controller | Fixed | None found |
| Purchase Manager | Fixed | Tab switching needs a check on Android |

## Smoothness, re-renders, extra state

Judged from code, not measured.

- **Fixed:** the product list no longer reloads when the add-item popup is closed without sending anything, and driver "load more" no longer rewrites the whole offline cache.
- **Fixed:** typing in the search boxes of cash receipts, invoices and purchase orders, or in the add-item popup, no longer re-renders the rows or product cards behind it.
- **Extra `useState` / `useEffect`:** present in Schedule order and Update Orders. Low user impact. The unread values in Home cards and the edit-item popup are removed.
- **Recent FlatList to View change:** no meaningful cost.
- **Leaks:** none of note found.

## Other

- ✅ Fixed: on newer Android, bottom buttons (Submit, +, Cash Receipt) sat under the phone's navigation bar.
- ✅ Fixed: the Back button did not close the pickers and popups; empty pickers now say "Nothing to select".
- Open on the staging server: `getdivision` returns 404 for every account, and `site/list` returns a database error.
- Open in the app: with no customer picked, the site list is requested with the text "Customer Code" as the code.
- ✅ Fixed: closing the delivery note screen threw an error (keyboard listener cleanup), which could crash the app. Needs a device check.
- ✅ Fixed: requests now time out (30 s to load, 60 s to save), and list spinners stop when a request fails.
- ✅ Fixed: search text and remarks are now URL-encoded, so `&` or `#` no longer breaks results or cuts the text.
- ✅ Fixed: a list or screen that fails to load now says so and offers Retry, instead of looking empty. This includes the division and landing cost PO dropdowns.
- ✅ Fixed: in cash receipts and invoices, Load More, pull to refresh and Retry keep to the last search, and a late older search no longer overwrites newer results.
- ✅ Fixed: Login now shows a message on a network failure, and the product list no longer reloads when the add-item popup is closed without sending anything.
- ✅ Fixed: invoice, receipt and delivery note PDFs show Retry instead of a blank screen; on iOS, Download now opens the file so it can be saved or shared (not yet tried on a device).
- ✅ Fixed: Purchase Manager tabs keep their filters, rows and scroll position when you switch between them, and update quietly on return.
- ✅ Fixed: in the driver lists, Load More now saves only the new orders to the offline cache instead of rewriting all of them (smoothness not yet checked on a device).
- Known limit: a save that times out may still have reached the server, so check the list before sending it again to avoid a duplicate.
- Unused code: `UpdateProducts.js`, `ScheduleOrders/ProductData.js`, `DriverHome`, `PdfView`, `PrintRecipt`, `MRDetailScreen.js`. `DriverHome`, `PdfView` and `PrintRecipt` are no longer registered in the navigator.
- Welcome, Add New Customer, Settings, Forgot and Change Password were opened by nothing in the app, so they are no longer registered in the navigator. Their files are still in the project.

## Suggested order

1. Test on real devices:
   - iPhone: PDF Download.
   - Android: switch Purchase Manager tabs and scroll the lists.
   - Driver: load several pages, then turn on airplane mode and check that all orders still show.
   - Weak network and offline: ordering, delivery signing, login and logout.
2. Decide how to store the login password (a change may affect the MPIN login).
3. Unused files, remaining lint errors, more automated tests.
