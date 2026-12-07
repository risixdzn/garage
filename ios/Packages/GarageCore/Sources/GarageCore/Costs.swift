import Foundation

// Running costs, fuel consumption, and the rules of a modification's steps.

// MARK: Recurring payments

/// How an edit of a recurring cost applies: from today on, or to past payments too.
public enum EditScope: Sendable { case fromToday, all }

/// The days a recurring cost falls due from `from` to `to`, both included, oldest first.
public func dueDays(_ r: Recurring, from: String, to: String) -> [String] {
    var first = r.start > from ? r.start : from
    if let since = r.since, since > first { first = since }
    let last = r.end.map { $0 < to ? $0 : to } ?? to
    guard first <= last else { return [] }
    let day = Day.parts(r.start).day
    var days: [String] = []
    var month = Month.of(first)
    let lastMonth = Month.of(last)
    while month <= lastMonth {
        if r.months.contains(Month.number(month)) {
            let due = Month.day(day, of: month)
            if due >= first && due <= last { days.append(due) }
        }
        month = Month.adding(1, to: month)
    }
    return days
}

/// The days a recurring cost already fell due, up to `today`.
public func pastDueDays(_ r: Recurring, today: String) -> [String] { dueDays(r, from: r.start, to: today) }

/// A payment of a recurring cost that nobody changed: it counts on its day, for the scheduled amount.
public struct DuePayment: Hashable, Sendable, Identifiable {
    public var recurring: Recurring
    public var due: String
    public var id: String { recurring.id + "@" + due }
    public init(recurring: Recurring, due: String) {
        self.recurring = recurring
        self.due = due
    }
}

/// The payments due from `from` to `to` that no stored payment stands in for.
public func duePayments(_ recurring: [Recurring], stored: [Cost], from: String, to: String) -> [DuePayment] {
    let handled = Set(stored.compactMap { c in c.recurringCost.flatMap { r in c.due.map { r + "@" + $0 } } })
    return recurring.flatMap { each in
        dueDays(each, from: from, to: to).filter { !handled.contains(each.id + "@" + $0) }.map { DuePayment(recurring: each, due: $0) }
    }
}

/// The months a schedule of that shape pays in, counted from the first payment's month.
public func monthsEvery(_ step: Int, startMonth: Int) -> [Int] {
    stride(from: 0, to: 12, by: step).map { ($0 + startMonth - 1) % 12 + 1 }.sorted()
}

// MARK: Fuel

/// A stretch between two fill-ups with an odometer, and the fuel that went in to cover it.
public struct Leg: Hashable, Sendable {
    public var date: String
    public var km: Double
    public var liters: Double
    public var amount: Double
}

extension Cost {
    /// A fuel cost paid at the pump. A recurring fuel cost's payments say nothing about the tank.
    public var isFillUp: Bool { type == .fuel && recurringCost == nil && !isSkipped }
}

/// The stretches the fill-ups add up to, oldest first (see the web app's fuel.ts for the reasoning).
public func fuelLegs(_ costs: [Cost]) -> [Leg] {
    let fills = costs.filter(\.isFillUp).sorted { a, b in
        if a.date != b.date { return a.date < b.date }
        let ka = a.km ?? .infinity, kb = b.km ?? .infinity
        if ka != kb { return ka < kb }
        return a.createdAt == b.createdAt ? a.id < b.id : a.createdAt < b.createdAt
    }
    var legs: [Leg] = []
    var startKm: Double?
    var endedAt: Double?
    var open = (liters: 0.0, amount: 0.0)
    for fill in fills {
        if let start = startKm, let liters = fill.liters {
            open = (open.liters + liters, open.amount + fill.amount)
            guard let km = fill.km else { continue }
            if km == endedAt, !legs.isEmpty {
                legs[legs.count - 1].liters += open.liters
                legs[legs.count - 1].amount += open.amount
            } else if km > start {
                legs.append(Leg(date: fill.date, km: km - start, liters: open.liters, amount: open.amount))
                endedAt = km
            } else {
                endedAt = nil
            }
        } else {
            endedAt = nil
        }
        startKm = fill.km
        open = (0, 0)
    }
    return legs
}

public struct Consumption: Hashable, Sendable {
    public var kmPerLiter: Double
    public var costPerKm: Double
    public var pricePerLiter: Double
    public var km: Double
    public var liters: Double
}

public func consumptionOver(_ legs: [Leg]) -> Consumption {
    let km = legs.reduce(0) { $0 + $1.km }
    let liters = legs.reduce(0) { $0 + $1.liters }
    let amount = legs.reduce(0) { $0 + $1.amount }
    return Consumption(kmPerLiter: km / liters, costPerKm: amount / km, pricePerLiter: amount / liters, km: km, liters: liters)
}

public struct FuelSummary: Hashable, Sendable {
    /// Fill-ups that say both the litres and the odometer.
    public var complete: Int
    public var average: Consumption?
    public var last: Consumption?
    public var lastDate: String?
    /// How the latest stretch compares with the average: 0.05 is 5% further per litre.
    public var lastVersusAverage: Double?
}

public func fuelSummary(_ costs: [Cost]) -> FuelSummary {
    let legs = fuelLegs(costs)
    let complete = costs.filter { $0.isFillUp && $0.liters != nil && $0.km != nil }.count
    guard let latest = legs.last else { return FuelSummary(complete: complete) }
    let average = consumptionOver(legs)
    let last = consumptionOver([latest])
    return FuelSummary(complete: complete, average: average, last: last, lastDate: latest.date,
                       lastVersusAverage: legs.count > 1 ? last.kmPerLiter / average.kmPerLiter - 1 : nil)
}

// MARK: Modification steps

extension ModStatus {
    /// Whether a modification at `status` has gone through this step.
    public func reached(by status: ModStatus) -> Bool { self <= status }
}

extension StepDates {
    /// Only the dates of steps reached at `status`, without empty ones.
    public func pruned(to status: ModStatus) -> StepDates {
        var kept = StepDates()
        for step in ModStatus.allCases where step.reached(by: status) {
            if let day = self[step], !day.isEmpty { kept[step] = day }
        }
        return kept
    }

    /// The timeline after moving to `status` on `day`: the new step is stamped unless it has a date; later steps lose theirs.
    public func moved(to status: ModStatus, on day: String) -> StepDates {
        var moved = pruned(to: status)
        if moved[status] == nil { moved[status] = day }
        return moved
    }
}

/// How the real cost compares with the estimate.
public struct VersusEstimate: Hashable, Sendable {
    public var difference: Double
    public var ratio: Double
}

public func versusEstimate(actual: Double, estimate: Double) -> VersusEstimate {
    let difference = ((actual - estimate) * 100).rounded() / 100
    return VersusEstimate(difference: difference, ratio: difference / estimate)
}

// MARK: Dependencies

/// The modifications `mod` needs, in the order picked; one deleted since is skipped.
public func needsOf(_ mod: Mod, in mods: [Mod]) -> [Mod] {
    mod.needs.compactMap { id in mods.first { $0.id == id } }
}

/// The modifications that need `mod`.
public func neededBy(_ mod: Mod, in mods: [Mod]) -> [Mod] { mods.filter { $0.needs.contains(mod.id) } }

/// Everything `mod` needs, directly or through another, each once.
public func allNeeds(_ mod: Mod, in mods: [Mod]) -> [Mod] {
    var found: [String: Mod] = [:]
    var order: [String] = []
    var queue = needsOf(mod, in: mods)
    while !queue.isEmpty {
        let next = queue.removeFirst()
        if next.id == mod.id || found[next.id] != nil { continue }
        found[next.id] = next
        order.append(next.id)
        queue.append(contentsOf: needsOf(next, in: mods))
    }
    return order.compactMap { found[$0] }
}

/// What a modification may be made to need: the others, except those that need it (a loop). `mod` nil for a new one.
public func canNeed(_ mod: Mod?, in mods: [Mod]) -> [Mod] {
    guard let mod else { return mods }
    return mods.filter { other in other.id != mod.id && !allNeeds(other, in: mods).contains { $0.id == mod.id } }
}

public enum ToDo: String, Sendable { case buy, install }

/// What is left to do on a needed modification that is a step behind the one that needs it.
public func stillToDo(need: Mod, for mod: Mod) -> ToDo? {
    if mod.status.reached(by: need.status) { return nil }
    return need.status == .planned ? .buy : .install
}

/// What `mod` costs together with everything it needs.
public func totalWithNeeds(_ mod: Mod, in mods: [Mod]) -> Double {
    allNeeds(mod, in: mods).reduce(mod.total) { $0 + $1.total }
}
