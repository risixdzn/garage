import Charts
import GarageCore
import SwiftUI

enum TrendView: String, CaseIterable { case odometer, monthly, consumption }

/// A car's odometer, service, fuel consumption, charts and readings.
struct MileageTab: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let car: Car
    @State private var chart: TrendView = .odometer
    @State private var range: TrendRange = .oneYear

    var body: some View {
        let fmt = store.fmt
        let readings = store.readings(of: car.id)
        let sorted = sortedPoints(readings)
        let signals = mileageSignals(car: car, readings: readings, services: store.services(of: car.id), today: store.today)
        let pace = averagePerMonth(sorted)
        let costs = store.costs(of: car.id)
        let fuel = fuelSummary(costs)
        List {
            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Odometer").font(.caption).foregroundStyle(.secondary).textCase(.uppercase)
                    Text(sorted.last.map { fmt.distance($0.km) } ?? String(localized: "No readings yet"))
                        .font(.largeTitle.weight(.bold)).monospacedDigit().contentTransition(.numericText())
                    if let days = signals.reminder.daysSince {
                        Text(days == 0 ? String(localized: "Last reading today") : String(localized: "Last reading \(days) days ago"))
                            .font(.footnote).foregroundStyle(signals.reminder.due ? .orange : .secondary)
                    }
                }
                .padding(.vertical, 4)
                HStack {
                    Figure(title: "Per month", value: pace.map(fmt.distance) ?? "—", detail: pace == nil ? String(localized: "Needs readings two weeks apart") : String(localized: "Average so far"))
                    Figure(title: "This month", value: monthlyDistances(sorted, today: store.today, count: 1).first?.km.map(fmt.distance) ?? "—")
                    Figure(title: "Per year", value: pace.map { fmt.distance($0 * 12) } ?? "—", detail: pace == nil ? nil : String(localized: "At this pace"))
                }
                Button("Log Mileage", systemImage: "plus.circle.fill") { router.present(.reading(car: car.id, nil)) }
                    .font(.body.weight(.semibold))
            }

            serviceSection(signals.outlook, fmt: fmt)

            if fuel.complete > 0 || costs.contains(where: \.isFillUp) {
                fuelSection(fuel, fmt: fmt)
            }

            if sorted.count >= 2 {
                Section {
                    Picker("Chart", selection: $chart.animation()) {
                        Text("Total").tag(TrendView.odometer)
                        Text("Per Month").tag(TrendView.monthly)
                        if fuel.average != nil { Text("Consumption").tag(TrendView.consumption) }
                    }
                    .pickerStyle(.segmented)
                    Picker("Range", selection: $range.animation()) {
                        Text("6 Months").tag(TrendRange.sixMonths)
                        Text("1 Year").tag(TrendRange.oneYear)
                        Text("All").tag(TrendRange.all)
                    }
                    .pickerStyle(.segmented)
                    switch chart {
                    case .odometer:
                        OdometerChart(trend: odometerTrend(sorted, range: range, today: store.today, pace: pace, serviceDueKm: signals.outlook?.dueKm,
                                                           serviceDueDate: signals.outlook?.dueDate, roundKm: fmt.distance.toKm(10_000)), fmt: fmt, today: store.today)
                        if let pace {
                            let ahead = aheadAtPace(pace, months: 12, consumption: fuel.average)
                            Text("At \(fmt.distance(pace)) a month, the next 12 months take \(fmt.distance(ahead.km))\(ahead.fuelCost.map { String(localized: ", about \(fmt.money($0, whole: true)) in fuel") } ?? "").")
                                .font(.footnote).foregroundStyle(.secondary)
                        }
                    case .monthly:
                        MonthlyChart(bars: monthlyTrend(sorted, range: range, today: store.today, pace: pace), fmt: fmt)
                        Text("Lighter bars: months the readings only partly cover. Outlined: the months ahead at your average.")
                            .font(.footnote).foregroundStyle(.secondary)
                    case .consumption:
                        let trend = consumptionTrend(costs, range: range, today: store.today)
                        ConsumptionChart(points: trend.points, average: trend.average, fmt: fmt)
                    }
                } header: {
                    Text("Evolution")
                }
            }

            Section {
                let recent = Array(sortReadings(readings).reversed())
                if recent.isEmpty {
                    Text("Readings you log, and those logged with services, installs and fill-ups, show up here.").foregroundStyle(.secondary)
                }
                ForEach(Array(recent.prefix(5))) { reading in
                    ReadingRow(reading: reading, previous: previous(of: reading, in: recent))
                }
                if recent.count > 5 {
                    NavigationLink("Show All (\(recent.count))", value: Route.readings(car.id))
                }
            } header: {
                Text("Readings")
            }
        }
        .listStyle(.insetGrouped)
    }

    private func previous(of reading: Reading, in newestFirst: [Reading]) -> Reading? {
        guard let i = newestFirst.firstIndex(where: { $0.id == reading.id }), i + 1 < newestFirst.count else { return nil }
        return newestFirst[i + 1]
    }

    @ViewBuilder
    private func serviceSection(_ outlook: ServiceOutlook?, fmt: Fmt) -> some View {
        let interval = car.interval
        Section {
            if let outlook, outlook.state != .unknown {
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Next service").font(.caption).foregroundStyle(.secondary).textCase(.uppercase)
                        if let left = outlook.kmLeft {
                            Text(left >= 0 ? String(localized: "\(fmt.distance(left)) left") : String(localized: "Overdue by \(fmt.distance(-left))"))
                                .font(.title3.weight(.semibold))
                        } else if let planBy = outlook.planBy {
                            Text("By \(fmt.day(planBy))").font(.title3.weight(.semibold))
                        }
                    }
                    Spacer()
                    Tag(text: outlook.state.label, tint: outlook.state.tint)
                }
                if let dueKm = outlook.dueKm {
                    LabeledContent(outlook.estimated ? "Due at about" : "Due at", value: fmt.distance(dueKm))
                }
                if let dueDate = outlook.dueDate { LabeledContent("Due by", value: fmt.day(dueDate)) }
                if let expected = outlook.expectedDate { LabeledContent("At your pace", value: fmt.day(expected)) }
            } else if outlook?.state == .unknown {
                Text("Note the odometer at services to know when the next one is due.").foregroundStyle(.secondary)
            } else {
                Text("No service logged. Log the last one to know when the next is due.").foregroundStyle(.secondary)
            }
            Button("Log Service", systemImage: "wrench.and.screwdriver") { router.present(.service(car: car.id, nil)) }
            Button {
                router.present(.interval(car: car.id))
            } label: {
                LabeledContent {
                    Text(intervalText(interval, fmt: fmt))
                } label: {
                    Label("Interval", systemImage: "arrow.trianglehead.2.clockwise")
                }
            }
            if !store.services(of: car.id).isEmpty {
                NavigationLink(value: Route.services(car.id)) {
                    Label("Service History", systemImage: "clock.arrow.circlepath")
                }
            }
        } header: {
            Text("Service")
        } footer: {
            if car.serviceInterval == nil {
                Text("A common default; tap Interval to follow the car’s manual.")
            }
        }
    }

    private func intervalText(_ interval: ServiceInterval, fmt: Fmt) -> String {
        switch (interval.everyKm, interval.everyMonths) {
        case let (km?, months?): String(localized: "\(fmt.distance(km)) or \(months) mo")
        case let (km?, nil): fmt.distance(km)
        case let (nil, months?): String(localized: "\(months) months")
        default: "—"
        }
    }

    @ViewBuilder
    private func fuelSection(_ fuel: FuelSummary, fmt: Fmt) -> some View {
        Section {
            if let average = fuel.average {
                HStack {
                    Figure(title: "Average", value: fmt.economy(average.kmPerLiter), detail: String(localized: "over \(fmt.distance(average.km)) and \(fmt.volume(average.liters))"))
                    if let last = fuel.last {
                        let better = (fuel.lastVersusAverage ?? 0) * (fmt.economy.higherIsBetter ? 1 : 1)
                        Figure(title: "Last fill-up", value: fmt.economy(last.kmPerLiter),
                               detail: fuel.lastVersusAverage.map { v in
                                   abs(v) < 0.005 ? String(localized: "same as average")
                                       : v > 0 ? String(localized: "\(fmt.percent(abs(v))) better than average") : String(localized: "\(fmt.percent(abs(v))) worse than average")
                               },
                               tint: better > 0.005 ? .green : better < -0.005 ? .orange : .primary)
                    }
                }
                LabeledContent("Cost per \(fmt.distance.rawValue)", value: fmt.money(fmt.distance.toKm(1) * average.costPerKm))
                LabeledContent("Average price", value: fmt.money(average.pricePerLiter * fmt.volume.toLiters(1)) + " / " + fmt.volume.symbol)
            } else if fuel.complete >= 2 {
                Text("A fill-up without the amount came between full ones, so that stretch can’t be measured. Consumption comes back at the next complete fill-up.")
                    .foregroundStyle(.secondary)
            } else {
                Text("Log how much went in and the odometer at two fill-ups, and consumption shows up here.").foregroundStyle(.secondary)
            }
            Button("Log Fill-up", systemImage: "fuelpump") { router.present(.cost(car: car.id, .fuel, nil)) }
        } header: {
            Text("Fuel Consumption")
        }
    }
}

struct ReadingRow: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let reading: Reading
    var previous: Reading?

    var body: some View {
        let fmt = store.fmt
        Button {
            edit()
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(fmt.distance(reading.km)).monospacedDigit()
                    Text(source).font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(fmt.day(reading.date)).foregroundStyle(.secondary)
                    if let previous, reading.km > previous.km {
                        Text("+\(fmt.distance(reading.km - previous.km))").font(.caption).foregroundStyle(.tertiary)
                    }
                }
            }
        }
        .tint(.primary)
        .swipeActions {
            if reading.modification == nil && reading.service == nil && reading.cost == nil {
                Button("Delete", systemImage: "trash", role: .destructive) {
                    store.update { data, now in data.deleteReading(reading.id, now: now) }
                }
            }
        }
    }

    private var source: String {
        if let mod = reading.modification { return String(localized: "Install: \(store.mod(mod)?.name ?? "")") }
        if reading.service != nil { return String(localized: "Service") }
        if reading.cost != nil { return String(localized: "Fill-up") }
        return String(localized: "Reading")
    }

    private func edit() {
        if let mod = reading.modification.flatMap(store.mod) { router.present(.mod(car: mod.car, mod)) }
        else if let s = reading.service.flatMap({ id in store.data.services.first { $0.id == id } }) { router.present(.service(car: s.car, s)) }
        else if let c = reading.cost.flatMap({ id in store.data.costs.first { $0.id == id } }) { router.present(.cost(car: c.car, c.type, c)) }
        else { router.present(.reading(car: reading.car, reading)) }
    }
}

struct ReadingListView: View {
    @Environment(Store.self) private var store
    let carID: String
    var body: some View {
        let newestFirst = Array(sortReadings(store.readings(of: carID)).reversed())
        List(Array(newestFirst.enumerated()), id: \.element.id) { i, reading in
            ReadingRow(reading: reading, previous: i + 1 < newestFirst.count ? newestFirst[i + 1] : nil)
        }
        .navigationTitle("Readings")
    }
}

struct ServiceListView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let carID: String
    var body: some View {
        let fmt = store.fmt
        let services = store.services(of: carID).sorted { $0.date > $1.date }
        List(services) { service in
            Button {
                router.present(.service(car: carID, service))
            } label: {
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(fmt.day(service.date)).font(.body.weight(.medium))
                        Spacer()
                        if let km = service.km { Text(fmt.distance(km)).foregroundStyle(.secondary).monospacedDigit() }
                    }
                    if !service.notes.isEmpty { Text(service.notes).font(.subheadline).foregroundStyle(.secondary) }
                }
            }
            .tint(.primary)
            .swipeActions {
                Button("Delete", systemImage: "trash", role: .destructive) {
                    store.update { data, now in data.deleteService(service.id, now: now) }
                }
            }
        }
        .navigationTitle("Services")
    }
}

// MARK: Charts

struct OdometerChart: View {
    let trend: OdometerTrend?
    let fmt: Fmt
    let today: String
    @State private var selected: Date?

    var body: some View {
        if let trend {
            Chart {
                ForEach(trend.history, id: \.self) { p in
                    LineMark(x: .value("Day", Day.date(p.date)), y: .value("Odometer", fmt.distance.fromKm(p.km)), series: .value("Line", "history"))
                        .interpolationMethod(.monotone)
                        .lineStyle(StrokeStyle(lineWidth: 2.5))
                }
                ForEach(trend.projection, id: \.self) { p in
                    LineMark(x: .value("Day", Day.date(p.date)), y: .value("Odometer", fmt.distance.fromKm(p.km)), series: .value("Line", "projection"))
                        .lineStyle(StrokeStyle(lineWidth: 2, dash: [5, 4]))
                        .foregroundStyle(.secondary)
                }
                ForEach(trend.milestones, id: \.self) { m in
                    PointMark(x: .value("Day", Day.date(m.day)), y: .value("Odometer", fmt.distance.fromKm(m.km)))
                        .symbol(m.isService ? .square : .circle)
                        .foregroundStyle(m.isService ? Color.orange : Color.secondary)
                        .annotation(position: .top, alignment: .leading, spacing: 4) {
                            Text(m.isService ? String(localized: "Service") : fmt.distance(m.km))
                                .font(.caption2).foregroundStyle(.secondary)
                        }
                }
                RuleMark(x: .value("Today", Day.date(today)))
                    .foregroundStyle(.quaternary)
                if let selected, let km = value(at: selected) {
                    RuleMark(x: .value("Selected", selected))
                        .foregroundStyle(.secondary.opacity(0.5))
                        .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                            ChartCallout(title: fmt.day(Day.of(selected)), value: fmt.distance(km))
                        }
                }
            }
            .chartYScale(domain: .automatic(includesZero: false))
            .chartXSelection(value: $selected)
            .frame(height: 220)
            .padding(.vertical, 6)
        }
    }

    private func value(at date: Date) -> Double? {
        let day = Day.of(date)
        let all = trend.map { $0.history + $0.projection } ?? []
        return odometerAt(all.sorted { $0.date < $1.date }, day)
    }
}

extension Milestone {
    var isService: Bool { if case .service = self { true } else { false } }
}

struct MonthlyChart: View {
    let bars: [MonthBar]
    let fmt: Fmt
    @State private var selected: Date?

    var body: some View {
        Chart {
            ForEach(bars) { bar in
                BarMark(x: .value("Month", Day.date(bar.month + "-15"), unit: .month), y: .value("Distance", fmt.distance.fromKm(bar.km ?? 0)))
                    .foregroundStyle(Color.accentColor.opacity(bar.projected ? 0.18 : bar.partial ? 0.45 : 1))
                    .clipShape(RoundedRectangle(cornerRadius: 4))
            }
            if let selected, let bar = bars.first(where: { $0.month == Month.of(Day.of(selected)) }) {
                RuleMark(x: .value("Selected", Day.date(bar.month + "-15"), unit: .month))
                    .foregroundStyle(.secondary.opacity(0.3))
                    .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                        ChartCallout(title: fmt.month(bar.month), value: (bar.projected ? "~" : "") + fmt.distance(bar.km ?? 0))
                    }
            }
        }
        .chartXAxis {
            AxisMarks(values: .stride(by: .month, count: bars.count > 12 ? 3 : 2)) { _ in
                AxisValueLabel(format: .dateTime.month(.abbreviated))
            }
        }
        .chartXSelection(value: $selected)
        .frame(height: 220)
        .padding(.vertical, 6)
    }
}

struct ConsumptionChart: View {
    let points: [ConsumptionPoint]
    let average: Double?
    let fmt: Fmt
    @State private var selected: Date?

    var body: some View {
        Chart {
            ForEach(points) { p in
                LineMark(x: .value("Day", Day.date(p.day)), y: .value("Consumption", fmt.economyValue(p.kmPerLiter)))
                    .interpolationMethod(.monotone)
                PointMark(x: .value("Day", Day.date(p.day)), y: .value("Consumption", fmt.economyValue(p.kmPerLiter)))
                    .symbolSize(30)
            }
            if let average {
                RuleMark(y: .value("Average", fmt.economyValue(average)))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 3]))
                    .foregroundStyle(.secondary)
                    .annotation(position: .top, alignment: .trailing) {
                        Text("Average \(fmt.economy(average))").font(.caption2).foregroundStyle(.secondary)
                    }
            }
            if let selected, let nearest = points.min(by: { abs(Day.date($0.day).timeIntervalSince(selected)) < abs(Day.date($1.day).timeIntervalSince(selected)) }) {
                RuleMark(x: .value("Selected", Day.date(nearest.day)))
                    .foregroundStyle(.secondary.opacity(0.5))
                    .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .disabled)) {
                        ChartCallout(title: fmt.day(nearest.day), value: fmt.economy(nearest.kmPerLiter))
                    }
            }
        }
        .chartYScale(domain: .automatic(includesZero: false))
        .chartXSelection(value: $selected)
        .frame(height: 220)
        .padding(.vertical, 6)
    }
}

struct ChartCallout: View {
    let title: String
    let value: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(.caption.weight(.semibold)).monospacedDigit()
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}
