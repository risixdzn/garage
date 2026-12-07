import Foundation

// The money that goes into the cars — modifications bought or installed, and
// running costs, one-off or recurring — as dated records: added up by period,
// held against a monthly budget and against what was planned, projected
// ahead, and what the numbers suggest.

public struct Spending: Sendable {
    public var mods: [Mod]
    public var costs: [Cost]
    public var recurring: [Recurring]
    public init(mods: [Mod], costs: [Cost], recurring: [Recurring]) {
        self.mods = mods
        self.costs = costs
        self.recurring = recurring
    }
}

/// What an expense was spent on: a modification's category ("" for none), or a kind of running cost.
public enum SpentOn: Hashable, Sendable {
    case category(String)
    case cost(CostType)
}

public enum ExpenseSource: Hashable, Sendable {
    case mod(Mod, label: String)
    case cost(Cost)
    case due(DuePayment)
}

/// One amount of money that went, on a day.
public struct ExpenseRecord: Hashable, Sendable, Identifiable {
    public var source: ExpenseSource
    public var car: String
    public var amount: Double
    /// Nil when not known (only a modification's can be unknown).
    public var day: String?
    public var on: SpentOn
    /// Part of a recurring cost: known ahead, and no part of the spending habit.
    public var recurring: Bool
    public var index = 0

    public var id: String {
        switch source {
        case .mod(let mod, _): "mod:\(mod.id):\(index)"
        case .cost(let cost): "cost:\(cost.id)"
        case .due(let payment): "due:\(payment.id)"
        }
    }
}

extension Mod {
    /// The day its money went: when it was bought, or installed when that is the only date known.
    public var paidOn: String? { dates.bought ?? dates.installed }
}

func newestFirst(_ a: ExpenseRecord, _ b: ExpenseRecord) -> Bool {
    switch (a.day, b.day) {
    case (nil, nil): false
    case (nil, _): false
    case (_, nil): true
    case let (x?, y?): x > y
    }
}

func total(_ records: [ExpenseRecord]) -> Double { records.reduce(0) { $0 + $1.amount } }
func totalDue(_ payments: [DuePayment]) -> Double { payments.reduce(0) { $0 + $1.recurring.amount } }

/// Every amount that went up to `today`, newest first and undated last.
public func expenseRecords(_ spending: Spending, today: String) -> [ExpenseRecord] {
    var records: [ExpenseRecord] = []
    for mod in spending.mods where mod.status != .planned {
        for (i, expense) in mod.expenses.enumerated() where expense.amount != 0 {
            records.append(ExpenseRecord(source: .mod(mod, label: expense.label), car: mod.car, amount: expense.amount,
                                         day: mod.paidOn, on: .category(mod.category), recurring: false, index: i))
        }
    }
    for cost in spending.costs where cost.isSkipped || cost.amount != 0 {
        records.append(ExpenseRecord(source: .cost(cost), car: cost.car, amount: cost.isSkipped ? 0 : cost.amount, day: cost.date,
                                     on: .cost(cost.type), recurring: cost.recurringCost != nil))
    }
    let firstStart = spending.recurring.map(\.start).min() ?? ""
    for payment in duePayments(spending.recurring, stored: spending.costs, from: firstStart, to: today) {
        records.append(dueRecord(payment))
    }
    return stableSorted(records, by: newestFirst)
}

func dueRecord(_ payment: DuePayment) -> ExpenseRecord {
    ExpenseRecord(source: .due(payment), car: payment.recurring.car, amount: payment.recurring.amount, day: payment.due,
                  on: .cost(payment.recurring.type), recurring: true)
}

func stableSorted<T>(_ items: [T], by before: (T, T) -> Bool) -> [T] {
    items.enumerated().sorted { a, b in
        if before(a.element, b.element) { return true }
        if before(b.element, a.element) { return false }
        return a.offset < b.offset
    }.map(\.element)
}

/// The recurring costs' payments due after `today` up to `until`, soonest first.
public func upcoming(_ spending: Spending, today: String, until: String) -> [DuePayment] {
    stableSorted(duePayments(spending.recurring, stored: spending.costs, from: Day.adding(days: 1, to: today), to: until)) { $0.due < $1.due }
}

// MARK: Periods

public enum PeriodKind: String, CaseIterable, Sendable { case month, year, all }

public enum Period: Hashable, Sendable {
    case month(String)
    case year(String)
    case all

    public var kind: PeriodKind {
        switch self {
        case .month: .month
        case .year: .year
        case .all: .all
        }
    }

    public static func of(_ kind: PeriodKind, day: String) -> Period {
        switch kind {
        case .month: .month(Month.of(day))
        case .year: .year(String(day.prefix(4)))
        case .all: .all
        }
    }

    public func shifted(_ by: Int) -> Period {
        switch self {
        case .month(let m): .month(Month.adding(by, to: m))
        case .year(let y): .year(String((Int(y) ?? 0) + by))
        case .all: .all
        }
    }

    /// The period of another kind nearest to this one.
    public func with(kind: PeriodKind, today: String) -> Period {
        if self.kind == kind { return self }
        if case .month(let m) = self { return .of(kind, day: m + "-01") }
        if case .year(let y) = self, y < today.prefix(4) { return .of(kind, day: y + "-12-01") }
        return .of(kind, day: today)
    }

    public func contains(_ day: String?) -> Bool {
        switch self {
        case .all: return true
        case .month(let m): return day?.hasPrefix(m + "-") ?? false
        case .year(let y): return day?.hasPrefix(y + "-") ?? false
        }
    }

    /// Whether there is anything before the period.
    public func startsAfter(_ firstDay: String?) -> Bool {
        guard let firstDay else { return false }
        switch self {
        case .all: return false
        case .month(let m): return m > Month.of(firstDay)
        case .year(let y): return y > firstDay.prefix(4)
        }
    }

    /// Whether the period is today's or one still to come.
    public func isUnderWay(_ today: String) -> Bool {
        switch self {
        case .all: true
        case .month(let m): m >= Month.of(today)
        case .year(let y): y >= today.prefix(4)
        }
    }

    public func budget(_ monthly: Double) -> Double? {
        switch self {
        case .month: monthly
        case .year: monthly * 12
        case .all: nil
        }
    }
}

// MARK: Over time

public struct PeriodAmount: Hashable, Sendable, Identifiable {
    public var period: Period
    public var amount: Double
    public var ahead: Double
    public var id: Period { period }
}

/// The bars that put the period in context (twelve months, a year's months, or each year).
public func barsFor(_ period: Period, records: [ExpenseRecord], ahead: [DuePayment], today: String) -> [PeriodAmount] {
    func bar(_ p: Period) -> PeriodAmount {
        PeriodAmount(period: p, amount: total(records.filter { p.contains($0.day) }), ahead: totalDue(ahead.filter { p.contains($0.due) }))
    }
    switch period {
    case .month(let m):
        let last = lastOfStretch(m, today: today)
        return (0..<12).map { bar(.month(Month.adding($0 - 11, to: last))) }
    case .year(let y):
        return (0..<12).map { bar(.month(Month.adding($0 - 11, to: y + "-12"))) }
    case .all:
        let days = records.compactMap(\.day).sorted()
        guard let firstDay = days.first, let lastDay = days.last else { return [] }
        let first = Int(firstDay.prefix(4))!
        let last = max(Int(today.prefix(4))!, Int(lastDay.prefix(4))!)
        return (first...last).map { bar(.year(String($0))) }
    }
}

func lastOfStretch(_ month: String, today: String) -> String {
    let thisMonth = Month.of(today)
    let back = max(0, Month.between(month, thisMonth) - 1)
    return Month.adding(-12 * (back / 12), to: thisMonth)
}

/// The usual month is only told once the expenses span this many months.
public let minHistory = 3

public struct Pace: Hashable, Sendable {
    public var amount: Double
    public var months: Int
}

public func monthlyPace(_ records: [ExpenseRecord], today: String) -> Pace? {
    guard let first = records.compactMap(\.day).min() else { return nil }
    let thisMonth = Month.of(today)
    if Month.between(Month.of(first), thisMonth) < minHistory { return nil }
    let since = Month.adding(-11, to: thisMonth)
    let months = min(12, Month.between(Month.of(first), thisMonth))
    let recent = records.filter { r in r.day.map { Month.of($0) >= since && Month.of($0) <= thisMonth } ?? false }
    if Set(recent.compactMap { $0.day.map(Month.of) }).count < 2 { return nil }
    return Pace(amount: total(recent) / Double(months), months: months)
}

public func yearEnd(_ records: [ExpenseRecord], today: String, pace: Double, ahead: [DuePayment]) -> Double {
    let year = String(today.prefix(4))
    let ofYear = records.filter { $0.day?.hasPrefix(year + "-") ?? false }
    let variableMonths = ofYear.filter { !$0.recurring }.compactMap { $0.day.map { Month.number(Month.of($0)) } }
    let last = ([Month.number(Month.of(today))] + variableMonths).max()!
    return total(ofYear) + totalDue(ahead.filter { $0.due.hasPrefix(year + "-") }) + pace * Double(12 - last)
}

// MARK: By category

public struct CategoryAmount: Hashable, Sendable, Identifiable {
    public var on: SpentOn
    public var amount: Double
    public var id: SpentOn { on }
}

public func byCategory(_ records: [ExpenseRecord]) -> [CategoryAmount] {
    let ofMods = Names.group(records.filter { if case .category = $0.on { true } else { false } }) { r in
        if case .category(let name) = r.on { name } else { "" }
    }.map { CategoryAmount(on: .category($0.name), amount: total($0.items)) }
    let ofCosts = CostType.allCases.map { type in
        CategoryAmount(on: .cost(type), amount: total(records.filter { $0.on == .cost(type) }))
    }
    return stableSorted((ofMods + ofCosts).filter { $0.amount != 0 }) { $0.amount > $1.amount }
}

// MARK: Planned against actual

public struct EstimateRow: Hashable, Sendable, Identifiable {
    public var mod: Mod
    public var estimate: Double
    public var actual: Double
    public var id: String { mod.id }
}

public struct Estimates: Hashable, Sendable {
    public var rows: [EstimateRow]
    public var estimated: Double
    public var actual: Double
    public var change: Double?
}

public func compareEstimates(_ mods: [Mod]) -> Estimates {
    let rows = stableSorted(mods.compactMap { mod -> EstimateRow? in
        guard mod.status != .planned, let estimate = mod.estimate, mod.total > 0 else { return nil }
        return EstimateRow(mod: mod, estimate: estimate, actual: mod.total)
    }) { abs($0.actual - $0.estimate) > abs($1.actual - $1.estimate) }
    let estimated = rows.reduce(0) { $0 + $1.estimate }
    let actual = rows.reduce(0) { $0 + $1.actual }
    return Estimates(rows: rows, estimated: estimated, actual: actual,
                     change: rows.isEmpty ? nil : versusEstimate(actual: actual, estimate: estimated).ratio)
}

let minCompared = 3

public func overrun(_ e: Estimates) -> Double? {
    if e.rows.count < minCompared || e.estimated <= 0 { return nil }
    return e.actual / e.estimated
}

public struct Backlog: Hashable, Sendable {
    public var planned: Double
    public var likely: Double
    public var until: String?
    public var perMonth: Double?
}

let backlogHorizonMonths = 60

public func backlogOf(_ mods: [Mod], ratio: Double?, perMonth: Double?, today: String) -> Backlog {
    let planned = mods.filter { $0.status == .planned }.reduce(0) { $0 + $1.total }
    let likely = planned * (ratio ?? 1)
    guard likely > 0, let perMonth, perMonth > 0 else { return Backlog(planned: planned, likely: likely) }
    let months = Int((likely / perMonth).rounded(.up))
    if months > backlogHorizonMonths { return Backlog(planned: planned, likely: likely) }
    return Backlog(planned: planned, likely: likely, until: Month.adding(months, to: Month.of(today)), perMonth: perMonth)
}

// MARK: What the numbers say

public enum Verdict: Sendable { case over, under, onPlan }

public enum Insight: Hashable, Sendable {
    case aboveUsual(period: Period, times: Double)
    case yearEnd(year: String, projected: Double, yearBudget: Double?)
    case running(perMonth: Double, overBudget: Bool)
    case topCategory(period: Period, on: SpentOn, share: Double)
    case estimates(ratio: Double, count: Int, verdict: Verdict)
    case categoryOverrun(category: String, ratio: Double)
    case backlog(likely: Double, until: String, perMonth: Double, byBudget: Bool)
    case undated(count: Int, amount: Double)
}

public struct ExpenseSummary: Sendable {
    public var records: [ExpenseRecord]
    public var count: Int
    public var total: Double
    public var budget: Double?
    public var pace: Pace?
    public var running: Double
    public var bars: [PeriodAmount]
    public var barBudget: Double?
    public var firstDay: String?
    public var categories: [CategoryAmount]
    public var upcoming: [DuePayment]
    public var estimates: Estimates
    public var backlog: Backlog
    public var insights: [Insight]
}

public func summarizeExpenses(_ spending: Spending, period: Period, today: String, monthlyBudget: Double?) -> ExpenseSummary {
    let all = expenseRecords(spending, today: today)
    let records = all.filter { period.contains($0.day) }
    let sum = total(records)
    let pace = monthlyPace(all, today: today)
    let variable = all.filter { !$0.recurring }
    let variablePace = monthlyPace(variable, today: today)
    let thisYear = String(today.prefix(4))
    let aheadThisYear = upcoming(spending, today: today, until: thisYear + "-12-31")
    let inAYear = Month.adding(12, to: Month.of(today)) + today.dropFirst(7)
    let yearAhead = upcoming(spending, today: today, until: inAYear)
    let oneOffPace = monthlyPace(variable.filter { if case .cost = $0.source { true } else { false } }, today: today)
    let settledAhead = spending.costs.filter { c in c.recurringCost != nil && c.due.map { $0 > today && $0 <= inAYear } ?? false }
    let running = (oneOffPace?.amount ?? 0) + (totalDue(yearAhead) + settledAhead.reduce(0) { $0 + $1.amount }) / 12
    let modPace = monthlyPace(variable.filter { if case .mod = $0.source { true } else { false } }, today: today)
    let estimates = compareEstimates(spending.mods)
    let ratio = overrun(estimates)
    let forMods = monthlyBudget.map { $0 - running } ?? modPace?.amount
    let backlog = backlogOf(spending.mods, ratio: ratio, perMonth: forMods, today: today)
    let categories = byCategory(records)
    let bars = barsFor(period, records: all, ahead: aheadThisYear, today: today)

    var insights: [Insight] = []
    let variableTotal = total(records.filter { !$0.recurring })
    if let vp = variablePace, vp.amount > 0, isRecentMonth(period, today), variableTotal >= 1.5 * vp.amount {
        insights.append(.aboveUsual(period: period, times: variableTotal / vp.amount))
    }
    if variablePace != nil || !aheadThisYear.isEmpty, period == .all || period == .year(thisYear) {
        insights.append(.yearEnd(year: thisYear, projected: yearEnd(all, today: today, pace: variablePace?.amount ?? 0, ahead: aheadThisYear),
                                 yearBudget: monthlyBudget.map { $0 * 12 }))
    }
    if running > 0 { insights.append(.running(perMonth: running, overBudget: monthlyBudget.map { running >= $0 } ?? false)) }
    if let top = topCategory(categories) { insights.append(.topCategory(period: period, on: top.on, share: top.share)) }
    if let ratio {
        insights.append(.estimates(ratio: ratio, count: estimates.rows.count, verdict: ratio >= 1.05 ? .over : ratio <= 0.95 ? .under : .onPlan))
    }
    if let worst = worstCategory(estimates.rows) { insights.append(.categoryOverrun(category: worst.0, ratio: worst.1)) }
    if let until = backlog.until, let perMonth = backlog.perMonth {
        insights.append(.backlog(likely: backlog.likely, until: until, perMonth: perMonth, byBudget: monthlyBudget != nil))
    }
    let undated = all.filter { $0.day == nil }
    if period != .all && !undated.isEmpty { insights.append(.undated(count: undated.count, amount: total(undated))) }

    return ExpenseSummary(
        records: records, count: records.filter { $0.amount != 0 }.count, total: sum,
        budget: monthlyBudget.flatMap { period.budget($0) }, pace: pace, running: running, bars: bars,
        barBudget: monthlyBudget.flatMap { b in bars.first.flatMap { $0.period.budget(b) } },
        firstDay: all.compactMap(\.day).min(), categories: categories,
        upcoming: upcoming(spending, today: today, until: Day.adding(days: 60, to: today)),
        estimates: estimates, backlog: backlog, insights: insights
    )
}

func isRecentMonth(_ period: Period, _ today: String) -> Bool {
    guard case .month(let m) = period else { return false }
    let thisMonth = Month.of(today)
    return m <= thisMonth && m >= Month.adding(-11, to: thisMonth)
}

func topCategory(_ categories: [CategoryAmount]) -> (on: SpentOn, share: Double)? {
    let spent = categories.filter { $0.amount > 0 }
    guard spent.count >= 2 else { return nil }
    let sum = spent.reduce(0) { $0 + $1.amount }
    let top = spent[0], second = spent[1]
    if top.amount / sum < 0.4 || top.amount < 2 * second.amount { return nil }
    return (top.on, top.amount / sum)
}

func worstCategory(_ rows: [EstimateRow]) -> (String, Double)? {
    var worst: (String, Double)?
    for group in Names.group(rows, by: { $0.mod.category }) {
        let estimated = group.items.reduce(0) { $0 + $1.estimate }
        if group.name.isEmpty || group.items.count < 2 || estimated <= 0 { continue }
        let ratio = group.items.reduce(0) { $0 + $1.actual } / estimated
        if ratio >= 1.15 && (worst == nil || ratio > worst!.1) { worst = (group.name, ratio) }
    }
    return worst
}
