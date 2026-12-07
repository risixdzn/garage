import Foundation

// What a car's modifications add up to, at a glance, what the numbers suggest
// doing, and how its mileage evolves over time.

public struct CategorySpending: Hashable, Sendable, Identifiable {
    public var category: String
    public var spent: Double
    public var planned: Double
    public var id: String { category }
}

public struct Waiting: Hashable, Sendable {
    public var mod: Mod
    public var need: Mod
    public var toDo: ToDo
}

public struct StatusCounts: Hashable, Sendable {
    public var planned = 0, bought = 0, installed = 0
    public subscript(status: ModStatus) -> Int {
        switch status {
        case .planned: planned
        case .bought: bought
        case .installed: installed
        }
    }
    public var total: Int { planned + bought + installed }
}

public struct ModsOverview: Hashable, Sendable {
    public var counts: StatusCounts
    public var spent: Double
    public var planned: Double
    /// Spent in the last year.
    public var spentLately: Double
    /// Bought, not installed yet, the ones bought first first.
    public var onShelf: [Mod]
    public var onShelfCost: Double
    /// Planned, the most pressing first.
    public var nextUp: [Mod]
    public var waiting: [Waiting]
    public var byCategory: [CategorySpending]

    public static func + (a: Self, b: Self) -> Self {
        ModsOverview(
            counts: StatusCounts(planned: a.counts.planned + b.counts.planned, bought: a.counts.bought + b.counts.bought,
                                 installed: a.counts.installed + b.counts.installed),
            spent: a.spent + b.spent, planned: a.planned + b.planned, spentLately: a.spentLately + b.spentLately,
            onShelf: a.onShelf + b.onShelf, onShelfCost: a.onShelfCost + b.onShelfCost, nextUp: a.nextUp + b.nextUp,
            waiting: a.waiting + b.waiting, byCategory: []
        )
    }

    public static let empty = ModsOverview(counts: .init(), spent: 0, planned: 0, spentLately: 0, onShelf: [], onShelfCost: 0,
                                           nextUp: [], waiting: [], byCategory: [])
}

func spentAndPlanned(_ mods: [Mod]) -> (spent: Double, planned: Double) {
    mods.reduce((0, 0)) { acc, mod in mod.status == .planned ? (acc.0, acc.1 + mod.total) : (acc.0 + mod.total, acc.1) }
}

public func modsOverview(_ mods: [Mod], today: String) -> ModsOverview {
    let (spent, planned) = spentAndPlanned(mods)
    let onShelf = stableSorted(mods.filter { $0.status == .bought }) { a, b in
        switch (a.dates.bought, b.dates.bought) {
        case let (x?, y?): x < y
        case (_?, nil): true
        default: false
        }
    }
    let nextUp = stableSorted(mods.filter { $0.status == .planned }) { a, b in
        a.priority != b.priority ? a.priority > b.priority : a.total < b.total
    }
    let since = Day.number(today) - 365
    var counts = StatusCounts()
    for mod in mods {
        switch mod.status {
        case .planned: counts.planned += 1
        case .bought: counts.bought += 1
        case .installed: counts.installed += 1
        }
    }
    let groups: [CategorySpending] = Names.group(mods, by: \.category).map { group in
        let (s, p) = spentAndPlanned(group.items)
        return CategorySpending(category: group.name, spent: s, planned: p)
    }
    let byCategory = stableSorted(groups.filter { $0.spent > 0 || $0.planned > 0 }) { a, b in a.spent + a.planned > b.spent + b.planned }
    var spentLately = 0.0
    for mod in mods where mod.status != .planned {
        if let day = mod.paidOn, Day.number(day) >= since { spentLately += mod.total }
    }
    var waiting: [Waiting] = []
    for mod in mods {
        for need in needsOf(mod, in: mods) {
            if let toDo = stillToDo(need: need, for: mod) { waiting.append(Waiting(mod: mod, need: need, toDo: toDo)) }
        }
    }
    let shelfCost = onShelf.reduce(0.0) { $0 + $1.total }
    return ModsOverview(counts: counts, spent: spent, planned: planned, spentLately: spentLately, onShelf: onShelf,
                        onShelfCost: shelfCost, nextUp: nextUp, waiting: waiting, byCategory: byCategory)
}

// MARK: Suggestions

public enum Suggestion: Hashable, Sendable {
    case service(state: ServiceState, outlook: ServiceOutlook)
    case reading(daysSince: Int)
    case waiting(Waiting)
    case onShelf(mods: [Mod], cost: Double)
    case nextUp(Mod)
    case firstReading
    case firstService

    var urgency: Int {
        switch self {
        case .service(let state, _): state == .soon ? 1 : 0
        case .reading: 2
        case .waiting: 4
        case .onShelf: 6
        case .nextUp: 8
        case .firstReading: 10
        case .firstService: 12
        }
    }
}

public struct CarSignals: Hashable, Sendable {
    public var overview: ModsOverview
    public var mileage: MileageSignals?
    public init(overview: ModsOverview, mileage: MileageSignals?) {
        self.overview = overview
        self.mileage = mileage
    }
}

func allSuggestions(_ signals: CarSignals) -> [Suggestion] {
    var all: [Suggestion] = []
    let o = signals.overview
    if let w = o.waiting.first { all.append(.waiting(w)) }
    if !o.onShelf.isEmpty { all.append(.onShelf(mods: o.onShelf, cost: o.onShelfCost)) }
    if let next = o.nextUp.first { all.append(.nextUp(next)) }
    if let m = signals.mileage {
        if let outlook = m.outlook, outlook.state == .soon || outlook.state == .overdue { all.append(.service(state: outlook.state, outlook: outlook)) }
        if m.reminder.due, let days = m.reminder.daysSince { all.append(.reading(daysSince: days)) }
        if m.reminder.daysSince == nil { all.append(.firstReading) } else if m.outlook == nil { all.append(.firstService) }
    }
    return stableSorted(all) { $0.urgency < $1.urgency }
}

/// A few suggestions for one car, the most pressing first.
public func suggestions(_ signals: CarSignals, limit: Int = 4) -> [Suggestion] { Array(allSuggestions(signals).prefix(limit)) }

public enum Attention: Hashable, Sendable, Identifiable {
    case suggestion(car: String, Suggestion)
    case payment(DuePayment)

    public var id: String {
        switch self {
        case .suggestion(let car, let s): "\(car):\(s.hashValue)"
        case .payment(let p): p.id
        }
    }
}

/// The things to look at across the garage: services, then payments about to be due, then everything else.
public func garageAttention(_ entries: [(car: String, signals: CarSignals)], payments: [DuePayment]) -> [Attention] {
    let suggested = stableSorted(entries.flatMap { e in allSuggestions(e.signals).map { (car: e.car, s: $0) } }) { $0.s.urgency < $1.s.urgency }
    let isService: (Suggestion) -> Bool = { if case .service = $0 { true } else { false } }
    // a first reading or service is an invitation, not something that needs attention
    let isInvite: (Suggestion) -> Bool = { $0 == .firstReading || $0 == .firstService }
    return suggested.filter { isService($0.s) }.map { .suggestion(car: $0.car, $0.s) }
        + payments.map { .payment($0) }
        + suggested.filter { !isService($0.s) && !isInvite($0.s) }.map { .suggestion(car: $0.car, $0.s) }
}

// MARK: Mileage over time

public enum TrendRange: String, CaseIterable, Sendable {
    case sixMonths = "6m", oneYear = "1y", all
    var back: Int? {
        switch self {
        case .sixMonths: 6
        case .oneYear: 12
        case .all: nil
        }
    }
    var ahead: Int {
        switch self {
        case .sixMonths: 3
        case .oneYear: 6
        case .all: 12
        }
    }
}

public enum Milestone: Hashable, Sendable {
    case service(km: Double, day: String, byDate: Bool)
    case round(km: Double, day: String)
    public var km: Double {
        switch self {
        case .service(let km, _, _), .round(let km, _): km
        }
    }
    public var day: String {
        switch self {
        case .service(_, let day, _), .round(_, let day): day
        }
    }
}

public struct OdometerTrend: Hashable, Sendable {
    public var from: String
    public var to: String
    public var history: [Point]
    public var projection: [Point]
    public var aheadMonths: Int
    public var lastReading: String
    public var milestones: [Milestone]
}

func project(_ last: Point, _ pace: Double, _ day: String) -> Double {
    last.km + pace * Double(Day.number(day) - Day.number(last.date)) / Mileage.daysPerMonth
}

func dayReaching(_ last: Point, _ pace: Double, _ km: Double) -> String {
    Day.from(number: Day.number(last.date) + Int(((km - last.km) / pace * Mileage.daysPerMonth).rounded(.up)))
}

public func odometerTrend(_ sorted: [Point], range: TrendRange, today: String, pace: Double?, serviceDueKm: Double?,
                          serviceDueDate: String?, roundKm: Double?) -> OdometerTrend? {
    guard let first = sorted.first, let lastReading = sorted.last else { return nil }
    let windowStart = range.back.map { Day.adding(months: -$0, to: today) } ?? first.date
    let from = max(windowStart, first.date)
    let to = Day.adding(months: range.ahead, to: today)
    let inside = sorted.filter { $0.date >= from }
    var history = inside
    if let atFrom = odometerAt(sorted, from, edge: .end), inside.first.map({ $0.date > from }) ?? true {
        history = [Point(date: from, km: atFrom)] + inside
    }
    guard let pace, pace > 0 else {
        return OdometerTrend(from: from, to: to, history: history, projection: [], aheadMonths: range.ahead, lastReading: lastReading.date, milestones: [])
    }
    let start = lastReading.date >= from ? lastReading : Point(date: from, km: project(lastReading, pace, from))
    let projection = [start, Point(date: to, km: project(lastReading, pace, to))]
    let end = projection[1].km
    var milestones: [Milestone] = []
    var service: Milestone?
    var serviceByDate = false
    if serviceDueKm != nil || serviceDueDate != nil, !(serviceDueKm.map { $0 <= lastReading.km } ?? false) {
        let byKm = serviceDueKm.flatMap { $0 > lastReading.km ? dayReaching(lastReading, pace, $0) : nil }
        if let date = serviceDueDate, byKm == nil || date < byKm! {
            service = .service(km: project(lastReading, pace, date), day: date, byDate: true)
            serviceByDate = true
        } else if let byKm, let km = serviceDueKm {
            service = .service(km: km, day: byKm, byDate: false)
        }
    }
    if let service, service.day <= to { milestones.append(service) }
    if let roundKm, roundKm > 0 {
        var km = (lastReading.km / roundKm).rounded(.down) * roundKm + roundKm
        while km <= end {
            if service == nil || serviceByDate || service!.km != km { milestones.append(.round(km: km, day: dayReaching(lastReading, pace, km))) }
            km += roundKm
        }
    }
    return OdometerTrend(from: from, to: to, history: history, projection: projection, aheadMonths: range.ahead,
                         lastReading: lastReading.date, milestones: stableSorted(milestones.filter { $0.day > today }) { $0.day < $1.day })
}

public struct MonthBar: Hashable, Sendable, Identifiable {
    public var month: String
    public var km: Double?
    public var partial: Bool
    public var projected: Bool
    public var id: String { month }
}

public func monthlyTrend(_ sorted: [Point], range: TrendRange, today: String, pace: Double?) -> [MonthBar] {
    guard let first = sorted.first else { return [] }
    let count = min(range.back ?? Month.between(Month.of(first.date), Month.of(today)), 24)
    let past = monthlyDistances(sorted, today: today, count: count).map { MonthBar(month: $0.month, km: $0.km, partial: $0.partial, projected: false) }
    guard let pace, pace > 0 else { return past }
    return past + (0..<range.ahead).map { MonthBar(month: Month.adding($0 + 1, to: Month.of(today)), km: pace, partial: false, projected: true) }
}

public struct ConsumptionPoint: Hashable, Sendable, Identifiable {
    public var day: String
    public var kmPerLiter: Double
    public var index: Int
    public var id: Int { index }
}

public func consumptionTrend(_ costs: [Cost], range: TrendRange, today: String) -> (points: [ConsumptionPoint], average: Double?) {
    let from = range.back.map { Day.adding(months: -$0, to: today) } ?? ""
    let legs = fuelLegs(costs).filter { $0.date >= from }
    let points: [ConsumptionPoint]
    if legs.count > 60 {
        var months: [String] = []
        for leg in legs where !months.contains(Month.of(leg.date)) { months.append(Month.of(leg.date)) }
        points = months.enumerated().map { i, m in ConsumptionPoint(day: m + "-15", kmPerLiter: consumptionOver(legs.filter { $0.date.hasPrefix(m) }).kmPerLiter, index: i) }
    } else {
        points = legs.enumerated().map { ConsumptionPoint(day: $0.element.date, kmPerLiter: $0.element.km / $0.element.liters, index: $0.offset) }
    }
    return (points, legs.isEmpty ? nil : consumptionOver(legs).kmPerLiter)
}

public func aheadAtPace(_ pace: Double, months: Double, consumption: Consumption?) -> (km: Double, liters: Double?, fuelCost: Double?) {
    let km = pace * months
    guard let c = consumption else { return (km, nil, nil) }
    return (km, km / c.kmPerLiter, km * c.costPerKm)
}
