# Lavington Leave

Track staff leave, working days and month-end balances for house and office teams in Kenya. The browser edition supports one administrator and one device. The public site contains the application only. Employee records, the setup file, user credentials, exports and backups must stay private.

## First sign-in

1. Open the published site in a regular, private-to-you browser profile. Avoid private browsing or automatic clearing of site data.
2. Select the setup JSON file you received privately. Enter your assigned username and temporary password, then choose **Sign in**.
3. Enter and confirm a different password of 12 to 128 characters. Save it in a password manager. The dashboard opens only after the new password is saved.
4. Choose **Save backup** on the dashboard and keep the encrypted file somewhere safe. Keep the initial setup file confidential and remove unneeded copies. The temporary password cannot open the activated browser. Each copy of the original setup file can still initialize an independent copy of the original records.

On the same device use the same browser profile, username and new password. The app locks after 30 minutes of inactivity. Settings lets you change your password. It cannot recover a lost password. Save a fresh backup after edits or password changes.

## Storage and moving to a different device

The app keeps the current workspace, including the audit history, encrypted in this browser's IndexedDB. There is no automatic cloud synchronization or central account. Clearing site data, changing browser profiles or losing the device can remove the local copy. A normal Excel report cannot restore a workspace.

On a new device, select your most recent **backup JSON** on the sign-in screen and use the password that protected that backup. Continue on only one device to avoid divergent records. An existing workspace cannot be overwritten by a setup file. Keep old backups safe because they retain their earlier passwords. Printed records, spreadsheets and CSV exports are ordinary readable documents.

## Leave accounting

- House staff start from 31 May 2025 and office staff from 30 April 2026 unless a profile specifies a different cut-off.
- Each month-end adds 2.5 days. Annual leave deducts by default. In Settings, choose which other leave types deduct and maintain movable or newly gazetted holidays. Confirm tentative Eid dates for 2027.
- Opening balances already account for earlier leave. The tracker keeps the earlier history and original card counts separately. It excludes weekends and configured Kenyan public holidays. Check that all dated absences after each cut-off have been entered.
- Use **Import → Template** to get a two-sheet Excel workbook. Import staff with unique names and month-end cut-offs. The Leave tab accepts Full, AM and PM. Omit identity numbers and payroll details. Reports can export Excel or CSV. Employee profiles include printable statements.

## Rebuild and publish

Use Node.js 24. From the source folder run the following commands.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Publish this project from its own [Leave repository](https://github.com/Eeshan-Vaghjiani/Leave). In Settings → Pages, choose Deploy from a branch, then select main and /docs. The build writes the public assets into docs/. Commit changes to the source and the rebuilt assets together. All asset links are relative. The application runs over HTTPS without an external API. The login and account reset require a separate private setup file or encrypted backup. Keep these out of version control.

The app uses the browser's Web Crypto API with AES-GCM and PBKDF2-SHA-256, a fresh salt when changing password and a new IV for each save. Passwords stay on the device. Anyone who knows the starting credentials and obtains the setup file can access the initial data in a separate workspace. Treat that file like the original private roster.

The tests use synthetic staff. Font and dependency licenses are included in the public build.
