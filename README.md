# SOC Command: Setup & Instructor Guide

A cybersecurity class site, hosted on GitHub Pages with Supabase behind it for logins and data.

- **CISO** (you): full control from the **Console**. You create and delete students, reset passwords, upload labs, grade work, award diamonds, run the shop, post announcements and edit ranks.
- **Analysts** (students): log in, play labs, submit work and spend rewards. They can only change their own lab progress and submissions.
- There's no sign-up page. Only accounts you create can get in.

---

## One-time setup (~15 minutes)

### 1. Create the Supabase project
1. Go to **supabase.com** and sign up (free). Click **New project**, give it a name and a database password, and wait for it to finish.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, and click **Run**.
3. Under **Authentication → Sign In / Providers**:
   - Turn **OFF** "Allow new users to sign up".
   - Under **Email**, turn **OFF** "Confirm email".

### 2. Run the add-on scripts
In **SQL Editor → New query**, run each of these files in order (paste all of it, click **Run**):
1. `supabase/user-admin.sql`: lets the Console create students, reset passwords, change roles and delete accounts.
2. `supabase/update-character-grades.sql`: one-time lab submission with CISO unlock, plus the Character Chart.
3. `supabase/update-lab-builder.sql`: the Lab Builder, screenshot uploads and live progress.
4. `supabase/update-class-order.sql`: lets you set the order students are listed in.
5. `supabase/update-chat.sql`: the class chat.
6. `supabase/update-first-login.sql`: new students choose their own password the first time they log in.
7. `supabase/update-character-late.sql`: the Late (L) mark on the Character Chart.
8. `supabase/update-avatars.sql`: profile pictures.
9. `supabase/update-classes.sql`: multiple classes. Your current students are moved into a class called "My Class" (rename it in the Console).
10. `supabase/intel-news.sql`: the Intel news feed. The database fetches cybersecurity news every 30 minutes.
   Then run this as its own query to fetch the first batch now: `select public.intel_refresh();`
11. `supabase/update-python-projects.sql`: saved projects in the Python Lab.

### 2c. Password rules on the server
In **Authentication → Sign In / Providers → Email** (the password settings):
- **Minimum password length:** 10
- **Password requirements:** *Lowercase, uppercase letters, digits and symbols*

The site already checks these rules as students type. This setting makes Supabase enforce them too, so nobody can get around the page. Starting passwords you set in the Console aren't affected, and students must replace them at first login.

### 3. Connect the website
1. In Supabase, go to **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Paste both into `assets/settings.js` and commit the change.

The anon key is designed to be public. The database rules decide what each person can see.

### 4. Make your own CISO account
1. In Supabase, go to **Authentication → Users → Add user → Create new user**.
   - Email: `yourname@soc.local` (for example `mrwang@soc.local`).
   - Pick a password and tick **Auto Confirm User**.
2. In the **SQL Editor**, run:
   ```sql
   update profiles set role = 'ciso' where username = 'mrwang';
   ```
3. Log in on the site with the username `mrwang` and your password.

### 5. First run
1. Open **Console → Labs** and click **Import starter labs**. This adds the Network Isolation Lab.
2. Open **Console → Operators** and create your students. With **Bulk create**, paste one student per line as `First Last`:
   - the username is the first name in lowercase (a second student with the same first name gets a last initial)
   - the display name is the full name
   - everyone gets the starting password you type (remembered only on your computer)

   You get a list to copy or print, and each student picks a new password at first login.
3. Optional: delete the `starter-labs/` folder from the repo afterwards. Files in the repo are public; uploaded labs live in the database behind the login.

---

## Windows app (everyone)
SOC Command also comes as a real Windows program.
- **Download:** the **⬇ Download the Windows app** link on the login page (only shown on Windows), or the newest release on the repo's **Releases** page. The direct link is `https://github.com/wang-ster/page/releases/latest/download/SOC-Command-Setup.exe`.
- **Install:** run `SOC-Command-Setup.exe`. It installs for that user only (no admin password needed) and adds a desktop and Start menu shortcut.
- **"Windows protected your PC":** the app isn't code-signed (that costs money), so Windows warns the first time. Click **More info → Run anyway**. On school-managed computers, IT may need to allow it.
- **Updates:** the app shows the live site, so site and lab changes appear in it right away. You only need a new build to change the app itself (window, icon, menu).
- **Keys:** Ctrl+H main menu, Ctrl+R reload, Alt+Left back, F11 full screen, Ctrl+plus/minus zoom. Press Alt to show the menu.
- **Rebuilding:** edit anything in `desktop/` (bump `version` in `desktop/package.json` for a new release) and push. GitHub builds the installer automatically (Actions tab → *Build Windows app*, about 5 minutes) and posts it to Releases. You can also run it by hand from the Actions tab.

## Install as a desktop app (everyone)
SOC Command can run in its own window with its own icon, like a game, instead of a browser tab.
- **Chrome or Edge (Windows, Mac, Chromebook):** open the site, then click the **install icon** at the right end of the address bar (a monitor with a down arrow). Or use the **⋮ menu → Cast, save and share → Install page as app** (Edge: **⋯ → Apps → Install this site as an app**).
- It then appears in the Start menu / Applications / Dock and can be pinned to the taskbar. Right-click the taskbar icon for shortcuts to Mini-Labs, Chat and the Console.
- To remove it: open the app, click **⋮** in its title bar → **Uninstall**.

The app is the same live site, so updates you push to GitHub show up in it automatically, and logins and progress are shared with the browser version. It needs an internet connection.

## Everyday use (all in the Console)

| Task | Where |
|---|---|
| Add a new mini-lab | **Labs → Upload**: pick the `.html` file and click Upload & Publish. It's live right away. |
| Hide or show a lab | **Labs →** click LIVE / DRAFT |
| Grade work | **Gradebook**: View Work shows written answers; enter a grade and feedback, then Release Grade |
| Let a student resubmit a lab | **Gradebook → Unlock resubmit** (students can only submit once otherwise) |
| Award a diamond | **Operators →** the + button |
| Put students in your gradebook's order | **Operators → ⇅ Set class order**: drag, sort A–Z by first/last name, or paste your list |
| Reset a password | **Operators → Reset PW** |
| Hand out a shop reward | **Requisitions → Fulfill** (Deny refunds the student) |
| Post to students | **Announcements** page (the form at the top is only visible to you) |
| Change XP levels or coin rewards | **Ranks** |

## Lab Builder, Live Monitor and review
- **Build a lab:** go to **Console → Labs → Open Lab Builder**. Add **Instructions**, **Questions** (open response, with points) and **Screenshot uploads**, in any order. The right side previews exactly what students see. **Save & Publish** makes it live.
- **Import a PDF lab:** in the Lab Builder, drop a worksheet PDF on **Start from a PDF** (or click **📄 Import PDF**). It becomes blocks you can edit:
  - the big title → lab title (`Lab 3D: …` sets the code to `LAB-3D`), and `Unit 3 - …` sets the category
  - `Task 1:` / `Part A` lines → section headings
  - `(5 points)` → the question's points
  - `Answer:`, `Steps:`, `Explanation:` → a typed-answer box
  - `Screenshot:` → a screenshot upload
  - `Item: ___` or `Item: _X_` lines → one question each, sharing the prompt's points

  It's a best guess, so check points and wording before **Save & Publish**. Pictures in the PDF aren't copied, and scanned PDFs (no selectable text) can't be read. The PDF is read in your browser and isn't uploaded.
- **Lock / unlock:** tick **Locked** on any block to hide it until you're ready. Unlock it in the builder or with one click in the Live Monitor; students see it within 15 seconds.
- **Live Monitor:** go to **Console → Live Monitor**, or **Monitor** next to any lab. Every student shows their status, progress and last activity, refreshing every 5 seconds.
- **Watch one student:** click their card to see their lab exactly as they have it: answers, screenshots, or, for uploaded HTML labs, the lab itself replayed with their progress. **Live progress** updates every 5 seconds; **Submitted version** shows what they turned in. Grade and unlock resubmission from the same screen.
- **Gradebook → View work** opens the same view for that submission.

Students can paste a screenshot (**Ctrl+V**), drag it in, or choose a file. Screenshots are private: only that student and you can see them.

## Multiple classes (CISO)

Console → Operators → **CLASSES**: add, rename or delete classes, and add students to one. A student can be in more than one class. The single and bulk create forms put new students straight into the class you pick.

The **class switcher** in the top bar chooses which class you're working with, everywhere:

- **Operators, Gradebook, Requisitions, Live Monitor**: show only that class (or ALL CLASSES).
- **Character Chart**: always one class at a time. Grades and points are kept per class, so a student in two classes has a separate grade in each.
- **Class order**: each class has its own order (EDIT CLASS ORDER).
- **Chat**: each class has its own channel, with its own open/closed switch and slow mode. Blocked words apply to every class.
- **Announcements**: post to all classes or to one.
- **Labs**: Console → Labs → FOR CLASSES (or the Lab Builder's checkboxes) picks which classes see a lab. A lab with no classes picked is for everyone.
- **Student View**: previews the class picked in the switcher.

Students in more than one class get the switcher too, for chat and their Character Chart.

## Class Chat
Everyone in the class can talk on the **Chat** page (bottom bar). A red number shows unread messages.
- **Students** post messages up to 500 characters. They can't edit or delete them, so there's accountability.
- **You (CISO)** see moderation controls at the top of the page:
  - **Open/Close** the chat. When it's closed, students can read but not post.
  - Set **Slow mode** (seconds between each student's messages).
  - Edit the **Blocked words** list. Those words are replaced with ****.
  - **Mute** a student, either from the Muted button or by clicking their name.
  - **Clear chat** at the end of the day.
- Hover any message to **Delete** it. Deleted messages vanish for students; you can still see and **Restore** them.
- Your messages are outlined in amber with a CISO tag.

## Python Lab (everyone)
A place to write and run Python for fun: **Python** in the bottom bar, or the **Python Lab** card on the main menu.
- It's real Python 3 ([Pyodide](https://pyodide.org)), running entirely in the browser. Nothing is graded.
- **RUN** (or **Ctrl+Enter**) runs the editor; **STOP** ends a runaway loop. `input()` works: students type answers right in the console.
- After a run, the **>>>** prompt works like Python's own shell, with the program's variables still there.
- Errors highlight the line that caused them in red.
- **EXAMPLES** has starter programs: guess the number, a Caesar cipher, a password checker, a hash cracker, a login-log analyzer, a matplotlib chart and ASCII art.
- **THEME** offers 7 looks: SOC Command (retro), Dark Modern and Light Modern (VS Code style), Midnight, Paper, Green Screen and High Contrast. The plain themes also hide the animated background and ticker. Each student's choice is saved on their device.
- **PROJECTS:** students press **SAVE** to keep their code as a named project (up to 100 each). After that every change saves automatically to Supabase, so projects follow them to any computer. Click the project name to rename it. Code that isn't saved as a project stays in that browser only.
- **You (CISO)** get a **STUDENT PROJECTS** tab under PROJECTS, filtered by the class in the top bar. Open any student's project read-only, run it, or **SAVE A COPY** for yourself. Students can't see each other's projects.
- **DOWNLOAD** saves a `.py` file and **OPEN** loads one.
- `numpy`, `pandas`, `matplotlib` and friends load automatically on first import (charts show in the console). `turtle`, `tkinter`, `pygame` and internet access aren't available.
- The first visit downloads Python (about 10 MB); after that the browser has it cached.

## Student View (CISO)
Click **👁 View as student** in the Console (or **gear → View as student**). The site switches to exactly what a brand-new student sees:
- no Console or Character Chart
- zero XP and coins
- draft labs hidden and locked questions locked

You can click through labs, type answers and try uploads, but nothing is saved, submitted or bought. A striped bar at the top reminds you; click **Exit Student View** to return. It only affects that browser tab, and opening any CISO page ends it automatically.

## Password rules
Every password box has a **SHOW / HIDE** button: click once to see what you typed, click again to hide it. The Console's password fields are hidden by default too, in case your screen is visible to the class.

When anyone chooses their own password (first login or **gear → Change password**), it must have:
- at least 10 characters
- an uppercase letter, a lowercase letter, a number and a special character
- nothing from their username or name
- no common passwords or patterns (Password1!, aaaa, 1234, abcd)

The requirements stay hidden until the student clicks Save. Each failed attempt reveals one problem at a time. Revealed rules stay listed and turn green as they're fixed, and the next problem only appears once those are done.

## Profile pictures (everyone)
Click your portrait in the top-left (or **gear → Profile picture**):
- **Upload photo:** pick a file, drag one in, or paste one. Drag to position it, zoom in, then choose how pixelated it should be (Off, Light, Medium, Heavy, Extreme), with optional **Retro colors**.
- **Paint avatar:** draw a 16×16 pixel character with the pencil, eraser, fill and color picker. **Mirror** paints both halves at once, and **Start from default avatar** gives you something to edit.

Pictures appear next to names everywhere:
- the top bar and chat messages
- Operators, gradebook and requisitions
- Character Chart and Live Monitor
- the review page

Everyone in the class can see them. You can remove any student's picture with **Operators → Remove pic**.

## Backgrounds (everyone)
Click the **gear → Background** to choose a scene (SOC Room, Calm Grid, Night Sky, Minimal), a color, how much to dim it, and whether it animates. **My image** turns any uploaded picture into pixel art (Chunky / Medium / Fine). Settings are saved for each user on that device, so students on shared computers each keep their own.

## Character Chart (CISO only)
Open **Character** in the bottom bar.
1. Everyone starts at **S** (0 points) each day.
2. Tap a student's buttons as things happen, for example **+2 Active participation** or **−1 Distracted**. Their grade updates live: **E** at +3 or more, **U** at −3 or less.
3. Mark **A** (absent) or **A/x** (excused absence) to replace the grade. **Override** sets E/S/U by hand.
   Press **L** if a student is late: the grade can't be E and shows as **S/L** (or **U/L**). L and the absence marks cancel each other.
4. **Undo** removes the last mark; **Log** shows every mark with its time and lets you add a note.
5. **End-of-day summary** lists every student and their grade. Copy names + grades for your gradebook, download a CSV, or print it.

Change the buttons, their points and the E/U thresholds under **Factors & Rules**. Pick another date to look back at a previous day.

## How ranks work
1. Each lab is worth XP, which the student earns when they **submit** it. Each lab can be submitted once unless you unlock it.
2. Total XP sets their **level**. Every new level is a **milestone** that pays **coins** once.
3. Coins and diamonds are spent in the **Supply Shop**. A purchase creates a ticket, and the cost is held until you fulfill or deny it.
4. Diamonds only come from you.

## Making labs that report a score (optional)
Any HTML lab works as-is, and its saved progress follows the student between devices. A lab can also report a score to the gradebook with:
```js
if (window.SOC_LAB) SOC_LAB.progress({ score: 40, max: 100 });            // live score
if (window.SOC_LAB) SOC_LAB.complete({ score: 40, max: 100, answers: {} }); // auto-submit
```

## Security notes (good class discussion material)
- Uploaded labs run in a sandboxed frame, so a lab can't read anyone's login.
- Balances are checked by the database, so editing the page in the browser can't buy anything.
- Submitting is honor-system: a determined student could submit without doing the work. Your gradebook review is the check.
