import Charts
import GarageCore
import SwiftUI

enum ExpensesTab: CaseIterable, Hashable {
    case overview, records, recurring, plan
    var label: LocalizedStringKey {
        switch self {
        case .overview: "Summary"
        case .records: "List"
        case .recurring: "Recurring"
        case .plan: "Planned"
        }
    }
}

/// The money that went into the cars: every car or one, by month, year or all of it.
struct ExpensesView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @State private var tab: ExpensesTab = .overview
    @State private var period: Period = .month(Month.of(Day.today()))

    var body: some View {
        @Bindable var router = router
        let fmt = store.fmt
        let carID = router.expensesCar.flatMap { store.car($0) == nil ? nil : $0 }
        let spending = Spending(
            mods: store.data.mods.filter { carID == nil || $0.car == carID },
            costs: store.data.costs.filter { carID == nil || $0.car == carID },
            recurring: store.data.recurring.filter { carID == nil || $0.car == carID }
        )
        // the budget is for the whole garage: not shown when one of several cars is chosen
        let budget = carID == nil || store.cars.count == 1 ? store.data.monthlyBudget : nil
        let summary = summarizeExpenses(spending, period: period, today: store.today, monthlyBudget: budget)

        List {
            switch tab {
            case .overview: overview(summary, fmt: fmt, budgetApplies: carID == nil || store.cars.count == 1)
            case .records: records(summary, fmt: fmt)
            case .recurring: recurring(summary, spending: spending, fmt: fmt, carID: carID)
            case .plan: plan(summary, fmt: fmt)
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Expenses")
        .navigationSubtitle(carID.flatMap { store.car($0)?.title } ?? String(localized: "All cars"))
        .toolbarTitleMenu {
            Picker("Car", selection: $router.expensesCar) {
                Label("All Cars", systemImage: "car.2").tag(String?.none)
                ForEach(store.cars) { Text($0.title).tag(Optional($0.id)) }
            }
        }
        .safeAreaBar(edge: .top) {
            Picker("Section", selection: $tab.animation(.snappy)) {
                ForEach(ExpensesTab.allCases, id: \.self) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal)
            .padding(.bottom, 8)
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) { AddMenu(carInView: carID) }
        }
        .sensoryFeedback(.selection, trigger: tab)
    }

    // MARK: Period

    @ViewBuilder
    private func periodControls(_ summary: ExpenseSummary, fmt: Fmt) -> some View {
        Section {
            VStack(spacing: 10) {
                Picker("Period", selection: Binding(get: { period.kind }, set: { kind in withAnimation { period = period.with(kind: kind, today: store.today) } })) {
                    Text("Month").tag(PeriodKind.month)
                    Text("Year").tag(PeriodKind.year)
                    Text("All").tag(PeriodKind.all)
                }
                .pickerStyle(.segmented)
                if period != .all {
                    HStack {
                        Button("Previous", systemImage: "chevron.left") { withAnimation { period = period.shifted(-1) } }
                            .labelStyle(.iconOnly)
                            .disabled(!period.startsAfter(summary.firstDay))
                        Spacer()
                        Text(fmt.period(period).capitalized).font(.headline).contentTransition(.numericText())
                        Spacer()
                        Button("Next", systemImage: "chevron.right") { withAnimation { period = period.shifted(1) } }
                            .labelStyle(.iconOnly)
                            .disabled(period.isUnderWay(store.today))
                    }
                    .buttonStyle(.borderless)
                    .font(.title3)
                }
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
        }
    }

    // MARK: Summary

    @ViewBuilder
    private func overview(_ s: ExpenseSummary, fmt: Fmt, budgetApplies: Bool) -> some View {
        if s.firstDay == nil && s.records.isEmpty && s.upcoming.isEmpty && s.backlog.planned == 0 {
            ContentUnavailableView {
                Label("No Expenses Yet", systemImage: "creditcard")
            } description: {
                Text("Modifications you mark as bought or installed show up here on the day they were bought, with what it costs to keep the car running: fuel, insurance, taxes…")
            }
            .listRowBackground(Color.clear)
        } else {
            periodControls(s, fmt: fmt)
            Section {
                HStack(alignment: .top) {
                    Figure(title: "Spent", value: fmt.money(s.total), detail: String(localized: "\(s.count) expenses"))
                    Figure(title: "Per month", value: s.pace.map { fmt.money($0.amount, whole: true) } ?? "—",
                           detail: s.pace.map { String(localized: "average of the last \($0.months) months") } ?? String(localized: "needs expenses over \(minHistory) months"))
                }
                HStack(alignment: .top) {
                    Figure(title: "Planned", value: fmt.money(s.backlog.planned, whole: true),
                           detail: s.backlog.likely != s.backlog.planned ? String(localized: "likely \(fmt.money(s.backlog.likely, whole: true))") : nil)
                    Figure(title: "Actual vs. plan", value: s.estimates.change.map { ($0 >= 0 ? "+" : "") + fmt.percent($0) } ?? "—",
                           detail: s.estimates.rows.isEmpty ? String(localized: "nothing compared yet") : String(localized: "across \(s.estimates.rows.count) modifications"),
                           tint: (s.estimates.change ?? 0) > 0.05 ? .red : .primary)
                }
                if let budget = s.budget {
                    VStack(alignment: .leading, spacing: 6) {
                        Gauge(value: min(s.total, budget), in: 0...budget) {
                            Text("Budget")
                        } currentValueLabel: {
                            Text("\(fmt.money(s.total, whole: true)) of \(fmt.money(budget, whole: true))")
                        }
                        .tint(s.total > budget ? .red : .green)
                        Text(s.total > budget ? String(localized: "\(fmt.money(s.total - budget)) over budget in \(fmt.period(period)).")
                             : period.isUnderWay(store.today) ? String(localized: "\(fmt.money(budget - s.total)) left for \(fmt.period(period)).")
                             : String(localized: "\(fmt.money(budget - s.total)) under budget in \(fmt.period(period))."))
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                }
                if budgetApplies {
                    Button(store.data.monthlyBudget == nil ? "Set a Monthly Budget" : "Change Budget", systemImage: "target") { router.present(.budget) }
                }
            }

            if !s.insights.isEmpty {
                Section("What the Numbers Say") {
                    ForEach(s.insights, id: \.self) { insight in
                        InsightRow(insight: insight, fmt: fmt)
                    }
                }
            }

            if !s.bars.isEmpty {
                Section {
                    SpendingChart(bars: s.bars, budget: s.barBudget, fmt: fmt, selected: period) { bar in
                        withAnimation { period = bar }
                    }
                } header: {
                    Text(period == .all ? "Year by Year" : "Month by Month")
                } footer: {
                    if s.barBudget != nil { Text("The dashed line is the budget. Lighter: recurring payments still to come.") }
                }
            }

            if !s.categories.isEmpty {
                Section("By Category") {
                    let top = s.categories.map(\.amount).max() ?? 1
                    ForEach(s.categories) { c in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Label(c.on.text, systemImage: c.on.symbol).foregroundStyle(.primary)
                                Spacer()
                                Text(fmt.money(c.amount)).monospacedDigit().foregroundStyle(.secondary)
                            }
                            ProgressView(value: max(0, c.amount), total: top).tint(c.on.tint)
                        }
                        .labelStyle(.titleAndIcon)
                    }
                }
            }
        }
    }

    // MARK: Records

    @ViewBuilder
    private func records(_ s: ExpenseSummary, fmt: Fmt) -> some View {
        periodControls(s, fmt: fmt)
        if s.records.isEmpty {
            Text("Nothing spent in this period.").foregroundStyle(.secondary)
        }
        let groups = Dictionary(grouping: s.records) { $0.day.map(Month.of) ?? "" }
        ForEach(groups.keys.sorted(by: >), id: \.self) { month in
            Section {
                ForEach(groups[month]!) { record in
                    RecordRow(record: record, fmt: fmt, showCar: router.expensesCar == nil && store.cars.count > 1)
                }
            } header: {
                HStack {
                    Text(month.isEmpty ? String(localized: "No date") : fmt.month(month).capitalized)
                    Spacer()
                    Text(fmt.money(groups[month]!.reduce(0) { $0 + $1.amount }))
                }
            }
        }
    }

    // MARK: Recurring

    @ViewBuilder
    private func recurring(_ s: ExpenseSummary, spending: Spending, fmt: Fmt, carID: String?) -> some View {
        Section("Coming Up") {
            if s.upcoming.isEmpty { Text("No payments in the next 60 days.").foregroundStyle(.secondary) }
            ForEach(s.upcoming) { p in
                Button {
                    router.present(.settle(p))
                } label: {
                    HStack {
                        IconLabel(title: Text(p.recurring.type.text), systemImage: p.recurring.type.symbol, tint: p.recurring.type.tint,
                                  subtitle: Text([fmt.day(p.due), store.cars.count > 1 ? store.car(p.recurring.car)?.title : nil, p.recurring.note.isEmpty ? nil : p.recurring.note].compactMap { $0 }.joined(separator: " · ")))
                        Spacer()
                        Text(fmt.money(p.recurring.amount)).monospacedDigit()
                    }
                }
                .tint(.primary)
            }
        }
        Section {
            if spending.recurring.isEmpty {
                Text("Insurance in installments, vehicle tax, licensing: add it once with its months, and each payment counts by itself on its day.")
                    .foregroundStyle(.secondary)
            }
            ForEach(spending.recurring.sorted { $0.createdAt < $1.createdAt }) { r in
                NavigationLink(value: Route.recurring(r.id)) {
                    HStack {
                        IconLabel(title: Text(r.note.isEmpty ? r.type.text : r.note), systemImage: r.type.symbol, tint: r.type.tint,
                                  subtitle: Text(scheduleText(r, fmt: fmt)))
                        Spacer()
                        Text(fmt.money(r.amount)).monospacedDigit().foregroundStyle(.secondary)
                    }
                }
            }
            if let car = carID ?? (store.cars.count == 1 ? store.cars[0].id : nil) {
                Button("Add Recurring Expense", systemImage: "plus") { router.present(.recurring(car: car, nil)) }
            } else if !store.cars.isEmpty {
                Menu {
                    ForEach(store.cars) { car in Button(car.title) { router.present(.recurring(car: car.id, nil)) } }
                } label: {
                    Label("Add Recurring Expense", systemImage: "plus")
                }
            }
        } header: {
            Text("Recurring Expenses")
        }
    }

    // MARK: Planned against actual

    @ViewBuilder
    private func plan(_ s: ExpenseSummary, fmt: Fmt) -> some View {
        let e = s.estimates
        if e.rows.isEmpty {
            ContentUnavailableView {
                Label("Nothing Compared Yet", systemImage: "chart.bar.xaxis")
            } description: {
                Text("When a modification leaves Planned, its expected cost is kept. Here you compare it with what it really cost.")
            }
            .listRowBackground(Color.clear)
        } else {
            Section {
                HStack {
                    Figure(title: "Expected", value: fmt.money(e.estimated, whole: true))
                    Figure(title: "Actual", value: fmt.money(e.actual, whole: true))
                    Figure(title: "Change", value: e.change.map { ($0 >= 0 ? "+" : "") + fmt.percent($0) } ?? "—", tint: (e.change ?? 0) > 0 ? .red : .green)
                }
            }
            Section("Modifications") {
                ForEach(e.rows) { row in
                    NavigationLink(value: Route.mod(row.mod.id)) {
                        let v = versusEstimate(actual: row.actual, estimate: row.estimate)
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(row.mod.name)
                                Spacer()
                                Text(fmt.money(row.actual)).monospacedDigit()
                            }
                            Text(v.difference == 0 ? String(localized: "As planned")
                                 : v.difference > 0 ? String(localized: "\(fmt.money(v.difference)) above expected")
                                 : String(localized: "\(fmt.money(-v.difference)) below expected"))
                                .font(.caption).foregroundStyle(v.difference > 0 ? .red : v.difference < 0 ? .green : .secondary)
                        }
                    }
                }
            }
        }
    }
}

func scheduleText(_ r: Recurring, fmt: Fmt) -> String {
    let months = r.months.sorted()
    let day = Day.parts(r.start).day
    let every: String
    switch months.count {
    case 12: every = String(localized: "Monthly on the \(day)")
    case 1: every = String(localized: "Yearly in \(fmt.shortMonth("2026-" + Day.pad(months[0])))")
    default: every = months.map { fmt.shortMonth("2026-" + Day.pad($0)) }.joined(separator: ", ")
    }
    if let end = r.end { return every + " · " + String(localized: "ended \(fmt.day(end))") }
    return every
}

struct InsightRow: View {
    @Environment(Store.self) private var store
    let insight: Insight
    let fmt: Fmt

    var body: some View {
        let (text, symbol, tint) = describe()
        Label {
            Text(text)
        } icon: {
            Image(systemName: symbol).foregroundStyle(tint)
        }
    }

    private func describe() -> (String, String, Color) {
        switch insight {
        case .aboveUsual(let period, let times):
            return (String(localized: "In \(fmt.period(period)) you spent \(fmt.number(times, decimals: 1))× your usual month, recurring costs aside."), "arrow.up.right.circle.fill", .orange)
        case .yearEnd(let year, let projected, let yearBudget):
            if let b = yearBudget, projected > b {
                return (String(localized: "At this pace, \(year) ends at about \(fmt.money(projected, whole: true)): \(fmt.money(projected - b, whole: true)) over the year’s budget."), "calendar.badge.exclamationmark", .red)
            } else if let b = yearBudget {
                return (String(localized: "At this pace, \(year) ends at about \(fmt.money(projected, whole: true)), within the year’s budget (\(fmt.money(b, whole: true)))."), "calendar", .green)
            }
            return (String(localized: "At this pace, \(year) ends at about \(fmt.money(projected, whole: true))."), "calendar", .blue)
        case .running(let perMonth, let overBudget):
            return (overBudget
                ? String(localized: "Keeping the cars running (fuel, insurance, taxes…) takes about \(fmt.money(perMonth, whole: true)) a month: the whole budget, with nothing left for modifications.")
                : String(localized: "Keeping the cars running (fuel, insurance, taxes…) takes about \(fmt.money(perMonth, whole: true)) a month."), "fuelpump.circle.fill", overBudget ? .red : .gray)
        case .topCategory(let period, let on, let share):
            return (period == .all ? String(localized: "\(on.text) took \(fmt.percent(share)) of all the money.")
                    : String(localized: "\(on.text) took \(fmt.percent(share)) of the money in \(fmt.period(period))."), "chart.pie.fill", .purple)
        case .estimates(let ratio, let count, let verdict):
            switch verdict {
            case .over: return (String(localized: "Overall, modifications came in \(fmt.percent(ratio - 1)) above expected (\(count) compared)."), "plusminus.circle.fill", .red)
            case .under: return (String(localized: "Overall, modifications came in \(fmt.percent(1 - ratio)) below expected (\(count) compared)."), "plusminus.circle.fill", .green)
            case .onPlan: return (String(localized: "Overall, modifications came in as expected (\(count) compared)."), "checkmark.circle.fill", .green)
            }
        case .categoryOverrun(let category, let ratio):
            return (String(localized: "\(category) has been coming in \(fmt.percent(ratio - 1)) above expected."), "exclamationmark.triangle.fill", .orange)
        case .backlog(let likely, let until, let perMonth, let byBudget):
            return (byBudget
                ? String(localized: "The planned list, about \(fmt.money(likely, whole: true)), is paid off by \(fmt.month(until)) with what the budget leaves after running costs (\(fmt.money(perMonth, whole: true)) a month).")
                : String(localized: "The planned list, about \(fmt.money(likely, whole: true)), is paid off by \(fmt.month(until)) at your pace of \(fmt.money(perMonth, whole: true)) a month on modifications."), "flag.checkered.circle.fill", .blue)
        case .undated(let count, let amount):
            return (String(localized: "\(count) expenses (\(fmt.money(amount))) have no date and only count in All."), "calendar.badge.questionmark", .gray)
        }
    }
}

struct RecordRow: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let record: ExpenseRecord
    let fmt: Fmt
    var showCar = false

    var body: some View {
        Button {
            open()
        } label: {
            HStack {
                IconLabel(title: Text(title), systemImage: record.on.symbol, tint: record.on.tint, subtitle: Text(subtitle))
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(isSkipped ? String(localized: "not paid") : fmt.money(record.amount)).monospacedDigit()
                        .foregroundStyle(isSkipped ? .secondary : .primary)
                    if record.recurring { Image(systemName: "repeat").font(.caption2).foregroundStyle(.secondary) }
                }
            }
        }
        .tint(.primary)
        .swipeActions {
            if case .cost(let cost) = record.source, cost.recurringCost == nil {
                Button("Delete", systemImage: "trash", role: .destructive) {
                    withAnimation { store.update { d, now in d.deleteCost(cost.id, now: now) } }
                }
            }
        }
    }

    private var isSkipped: Bool { if case .cost(let c) = record.source { c.isSkipped } else { false } }

    private var title: String {
        switch record.source {
        case .mod(let mod, _): mod.name
        case .cost(let cost): cost.note.isEmpty ? cost.type.text : cost.note
        case .due(let p): p.recurring.note.isEmpty ? p.recurring.type.text : p.recurring.note
        }
    }

    private var subtitle: String {
        var parts: [String] = []
        if case .mod(_, let label) = record.source, !label.isEmpty { parts.append(label) }
        if case .cost(let c) = record.source, let liters = c.liters { parts.append(fmt.volume(liters)) }
        parts.append(record.day.map(fmt.day) ?? String(localized: "no date"))
        if showCar, let car = store.car(record.car) { parts.append(car.title) }
        return parts.joined(separator: " · ")
    }

    private func open() {
        switch record.source {
        case .mod(let mod, _): router.expensesPath.append(Route.mod(mod.id))
        case .cost(let cost):
            if let rid = cost.recurringCost, let r = store.data.recurring.first(where: { $0.id == rid }), let due = cost.due {
                router.present(.settle(DuePayment(recurring: r, due: due)))
            } else {
                router.present(.cost(car: cost.car, cost.type, cost))
            }
        case .due(let p): router.present(.settle(p))
        }
    }
}

struct SpendingChart: View {
    let bars: [PeriodAmount]
    let budget: Double?
    let fmt: Fmt
    let selected: Period
    let onPick: (Period) -> Void
    @State private var picked: String?

    var body: some View {
        Chart {
            ForEach(bars) { bar in
                BarMark(x: .value("Period", label(bar.period)), y: .value("Amount", bar.amount))
                    .foregroundStyle(Color.accentColor.opacity(bar.period == selected || selected == .all || isYearOf(bar.period) ? 1 : 0.35))
                    .clipShape(RoundedRectangle(cornerRadius: 4))
                if bar.ahead > 0 {
                    BarMark(x: .value("Period", label(bar.period)), y: .value("Amount", bar.ahead))
                        .foregroundStyle(Color.accentColor.opacity(0.15))
                        .clipShape(RoundedRectangle(cornerRadius: 4))
                }
            }
            if let budget {
                RuleMark(y: .value("Budget", budget))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 3]))
                    .foregroundStyle(.red.opacity(0.7))
            }
            if let picked, let bar = bars.first(where: { label($0.period) == picked }) {
                RuleMark(x: .value("Period", picked))
                    .foregroundStyle(.clear)
                    .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                        ChartCallout(title: fmt.period(bar.period).capitalized, value: fmt.money(bar.amount, whole: true))
                    }
            }
        }
        .chartXSelection(value: $picked)
        .chartXAxis {
            AxisMarks { _ in AxisValueLabel().font(.caption2) }
        }
        .frame(height: 200)
        .padding(.vertical, 6)
        .onChange(of: picked) { old, new in
            // lifting the finger off a bar opens its period
            if new == nil, let old, let bar = bars.first(where: { label($0.period) == old }) { onPick(bar.period) }
        }
    }

    private func isYearOf(_ p: Period) -> Bool {
        if case .year(let y) = selected, case .month(let m) = p { return m.hasPrefix(y) }
        return false
    }

    private func label(_ p: Period) -> String {
        switch p {
        case .month(let m): fmt.shortMonth(m) + (m.hasSuffix("-01") ? " " + m.prefix(4).suffix(2) : "")
        case .year(let y): y
        case .all: ""
        }
    }
}

/// A recurring cost: its schedule, its payments and what can be done with it.
struct RecurringDetailView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    let recurringID: String
    @State private var confirmDelete = false
    @State private var confirmStop = false

    var body: some View {
        if let r = store.data.recurring.first(where: { $0.id == recurringID }) {
            let fmt = store.fmt
            let past = pastDueDays(r, today: store.today).reversed()
            let stored = store.data.costs.filter { $0.recurringCost == r.id }
            List {
                Section {
                    LabeledContent("Amount", value: fmt.money(r.amount))
                    LabeledContent("Schedule", value: scheduleText(r, fmt: fmt))
                    LabeledContent("First payment", value: fmt.day(r.start))
                    if let end = r.end { LabeledContent("Last payment", value: fmt.day(end)) }
                    if let car = store.car(r.car) { LabeledContent("Car", value: car.title) }
                    if !r.note.isEmpty { Text(r.note).foregroundStyle(.secondary) }
                }
                let next = upcoming(Spending(mods: [], costs: stored, recurring: [r]), today: store.today, until: Day.adding(months: 12, to: store.today))
                if !next.isEmpty {
                    Section("Next Payments") {
                        ForEach(next.prefix(6)) { p in
                            Button { router.present(.settle(p)) } label: {
                                LabeledContent(fmt.day(p.due), value: fmt.money(p.recurring.amount))
                            }
                            .tint(.primary)
                        }
                    }
                }
                Section("Payments") {
                    ForEach(Array(past), id: \.self) { due in
                        PastPaymentRow(recurring: r, due: due, cost: stored.first { $0.due == due })
                    }
                    if past.isEmpty { Text("No payments yet.").foregroundStyle(.secondary) }
                }
                Section {
                    if r.end == nil || r.end! > store.today {
                        Button("Stop From Today", systemImage: "stop.circle") { confirmStop = true }
                    }
                    Button("Delete Recurring Expense", role: .destructive) { confirmDelete = true }
                }
            }
            .navigationTitle(r.note.isEmpty ? r.type.text : r.note)
            .toolbar {
                ToolbarItem(placement: .primaryAction) { Button("Edit") { router.present(.recurring(car: r.car, r)) } }
            }
            .confirmationDialog("Stop this recurring expense today?", isPresented: $confirmStop, titleVisibility: .visible) {
                Button("Stop From Today") { store.update { d, now in d.end(recurring: r.id, today: store.today, now: now) } }
            } message: {
                Text("Payments up to today stay as they are.")
            }
            .confirmationDialog("Delete this recurring expense and all its payments?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    dismiss()
                    store.update { d, now in d.deleteRecurring(r.id, now: now) }
                }
            } message: {
                Text("To keep what was already paid, stop it instead.")
            }
        } else {
            ContentUnavailableView("Not Found", systemImage: "repeat")
        }
    }
}

private struct PastPaymentRow: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let recurring: Recurring
    let due: String
    let cost: Cost?

    var body: some View {
        let fmt = store.fmt
        let value: String = cost?.isSkipped == true ? String(localized: "not paid") : fmt.money(cost?.amount ?? recurring.amount)
        Button {
            router.present(.settle(DuePayment(recurring: recurring, due: due)))
        } label: {
            LabeledContent(fmt.day(due), value: value)
        }
        .tint(.primary)
    }
}
