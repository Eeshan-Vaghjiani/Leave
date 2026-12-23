# Lavington Leave

This source builds a GitHub Pages frontend backed by Firebase Authentication and Cloud Firestore. It excludes employee records, invitations and project credentials. Deploying it requires an authorized Firebase project. The included emulator tests use synthetic data.

[Open Lavington Leave](https://eeshan-vaghjiani.github.io/Leave/)

## First sign-in

1. Open the private welcome link in your usual browser. Enter your assigned username and temporary password. If you reload before finishing, reopen the original welcome link.
2. Set and confirm your new password using 12 to 128 characters. The dashboard opens after the change. Save your new password in your password manager.
3. Bookmark the ordinary address shown in the browser. Use that address, your username and your new password on any device.

The app signs out after 30 minutes of inactivity. A session lasts at most eight hours. The app refreshes when you return to the page and periodically while open. If another device edits the records while a form is open, close it, refresh, check the latest values and reapply the edit. Store exported spreadsheets and printouts privately.

## Staff and leave

- Choose **Add employee** on the dashboard. For new starters, review the suggested month-end and opening balance before saving.
- Open an employee’s name and choose **Edit details**. **Archive employee** preserves history and hides the person from the dashboard. Restore them from **Settings → Archived staff**.
- **Delete employee** displays the number of leave entries and asks for the employee’s full name. This removes their profile, balances and linked leave in one operation. It cannot be undone. The audit history remains.
- Choose **Record leave** to add an absence. Use the pencil next to an absence to edit or remove it. Confirm a negative balance only after checking the projected dates.
- Use **Reports** to export history and balances. The **Audit log** records changes. Keep exports private.

## Leave accounting

Each completed month after the opening date earns 2.5 days. House balances start at 31 May 2025 and office balances at 30 April 2026 by default. Earlier dated leave stays in history and does not reduce the opening balance twice. Use the as-of field for a historical statement. The tracker can show the archived closing figures where exact dates are available.

Annual leave deducts by default. Other leave types can be changed in Settings for future entries. Half days use AM or PM on a single working day. Review the holiday list for new gazette notices and confirm tentative 2027 dates. Check the dated leave history for gaps after each employee’s cut-off. In Import, download the Excel template for additional employees and absences. Omit national ID and payroll information.

## Build and test

Use Node.js 24. The cloud tests were run with Firebase CLI 14.27.0 and Java 21 on the local machine. Keep the CLI available on the command path.

```sh
npm ci
npm run typecheck
npm run test:cloud
```

The full test suite uses a demo project with local Auth and Firestore emulators. Running npm test on its own skips those integration tests.

## Operator deployment

1. Use a dedicated, empty Firebase project. Register a Web app, enable email and password sign-in and create the default Firestore database in production mode. Verify the project and intended database location before creating resources. Do not replace security rules in an unrelated project.
2. Set the environment variables FIREBASE_PROJECT and FIREBASE_WEB_KEY from the registered app. These public web settings identify the project. Provision administrative access through Google Application Default Credentials outside the web directory. Sign in with the Firebase CLI for rule deployment.
3. Deploy Firestore rules before loading records. Build the web files with the same project settings.

```sh
firebase deploy --only firestore:rules --project "$FIREBASE_PROJECT"
npm run build
```

4. For a new account, supply LEAVE_USER, LEAVE_TEMPORARY and LEAVE_INVITE through a private environment. The temporary password is 1 to 11 characters and works only in combination with the random welcome code. LEAVE_INVITE must be an absolute path ending in .private outside the project. Keep that file confidential. The provisioning program writes the link to that file without printing it. It requires email sign-up to be enabled during provisioning. It uses a synthetic login alias on the project domain, so password recovery requires the project owner.
5. Feed the validated private roster into the provisioning command through standard input. Each employee tuple contains a name, joining date or empty string, group and annual credit, used and closing triplets. Supply three triplets for House and four for Office. Each card contains a matching name and a list of start date, end date and original days tuples. Dates may be ISO dates or eight-digit calendar dates. The outer array contains the staff list and then the card list. The test in tests/firebase.test.mjs includes a synthetic example.

```sh
npm run provision < "$PRIVATE_ROSTER"
```

The script checks anonymous and pre-activation denial, writes both new documents atomically with creation preconditions and verifies access again. It refuses to overwrite an existing workspace. If provisioning is interrupted, use the same private invitation and inspect any existing account and database before proceeding. Do not issue a second independent workspace. The activation page asks for a replacement password before showing the records. Treat possession of the welcome link and temporary password as full account access. The UI enforces the password change. Firestore enforces access by authenticated owner and session time, and cannot independently check the password change itself.

6. Commit the generated docs/ folder to the standalone Leave repository with the source changes. In GitHub Pages settings select the main branch and /docs. Check deployment status and verify the published sign-in page has no file selector. Keep all private files, logs, credentials, exports and workbooks out of Git. Never deploy emulator settings or test credentials. Keep the welcome link private. Leave the actual first password change to the recipient.
7. If moving from a browser-only installation, preserve its most recent backup and reconcile any edits with the private source before switching. No device records are silently uploaded by the new frontend.

Firestore stores the current book in one private document. The client caps it at 980,000 UTF-8 bytes. Each change also creates a revision event. Schedule a migration to smaller documents before approaching that limit. Review the database backup policy separately. Spreadsheet exports omit administrative account state and audit history.
