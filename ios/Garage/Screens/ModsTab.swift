import GarageCore
import SwiftUI

/// A car's modifications: filtered by step, category and priority, in the order chosen.
struct ModsTab: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let car: Car
    @State private var view = ModListView()
    @State private var search = ""
    @State private var confirmDelete: Mod?

    var body: some View {
        let fmt = store.fmt
        let all = store.mods(of: car.id)
        let filtered = view.apply(all).filter { search.isEmpty || Names.key($0.name + " " + $0.brand + " " + $0.category).contains(Names.key(search)) }
        let money = filtered.reduce((spent: 0.0, planned: 0.0)) { acc, m in m.status == .planned ? (acc.spent, acc.planned + m.total) : (acc.spent + m.total, acc.planned) }
        List {
            if all.isEmpty {
                ContentUnavailableView {
                    Label("Nothing on This Car Yet", systemImage: "wrench.adjustable")
                } description: {
                    Text("Add the first modification: a part you want, something already ordered or what is already installed. Links, costs and dates stay with it.")
                } actions: {
                    Button("Add a Modification") { router.present(.mod(car: car.id, nil)) }.buttonStyle(.borderedProminent)
                }
                .listRowBackground(Color.clear)
            } else {
                Section {
                    HStack(spacing: 10) {
                        Picker("Step", selection: $view.status.animation()) {
                            Text("All").tag(ModStatus?.none)
                            ForEach(ModStatus.allCases, id: \.self) { Text($0.label).tag(Optional($0)) }
                        }
                        .pickerStyle(.segmented)
                        filterMenu(all)
                            .labelStyle(.iconOnly)
                            .font(.title2)
                    }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                }
                Section {
                    if filtered.isEmpty {
                        ContentUnavailableView {
                            Label("No Matches", systemImage: "line.3.horizontal.decrease.circle")
                        } description: {
                            Text("No modification matches these filters.")
                        } actions: {
                            Button("Clear Filters") { withAnimation { view = ModListView() ; search = "" } }
                        }
                    }
                    ForEach(filtered) { mod in
                        NavigationLink(value: Route.mod(mod.id)) {
                            ModRow(mod: mod, fmt: fmt)
                        }
                        .swipeActions(edge: .leading) {
                            if let next = mod.status.next { advanceButton(mod, next) }
                        }
                        .swipeActions(edge: .trailing) {
                            Button("Delete", systemImage: "trash", role: .destructive) { confirmDelete = mod }
                        }
                        .contextMenu {
                            if let next = mod.status.next { advanceButton(mod, next) }
                            Button("Edit", systemImage: "pencil") { router.present(.mod(car: car.id, mod)) }
                            Button("Add Photos", systemImage: "photo.badge.plus") { router.pickPhotos(car: car.id, mod: mod.id) }
                            Divider()
                            Button("Delete", systemImage: "trash", role: .destructive) { confirmDelete = mod }
                        }
                    }
                } header: {
                    HStack {
                        Text("\(filtered.count) of \(all.count)")
                        Spacer()
                        Text("\(fmt.money(money.spent, whole: true)) spent · \(fmt.money(money.planned, whole: true)) planned")
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .automatic), prompt: Text("Search modifications"))
        .confirmationDialog("Delete \(confirmDelete?.name ?? "")?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Delete Modification", role: .destructive) {
                if let mod = confirmDelete { withAnimation { store.deleteMod(mod.id) } }
            }
        } message: {
            Text("Its photos go with it.")
        }
        .sensoryFeedback(.success, trigger: store.data.mods.map(\.status))
    }

    private func advanceButton(_ mod: Mod, _ next: ModStatus) -> some View {
        Button(next.markAs, systemImage: next.symbol) {
            if next == .installed {
                router.present(.install(mod))
            } else {
                withAnimation { store.update { data, now in data.advance(mod: mod.id, on: store.today, now: now) } }
            }
        }
        .tint(next.tint)
    }

    private func filterMenu(_ all: [Mod]) -> some View {
        Menu {
            Picker("Sort By", selection: $view.sort) {
                Label("Newest First", systemImage: "clock").tag(ModSort.newest)
                Label("Priority", systemImage: "exclamationmark.circle").tag(ModSort.priority)
                Label("Cost", systemImage: "banknote").tag(ModSort.cost)
                Label("Name", systemImage: "textformat").tag(ModSort.name)
            }
            .pickerStyle(.menu)
            Picker("Priority", selection: $view.priority) {
                Text("Any Priority").tag(ModPriority?.none)
                ForEach(ModPriority.allCases.reversed(), id: \.self) { Text($0.label).tag(Optional($0)) }
            }
            .pickerStyle(.menu)
            let cats = categories(of: all)
            if !cats.isEmpty {
                Picker("Category", selection: $view.category) {
                    Text("All Categories").tag(String?.none)
                    ForEach(cats, id: \.self) { Text($0).tag(Optional($0)) }
                }
                .pickerStyle(.menu)
            }
            if view.hasFilters {
                Button("Clear Filters", systemImage: "xmark.circle") { view = ModListView() }
            }
        } label: {
            Label("Filter", systemImage: view.hasFilters ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle")
        }
    }
}

struct ModRow: View {
    let mod: Mod
    let fmt: Fmt

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: mod.status.symbol)
                .foregroundStyle(mod.status.tint)
                .frame(width: 24)
                .padding(.top, 2)
            VStack(alignment: .leading, spacing: 3) {
                Text(mod.name).font(.body.weight(.medium))
                let detail = [mod.brand, mod.category].filter { !$0.isEmpty }.joined(separator: " · ")
                if !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(.secondary) }
                HStack(spacing: 6) {
                    Text(mod.status.label).foregroundStyle(mod.status.tint)
                    if mod.priority == .high && mod.status != .installed { Tag(text: "High", systemImage: "exclamationmark", tint: .red) }
                    if !mod.needs.isEmpty { Image(systemName: "link").foregroundStyle(.secondary) }
                }
                .font(.caption)
            }
            Spacer(minLength: 8)
            if mod.total > 0 {
                Text(fmt.money(mod.total, whole: true)).monospacedDigit().foregroundStyle(.secondary)
            }
        }
    }
}

/// One modification: its timeline, money, what it needs, links, photos and notes.
struct ModDetailView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    let modID: String
    @State private var viewing: Photo?
    @State private var confirmDelete = false

    var body: some View {
        if let mod = store.mod(modID) {
            let fmt = store.fmt
            let carMods = store.mods(of: mod.car)
            List {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Tag(text: mod.status.label, systemImage: mod.status.symbol, tint: mod.status.tint)
                            Tag(text: mod.priority.label, systemImage: mod.priority.symbol, tint: mod.priority == .high ? .red : .secondary)
                        }
                        let detail = [mod.brand, mod.category].filter { !$0.isEmpty }.joined(separator: " · ")
                        if !detail.isEmpty { Text(detail).foregroundStyle(.secondary) }
                    }
                    if let next = mod.status.next {
                        Button {
                            if next == .installed { router.present(.install(mod)) } else {
                                store.update { data, now in data.advance(mod: mod.id, on: store.today, now: now) }
                            }
                        } label: {
                            Label(next.markAs, systemImage: next.symbol)
                        }
                        .sensoryFeedback(.success, trigger: mod.status)
                    }
                }

                Section("Timeline") {
                    ForEach(ModStatus.allCases, id: \.self) { step in
                        let reached = step.reached(by: mod.status)
                        LabeledContent {
                            Text(reached ? (mod.dates[step].map(fmt.day) ?? String(localized: "No date")) : String(localized: "Not yet"))
                        } label: {
                            Label(step.label, systemImage: reached ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(reached ? step.tint : .secondary)
                        }
                    }
                    if let reading = store.data.readings.first(where: { $0.modification == mod.id }) {
                        LabeledContent("Odometer at install", value: fmt.distance(reading.km))
                        if let now = store.odometer(mod.car), now > reading.km {
                            LabeledContent("Driven since", value: fmt.distance(now - reading.km))
                        }
                    }
                }

                Section {
                    ForEach(Array(mod.expenses.enumerated()), id: \.offset) { _, expense in
                        LabeledContent(expense.label.isEmpty ? String(localized: "Expense") : expense.label, value: fmt.money(expense.amount))
                    }
                    LabeledContent {
                        Text(fmt.money(mod.total)).bold()
                    } label: {
                        Text("Total").bold()
                    }
                    if let estimate = mod.estimate, mod.status != .planned, mod.total > 0 {
                        let v = versusEstimate(actual: mod.total, estimate: estimate)
                        LabeledContent("Expected", value: fmt.money(estimate))
                        Text(v.difference == 0 ? String(localized: "Came in as expected")
                             : v.difference > 0 ? String(localized: "\(fmt.money(v.difference)) above expected (\(fmt.percent(v.ratio)))")
                             : String(localized: "\(fmt.money(-v.difference)) below expected (\(fmt.percent(-v.ratio)))"))
                            .font(.footnote).foregroundStyle(v.difference > 0 ? .red : .green)
                    }
                    let needs = allNeeds(mod, in: carMods)
                    if !needs.isEmpty {
                        LabeledContent("With everything it needs", value: fmt.money(totalWithNeeds(mod, in: carMods)))
                    }
                } header: {
                    Text("Cost")
                }

                let needs = needsOf(mod, in: carMods)
                let neededBy = neededBy(mod, in: carMods)
                if !needs.isEmpty || !neededBy.isEmpty {
                    Section("Depends On") {
                        ForEach(needs) { need in
                            NavigationLink(value: Route.mod(need.id)) {
                                VStack(alignment: .leading) {
                                    Label(need.name, systemImage: need.status.symbol).foregroundStyle(.primary)
                                    if let todo = stillToDo(need: need, for: mod) {
                                        Text(todo == .buy ? "Still to buy" : "Still to install").font(.caption).foregroundStyle(.orange)
                                    }
                                }
                            }
                        }
                        ForEach(neededBy) { other in
                            NavigationLink(value: Route.mod(other.id)) {
                                Label("Needed for \(other.name)", systemImage: "arrow.turn.down.right")
                            }
                        }
                    }
                }

                if !mod.links.isEmpty {
                    Section("Links") {
                        ForEach(mod.links, id: \.url) { link in
                            Button {
                                if let url = URL(string: link.url) { openURL(url) }
                            } label: {
                                IconLabel(title: Text(link.label.isEmpty ? hostOf(link.url) : link.label), systemImage: "link", tint: .blue,
                                          subtitle: link.label.isEmpty ? nil : Text(hostOf(link.url)))
                            }
                            .tint(.primary)
                            .contextMenu {
                                Button("Copy Link", systemImage: "doc.on.doc") { UIPasteboard.general.string = link.url }
                                ShareLink(item: link.url)
                            }
                        }
                    }
                }

                Section("Photos") {
                    let photos = store.photos(ofMod: mod.id)
                    if !photos.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(photos) { photo in
                                    Thumb(photoID: photo.id, size: 96).onTapGesture { viewing = photo }
                                }
                            }
                        }
                        .listRowInsets(EdgeInsets(top: 10, leading: 16, bottom: 10, trailing: 16))
                    }
                    Menu {
                        Button("Photo Library", systemImage: "photo.on.rectangle") { router.pickPhotos(car: mod.car, mod: mod.id) }
                        if UIImagePickerController.isSourceTypeAvailable(.camera) {
                            Button("Take Photo", systemImage: "camera") { router.present(.camera(car: mod.car, mod: mod.id)) }
                        }
                    } label: {
                        Label("Add Photos", systemImage: "photo.badge.plus")
                    }
                }

                if !mod.notes.isEmpty {
                    Section("Notes") { Text(mod.notes).textSelection(.enabled) }
                }

                Section {
                    Button("Delete Modification", role: .destructive) { confirmDelete = true }
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle(mod.name)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button("Edit") { router.present(.mod(car: mod.car, mod)) }
                }
            }
            .fullScreenCover(item: $viewing) { photo in
                PhotoViewer(photos: store.photos(ofMod: mod.id), start: photo.id, carID: mod.car)
            }
            .confirmationDialog("Delete \(mod.name)?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete Modification", role: .destructive) {
                    dismiss()
                    store.deleteMod(mod.id)
                }
            } message: {
                Text("Its photos go with it.")
            }
        } else {
            ContentUnavailableView("Modification Not Found", systemImage: "wrench.adjustable")
        }
    }
}
