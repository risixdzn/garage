import Charts
import GarageCore
import SwiftUI

/// One car, a tab at a time. The title switches to another car on the same tab.
struct CarView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @State var carID: String
    @State private var tab: CarTab

    init(carID: String, initialTab: CarTab) {
        _carID = State(initialValue: carID)
        _tab = State(initialValue: initialTab)
    }

    var body: some View {
        if let car = store.car(carID) {
            content(car)
                .navigationTitle(car.title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbarTitleMenu {
                    ForEach(store.cars) { other in
                        Button {
                            carID = other.id
                        } label: {
                            if other.id == carID { Label(other.title, systemImage: "checkmark") } else { Text(other.title) }
                        }
                    }
                }
                .safeAreaBar(edge: .top) {
                    Picker("Section", selection: $tab.animation(.snappy)) {
                        ForEach(CarTab.allCases, id: \.self) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal)
                    .padding(.bottom, 8)
                }
                .toolbar {
                    ToolbarItem(placement: .primaryAction) {
                        Button("Edit Car", systemImage: "pencil") { router.present(.car(car)) }
                    }
                    ToolbarSpacer(.fixed, placement: .primaryAction)
                    ToolbarItem(placement: .primaryAction) { AddMenu(carInView: car.id) }
                }
                .sensoryFeedback(.selection, trigger: tab)
        } else {
            ContentUnavailableView("Car Not Found", systemImage: "car.side", description: Text("This car is no longer in your garage."))
        }
    }

    @ViewBuilder
    private func content(_ car: Car) -> some View {
        switch tab {
        case .summary: CarSummaryTab(car: car, tab: $tab)
        case .mods: ModsTab(car: car)
        case .mileage: MileageTab(car: car)
        case .photos: PhotosTab(car: car)
        }
    }
}

// MARK: Summary

struct CarSummaryTab: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let car: Car
    @Binding var tab: CarTab
    @State private var allSpecs = false

    var body: some View {
        let fmt = store.fmt
        let signals = store.signals(car)
        let overview = signals.overview
        List {
            if let cover = store.data.cover(of: car) {
                Section {
                    Thumb(photoID: cover.id, corner: 0)
                        .frame(height: 200)
                        .frame(maxWidth: .infinity)
                        .clipped()
                        .listRowInsets(EdgeInsets())
                        .onTapGesture { tab = .photos }
                }
            }

            Section("Mileage") {
                Button {
                    tab = .mileage
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Odometer").font(.caption).foregroundStyle(.secondary).textCase(.uppercase)
                            Text(store.odometer(car.id).map(fmt.distance) ?? String(localized: "No readings yet"))
                                .font(.title3.weight(.semibold)).monospacedDigit()
                            if let outlook = signals.mileage?.outlook, outlook.state != .unknown {
                                Text(outlook.planBy.map { String(localized: "Next service by \(fmt.day($0))") } ?? "")
                                    .font(.footnote).foregroundStyle(outlook.state.tint)
                            }
                        }
                        Spacer()
                        MileageSparkline(points: sortedPoints(store.readings(of: car.id)))
                            .frame(width: 110, height: 40)
                        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                    }
                }
                .tint(.primary)
                Button("Log Mileage", systemImage: "plus.circle") { router.present(.reading(car: car.id, nil)) }
            }

            let suggested = suggestions(signals)
            if !suggested.isEmpty {
                Section("Suggestions") {
                    ForEach(suggested, id: \.self) { SuggestionRow(carID: car.id, suggestion: $0) }
                }
            }

            Section {
                HStack {
                    Figure(title: "Spent", value: fmt.money(overview.spent, whole: true), detail: String(localized: "\(fmt.money(overview.spentLately, whole: true)) in 12 months"))
                    Figure(title: "Planned", value: fmt.money(overview.planned, whole: true), detail: String(localized: "\(overview.counts.planned) to buy"))
                }
                HStack {
                    Figure(title: "Installed", value: "\(overview.counts.installed)/\(overview.counts.total)")
                    Figure(title: "On the shelf", value: "\(overview.counts.bought)", detail: overview.onShelfCost > 0 ? fmt.money(overview.onShelfCost, whole: true) : nil)
                }
                Button("See All Modifications") { tab = .mods }
            } header: {
                Text("Modifications")
            }

            if !overview.byCategory.isEmpty {
                Section("Where the Money Goes") {
                    CategoryBars(rows: overview.byCategory, fmt: fmt)
                }
            }

            Section {
                Button {
                    router.openExpenses(car: car.id)
                } label: {
                    IconLabel(title: Text("This Car’s Expenses"), systemImage: "creditcard.fill", tint: .green)
                }
                .tint(.primary)
            }

            Section("About the Car") {
                let filled = TextSpec.allCases.filter { car[$0] != nil }
                if filled.isEmpty && car.purchaseDate == nil && car.purchasePrice == nil && car.notes.isEmpty {
                    Button("Add Specs") { router.present(.car(car)) }
                }
                ForEach(allSpecs ? filled : Array(filled.prefix(4)), id: \.self) { spec in
                    LabeledContent(spec.label, value: car[spec] ?? "")
                }
                if allSpecs || filled.count <= 4 {
                    if let date = car.purchaseDate { LabeledContent("Purchased", value: fmt.day(date)) }
                    if let price = car.purchasePrice { LabeledContent("Price paid", value: fmt.money(price)) }
                    if !car.notes.isEmpty { Text(car.notes).font(.body).foregroundStyle(.secondary) }
                }
                if filled.count > 4 {
                    Button(allSpecs ? "Fewer Specs" : "All Specs") { withAnimation { allSpecs.toggle() } }
                }
            }
        }
        .listStyle(.insetGrouped)
    }
}

/// Spent and planned by category, as bars.
struct CategoryBars: View {
    let rows: [CategorySpending]
    let fmt: Fmt

    var body: some View {
        let top = rows.map { $0.spent + $0.planned }.max() ?? 1
        ForEach(rows) { row in
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(row.category.isEmpty ? String(localized: "No category") : row.category)
                    Spacer()
                    Text(fmt.money(row.spent + row.planned, whole: true)).monospacedDigit().foregroundStyle(.secondary)
                }
                GeometryReader { geo in
                    HStack(spacing: 2) {
                        Capsule().fill(Color.accentColor).frame(width: max(row.spent > 0 ? 4 : 0, geo.size.width * row.spent / top))
                        Capsule().fill(Color.accentColor.opacity(0.3)).frame(width: max(row.planned > 0 ? 4 : 0, geo.size.width * row.planned / top))
                    }
                }
                .frame(height: 6)
            }
            .padding(.vertical, 2)
            .accessibilityElement(children: .combine)
        }
        HStack(spacing: 14) {
            Label("spent", systemImage: "circle.fill").foregroundStyle(Color.accentColor)
            Label("planned", systemImage: "circle.fill").foregroundStyle(Color.accentColor.opacity(0.3))
        }
        .font(.caption).labelStyle(.titleAndIcon)
    }
}

struct MileageSparkline: View {
    let points: [Point]
    var body: some View {
        if points.count >= 2 {
            Chart(points, id: \.self) { p in
                LineMark(x: .value("Day", Day.date(p.date)), y: .value("km", p.km))
                    .interpolationMethod(.monotone)
                AreaMark(x: .value("Day", Day.date(p.date)), yStart: .value("min", points.first!.km), yEnd: .value("km", p.km))
                    .foregroundStyle(.linearGradient(colors: [Color.accentColor.opacity(0.25), .clear], startPoint: .top, endPoint: .bottom))
            }
            .chartXAxis(.hidden)
            .chartYAxis(.hidden)
            .chartYScale(domain: .automatic(includesZero: false))
        }
    }
}
