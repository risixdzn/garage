import GarageCore
import SwiftUI

/// Home: the cars first, then what needs attention, this month's spending and the modifications across the garage.
struct GarageView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @State private var showAllAttention = false

    var body: some View {
        let cars = store.cars
        let fmt = store.fmt
        Group {
            if cars.isEmpty {
                ContentUnavailableView {
                    Label("No Cars Yet", systemImage: "car.side")
                } description: {
                    Text("Start with the car you are building. Then log each modification: ideas, parts you bought and what is already installed.")
                } actions: {
                    Button("Add Your First Car") { router.present(.car(nil)) }
                        .buttonStyle(.borderedProminent)
                    Button("Import From the Web App") { router.tab = .settings }
                }
            } else {
                let entries = cars.map { (car: $0, signals: store.signals($0)) }
                List {
                    Section {
                        ForEach(entries, id: \.car.id) { entry in
                            NavigationLink(value: Route.car(entry.car.id, .summary)) {
                                CarRow(car: entry.car, signals: entry.signals)
                            }
                        }
                    }
                    attentionSection(entries: entries, fmt: fmt)
                    thisMonthSection(fmt: fmt)
                    modsSection(entries.map(\.signals.overview).reduce(.empty, +), fmt: fmt)
                }
                .listStyle(.insetGrouped)
            }
        }
        .navigationTitle("Garage")
        .toolbar {
            ToolbarItem(placement: .primaryAction) { AddMenu() }
        }
    }

    @ViewBuilder
    private func attentionSection(entries: [(car: Car, signals: CarSignals)], fmt: Fmt) -> some View {
        let soon = Day.adding(days: 7, to: store.today)
        let payments = upcoming(Spending(mods: [], costs: store.data.costs, recurring: store.data.recurring), today: Day.adding(days: -1, to: store.today), until: soon)
        let all = garageAttention(entries.map { ($0.car.id, $0.signals) }, payments: payments)
        Section {
            if all.isEmpty {
                Label("Nothing urgent. Enjoy the drive.", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(.green)
            }
            ForEach(showAllAttention ? all : Array(all.prefix(4))) { item in
                AttentionRow(item: item, showCar: entries.count > 1)
            }
            if all.count > 4 {
                Button(showAllAttention ? "Show Less" : "Show All (\(all.count))") {
                    withAnimation { showAllAttention.toggle() }
                }
            }
        } header: {
            Text("Needs Attention")
        }
    }

    @ViewBuilder
    private func thisMonthSection(fmt: Fmt) -> some View {
        let summary = summarizeExpenses(Spending(mods: store.data.mods, costs: store.data.costs, recurring: store.data.recurring),
                                        period: .month(Month.of(store.today)), today: store.today, monthlyBudget: store.data.monthlyBudget)
        Section("This Month") {
            Button {
                router.openExpenses(car: nil)
            } label: {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(fmt.money(summary.total)).font(.title2.weight(.semibold)).monospacedDigit()
                        Text("spent on the cars").foregroundStyle(.secondary)
                        Spacer()
                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                    }
                    if let budget = summary.budget {
                        ProgressView(value: min(summary.total, budget), total: budget)
                            .tint(summary.total > budget ? .red : .accentColor)
                        Text(summary.total > budget
                             ? "\(fmt.money(summary.total - budget)) over the \(fmt.money(budget)) budget."
                             : "\(fmt.money(budget - summary.total)) left of the \(fmt.money(budget)) budget.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .tint(.primary)
        }
    }

    @ViewBuilder
    private func modsSection(_ totals: ModsOverview, fmt: Fmt) -> some View {
        if totals.counts.total > 0 {
            Section("Modifications") {
                HStack {
                    Figure(title: "Spent", value: fmt.money(totals.spent, whole: true))
                    Figure(title: "Planned", value: fmt.money(totals.planned, whole: true))
                    Figure(title: "Installed", value: "\(totals.counts.installed)/\(totals.counts.total)")
                }
                .padding(.vertical, 4)
                LabeledContent("Last 12 months", value: fmt.money(totals.spentLately))
                LabeledContent("Still to buy", value: "\(totals.counts.planned)")
                if !totals.onShelf.isEmpty {
                    LabeledContent("On the shelf", value: "\(totals.onShelf.count) · \(fmt.money(totals.onShelfCost))")
                }
            }
        }
    }
}

/// A car in the garage list: cover, name, odometer and progress, with what wants doing.
struct CarRow: View {
    @Environment(Store.self) private var store
    let car: Car
    let signals: CarSignals

    var body: some View {
        let fmt = store.fmt
        HStack(spacing: 14) {
            Thumb(photoID: store.data.cover(of: car)?.id, size: 64, corner: 14)
            VStack(alignment: .leading, spacing: 3) {
                Text(car.title).font(.headline)
                if !car.subtitle.isEmpty { Text(car.subtitle).font(.subheadline).foregroundStyle(.secondary) }
                HStack(spacing: 10) {
                    if let km = store.odometer(car.id) {
                        Label(fmt.distance(km), systemImage: "gauge.with.dots.needle.33percent")
                    }
                    Label("\(signals.overview.counts.installed)/\(signals.overview.counts.total)", systemImage: "wrench.adjustable")
                }
                .font(.caption).foregroundStyle(.secondary).labelStyle(.titleAndIcon)
                HStack(spacing: 6) {
                    if signals.mileage?.reminder.due == true { Tag(text: "Log mileage", systemImage: "gauge.with.needle", tint: .orange) }
                    if let state = signals.mileage?.outlook?.state, state == .soon || state == .overdue {
                        Tag(text: state == .overdue ? "Service overdue" : "Service soon", systemImage: "wrench.and.screwdriver", tint: state.tint)
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }
}

/// One thing that wants doing; a tap goes where it is dealt with.
struct AttentionRow: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let item: Attention
    var showCar = true

    var body: some View {
        let fmt = store.fmt
        switch item {
        case .payment(let p):
            Button {
                router.present(.settle(p))
            } label: {
                IconLabel(title: Text("\(p.recurring.type.text) due \(fmt.day(p.due))"), systemImage: p.recurring.type.symbol, tint: p.recurring.type.tint,
                          subtitle: Text("\(fmt.money(p.recurring.amount)) · \(store.car(p.recurring.car)?.title ?? "")"))
            }
            .tint(.primary)
        case .suggestion(let car, let s):
            SuggestionRow(carID: car, suggestion: s, showCar: showCar)
        }
    }
}

/// What the numbers suggest doing on a car.
struct SuggestionRow: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let carID: String
    let suggestion: Suggestion
    var showCar = false

    var body: some View {
        let fmt = store.fmt
        let carTitle = showCar ? store.car(carID)?.title : nil
        Button {
            act()
        } label: {
            switch suggestion {
            case .service(let state, let outlook):
                IconLabel(title: Text(state == .overdue ? "Service is overdue" : "Service coming up"), systemImage: "wrench.and.screwdriver.fill",
                          tint: state.tint, subtitle: subtitle(outlook.planBy.map { fmt.day($0) }, carTitle))
            case .reading(let days):
                IconLabel(title: Text("Log the mileage"), systemImage: "gauge.with.needle.fill", tint: .orange,
                          subtitle: subtitle(String(localized: "Last reading \(days) days ago"), carTitle))
            case .waiting(let w):
                IconLabel(title: Text(w.toDo == .buy ? "Buy \(w.need.name) first" : "Install \(w.need.name) first"), systemImage: "link",
                          tint: .purple, subtitle: subtitle(String(localized: "\(w.mod.name) needs it"), carTitle))
            case .onShelf(let mods, let cost):
                IconLabel(title: Text("\(mods.count) parts waiting to be installed"), systemImage: "shippingbox.fill", tint: .brown,
                          subtitle: subtitle(fmt.money(cost), carTitle))
            case .nextUp(let mod):
                IconLabel(title: Text("Next: \(mod.name)"), systemImage: "arrow.forward.circle.fill", tint: .blue,
                          subtitle: subtitle(mod.total > 0 ? "\(fmt.money(mod.total)) · \(mod.priority.text)" : mod.priority.text, carTitle))
            case .firstReading:
                IconLabel(title: Text("Log the first mileage reading"), systemImage: "gauge.with.dots.needle.0percent", tint: .gray,
                          subtitle: subtitle(String(localized: "To see how much you drive and when the service is due"), carTitle))
            case .firstService:
                IconLabel(title: Text("Log the last service"), systemImage: "wrench.and.screwdriver", tint: .gray,
                          subtitle: subtitle(String(localized: "To know when the next one is due"), carTitle))
            }
        }
        .tint(.primary)
    }

    private func subtitle(_ text: String?, _ car: String?) -> Text? {
        let parts = [text, car].compactMap { $0 }.filter { !$0.isEmpty }
        return parts.isEmpty ? nil : Text(parts.joined(separator: " · "))
    }

    private func act() {
        switch suggestion {
        case .service, .firstService: router.present(.service(car: carID, nil))
        case .reading, .firstReading: router.present(.reading(car: carID, nil))
        case .waiting(let w): router.open(.mod(w.need.id))
        case .onShelf: router.open(.car(carID, .mods))
        case .nextUp(let mod): router.open(.mod(mod.id))
        }
    }
}
