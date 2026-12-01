# Garage

A small app for your phone that keeps track of your cars and their modifications:
what is planned, bought and installed, with links to the parts.

Everything is stored on the device, in the browser's own database (IndexedDB, through
the Dexie library). There is no server, no account and no external database.

## Finding your way around

- **Home** (the first icon in the bottom bar): your cars first, each with its odometer and how
  many modifications are installed and pending; then "Needs attention" (a service due, a
  reading overdue, a part to buy, a recurring payment due within a week); this month's
  spending against the budget; and the modifications' totals across the garage.
- **The round "+"** is on every screen and adds anything: a fill-up, a mileage reading, a
  modification, another expense, photos or a new car. It uses the car you are looking at, or
  asks which one.
- **A car** has four tabs: *Summary* (what wants doing, mileage and next service, what the
  modifications add up to, where the money goes, the car's specs and notes), *Mods* (the
  list, its filters and the spreadsheet import/export), *Mileage* (odometer, service, the
  charts one at a time, fuel consumption, the readings) and *Photos*. The name at the top
  switches to another car on the same tab; the pencil edits the car.
- **Expenses** (the wallet) has four tabs: *Summary* (the period's spending, budget, what the
  numbers say, the chart, categories), *Records* (each expense), *Recurring* (recurring costs and
  the next payments) and *Plan* (planned vs. actual). The car filter and the period stay as
  you move between them.
- **Settings** (the gear): your data first (export everything, import, using more than one
  device), then language, currency, units, saved lists.

## What it does

- Add, edit and delete cars: nickname, make, model, year, colour, and optional specs
  (engine, displacement, power, fuel, transmission, drivetrain, purchase date and price).
- Add, edit and delete modifications on a car: name, brand, category, priority (low, medium,
  high), any number of links with an optional label, notes, and any number of expenses (part,
  shipping, paint, installation…).
- Saved lists: the brands, categories, expense labels, link labels and car makes you type are
  remembered and offered as chips to tap the next time, the most recently used first (up to
  eight; under brand, category and make, typing narrows them down). A name typed again with
  other capitals or without its accent is saved the way the list already spells it.
  Settings → Saved lists shows every list and removes a name from it (cars and modifications
  that use the name keep it, and saving one of them puts it back).
- A modification can need others of the same car (new wheels need new tires). The card shows
  what it needs and what needs it (tap one to open it), what the lot costs together, and calls
  out a needed one that has fallen behind ("Still to buy: …"). The form never offers a
  modification that would close a loop, and deleting one frees the ones that needed it.
- Every modification has a timeline, Planned → Bought → Installed, with a date for each
  step. "Mark as bought today" on the card moves it on and stamps today; the edit form
  lets you pick each date and move the step back or forward.
- Photos: add them to a modification (before, during, after) from its form, or to the car from
  its gallery, straight from the camera or the photo library. Every photo is shrunk to phone
  size before it is stored. A car's gallery shows all of them; tap one for a full-screen
  viewer with swipe, "use as cover" and delete. The cover photo (chosen, or the first one)
  appears on the garage card and as a banner on the car screen.
- Mileage and service: log what the odometer shows (from the car screen, or when marking a
  part installed), and the services you do. A reminder appears when a month has passed
  without a reading; the garage card shows it too, and so does the app icon on iPhones that
  support badges. The mileage screen has the evolution charts (below), the average per
  month, this month and a yearly estimate, when the next service is due (by distance or by
  date, whichever comes first, and when you'll get there at your pace), and the history.
  The service interval defaults to 10,000 km or a year and can be changed per car.
  Distances show in km or miles (automatic from the phone's region, or chosen in Settings).
- Filter a car's modifications by step, category and priority, and sort them by newest,
  priority (what is installed goes last), cost or name; the counts and the money spent
  (bought and installed) and planned follow the category and priority chosen.
- Spreadsheets: import many modifications into a car at once, from a CSV file or from cells
  pasted straight out of Excel, Numbers or Google Sheets, and export a car's modifications in
  the same layout (see "The spreadsheet layout" below). The import shows what it understood,
  row by row, before anything is saved. Rows with a problem are left out with the reason;
  fix them and import the sheet again: what is already on the car, by name, is skipped.
- A car with hundreds of modifications still opens quickly: the list is drawn thirty at a
  time, as you scroll.
- Overview: Home and each car's Summary show the money spent (and how much of it in the
  last twelve months), what is planned and what it would cost, how many modifications are
  installed, and what is bought but still on the shelf. A short list of suggestions says what
  wants doing first: a service due, a reading overdue, a part to buy before another can be
  installed, parts waiting to be fitted, the next planned modification by priority and cost;
  tapping one opens the modification, logs a reading or goes to the car's Mileage tab. The
  car's Summary also shows where the money goes by category, under its cover photo.
- Expenses (the wallet in the bottom bar): every expense of what was bought or installed, on
  the day it was bought (or installed, when that is the only date), for all cars or one, by
  month, year or all time. It shows what was spent, the usual month (the average of the last
  twelve, once the expenses span three months with money in at least two), what is still planned and what it will
  likely cost, a chart by month (by year for all time; tap a bar to jump to it), spending by
  category, and each expense (tap to open its modification). An optional monthly budget for
  the whole garage shows how a month or a year stands against it (not shown when one of
  several cars is chosen). Planned vs. actual: when a modification leaves Planned, what it was expected to cost is
  kept ("Expected cost" in its form, which can also be typed in later) and compared with what
  it really cost; "Mark as bought" keeps the amounts as they were, so edit them to what it
  really cost. "What the numbers say" points out a month well above the usual one, where
  the year will likely end, a category that takes most of the money or runs over its plan,
  how far costs land from the plan overall, when the planned list will be paid at the budget
  (or the usual month), and expenses without a date.
- Running costs (added with the "+", listed in Expenses): fuel, insurance, IPVA, licensing, maintenance,
  parking and tolls, washing, fines, other. A cost is paid once (a tank of fuel) or is
  recurring: an amount per payment, the months of the year it is paid in (every month, every
  3 or 6 months, once a year, or any months picked by hand) and the day of the first payment.
  Each payment of a recurring cost counts by itself on its day; tap one to change what was
  really paid or mark it as not paid. Changing a recurring cost applies from today on (what
  was already due keeps its old amount) unless you choose "past payments too"; "Stop from
  today" ends it. They count in every total, chart, category and budget; the payments due in
  the next 60 days are listed under "Coming up", the year's projection counts the ones still
  due, and "keeping the cars running" says what they take a month (so the planned list is
  paid with what the budget leaves after them).
- Mileage evolution, on the car's Mileage tab (and a small line of it on the Summary, which
  leads there), one chart at a time: for the last 6 months, the last year or all of it, the odometer over time
  carried on ahead (dashed) at the average distance per month, with the next service and each
  10.000 (km or miles) on the way and when they should come; the distance of each month with
  the months ahead at the average; and the consumption of each fill-up with its average.
  Touch a chart to read a point. Under the odometer: where it should be in a few months, and
  what the next 12 months take in distance, fuel and money at the average pace and consumption.
- Fuel consumption: a fuel cost can say how much went in and what the odometer showed (the
  odometer also becomes one of the car's mileage readings). From two fill-ups on, the car's
  Mileage tab shows the average consumption, the last
  fill-up's against that average, and what a kilometre costs in fuel. A stretch is measured
  from one fill-up with an odometer to the next, with all the fuel that went in after the
  first; a fill-up without a volume in between makes that stretch unknown, so it is left out.
  It works best filling the tank each time: partial fills even out in the average, but not
  in the last fill-up's number.
  Settings → Fuel chooses litres or US gallons, and consumption as distance per fuel (km/l,
  mpg) or fuel per 100 of distance (L/100 km); automatic follows the phone's region.
- In American English or Brazilian Portuguese: it follows the phone's language, and can be
  switched in Settings. Dates and numbers are written the way that language writes them.
- Prices are shown in the currency of the phone's language and region (reais on a Brazilian
  phone), unless another one is chosen in Settings. Switching the app language never changes it.
- A floating bar at the bottom switches between Home, Expenses and Settings, with a round "+"
  button beside it that adds anything from any screen (see "Finding your way around").
- Takeout: Settings → Your data exports everything, photos included, as one zip file you can
  read and the app can import again, on this device or another. Importing merges by default,
  so two devices stay in step by passing the file back and forth (see "Your data: takeout
  and more than one device" below).
- Works offline once opened, and installs to the home screen.

## Run it on a computer

    npm install
    npm run dev        # development, http://localhost:5173
    npm run build      # makes the finished site in dist/
    npm run preview    # serves dist/ at http://localhost:4173
    npm test           # the tests
    npm run lint       # checks code rules, including which layer may use what
    npm run format     # tidies formatting (Prettier)
    npm run check      # everything a change should pass: types, lint, formatting, tests

## Put it on your iPhone

The app is a plain static site: the `dist/` folder is all there is to host. An iPhone only
installs it properly from an **https** address, so it needs to be on a host first. Any static
host works, and all paths are relative so it also works in a sub-folder. Two easy ones:

- **Netlify Drop** – open https://app.netlify.com/drop on a computer and drag the `dist`
  folder (or `garage-site.zip`) onto the page. You get an https address straight away.
- **GitHub Pages / Cloudflare Pages / Vercel** – push this folder to a repository and set
  the build command to `npm run build` and the output folder to `dist`.

Then on the iPhone:

1. Open the address in **Safari**.
2. Tap the Share button, then **Add to Home Screen**.
3. Open Garage from the home screen icon. It runs full screen and works without signal.

## Good to know

- Photos count towards the space the app may use on the phone. Each one is stored at about
  1600 pixels on its longest side (roughly 100–400 KB), so hundreds fit comfortably; Settings
  shows how much is used.
- The data lives inside the installed app on that one phone, and removing the app from the
  home screen removes its data: export it now and then (Settings → Your data). Nothing syncs
  by itself; the exported file is how it gets to another device. The copy in Safari
  and the copy on the home screen keep separate data, so add your cars in the home screen app.
- The backup is the file from Settings → Your data → Export everything (see "Your data:
  takeout and more than one device"). A car's modifications can also be exported to a
  spreadsheet (without photos and odometer readings) and imported into another car.
- If you publish a new version to the same address, the app updates itself the next time
  it is opened with a connection; your data is kept.

## Your data: takeout and more than one device

Settings → Your data → **Export everything** makes one file, `garage-2026-11-28-1432.zip`
(`garagem-…` in Portuguese; the day and the time it was made). On a phone it goes to the share sheet (AirDrop, Save to Files,
iCloud Drive, another app); on a computer it is a download. Inside:

    READ-ME.txt            what each file is, in the app's language
    garage.json            all the data, as text
    photos/<car>/…jpg      the photos, as ordinary pictures
    thumbnails/<car>/…jpg  their small copies

`garage.json` is written to be read: each car with its `modifications`, `costs`,
`recurringCosts`, `readings`, `services` and `photos` inside it, then `savedLists`,
`settings` and `deleted`. Days are `2026-11-28`, times are ISO, distances are kilometres and
fuel is litres whatever the app shows. Amounts are plain numbers.
`settings` holds what travels with the data: the currency the amounts are in and the
monthly budget; the language and the units are each device's own and stay out of the file.
Every record has an `id` that is the same on every
device and an `updatedAt`; records point at each other by those ids (a modification's
`needs`, a photo's `modification`). `deleted` lists what was deleted and when.

**Import** takes that zip back and shows what it would change before anything is saved:

- **Merge** (the default) joins the file with what is on the device, record by record: what
  only the file has is added; of what both have, the copy changed last stays; what one side
  deleted is deleted on the other too, unless it was changed there after the deletion.
  Importing the same file twice changes nothing.
- **Replace everything** makes the device exactly what the file says, after asking once more.
  What was only on the device is lost. This is the one for restoring a backup.

A takeout that was unpacked and zipped again as a folder is read too. If you changed
`garage.json` by hand, also set that record's `updatedAt` to the current time (same format,
`2026-11-29T14:32:00.000Z`): the copy changed last is the one that stays, on this device and
on the others, and that time is how a hand edit says it is the latest.

Either way it is all or nothing: a file that is damaged, or that a newer version of the app
made, is refused with the reason, and nothing changes.

**Two devices** (a phone and a computer, two phones): export on the one you used last, send
the file across (AirDrop, or a folder in iCloud Drive that both see), import it with Merge on
the other. It works in both directions and in any order, so do it whenever you change
devices. Start a new device by importing: what came from the other device is recognised and
never added twice, but a car typed in again by hand is another car. There is no server in this, and nothing to set up: the file is the whole mechanism,
and it is also the backup. What it can't do is sync by itself, and two changes to the *same*
record on both devices between two exchanges end with the more recent one (the whole record,
by the devices' clocks).

## The spreadsheet layout

One row per modification, under a row with the column titles (a heading above that row is
fine; a row that adds up the sheet, named Total or Subtotal, is left out). Only the name
column is required, wherever it is; leave out the ones you don't use.
"Download the template" in the import sheet gives a file with every column and three example
rows (`garage-template.csv` and `garagem-modelo.csv` in this folder are the same files).

| Column (English)       | Coluna (português)     | What goes in it                                                     |
| ---------------------- | ---------------------- | ------------------------------------------------------------------- |
| Modification           | Modificação            | The name. Required.                                                 |
| Brand                  | Marca                  | Who makes it.                                                       |
| Category               | Categoria              | Suspension, Wheels & tires… your own words.                         |
| Priority               | Prioridade             | Low / Medium / High (Baixa / Média / Alta). Empty means medium.     |
| Step                   | Etapa                  | Planned / Bought / Installed. Empty: the last step that has a date. A date for a later step than the one written is reported, not guessed. |
| Planned on, Bought on, Installed on | Planejado em, Comprado em, Instalado em | Dates: 15/03/2026 in Portuguese, 03/15/2026 in English, or 2026-03-15. |
| Expense 1, Amount 1    | Gasto 1, Valor 1       | What the cost is for, and how much. Repeat with 2, 3… for more.     |
| Expected cost          | Custo previsto         | What it was planned to cost, to compare with the expenses. Left alone on a planned row, where the expenses are the plan. The app fills it in when a modification leaves Planned. |
| Link 1, Link name 1    | Link 1, Nome do link 1 | A web address and an optional name. Repeat with 2, 3… for more.     |
| Needs                  | Precisa de             | Names of other modifications (in the sheet or on the car), separated by ";". |
| Notes                  | Anotações              | Anything else.                                                      |

- Titles are matched without regard to capitals and accents, in either language, and common
  other names work too ("Name", "Part", "Description", "Price", "Cost", "Status", "Obs"…, also
  with a unit after them as in "Valor (R$)"; a lone "Price" or "Valor" column is the first
  expense). So do other words for the steps ("Ordered", "On the way", "Done", "Concluído"…). Columns the app doesn't know are left out, and the
  preview says which (a "Shop"/"Loja" column is one of them: name it "Link name 1" if it is
  the name of the link beside it).
- Files may use "," or ";" between cells (Brazilian Excel writes ";") or tabs, which is what
  copying cells gives. UTF-8 and the older Windows encoding are both read.
- Amounts like 1250,50 / 1.250,50 / R$ 1.250,50 (Portuguese) or 1250.50 / $1,250.50 (English).
  What "1,250" and 03/04/2026 mean follows the app's language (in Portuguese: 1.25 and
  3 April). Two exceptions: a file the app exported in the other language is read that
  language's way, and a date in the sheet that can only be read one way (25/12/2026) settles
  the order for all of them. A dash in an amount cell, as Excel's accounting format shows
  zero, is zero.
- An export is written for the app's current language: ";" and decimal commas in Portuguese,
  "," and decimal points in English. Photos and odometer readings are not part of it. A cell
  that starts with = + - or @ gets an apostrophe in front, so the spreadsheet doesn't take it
  for a formula; the import takes it off again.
- Importing only adds. A row named like a modification the car already has is skipped (that
  is what lets you fix a row and import the same sheet again), so a sheet can't be used to
  change what is already in the app, and two different modifications can't share a name
  across imports. "Needs" works by name too; a name with ";" in it can't be needed from a sheet.

## How the code is organised

Three layers, each only using the ones below it:

1. **`src/domain/` – the rules.** Plain TypeScript, no React, no storage, easy to test on
   its own: what a car and a modification are, the Planned → Bought → Installed timeline,
   adding up expenses, reading and formatting money, dates, links; the remembered names
   (`terms.ts`, which also says which field feeds which list), what needs what
   (`dependencies.ts`), filtering and sorting the list (`mod-list.ts`), the overview's numbers
   and suggestions (`overview.ts`), the running costs and their schedules (`costs.ts`), fuel
   consumption and its units (`fuel.ts`, `volume.ts`), the mileage over time and ahead
   (`mileage-trend.ts`), the expenses by period, budget, planned vs. actual and what they say
   (`expenses.ts`), and the takeout: what `garage.json` holds and how it is checked when read
   (`takeout.ts`), and how two takeouts are joined into one (`takeout-merge.ts`).
2. **`src/data/` – storage.** The only place that touches the on-device database (Dexie).
   `db.ts` is the database and its versions, `legacy.ts` carries data from earlier versions
   over, and `cars.ts`, `mods.ts`, `costs.ts`, `mileage.ts`, `photos.ts`, `terms.ts`,
   `settings.ts` are the reads and writes screens use (save, delete, "mark as bought", and
   live lists that update by themselves). Saving a car or a modification puts its names on the
   saved lists in the same transaction. `stamps.ts` gives every record, whoever writes it,
   an id that is the same on every device and the time of its last change, and leaves a note
   for what is deleted; that is what lets `takeout.ts` export everything and import a file
   by merging or replacing (`takeout-rows.ts` turns a stored record into the file's and back).
3. **`src/features/` – the screens**, one folder each. A form's or a flow's logic is a plain
   file next to it (`car-form.ts`, `mod-form.ts`: what the fields hold and how they become a
   car or a modification); the `.tsx` file only draws it.
   - `garage/` – Home: the cars, what needs attention, this month, the modifications' totals.
   - `quick-add/` – the "+" menu and the form it opens.
   - `cars/` – one car: the frame its tabs share, the Summary and Mods tabs, its specs and
     its form.
   - `mods/` – a modification's card, timeline and form.
   - `mileage/` – the car's Mileage tab, its forms and the reminder.
   - `overview/` – the pieces of a car's Summary (tiles, suggestions, category bars) and what
     a suggestion says in words.
   - `photos/` – the pieces the others share: the add-photos button, thumbnails, the cover
     banner, the gallery and the full-screen viewer.
   - `expenses/` – the Expenses screen, one file per tab (its budget form logic in
     `budget-form.ts`); `costs/` – the running costs' form, a payment's sheet and the list of
     recurring costs.
   - `sheet/` – the spreadsheet import and export: `mod-sheet.ts` is the layout (reading a
     table into modifications with row-by-row problems, planning what goes into a car, writing
     modifications out), `sheet-words.ts` collects the column titles from both languages,
     `ImportSheet.tsx` is the two-step import.
   - `takeout/` – Settings' "Your data" card (`TakeoutCard.tsx`) and the import sheet
     (`ImportTakeoutSheet.tsx`); `takeout-file.ts` makes the zip and reads one back,
     `import-summary.ts` turns what an import changes into the lines that say so.
   - `settings/` – the Settings screen.

Texts live in `src/i18n/` (i18next): `locales/en-US.ts` has every text in English and is the
reference; `locales/pt-BR.ts` has the same keys in Portuguese, and TypeScript fails the build if
a key is missing or misspelled anywhere. To add a text, add it to both files and use
`t("area.key")` in the component. To add a language, copy `pt-BR.ts`, translate it, and list it
in `languages.ts` and `index.ts`. Rules never produce words: a form check returns a text key
(`problem.ts`), and the screen turns it into words in the current language.

Around them:

- `src/app/` – the app shell: which screen is showing, the bottom bar and its "+" button, the
  error screen; every tab is a route of its own in `router.ts`.
- `src/components/` – shared pieces: the form sheet, the screen layout, the tab links, and the
  shadcn components in `ui/`.
- `src/lib/` – small helpers that know nothing about cars: `image.ts` (shrinking a picked
  photo), `csv.ts` (tables as text: CSV and pasted cells), `text-file.ts` (the encoding of a
  saved spreadsheet), `zip.ts` (files into one zip and back), `save-file.ts` (handing a file
  over: share sheet or download).

`npm run lint` fails if a screen talks to the database directly or a rule imports React.
Tests sit next to the file they test (`*.test.ts`).

Other files: `src/styles.css` – the black & white theme (light and dark follow the phone's
setting); `tailwind.config.js` – fonts (Inter, Space Grotesk) and colours; `vite.config.ts` –
app name, icons and offline setup.
