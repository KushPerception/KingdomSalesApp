# App health report (24 Dec 2026, commit 1aa14d4)

## Verdict

**Not ready to sign off.** The app builds, but there are real functional bugs in ordering, login/logout, delivery signing and background refresh. Performance is mostly acceptable; the main problems are lists reloading or re-rendering when they don't need to.

## How this was checked

| Check | Result |
|---|---|
| Release JS bundle, iOS and Android | Builds |
| ESLint | 54 errors, 653 warnings (33 hook dependency, 30 components defined during render, 21 duplicate keys; many are style-only) |
| Jest | The only test does not run: Jest is not configured for `@onekeyfe/react-native-splash-screen` |
| Screen-by-screen code trace | Done |
| Run on a device or simulator, profiling | **Not done**. Smoothness below is judged from code |

Items marked ✔ were re-checked against the source a second time. The rest come from a single code-reading pass.

## Fix first

Items 1 to 13 were fixed after this report was written (not yet committed or tested on a device). The verdict and screen table describe the code before those fixes.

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

| Area | Status | Main issue |
|---|---|---|
| Splash, MPIN, Reset MPIN | Good | Minor extra effect |
| Login | Minor | Network failure shows no message; password stored in plain text |
| Home order list | Needs fix | #1, #2; each card holds 4 unused states and an effect |
| Cash receipts, Invoices | Needs fix | Load More uses unsearched filters; old responses can overwrite new ones |
| Invoice and receipt PDFs | Needs fix | Blank on failure; iOS "download" success but file not reachable |
| Product list, add/edit item | Needs fix | #4, #5, #13; full reload on every modal close |
| Schedule order | Needs fix | #3, #5, #7, #9 |
| Delivery note, Resend | Needs fix | #4, #8, #9 |
| Driver lists | Needs fix | #1; failures look like "No Data" |
| Material Request | Needs fix | #10, #11 |
| Cost Controller | Needs fix | #11 |
| Purchase Manager | Needs fix | #12; tab switch refetches and loses filters |

## Smoothness, re-renders, extra state

- **Stutter risks:** product list unmounts and reloads after closing the add-item modal, even on Cancel; typing in that modal re-renders every product card; driver "load more" rewrites the whole local database on the UI thread.
- **Re-renders:** typing in the search boxes of cash receipts, invoices and purchase orders re-renders all visible rows.
- **Extra `useState` / `useEffect`:** present in Home cards, Schedule order, Update Orders and the edit-item modal. Low user impact; clean up after the bugs.
- **Recent FlatList to View change:** no meaningful cost.
- **Leaks:** none of note found.

## Other

- ✅ Fixed: requests now time out (30 s to load, 60 s to save), and list spinners stop when a request fails.
- ✅ Fixed: search text and remarks are now URL-encoded, so `&` or `#` no longer breaks results or cuts the text.
- ✅ Fixed: a list or screen that fails to load now says so and offers Retry, instead of looking empty. This includes the division and landing cost PO dropdowns.
- ✅ Fixed: in cash receipts and invoices, Load More, pull to refresh and Retry keep to the last search, and a late older search no longer overwrites newer results.
- ✅ Fixed: Login now shows a message on a network failure, and the product list no longer reloads when the add-item popup is closed without sending anything.
- ✅ Fixed: invoice, receipt and delivery note PDFs show Retry instead of a blank screen; on iOS, Download now opens the file so it can be saved or shared (not yet tried on a device).
- ✅ Fixed: Purchase Manager tabs keep their filters, rows and scroll position when you switch between them, and update quietly on return.
- ✅ Fixed: in the driver lists, Load More now saves only the new orders to the offline cache instead of rewriting all of them (smoothness not yet checked on a device).
- Unused code: `UpdateProducts.js` (the latest two commits edited it), `ScheduleOrders/ProductData.js`, `DriverHome`, `MRDetailScreen.js`.
- Add New Customer, Settings, Forgot and Change Password are not reachable. Confirm that this is intended.

## Suggested order

1. Items 1 to 6.
2. Items 7 to 13.
3. Error messages, timeouts, URL encoding.
4. Re-render and unused-code cleanup, fix Jest.
5. Test on real devices, including offline and weak network.
