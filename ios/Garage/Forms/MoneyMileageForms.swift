import GarageCore
import SwiftUI

// MARK: A one-off cost (a fill-up, a wash…)

struct CostForm: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    let carID: String
    let cost: Cost?
    @State private var type: CostType
    @State private var amount = ""
    @State private var day: String
    @State private var note: String
    @State private var liters = ""
    @State private var km = ""
    @State private var problem: String?
    @State private var confirmDelete = false

    init(carID: String, type: CostType, cost: Cost?) {
        self.carID = carID
        self.cost = cost
        _type = State(initialValue: cost?.type ?? type)
        _day = State(initialValue: cost?.date ?? Day.today())
        _note = State(initialValue: cost?.note ?? "")
    }

    var body: some View {
        let fmt = store.fmt
        FormSheet(title: cost != nil ? "Edit Expense" : type == .fuel ? "Fill-up" : "New Expense", confirm: cost == nil ? "Add" : "Save", onConfirm: save) {
            Section {
                HStack {
                    Text(fmt.currencySymbol).font(.title2).foregroundStyle(.secondary)
                    TextField("0", text: $amount)
                        .keyboardType(.decimalPad)
                        .font(.system(.largeTitle, design: .rounded, weight: .semibold))
                }
                Picker("Type", selection: $type) {
                    ForEach(CostType.allCases, id: \.self) { t in Label(t.label, systemImage: t.symbol).tag(t) }
                }
                DayPicker(title: "Date", day: $day)
            }
            if type == .fuel {
                Section {
                    NumberRow(title: "Fuel", text: $liters, unit: fmt.volume.symbol, prompt: "40")
                    NumberRow(title: "Odometer", text: $km, unit: fmt.distance.rawValue, prompt: String(localized: "Optional"))
                } footer: {
                    Text("With the amount and the odometer, the car’s Mileage tab shows the consumption. Works best filling the tank each time.")
                }
            }
            if cost == nil && type != .fuel {
                Section {
                    Button("Make It Recurring", systemImage: "repeat") {
                        dismiss()
                        Task { @MainActor in
                            try? await Task.sleep(for: .milliseconds(400))
                            router.present(.recurring(car: carID, nil))
                        }
                    }
                } footer: {
                    Text("For insurance, taxes and other payments that come back on a schedule.")
                }
            }
            Section("Note") {
                TextField("The station, the policy, “2nd of 4”", text: $note, axis: .vertical)
            }
            if let problem { Section { ProblemText(text: problem) } }
            if cost != nil {
                Section { Button("Delete Expense", role: .destructive) { confirmDelete = true } }
            }
        }
        .confirmationDialog("Delete this expense?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete Expense", role: .destructive) {
                if let cost { store.update { d, now in d.deleteCost(cost.id, now: now) } }
                dismiss()
            }
        }
        .onAppear {
            if let cost {
                amount = fmt.amountInput(cost.amount)
                liters = fmt.volumeInput(cost.liters)
                km = fmt.distanceInput(cost.km)
            }
        }
    }

    private func save() -> Bool {
        let fmt = store.fmt
        guard let value = fmt.parseAmount(amount) else {
            problem = amount.isEmpty ? String(localized: "Enter the amount.") : String(localized: "“\(amount)” is not an amount.")
            return false
        }
        var c = cost ?? Cost(car: carID, type: type, amount: value, date: day)
        c.type = type
        c.amount = value
        c.date = day
        c.note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        c.liters = nil
        c.km = nil
        if type == .fuel {
            if !liters.trimmingCharacters(in: .whitespaces).isEmpty {
                guard let l = fmt.parseVolume(liters) else {
                    problem = String(localized: "“\(liters)” is not an amount of fuel.")
                    return false
                }
                c.liters = l
            }
            if !km.trimmingCharacters(in: .whitespaces).isEmpty {
                guard let k = fmt.parseDistance(km) else {
                    problem = String(localized: "“\(km)” is not a number.")
                    return false
                }
                let others = store.readings(of: carID).filter { $0.cost != c.id }
                if let clash = conflictingReading(others, date: day, km: k) {
                    problem = String(localized: "The odometer doesn’t go back: on \(fmt.day(clash.date)) it showed \(fmt.distance(clash.km)).")
                    return false
                }
                c.km = k
            }
        }
        store.update { d, now in d.save(cost: c, now: now) }
        return true
    }
}

// MARK: A recurring cost

struct RecurringForm: View {
    @Environment(Store.self) private var store
    let carID: String
    let recurring: Recurring?
    @State private var type: CostType
    @State private var amount = ""
    @State private var start: String
    @State private var months: Set<Int>
    @State private var note: String
    @State private var scope: EditScope = .fromToday
    @State private var problem: String?

    init(carID: String, recurring: Recurring?) {
        self.carID = carID
        self.recurring = recurring
        _type = State(initialValue: recurring?.type ?? .insurance)
        _start = State(initialValue: recurring?.start ?? Day.today())
        _months = State(initialValue: Set(recurring?.months ?? Array(1...12)))
        _note = State(initialValue: recurring?.note ?? "")
    }

    var body: some View {
        let fmt = store.fmt
        let startMonth = Day.parts(start).month
        FormSheet(title: recurring == nil ? "Recurring Expense" : "Edit Recurring", confirm: recurring == nil ? "Add" : "Save", onConfirm: save) {
            Section {
                HStack {
                    Text(fmt.currencySymbol).font(.title2).foregroundStyle(.secondary)
                    TextField("0", text: $amount)
                        .keyboardType(.decimalPad)
                        .font(.system(.largeTitle, design: .rounded, weight: .semibold))
                }
                Picker("Type", selection: $type) {
                    ForEach(CostType.allCases, id: \.self) { t in Label(t.label, systemImage: t.symbol).tag(t) }
                }
                TextField("Note", text: $note, prompt: Text("Policy, installment plan…"))
            } footer: {
                Text("Each payment.")
            }
            Section {
                DayPicker(title: "First payment", day: $start)
                Picker("Repeats", selection: Binding(get: { shape(startMonth) }, set: { step in if step > 0 { months = Set(monthsEvery(step, startMonth: startMonth)) } })) {
                    Text("Every month").tag(1)
                    Text("Every 3 months").tag(3)
                    Text("Every 6 months").tag(6)
                    Text("Once a year").tag(12)
                    if shape(startMonth) == 0 { Text("Custom").tag(0) }
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 6), spacing: 6) {
                    ForEach(1...12, id: \.self) { m in
                        let on = months.contains(m)
                        Button {
                            if on { if months.count > 1 { months.remove(m) } } else { months.insert(m) }
                        } label: {
                            Text(fmt.shortMonth("2026-" + Day.pad(m)).prefix(3))
                                .font(.footnote.weight(.medium))
                                .frame(maxWidth: .infinity, minHeight: 30)
                        }
                        .buttonStyle(.bordered)
                        .tint(on ? .accentColor : .secondary)
                    }
                }
                .padding(.vertical, 4)
            } header: {
                Text("Schedule")
            } footer: {
                Text("Later payments fall on the same day of their month (or its last day).")
            }
            if recurring != nil {
                Section {
                    Picker("Apply", selection: $scope) {
                        Text("From today on").tag(EditScope.fromToday)
                        Text("Past payments too").tag(EditScope.all)
                    }
                    .pickerStyle(.inline)
                    .labelsHidden()
                } header: {
                    Text("Apply Changes")
                } footer: {
                    Text(scope == .fromToday ? "What was already due keeps its old amount." : "To fix a mistake: the past payments change too.")
                }
            }
            if let problem { Section { ProblemText(text: problem) } }
        }
        .onAppear { if let r = recurring { amount = fmt.amountInput(r.amount) } }
    }

    private func shape(_ startMonth: Int) -> Int {
        for step in [1, 3, 6, 12] where Set(monthsEvery(step, startMonth: startMonth)) == months { return step }
        return 0
    }

    private func save() -> Bool {
        guard let value = store.fmt.parseAmount(amount), value > 0 else {
            problem = amount.isEmpty ? String(localized: "Enter the amount of each payment.") : String(localized: "“\(amount)” is not an amount.")
            return false
        }
        var r = recurring ?? Recurring(car: carID, type: type, amount: value, months: [], start: start)
        r.type = type
        r.amount = value
        r.start = start
        r.months = months.sorted()
        r.note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        store.update { d, now in d.save(recurring: r, today: store.today, scope: recurring == nil ? .all : scope, now: now) }
        return true
    }
}

/// How one due payment of a recurring cost went.
struct SettleForm: View {
    @Environment(Store.self) private var store
    let payment: DuePayment
    @State private var amount = ""
    @State private var day: String
    @State private var note = ""
    @State private var problem: String?

    init(payment: DuePayment) {
        self.payment = payment
        _day = State(initialValue: payment.due)
    }

    var body: some View {
        let fmt = store.fmt
        let r = payment.recurring
        let stored = store.data.costs.first { $0.recurringCost == r.id && $0.due == payment.due }
        FormSheet(title: LocalizedStringKey(r.note.isEmpty ? r.type.text : r.note), confirm: "Save", onConfirm: save) {
            Section {
                LabeledContent("Due", value: fmt.day(payment.due))
                LabeledContent("Scheduled", value: fmt.money(r.amount))
                if let car = store.car(r.car) { LabeledContent("Car", value: car.title) }
            }
            Section {
                NumberRow(title: "Paid", text: $amount, unit: fmt.currencySymbol)
                DayPicker(title: "Paid on", day: $day)
                TextField("Note", text: $note)
            } footer: {
                Text("Change what was really paid, or mark it as not paid.")
            }
            Section {
                Button(stored?.isSkipped == true ? "Not Paid ✓" : "Mark as Not Paid", systemImage: "xmark.circle") {
                    store.update { d, now in d.settle(r, due: payment.due, .skipped, now: now) }
                }
                .disabled(stored?.isSkipped == true)
                if stored != nil {
                    Button("Back to the Schedule", systemImage: "arrow.uturn.backward") {
                        store.update { d, now in if let s = stored { d.deleteCost(s.id, now: now) } }
                    }
                }
            }
            if let problem { Section { ProblemText(text: problem) } }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            amount = fmt.amountInput(stored.flatMap { $0.isSkipped ? nil : $0.amount } ?? r.amount)
            if let s = stored, !s.isSkipped { day = s.date; note = s.note }
        }
    }

    private func save() -> Bool {
        guard let value = store.fmt.parseAmount(amount) else {
            problem = String(localized: "“\(amount)” is not an amount.")
            return false
        }
        store.update { d, now in d.settle(payment.recurring, due: payment.due, .paid(amount: value, date: day, note: note), now: now) }
        return true
    }
}

// MARK: Mileage

struct ReadingForm: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let carID: String
    let reading: Reading?
    @State private var km = ""
    @State private var day: String
    @State private var problem: String?
    @FocusState private var focused: Bool

    init(carID: String, reading: Reading?) {
        self.carID = carID
        self.reading = reading
        _day = State(initialValue: reading?.date ?? Day.today())
    }

    var body: some View {
        let fmt = store.fmt
        FormSheet(title: reading == nil ? "Log Mileage" : "Edit Reading", confirm: "Save", onConfirm: save) {
            Section {
                HStack {
                    TextField("0", text: $km)
                        .keyboardType(.numberPad)
                        .font(.system(.largeTitle, design: .rounded, weight: .semibold))
                        .focused($focused)
                    Text(fmt.distance.rawValue).font(.title2).foregroundStyle(.secondary)
                }
                DayPicker(title: "Date", day: $day, range: .upToToday)
            } header: {
                Text(store.car(carID)?.title ?? "")
            } footer: {
                if let last = sortReadings(store.readings(of: carID).filter { $0.id != reading?.id }).last {
                    Text("Last: \(fmt.distance(last.km)) on \(fmt.day(last.date)). Once a month is enough to see how much you drive.")
                } else {
                    Text("What the odometer shows. Once a month is enough to see how much you drive.")
                }
            }
            if let problem { Section { ProblemText(text: problem) } }
            if let reading {
                Section {
                    Button("Delete Reading", role: .destructive) {
                        store.update { d, now in d.deleteReading(reading.id, now: now) }
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            if let reading { km = fmt.distanceInput(reading.km) }
            focused = true
        }
    }

    private func save() -> Bool {
        let fmt = store.fmt
        guard let value = fmt.parseDistance(km) else {
            problem = km.isEmpty ? String(localized: "Type what the odometer shows.") : String(localized: "“\(km)” is not a number.")
            return false
        }
        if let clash = conflictingReading(store.readings(of: carID), date: day, km: value, ignoring: reading?.id) {
            problem = String(localized: "The odometer doesn’t go back: on \(fmt.day(clash.date)) it showed \(fmt.distance(clash.km)).")
            return false
        }
        var r = reading ?? Reading(car: carID, date: day, km: value)
        r.date = day
        r.km = value
        store.update { d, now in d.save(reading: r, now: now) }
        return true
    }
}

struct ServiceForm: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let carID: String
    let service: Service?
    @State private var day: String
    @State private var km = ""
    @State private var notes: String
    @State private var problem: String?

    init(carID: String, service: Service?) {
        self.carID = carID
        self.service = service
        _day = State(initialValue: service?.date ?? Day.today())
        _notes = State(initialValue: service?.notes ?? "")
    }

    var body: some View {
        let fmt = store.fmt
        FormSheet(title: service == nil ? "Log Service" : "Edit Service", confirm: "Save", onConfirm: save) {
            Section {
                DayPicker(title: "Date", day: $day, range: .upToToday)
                NumberRow(title: "Odometer", text: $km, unit: fmt.distance.rawValue, prompt: String(localized: "Optional"))
            } footer: {
                Text("The odometer tells when the next service is due by distance. It also counts as a reading.")
            }
            Section("What Was Done") {
                TextField("Oil and filters", text: $notes, axis: .vertical).lineLimit(2...6)
            }
            if let problem { Section { ProblemText(text: problem) } }
            if let service {
                Section {
                    Button("Delete Service", role: .destructive) {
                        store.update { d, now in d.deleteService(service.id, now: now) }
                        dismiss()
                    }
                }
            }
        }
        .onAppear { if let s = service { km = fmt.distanceInput(s.km) } }
    }

    private func save() -> Bool {
        let fmt = store.fmt
        var value: Double?
        if !km.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let v = fmt.parseDistance(km) else {
                problem = String(localized: "“\(km)” is not a number.")
                return false
            }
            let others = store.readings(of: carID).filter { r in service.map { r.service != $0.id } ?? true }
            if let clash = conflictingReading(others, date: day, km: v) {
                problem = String(localized: "The odometer doesn’t go back: on \(fmt.day(clash.date)) it showed \(fmt.distance(clash.km)).")
                return false
            }
            value = v
        }
        var s = service ?? Service(car: carID, date: day)
        s.date = day
        s.km = value
        s.notes = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        store.update { d, now in d.save(service: s, now: now) }
        return true
    }
}

struct IntervalForm: View {
    @Environment(Store.self) private var store
    let carID: String
    @State private var km = ""
    @State private var monthsText = ""
    @State private var problem: String?

    var body: some View {
        let fmt = store.fmt
        FormSheet(title: "Service Interval", confirm: "Save", onConfirm: save) {
            Section {
                NumberRow(title: "Every", text: $km, unit: fmt.distance.rawValue)
                NumberRow(title: "Or every", text: $monthsText, unit: String(localized: "months"))
            } footer: {
                Text("The service is due at whichever comes first. Check the car’s manual; a common interval is 10,000 km or a year.")
            }
            if let problem { Section { ProblemText(text: problem) } }
        }
        .presentationDetents([.medium])
        .onAppear {
            let interval = store.car(carID)?.interval ?? .standard
            km = fmt.distanceInput(interval.everyKm)
            monthsText = interval.everyMonths.map(String.init) ?? ""
        }
    }

    private func save() -> Bool {
        let fmt = store.fmt
        var interval = ServiceInterval()
        if !km.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let v = fmt.parseDistance(km), v > 0 else {
                problem = String(localized: "“\(km)” is not a number.")
                return false
            }
            interval.everyKm = v
        }
        if !monthsText.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let m = Int(monthsText.trimmingCharacters(in: .whitespaces)), m > 0 else {
                problem = String(localized: "“\(monthsText)” is not a whole number of months.")
                return false
            }
            interval.everyMonths = m
        }
        if interval.everyKm == nil && interval.everyMonths == nil {
            problem = String(localized: "Enter a distance, a number of months, or both.")
            return false
        }
        store.update { d, now in d.setInterval(car: carID, interval, now: now) }
        return true
    }
}

struct BudgetForm: View {
    @Environment(Store.self) private var store
    @State private var amount = ""
    @State private var problem: String?

    var body: some View {
        let fmt = store.fmt
        FormSheet(title: "Monthly Budget", confirm: "Save", onConfirm: save) {
            Section {
                HStack {
                    Text(fmt.currencySymbol).font(.title2).foregroundStyle(.secondary)
                    TextField("No budget", text: $amount)
                        .keyboardType(.decimalPad)
                        .font(.system(.largeTitle, design: .rounded, weight: .semibold))
                }
            } footer: {
                Text("What you mean to spend on the cars each month, all together. Leave it empty for no budget.")
            }
            if let problem { Section { ProblemText(text: problem) } }
        }
        .presentationDetents([.medium])
        .onAppear { amount = fmt.amountInput(store.data.monthlyBudget) }
    }

    private func save() -> Bool {
        let typed = amount.trimmingCharacters(in: .whitespaces)
        if typed.isEmpty {
            store.update { d, now in d.set(setting: "monthlyBudget", to: nil, now: now) }
            return true
        }
        guard let value = store.fmt.parseAmount(typed) else {
            problem = String(localized: "“\(typed)” is not an amount.")
            return false
        }
        store.update { d, now in d.set(setting: "monthlyBudget", to: value > 0 ? (value == value.rounded() ? String(Int(value)) : String(value)) : nil, now: now) }
        return true
    }
}
