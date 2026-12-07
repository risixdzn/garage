import Foundation

// Odometer readings, services, and what can be worked out from them.
// Distances are in kilometres; days are "YYYY-MM-DD" calendar days.

public enum Mileage {
    /// How often the app asks for a new reading.
    public static let readingEveryDays = 30
    /// "Soon" means within this many days, or within this share of the interval's distance.
    public static let soonDays = 30
    public static let soonShare = 0.1
    public static let daysPerMonth = 365.25 / 12
}

public struct Point: Hashable, Sendable {
    public var date: String
    public var km: Double
    public init(date: String, km: Double) {
        self.date = date
        self.km = km
    }
}

extension Reading {
    public var point: Point { Point(date: date, km: km) }
}

/// Oldest first; on the same day, the lower reading first.
public func sortReadings(_ readings: [Reading]) -> [Reading] {
    readings.sorted { $0.date == $1.date ? $0.km < $1.km : $0.date < $1.date }
}

public func sortedPoints(_ readings: [Reading]) -> [Point] { sortReadings(readings).map(\.point) }

public enum Edge { case start, end }

/// The odometer on `day`, drawn as a straight line between readings; nil outside them.
public func odometerAt(_ sorted: [Point], _ day: String, edge: Edge = .end) -> Double? {
    guard let first = sorted.first, let last = sorted.last else { return nil }
    let n = Day.number(day)
    if n < Day.number(first.date) || n > Day.number(last.date) { return nil }
    let sameDay = sorted.filter { $0.date == day }
    if !sameDay.isEmpty { return (edge == .start ? sameDay.first! : sameDay.last!).km }
    guard let afterIndex = sorted.firstIndex(where: { Day.number($0.date) > n }), afterIndex > 0 else { return nil }
    let before = sorted[afterIndex - 1], after = sorted[afterIndex]
    let b = Day.number(before.date)
    return before.km + (after.km - before.km) * Double(n - b) / Double(Day.number(after.date) - b)
}

/// Average distance per month over all readings; nil until they span two weeks.
public func averagePerMonth(_ sorted: [Point]) -> Double? {
    guard sorted.count >= 2, let first = sorted.first, let last = sorted.last else { return nil }
    let days = Day.number(last.date) - Day.number(first.date)
    if days < 14 { return nil }
    return (last.km - first.km) / Double(days) * Mileage.daysPerMonth
}

public struct MonthDistance: Hashable, Sendable {
    /// "YYYY-MM"
    public var month: String
    /// Distance driven in the part of the month the readings cover; nil when they cover none of it.
    public var km: Double?
    /// True when the readings cover only part of the month.
    public var partial: Bool
}

/// Distance per month for the `count` months up to and including `today`'s month, oldest first.
public func monthlyDistances(_ sorted: [Point], today: String, count: Int) -> [MonthDistance] {
    let thisMonth = Month.of(today) + "-01"
    return (0..<max(0, count)).reversed().map { back in
        let start = Day.adding(months: -back, to: thisMonth)
        let next = Day.adding(months: 1, to: start)
        let (km, partial) = distanceBetween(sorted, start, next)
        return MonthDistance(month: Month.of(start), km: km, partial: partial)
    }
}

func distanceBetween(_ sorted: [Point], _ from: String, _ to: String) -> (Double?, Bool) {
    guard sorted.count >= 2 else { return (nil, true) }
    let coveredFrom = max(Day.number(from), Day.number(sorted.first!.date))
    let coveredTo = min(Day.number(to), Day.number(sorted.last!.date))
    if coveredTo <= coveredFrom { return (nil, true) }
    let partial = coveredFrom > Day.number(from) || coveredTo < Day.number(to)
    let a = odometerAt(sorted, Day.from(number: coveredFrom), edge: .start) ?? 0
    let b = odometerAt(sorted, Day.from(number: coveredTo), edge: partial && coveredTo < Day.number(to) ? .end : .start) ?? 0
    return (max(0, b - a), partial)
}

/// Whether a new reading is due, and how many days the last one is old (nil: no reading yet).
public struct ReadingReminder: Hashable, Sendable {
    public var due: Bool
    public var daysSince: Int?
}

/// A new reading is due when the last one is a month old. A car with no reading yet is not nagged.
public func readingReminder(_ sorted: [Point], today: String) -> ReadingReminder {
    guard let last = sorted.last else { return ReadingReminder(due: false, daysSince: nil) }
    let days = Day.number(today) - Day.number(last.date)
    return ReadingReminder(due: days >= Mileage.readingEveryDays, daysSince: days)
}

public enum ServiceState: String, Sendable { case ok, soon, overdue, unknown }

public struct ServiceOutlook: Hashable, Sendable {
    public var state: ServiceState
    /// The odometer at which the next service is due.
    public var dueKm: Double?
    /// True when the last service had no odometer and it was estimated from the readings around it.
    public var estimated = false
    /// Distance left until then (negative when past).
    public var kmLeft: Double?
    /// The day the interval's months run out.
    public var dueDate: String?
    /// The day the car is expected to reach `dueKm` at its average pace.
    public var expectedDate: String?
    /// The earlier of `dueDate` and `expectedDate`: when to plan the service.
    public var planBy: String?
}

/// When the next service is due. Nil before any service is logged.
public func serviceOutlook(lastService: Service?, interval: ServiceInterval, sorted: [Point], today: String) -> ServiceOutlook? {
    guard let lastService else { return nil }
    var outlook = ServiceOutlook(state: .ok)
    let current = sorted.last
    let perMonth = averagePerMonth(sorted)
    if let months = interval.everyMonths, months > 0 { outlook.dueDate = Day.adding(months: months, to: lastService.date) }
    let serviceKm = lastService.km ?? odometerAt(sorted, lastService.date)
    if let everyKm = interval.everyKm, everyKm > 0, let serviceKm {
        outlook.estimated = lastService.km == nil
        let dueKm = serviceKm + everyKm
        outlook.dueKm = dueKm
        if let current {
            let left = dueKm - current.km
            outlook.kmLeft = left
            if let perMonth, perMonth > 0, left > 0 {
                let days = Int((left / perMonth * Mileage.daysPerMonth).rounded())
                outlook.expectedDate = Day.from(number: Day.number(current.date) + days)
            }
        }
    }
    outlook.planBy = [outlook.dueDate, outlook.expectedDate].compactMap { $0 }.min()
    if outlook.dueKm == nil && outlook.dueDate == nil { return ServiceOutlook(state: .unknown) }
    let daysLeft = outlook.planBy.map { Day.number($0) - Day.number(today) }
    let overdue = (outlook.kmLeft.map { $0 < 0 } ?? false) || (daysLeft.map { $0 <= 0 } ?? false)
    let soonByKm = outlook.kmLeft != nil && interval.everyKm != nil && outlook.kmLeft! <= interval.everyKm! * Mileage.soonShare
    let soonByDays = daysLeft.map { $0 <= Mileage.soonDays } ?? false
    outlook.state = overdue ? .overdue : (soonByKm || soonByDays) ? .soon : .ok
    return outlook
}

/// The most recent service.
public func lastService(_ services: [Service]) -> Service? {
    services.max { a, b in a.date == b.date ? a.createdAt < b.createdAt : a.date < b.date }
}

/// A reading that would make the odometer go backwards: a higher number on an earlier day, or a lower one on a later day.
public func conflictingReading(_ readings: [Reading], date: String, km: Double, ignoring: String? = nil) -> Reading? {
    let others = sortReadings(readings.filter { $0.id != ignoring })
    if let earlierHigher = others.last(where: { $0.date < date && $0.km > km }) { return earlierHigher }
    return others.first { $0.date > date && $0.km < km }
}

/// What the rest of the app needs to know of a car's mileage.
public struct MileageSignals: Hashable, Sendable {
    public var reminder: ReadingReminder
    public var outlook: ServiceOutlook?
}

public func mileageSignals(car: Car, readings: [Reading], services: [Service], today: String) -> MileageSignals {
    let sorted = sortedPoints(readings)
    return MileageSignals(
        reminder: readingReminder(sorted, today: today),
        outlook: serviceOutlook(lastService: lastService(services), interval: car.interval, sorted: sorted, today: today)
    )
}

/// Whether a car's attention is wanted for its mileage: a reading due or a service soon or overdue.
extension MileageSignals {
    public var needsAttention: Bool {
        reminder.due || outlook?.state == .soon || outlook?.state == .overdue
    }
}
