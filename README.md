# Haadi 360 website

React + Vite website, core PHP backend and an admin panel.

| Where | Database | Email |
| --- | --- | --- |
| This computer | MySQL | SMTP settings in the admin panel |
| Render (live) | PostgreSQL on Neon | Brevo |

The website uses Neon when `DATABASE_URL` is set, and Brevo when `BREVO_API_KEY` is set. Set them only in Render, never in `backend/.env`.

| Folder | What is inside |
| --- | --- |
| `frontend` | The website and admin panel (React) |
| `backend` | The API, database setup, uploads and emails (PHP) |

## What you need

- Node.js 20.19 or newer
- PHP 8.2 or newer with `pdo_mysql`, `mbstring`, `openssl` and `fileinfo` (included in XAMPP)
- MySQL 8 running on this computer (the server used by MySQL Workbench)

Check them in a terminal. If `php` is not found, add `C:\xampp\php` to your Windows PATH.

```powershell
node -v
php -v
```

## First-time setup

Open a terminal in the project folder, `C:\Haadi 360 multipage website`.

1. Install the website packages.

   ```powershell
   npm --prefix frontend install
   ```

2. Create the database, tables and starting content.

   ```powershell
   php backend/setup.php
   ```

   This is already done on this computer. On a new computer, the first run creates `backend/.env`. Put your MySQL password after `DB_PASS=` in that file and run the command again. Running it again is safe: it never overwrites your content.

In MySQL Workbench the database is called `haadi360`.

## Run the website

You need two terminals, both open in the project folder. Keep both running.

Terminal 1, the PHP backend:

```powershell
npm --prefix frontend run php
```

Terminal 2, the website:

```powershell
npm --prefix frontend run dev
```

Then open:

- Website: http://localhost:5173
- Admin panel: http://localhost:5173/admin

Press `Ctrl + C` in a terminal to stop it.

## Sign in to the admin panel

Enter the username `admin` and the password `admin123`. **Change the starting password** in Account & security before the website goes live.

### Two-step verification (optional)

It is off by default, so only the password is needed. To turn it on:

1. Open Account & security, enter the current password under Two-step verification and choose Turn on.
2. Scan the QR code with Google Authenticator, Microsoft Authenticator or Authy. You can type the key instead of scanning.
3. Enter the 6-digit code from the app.
4. Save the 8 recovery codes. Each one lets you sign in once if you lose your phone.

After that, you need your password and a new code from the app each time. Turn off is in the same place.

Lost your phone and your recovery codes? Run this to turn two-step verification off, then sign in with your password:

```powershell
php backend/tools/reset-two-step.php
```

## Edit the website

- **Website pages** in the sidebar lists every page. Open a page to see its sections, then choose Edit.
- **Show on website** shows or hides a section.
- **View on website** opens that section in a new tab.
- **Map**: open the Contact page, edit Map and paste coordinates or a Google Maps link under Exact location.
- **PDF on a button**: open Our Services, edit a service, open the button and choose Upload PDF. The button then downloads that PDF. Remove PDF makes it open its link again.
- **robots.txt and sitemap.xml** are files in `backend/public`. Add new pages to `sitemap.xml` by hand.
- **Header & Footer** holds the menu, footer, social media links and WhatsApp number.
- **Enquiries** and **Interest forms** hold everything visitors send, even if email is turned off.

## Email (SMTP)

Open Email in the admin panel, choose your email service, fill in the sign-in details, save, and send a test email.

| Service | What to use |
| --- | --- |
| Hostinger | Full email address and mailbox password |
| Google | An App password from your Google account, not your normal password |
| Microsoft | Microsoft 365 business email. The administrator must allow Authenticated SMTP for the mailbox |
| Zoho Mail, GoDaddy | Full email address and mailbox password |
| Other | Server name, port and security type from your email company |

## Put the website on Render

1. In Render, choose New > Web Service and connect this GitHub repository.
2. Render finds the `Dockerfile`, so Language is Docker. Leave Root Directory empty and choose the region Ohio, which is where the Neon database is.
3. Under Environment Variables add:

   | Key | Value |
   | --- | --- |
   | `DATABASE_URL` | The connection string from Neon |
   | `BREVO_API_KEY` | An API key from Brevo (Settings > SMTP & API > API keys) |
   | `APP_KEY` | Choose Generate |

   Keep `APP_KEY` the same afterwards. It protects two-step verification.
4. Set Health Check Path to `/robots.txt` and create the service.
5. Open `/admin` on the new address, **change the starting password**, then enter the website address in Website settings.
6. Open Email, enter the sender and receiver, save and send a test email. The sender must be verified in Brevo under Senders.

Uploaded images and resumes are also kept in Neon, because Render empties its disk on every deploy. Admins have to sign in again after a deploy.

### Send changes from this computer to the live website

Code: push to GitHub, and Render deploys it.

Content: the two databases are separate. To replace the live page content and images with the ones on this computer, run these in PowerShell. The live login, form entries and email settings are kept, but page edits made on the live website are lost.

```powershell
$env:NEON_DATABASE_URL = "paste the connection string from Neon"
```

```powershell
php -d extension=pdo_pgsql backend/tools/copy-to-neon.php --content
```

## Put the website on PHP and MySQL hosting instead

1. Build the website. The files go into `backend/public`.

   ```powershell
   npm --prefix frontend run build
   ```

2. Upload the `backend` folder to your hosting. Point the domain's document root to `backend/public`, so that `.env`, `storage` and `src` stay private.
3. Create a MySQL database and user on the hosting, copy `.env.example` to `.env`, fill in the database details, then run `php setup.php` in the `backend` folder. Do not reuse the MySQL root account.
4. Let PHP write to `backend/storage` and `backend/public/uploads`.
5. Turn on HTTPS, then sign in to the admin panel, change the password and enter the website address in Website settings.

To move content you edited on this computer, export `haadi360` in MySQL Workbench and import it on the hosting. Copy `APP_KEY` from this computer's `backend/.env` too, and also copy `backend/public/uploads` and `backend/storage/resumes`.

To check the built website on this computer, run the PHP backend and open http://127.0.0.1:8000.

### Security checks for the live domain

These are set at your domain or hosting company, not in this project:

- SPF, DKIM and DMARC records for email
- CAA record and DNSSEC
- A test at ssllabs.com and securityheaders.com
- Once a month: `npm --prefix frontend audit`, plus PHP and MySQL updates

## If something goes wrong

| Problem | Fix |
| --- | --- |
| "The PHP server is not running" | Start terminal 1 |
| "Found another Vite dev process" or "Port 5173 is already in use" | The website is already running in another terminal. Use that one or close it |
| "Could not connect to MySQL" | Start the MySQL service (MySQL80 in Windows Services) and check `backend/.env` |
| "Too many attempts" at sign in | Wait 15 minutes |
| Test email fails | Read the message in the popup. Usually the password or an app password is needed |
