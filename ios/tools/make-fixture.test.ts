import "fake-indexeddb/auto";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { it, expect } from "vitest";
import { saveCar } from "@/data/cars";
import { saveCost, saveRecurring, settleDue } from "@/data/costs";
import { GarageDB } from "@/data/db";
import { saveReading, saveService } from "@/data/mileage";
import { NO_EXTRAS, saveMod, deleteMod } from "@/data/mods";
import { addPhotos } from "@/data/photos";
import { setCurrency, setMonthlyBudget } from "@/data/settings";
import { exportTakeout } from "@/data/takeout";
import { packTakeout, readTakeoutFile } from "@/features/takeout/takeout-file";

const OUT = process.env.FIXTURE_OUT as string;
const jpeg = (n: number) => new Blob([new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9])], { type: "image/jpeg" });

it.skipIf(!OUT)("writes a takeout made by the web app", async () => {
  const d = new GarageDB("fixture");
  const car = await saveCar(undefined, { name: "Projeto", make: "Mazda", model: "MX-5", year: 1994, notes: "nota", engine: "B6", purchaseDate: "2020-05-01", purchasePrice: 30000 }, d);
  const tires = await saveMod(car, undefined, { name: "Pneus", brand: "Michelin", category: "Rodas e pneus", priority: "medium", status: "planned", dates: { planned: "2026-09-01" }, expenses: [{ label: "Peça", amount: 1200 }], notes: "", links: [], dependsOn: [] }, NO_EXTRAS, d);
  await saveMod(car, undefined, { name: "Rodas", brand: "BBS", category: "Rodas e pneus", priority: "high", status: "bought", dates: { planned: "2026-09-01", bought: "2026-10-02" }, expenses: [{ label: "Peça", amount: 3000.5 }], estimate: 2800, notes: "", links: [{ url: "https://example.com/rodas", label: "loja" }], dependsOn: [tires] }, NO_EXTRAS, d);
  const gone = await saveMod(car, undefined, { name: "Apagada", brand: "", category: "", priority: "low", status: "planned", dates: {}, expenses: [], notes: "", links: [], dependsOn: [] }, NO_EXTRAS, d);
  await deleteMod(gone, d);
  await saveReading(car, undefined, { date: "2026-08-01", km: 100000 }, d);
  await saveService(car, undefined, { date: "2026-08-10", km: 100200, notes: "óleo" }, d);
  await saveCost(car, undefined, { type: "fuel", amount: 250, date: "2026-09-01", note: "", liters: 40, km: 101000 }, d);
  await saveCost(car, undefined, { type: "fuel", amount: 260, date: "2026-09-20", note: "", liters: 42, km: 101450 }, d);
  const rec = await saveRecurring(car, undefined, { type: "insurance", amount: 300, months: [1,2,3,4,5,6,7,8,9,10,11,12], start: "2026-06-05", note: "seguro" }, "2026-11-01", "all", d);
  const r = (await d.recurring.get(rec))!;
  await settleDue(r, "2026-07-05", "skipped", d);
  await addPhotos(car, undefined, [{ full: jpeg(1), thumb: jpeg(2), width: 1600, height: 1200 }], d);
  await setCurrency("BRL", d);
  await setMonthlyBudget(1500, d);
  const { document, files } = await exportTakeout(d);
  const zip = await packTakeout(document, files, { name: "LEIA-ME.txt", text: "oi" });
  writeFileSync(OUT + "/web.zip", new Uint8Array(await zip.arrayBuffer()));
  writeFileSync(OUT + "/web.json", JSON.stringify(document, null, 2));
});

it.skipIf(!OUT || !existsSync(OUT + "/native.zip"))("reads a takeout made by the native app", async () => {
  const bytes = readFileSync(OUT + "/native.zip");
  const read = await readTakeoutFile(new Blob([bytes]));
  if (!read.ok) console.log(JSON.stringify(read.error));
  expect(read.ok).toBe(true);
  if (read.ok) {
    console.log("NATIVE OK cars", read.value.document.cars.length, "files", read.value.files.size);
    const d = new GarageDB("fixture-import");
    const { importTakeout } = await import("@/data/takeout");
    const preview = await importTakeout(read.value.document, read.value.files, "merge", d);
    console.log("IMPORTED", JSON.stringify(preview.changes));
  }
});
