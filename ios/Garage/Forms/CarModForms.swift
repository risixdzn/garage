import GarageCore
import SwiftUI

// MARK: Car

struct CarForm: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    let car: Car?
    @State private var draft: Car
    @State private var year = ""
    @State private var price = ""
    @State private var problem: String?
    @State private var confirmDelete = false

    init(car: Car?) {
        self.car = car
        let start = car ?? Car()
        _draft = State(initialValue: start)
        _year = State(initialValue: start.year.map(String.init) ?? "")
    }

    var body: some View {
        FormSheet(title: car == nil ? "New Car" : "Edit Car", confirm: car == nil ? "Add" : "Save", onConfirm: save) {
            Section {
                TextField("Nickname", text: $draft.name, prompt: Text("Miata project"))
                    .textInputAutocapitalization(.words)
                NameField(title: "Make", text: $draft.make, prompt: Text("Mazda"), names: store.data.names(.make))
                TextField("Model", text: $draft.model, prompt: Text("MX-5"))
                TextField("Year", text: $year, prompt: Text("1994")).keyboardType(.numberPad)
            } footer: {
                Text("Only a name, or make and model, is needed. Specs can wait.")
            }
            Section {
                specField(.engine, prompt: "B6ZE 4-cylinder")
                specField(.displacement, prompt: "1.6")
                specField(.power, prompt: "115 hp")
                specChoices(.fuel, ideas: Ideas.fuels)
                specChoices(.transmission, ideas: Ideas.transmissions)
                specChoices(.drivetrain, ideas: Ideas.drivetrains)
                specField(.color, prompt: "Classic red")
            } header: {
                Text("Specs")
            } footer: {
                Text("All optional. Write them the way you say them.")
            }
            Section {
                OptionalDateRow(title: "Purchase date", day: $draft.purchaseDate, range: .upToToday)
                NumberRow(title: "Price paid", text: $price, unit: store.fmt.currencySymbol)
            } header: {
                Text("Purchase")
            } footer: {
                Text("Kept apart from what you spend on modifications.")
            }
            Section("Notes") {
                TextField("History, quirks, the goal of the project", text: $draft.notes, axis: .vertical).lineLimit(3...8)
            }
            if let problem { Section { ProblemText(text: problem) } }
            if car != nil {
                Section {
                    Button("Delete Car", role: .destructive) { confirmDelete = true }
                }
            }
        }
        .confirmationDialog("Delete \(draft.title) with all its modifications and photos?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete Car", role: .destructive) {
                if let car {
                    router.garagePath = NavigationPath()
                    store.deleteCar(car.id)
                }
                dismiss()
            }
        } message: {
            Text("This can’t be undone.")
        }
        .onAppear {
            if let p = car?.purchasePrice { price = store.fmt.amountInput(p) }
        }
    }

    private func specField(_ spec: TextSpec, prompt: LocalizedStringKey) -> some View {
        TextField(spec.label, text: Binding(get: { draft[spec] ?? "" }, set: { draft[spec] = $0 }), prompt: Text(prompt))
    }

    private func specChoices(_ spec: TextSpec, ideas: [String]) -> some View {
        NameField(title: spec.label, text: Binding(get: { draft[spec] ?? "" }, set: { draft[spec] = $0 }), names: ideas)
    }

    private func save() -> Bool {
        var c = draft
        c.name = Names.clean(c.name)
        c.make = Names.spelled(store.data.names(.make), c.make)
        c.model = Names.clean(c.model)
        if c.name.isEmpty && (c.make.isEmpty || c.model.isEmpty) && c.makeAndModel.isEmpty {
            problem = String(localized: "Give the car a nickname, or at least a make and model.")
            return false
        }
        let y = year.trimmingCharacters(in: .whitespaces)
        if y.isEmpty { c.year = nil } else if let n = Int(y), n >= 1880, n <= 2100 { c.year = n } else {
            problem = String(localized: "“\(year)” is not a year.")
            return false
        }
        if price.trimmingCharacters(in: .whitespaces).isEmpty { c.purchasePrice = nil } else if let p = store.fmt.parseAmount(price) { c.purchasePrice = p } else {
            problem = String(localized: "“\(price)” is not an amount. Fix the price or leave it blank.")
            return false
        }
        store.update { data, now in data.save(car: c, now: now) }
        if car == nil { router.open(.car(c.id, .summary)) }
        return true
    }
}

// MARK: Modification

struct ModForm: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let carID: String
    let mod: Mod?
    @State private var draft: Mod
    @State private var amounts: [String]
    @State private var estimate = ""
    @State private var installKm = ""
    @State private var problem: String?
    @State private var confirmDelete = false

    init(carID: String, mod: Mod?) {
        self.carID = carID
        self.mod = mod
        var start = mod ?? Mod(car: carID, dates: StepDates(planned: Day.today()))
        if start.expenses.isEmpty { start.expenses = [Expense(label: "", amount: 0)] }
        if start.links.isEmpty { start.links = [] }
        _draft = State(initialValue: start)
        _amounts = State(initialValue: start.expenses.map { $0.amount == 0 ? "" : String($0.amount) })
    }

    var body: some View {
        let fmt = store.fmt
        let carMods = store.mods(of: carID)
        FormSheet(title: mod == nil ? "New Modification" : "Edit Modification", confirm: mod == nil ? "Add" : "Save", onConfirm: save) {
            Section {
                TextField("Modification", text: $draft.name, prompt: Text("Rear spoiler"))
                    .textInputAutocapitalization(.sentences)
                    .font(.headline)
                NameField(title: "Brand", text: $draft.brand, prompt: Text("Bilstein"), names: store.data.names(.brand))
                NameField(title: "Category", text: $draft.category, prompt: Text("Suspension"),
                          names: Names.unique(store.data.names(.category) + Ideas.categories))
                Picker("Priority", selection: $draft.priority) {
                    ForEach(ModPriority.allCases.reversed(), id: \.self) { Text($0.label).tag($0) }
                }
            }

            Section {
                Picker("Step", selection: Binding(get: { draft.status }, set: { status in
                    withAnimation {
                        if draft.status == .planned && status != .planned && draft.estimate == nil {
                            draft.estimate = currentTotal > 0 ? currentTotal : nil
                            estimate = draft.estimate.map(fmt.amountInput) ?? ""
                        }
                        draft.status = status
                        if draft.dates[status] == nil { draft.dates[status] = store.today }
                    }
                })) {
                    ForEach(ModStatus.allCases, id: \.self) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                ForEach(ModStatus.allCases.filter { $0.reached(by: draft.status) }, id: \.self) { step in
                    OptionalDateRow(title: step.dateLabel, day: $draft.dates[step], range: .upToToday)
                }
                if draft.status == .installed {
                    NumberRow(title: "Odometer at install", text: $installKm, unit: fmt.distance.rawValue, prompt: String(localized: "Optional"))
                }
            } header: {
                Text("Timeline")
            } footer: {
                Text(draft.status.hint)
            }

            Section {
                ForEach(draft.expenses.indices, id: \.self) { i in
                    HStack {
                        TextField("What for?", text: $draft.expenses[i].label)
                        TextField("0", text: $amounts[i])
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 120)
                    }
                    .swipeActions {
                        if draft.expenses.count > 1 {
                            Button("Remove", systemImage: "trash", role: .destructive) {
                                draft.expenses.remove(at: i)
                                amounts.remove(at: i)
                            }
                        }
                    }
                }
                let labels = Names.unique(store.data.names(.expenseLabel) + Ideas.expenseLabels)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        Button("Add Expense", systemImage: "plus.circle.fill") { addExpense("") }
                            .buttonStyle(.bordered).buttonBorderShape(.capsule).controlSize(.small)
                        ForEach(labels.prefix(6), id: \.self) { label in
                            Button(label) { addExpense(label) }
                                .buttonStyle(.bordered).buttonBorderShape(.capsule).controlSize(.small).tint(.secondary)
                        }
                    }
                }
                .scrollClipDisabled()
                if draft.status != .planned {
                    NumberRow(title: "Expected cost", text: $estimate, unit: fmt.currencySymbol)
                }
            } header: {
                HStack {
                    Text("Expenses")
                    Spacer()
                    Text(fmt.money(currentTotal))
                }
            } footer: {
                Text(draft.status == .planned ? "Everything it costs: the part, shipping, labor, paint. One line each."
                     : "Expected cost: what you meant to spend, kept when it left Planned, to compare with what it really cost.")
            }

            let options = canNeed(mod, in: carMods).filter { $0.id != draft.id }
            Section {
                ForEach(draft.needs, id: \.self) { id in
                    if let need = carMods.first(where: { $0.id == id }) {
                        Label(need.name, systemImage: need.status.symbol)
                            .swipeActions { Button("Remove", role: .destructive) { draft.needs.removeAll { $0 == id } } }
                    }
                }
                if options.contains(where: { !draft.needs.contains($0.id) }) {
                    Menu {
                        ForEach(options.filter { !draft.needs.contains($0.id) }) { other in
                            Button(other.name) { draft.needs.append(other.id) }
                        }
                    } label: {
                        Label("Choose a Modification", systemImage: "link.badge.plus")
                    }
                }
            } header: {
                Text("Needs")
            } footer: {
                Text(options.isEmpty ? "This car has no other modification yet. Add the missing one first, then come back to link them."
                     : "Other modifications of this car it can’t do without, like new tires for wheels of another size.")
            }

            Section {
                ForEach(draft.links.indices, id: \.self) { i in
                    VStack(alignment: .leading) {
                        TextField("Paste a link", text: $draft.links[i].url)
                            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        NameField(title: "Name (optional)", text: $draft.links[i].label, names: store.data.names(.linkLabel))
                            .font(.subheadline)
                    }
                    .swipeActions { Button("Remove", systemImage: "trash", role: .destructive) { draft.links.remove(at: i) } }
                }
                Button("Add Link", systemImage: "link") { draft.links.append(ModLink(url: UIPasteboard.general.hasURLs ? (UIPasteboard.general.url?.absoluteString ?? "") : "")) }
            } header: {
                Text("Links")
            } footer: {
                Text("Store pages, forum threads, videos.")
            }

            Section("Notes") {
                TextField("Part number, size, fitment, who installs it", text: $draft.notes, axis: .vertical).lineLimit(3...8)
            }

            if let problem { Section { ProblemText(text: problem) } }
            if mod != nil {
                Section { Button("Delete Modification", role: .destructive) { confirmDelete = true } }
            }
        }
        .confirmationDialog("Delete \(draft.name)?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete Modification", role: .destructive) {
                if let mod { store.deleteMod(mod.id) }
                dismiss()
            }
        } message: {
            Text("Its photos go with it.")
        }
        .onAppear {
            amounts = draft.expenses.map { $0.amount == 0 ? "" : fmt.amountInput($0.amount) }
            estimate = draft.estimate.map(fmt.amountInput) ?? ""
            if let r = store.data.readings.first(where: { $0.modification == draft.id }) { installKm = fmt.distanceInput(r.km) }
        }
    }

    private var currentTotal: Double { amounts.compactMap { store.fmt.parseAmount($0) }.reduce(0, +) }

    private func addExpense(_ label: String) {
        withAnimation {
            if let i = draft.expenses.indices.first(where: { draft.expenses[$0].label.isEmpty && amounts[$0].isEmpty }) {
                draft.expenses[i].label = label
            } else {
                draft.expenses.append(Expense(label: label, amount: 0))
                amounts.append("")
            }
        }
    }

    private func save() -> Bool {
        let fmt = store.fmt
        var m = draft
        m.name = Names.clean(m.name)
        if m.name.isEmpty {
            problem = String(localized: "Give the modification a name.")
            return false
        }
        m.brand = Names.spelled(store.data.names(.brand), m.brand)
        m.category = Names.spelled(store.data.names(.category), m.category)
        var expenses: [Expense] = []
        for (i, expense) in m.expenses.enumerated() {
            let typed = amounts[i].trimmingCharacters(in: .whitespaces)
            let label = Names.spelled(store.data.names(.expenseLabel), expense.label)
            if typed.isEmpty && label.isEmpty { continue }
            guard !typed.isEmpty else {
                problem = String(localized: "Enter an amount for “\(label)” or remove that expense.")
                return false
            }
            guard let amount = fmt.parseAmount(typed) else {
                problem = String(localized: "“\(typed)” is not an amount.")
                return false
            }
            expenses.append(Expense(label: label, amount: amount))
        }
        m.expenses = expenses
        var links: [ModLink] = []
        for link in m.links where !link.url.trimmingCharacters(in: .whitespaces).isEmpty {
            let url = normalizeURL(link.url)
            if url.isEmpty {
                problem = String(localized: "“\(link.url)” doesn’t look like a web link.")
                return false
            }
            links.append(ModLink(url: url, label: Names.spelled(store.data.names(.linkLabel), link.label)))
        }
        m.links = links
        if m.status == .planned { m.estimate = nil } else if estimate.trimmingCharacters(in: .whitespaces).isEmpty { m.estimate = nil } else if let e = fmt.parseAmount(estimate), e > 0 { m.estimate = e } else {
            problem = String(localized: "The expected cost “\(estimate)” is not an amount.")
            return false
        }
        var km: Double?
        if m.status == .installed, !installKm.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let value = fmt.parseDistance(installKm) else {
                problem = String(localized: "“\(installKm)” is not a number.")
                return false
            }
            km = value
        }
        store.update { data, now in data.save(mod: m, installKm: km, now: now) }
        return true
    }
}

/// Marking a modification installed today, with the odometer if at hand.
struct InstallForm: View {
    @Environment(Store.self) private var store
    let mod: Mod
    @State private var km = ""
    @State private var day = Day.today()
    @State private var problem: String?

    var body: some View {
        FormSheet(title: "Mark as Installed", confirm: "Installed", onConfirm: save) {
            Section {
                DayPicker(title: "Installed on", day: $day, range: .upToToday)
                NumberRow(title: "Odometer", text: $km, unit: store.fmt.distance.rawValue, prompt: String(localized: "Optional"))
            } header: {
                Text(mod.name)
            } footer: {
                Text("Note the odometer if you have it at hand, to see how far you’ve driven with the part.")
            }
            if let problem { Section { ProblemText(text: problem) } }
        }
        .presentationDetents([.medium])
    }

    private func save() -> Bool {
        var value: Double?
        if !km.trimmingCharacters(in: .whitespaces).isEmpty {
            guard let v = store.fmt.parseDistance(km) else {
                problem = String(localized: "“\(km)” is not a number.")
                return false
            }
            value = v
        }
        store.update { data, now in
            if data.mods.first(where: { $0.id == mod.id })?.status == .planned { data.advance(mod: mod.id, on: day, now: now) }
            data.advance(mod: mod.id, on: day, km: value, now: now)
        }
        return true
    }
}
