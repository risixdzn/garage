import Foundation
import Testing
@testable import GarageCore

let fixtures = ProcessInfo.processInfo.environment["FIXTURES"].map { URL(fileURLWithPath: $0) } ?? URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")

@Suite struct Dates {
    @Test func days() {
        #expect(Day.number("1970-01-02") == 1)
        #expect(Day.from(number: Day.number("2024-02-29")) == "2024-02-29")
        #expect(Day.adding(months: 1, to: "2026-01-31") == "2026-02-28")
        #expect(Day.adding(months: -2, to: "2026-01-15") == "2025-11-15")
        #expect(Day.adding(days: 1, to: "2026-12-31") == "2027-01-01")
        #expect(Month.adding(-1, to: "2026-01") == "2025-12")
        #expect(Month.between("2025-11", "2026-02") == 4)
        #expect(Month.day(31, of: "2026-02") == "2026-02-28")
        #expect(Day.isDay("2026-02-29") == false)
        #expect(Day.isDay("2024-02-29"))
    }

    @Test func stamps() {
        let text = "2026-11-28T14:32:05.123Z"
        let ms = Stamp.milliseconds(text)!
        #expect(Stamp.iso(milliseconds: ms) == text)
        #expect(Stamp.iso(milliseconds: 0) == "1970-01-01T00:00:00.000Z")
        #expect(Stamp.milliseconds("2026-11-28T14:32:05Z") == nil)
    }
}

@Suite struct Money {
    @Test func amounts() {
        #expect(Amount.parse("1.250,50", decimalMark: ",") == 1250.5)
        #expect(Amount.parse("1,250.50", decimalMark: ",") == 1250.5)
        #expect(Amount.parse("1,250", decimalMark: ",") == 1.25)
        #expect(Amount.parse("1,250", decimalMark: ".") == 1250)
        #expect(Amount.parse("R$ 1 250", decimalMark: ",") == 1250)
        #expect(Amount.parse("1.250.000", decimalMark: ",") == 1_250_000)
        #expect(Amount.parse("-5", decimalMark: ",") == nil)
        #expect(Amount.parse("abc", decimalMark: ",") == nil)
        #expect(Amount.parseVolume("40,123", unit: .l, decimalMark: ".") == 40.123)
        #expect(Amount.parseVolume("99999", unit: .l, decimalMark: ",") == nil)
    }
}

func reading(_ date: String, _ km: Double) -> Reading { Reading(car: "c", date: date, km: km) }
func fill(_ date: String, _ amount: Double, _ liters: Double?, _ km: Double?) -> Cost {
    Cost(car: "c", type: .fuel, amount: amount, date: date, liters: liters, km: km)
}

@Suite struct MileageTests {
    @Test func lineAndAverage() {
        let sorted = sortedPoints([reading("2026-01-11", 1000), reading("2026-01-01", 0)])
        #expect(odometerAt(sorted, "2026-01-06") == 500)
        #expect(odometerAt(sorted, "2025-12-31") == nil)
        #expect(averagePerMonth(sorted) == nil)
        let longer = sortedPoints([reading("2026-01-01", 0), reading("2026-01-31", 3000)])
        #expect(abs(averagePerMonth(longer)! - 3000 / 30 * Mileage.daysPerMonth) < 0.001)
    }

    @Test func service() {
        let sorted = sortedPoints([reading("2026-01-01", 10000), reading("2026-03-01", 19500)])
        let outlook = serviceOutlook(lastService: Service(car: "c", date: "2026-01-01", km: 10000), interval: .standard, sorted: sorted, today: "2026-03-01")!
        #expect(outlook.dueKm == 20000)
        #expect(outlook.kmLeft == 500)
        #expect(outlook.state == .soon)
        let over = serviceOutlook(lastService: Service(car: "c", date: "2025-01-01"), interval: .standard, sorted: [], today: "2026-03-01")!
        #expect(over.state == .overdue)
    }

    @Test func reminder() {
        #expect(readingReminder([Point(date: "2026-01-01", km: 1)], today: "2026-01-31").due)
        #expect(!readingReminder([], today: "2026-01-31").due)
    }

    @Test func conflicts() {
        let rs = [reading("2026-01-01", 1000), reading("2026-02-01", 2000)]
        #expect(conflictingReading(rs, date: "2026-01-15", km: 2500)?.km == 2000)
        #expect(conflictingReading(rs, date: "2026-01-15", km: 1500) == nil)
    }
}

@Suite struct FuelTests {
    @Test func legs() {
        let costs = [fill("2026-09-01", 250, 40, 30000), fill("2026-09-15", 260, 42, 30420), fill("2026-09-20", 60, 10, nil), fill("2026-10-01", 240, 38, 30900)]
        let legs = fuelLegs(costs)
        #expect(legs.map(\.km) == [420, 480])
        #expect(legs.map(\.liters) == [42, 48])
        let s = fuelSummary(costs)
        #expect(s.average?.kmPerLiter == 10)
        #expect(s.complete == 3)
    }

    @Test func gap() {
        let costs = [fill("2026-09-01", 250, 40, 30000), fill("2026-09-10", 100, nil, nil), fill("2026-09-15", 260, 42, 30420)]
        #expect(fuelLegs(costs).isEmpty)
    }
}

@Suite struct RecurringTests {
    @Test func dues() {
        let r = Recurring(car: "c", type: .insurance, amount: 100, months: [1, 2, 3], start: "2026-01-31")
        #expect(dueDays(r, from: "2026-01-01", to: "2026-04-30") == ["2026-01-31", "2026-02-28", "2026-03-31"])
        #expect(monthsEvery(3, startMonth: 11) == [2, 5, 8, 11])
    }

    @Test func editFromToday() {
        var g = GarageData()
        let car = Car(name: "A")
        g.save(car: car, now: "2026-01-01T00:00:00.000Z")
        var r = Recurring(car: car.id, type: .insurance, amount: 100, months: Array(1...12), start: "2026-01-10")
        g.save(recurring: r, today: "2026-01-01", scope: .all, now: "2026-01-01T00:00:00.000Z")
        r.amount = 200
        g.save(recurring: r, today: "2026-03-15", scope: .fromToday, now: "2026-03-15T00:00:00.000Z")
        let spending = Spending(mods: g.mods, costs: g.costs, recurring: g.recurring)
        let records = expenseRecords(spending, today: "2026-05-31")
        let sum: Double = records.reduce(0.0) { $0 + $1.amount }
        #expect(sum == 700)
    }
}

@Suite struct GarageEdits {
    @Test func deletingAModCleansUp() {
        var g = GarageData()
        let car = Car(name: "A")
        g.save(car: car, now: "2026-01-01T00:00:00.000Z")
        let tires = Mod(car: car.id, name: "Tires")
        g.save(mod: tires, now: "2026-01-01T00:00:00.000Z")
        g.save(mod: Mod(car: car.id, name: "Wheels", status: .installed, dates: .init(installed: "2026-01-02"), needs: [tires.id]), installKm: 1000, now: "2026-01-02T00:00:00.000Z")
        #expect(g.readings.count == 1)
        g.deleteMod(tires.id, now: "2026-01-03T00:00:00.000Z")
        #expect(g.mods.count == 1 && g.mods[0].needs.isEmpty)
        #expect(g.deleted.contains { $0.id == tires.id })
        #expect(g.names(.brand).isEmpty)
    }

    @Test func advance() {
        var g = GarageData()
        let m = Mod(car: "c", name: "X", expenses: [Expense(label: "Part", amount: 50)])
        g.mods = [m]
        g.advance(mod: m.id, on: "2026-02-01", now: "2026-02-01T00:00:00.000Z")
        #expect(g.mods[0].status == .bought)
        #expect(g.mods[0].estimate == 50)
        #expect(g.mods[0].dates.bought == "2026-02-01")
    }
}

@Suite struct TakeoutTests {
    @Test func readsTheWebAppsTakeout() throws {
        let url = fixtures.appendingPathComponent("web.zip")
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        let contents = try TakeoutArchive.read(url)
        let g = contents.data
        #expect(g.cars.count == 1)
        #expect(g.cars[0].title == "Projeto")
        #expect(g.mods.count == 2)
        #expect(g.mods.first { $0.name == "Rodas" }?.needs.count == 1)
        #expect(g.photos.count == 1)
        #expect(contents.files[g.photos[0].file] != nil)
        #expect(g.monthlyBudget == 1500)
        #expect(g.setting("currency") == "BRL")
        #expect(g.costs.contains { $0.isSkipped })
        #expect(!g.deleted.isEmpty)
        let fuel = fuelSummary(g.costs.filter { $0.car == g.cars[0].id })
        #expect(fuel.average?.km == 450)

        // and writes it back for the web app to read
        let out = FileManager.default.temporaryDirectory.appendingPathComponent("native-\(UUID().uuidString).zip")
        try TakeoutArchive.write(g, to: out, readMe: ("LEIA-ME.txt", "oi")) { id in
            let p = g.photos.first { $0.id == id }!
            return (contents.files[p.file]!, contents.files[p.thumbnail]!)
        }
        let again = try TakeoutArchive.read(out)
        let roundTrip = again.data
        #expect(roundTrip.cars == g.cars)
        #expect(roundTrip.mods.count == g.mods.count)
    }

    @Test func mergeKeepsTheNewest() {
        var a = GarageData()
        let car = Car(name: "Old", createdAt: "2026-01-01T00:00:00.000Z")
        a.cars = [car]
        var b = a
        b.cars[0].name = "New"
        b.cars[0].updatedAt = "2026-01-02T00:00:00.000Z"
        #expect(a.merged(with: b).cars[0].name == "New")
        #expect(b.merged(with: a).cars[0].name == "New")
        var c = a
        c.deleteCar(car.id, now: "2026-01-03T00:00:00.000Z")
        #expect(b.merged(with: c).cars.isEmpty)
        #expect(c.merged(with: b).cars.isEmpty)
    }

    @Test func importPreview() throws {
        let url = fixtures.appendingPathComponent("web.zip")
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        let contents = try TakeoutArchive.read(url)
        let (target, preview) = GarageData().planImport(contents.data, exportedAt: contents.exportedAt, mode: .merge, now: Stamp.now(),
                                                         shownCurrency: "USD", hasPictures: { contents.files[$0.file] != nil })
        #expect(preview.changes[.mods]?.added == 2)
        #expect(target.cars.count == 1)
        let (_, again) = target.planImport(contents.data, exportedAt: contents.exportedAt, mode: .merge, now: Stamp.now(),
                                           shownCurrency: "USD", hasPictures: { _ in true })
        #expect(again.changes.values.allSatisfy { $0.isEmpty })
    }
}

@Suite struct ExpenseTests {
    @Test func summary() {
        let mods = [Mod(car: "c", name: "A", status: .bought, dates: .init(bought: "2026-03-10"), expenses: [Expense(label: "p", amount: 100)])]
        let costs = [Cost(car: "c", type: .fuel, amount: 50, date: "2026-03-12")]
        let s = summarizeExpenses(Spending(mods: mods, costs: costs, recurring: []), period: .month("2026-03"), today: "2026-03-20", monthlyBudget: 500)
        #expect(s.total == 150)
        #expect(s.budget == 500)
        #expect(s.bars.count == 12)
        #expect(s.categories.count == 2)
    }
}
