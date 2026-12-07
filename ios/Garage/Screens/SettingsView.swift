import GarageCore
import SwiftUI
import UniformTypeIdentifiers
import UserNotifications

struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @Environment(Prefs.self) private var prefs
    @Environment(\.openURL) private var openURL
    @State private var exported: URL?
    @State private var exportError: String?
    @State private var importing = false
    @State private var incoming: TakeoutContents?
    @State private var importProblem: String?
    @AppStorage("lastTakeout") private var lastTakeout: Double = 0

    var body: some View {
        @Bindable var prefs = prefs
        let fmt = store.fmt
        Form {
            Section {
                Button {
                    do { exported = try store.exportTakeout() } catch { exportError = error.localizedDescription }
                } label: {
                    IconLabel(title: Text("Export Everything"), systemImage: "square.and.arrow.up", tint: .blue,
                              subtitle: Text(lastTakeout > 0 ? String(localized: "Last: \(Date(timeIntervalSinceReferenceDate: lastTakeout).formatted(.relative(presentation: .named)))") : String(localized: "Never exported from this iPhone")))
                }
                .tint(.primary)
                Button {
                    importing = true
                } label: {
                    IconLabel(title: Text("Import"), systemImage: "square.and.arrow.down", tint: .green,
                              subtitle: Text("A .zip exported by this app or the web app"))
                }
                .tint(.primary)
                LabeledContent("Stored", value: String(localized: "\(store.data.cars.count) cars · \(store.data.mods.count) mods · \(store.data.photos.count) photos"))
                LabeledContent("Photos take", value: fmt.bytes(store.photoBytes))
            } header: {
                Text("Your Data")
            } footer: {
                Text("Everything stays on this iPhone; there is no account. The export is one file with your data and photos, to keep as a backup or bring to another device. Importing joins it with what is here.")
            }

            Section {
                Picker("Currency", selection: Binding(get: { store.data.setting("currency") ?? "" }, set: { code in
                    store.update { d, now in d.set(setting: "currency", to: code.isEmpty ? nil : code, now: now) }
                })) {
                    Text("Automatic (\(Fmt.automaticCurrency))").tag("")
                    ForEach(Currencies.all, id: \.self) { code in
                        Text("\(code) – \(Locale.current.localizedString(forCurrencyCode: code) ?? code)").tag(code)
                    }
                }
                .pickerStyle(.navigationLink)
                Button {
                    router.present(.budget)
                } label: {
                    LabeledContent("Monthly budget", value: store.data.monthlyBudget.map { fmt.money($0) } ?? String(localized: "None"))
                }
                .tint(.primary)
            } header: {
                Text("Money")
            } footer: {
                Text("Prices will look like \(fmt.money(1234.5)). Changing the currency only changes the symbol; amounts aren’t converted.")
            }

            Section {
                Picker("Distance", selection: $prefs.distanceUnit) {
                    Text("Automatic (\(DistanceUnit.forRegion(Prefs.region).rawValue))").tag(DistanceUnit?.none)
                    Text("Kilometers").tag(Optional(DistanceUnit.km))
                    Text("Miles").tag(Optional(DistanceUnit.mi))
                }
                Picker("Fuel", selection: $prefs.volumeUnit) {
                    Text("Automatic (\(VolumeUnit.forRegion(Prefs.region).symbol))").tag(VolumeUnit?.none)
                    Text("Liters").tag(Optional(VolumeUnit.l))
                    Text("Gallons (US)").tag(Optional(VolumeUnit.gal))
                }
                Picker("Consumption", selection: $prefs.economyStyle) {
                    Text("Automatic").tag(EconomyStyle?.none)
                    Text(EconomyStyle.perVolume.unit(distance: prefs.distance, volume: prefs.volume)).tag(Optional(EconomyStyle.perVolume))
                    Text(EconomyStyle.per100.unit(distance: prefs.distance, volume: prefs.volume)).tag(Optional(EconomyStyle.per100))
                }
            } header: {
                Text("Units")
            } footer: {
                Text("A consumption shows as \(fmt.economy(12)). Switching converts what is shown; what you logged stays exactly as it is.")
            }

            Section {
                Toggle("Reminders", isOn: Binding(get: { prefs.reminders }, set: { on in
                    if on { Task { prefs.reminders = await Reminders.askPermission(); Reminders.refresh(store) } } else {
                        prefs.reminders = false
                        Reminders.refresh(store)
                    }
                }))
                Toggle("Badge on the App Icon", isOn: Binding(get: { prefs.badge }, set: { on in
                    if on { Task { prefs.badge = await Reminders.askPermission(); Reminders.refresh(store) } } else {
                        prefs.badge = false
                        Reminders.refresh(store)
                    }
                }))
            } header: {
                Text("Notifications")
            } footer: {
                Text("Reminders: when a reading is a month old, a service is near, or a recurring payment is due tomorrow. The badge counts the cars that need a reading or a service.")
            }

            Section {
                NavigationLink(value: Route.savedLists) {
                    IconLabel(title: Text("Saved Lists"), systemImage: "list.bullet.rectangle", tint: .orange)
                }
                Button {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                } label: {
                    IconLabel(title: Text("Language"), systemImage: "globe", tint: .blue, subtitle: Text(Locale.current.localizedString(forLanguageCode: Locale.current.language.languageCode?.identifier ?? "") ?? ""))
                }
                .tint(.primary)
            } footer: {
                Text("The app follows the iPhone’s language. To use another one just for Garage, choose it in the iPhone’s Settings.")
            }
        }
        .navigationTitle("Settings")
        .sheet(item: $exported) { url in
            ShareSheet(items: [url])
                .presentationDetents([.medium, .large])
                .onDisappear { lastTakeout = Date().timeIntervalSinceReferenceDate }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.zip]) { result in
            guard case .success(let url) = result else { return }
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            do {
                incoming = try TakeoutArchive.read(url)
            } catch {
                importProblem = describe(error as? ArchiveProblem)
            }
        }
        .sheet(item: Binding(get: { incoming.map(IncomingBox.init) }, set: { incoming = $0?.contents })) { box in
            ImportSheet(contents: box.contents)
                .environment(store)
        }
        .alert("Couldn’t Import", isPresented: Binding(get: { importProblem != nil }, set: { if !$0 { importProblem = nil } })) {
            Button("OK") {}
        } message: {
            Text(importProblem ?? "")
        }
        .alert("Couldn’t Export", isPresented: Binding(get: { exportError != nil }, set: { if !$0 { exportError = nil } })) {
            Button("OK") {}
        } message: {
            Text(exportError ?? "")
        }
    }

    private func describe(_ problem: ArchiveProblem?) -> String {
        switch problem {
        case .notZip: String(localized: "That isn’t a file exported by this app. Choose the .zip made by “Export Everything”.")
        case .noDocument: String(localized: "That .zip has no garage.json inside, so it isn’t an export of this app.")
        case .takeout(.notGarage): String(localized: "The garage.json in that file wasn’t made by this app.")
        case .takeout(.newerFormat): String(localized: "That file was made by a newer version of the app. Update the app and try again.")
        case .takeout(.damaged(let at)): at.map { String(localized: "The file is damaged or was changed in a way the app can’t read, so nothing was imported. The problem is at \($0).") }
            ?? String(localized: "The file is damaged or incomplete, so nothing was imported.")
        case nil: String(localized: "The file couldn’t be read. Try again.")
        }
    }
}

extension URL: @retroactive Identifiable {
    public var id: String { absoluteString }
}

struct IncomingBox: Identifiable {
    let contents: TakeoutContents
    var id: String { contents.exportedAt }
}

struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: items, applicationActivities: nil) }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// What bringing a takeout in would change, before anything is saved.
struct ImportSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let contents: TakeoutContents
    @State private var mode: ImportMode = .merge
    @State private var failed: String?
    @State private var done = false

    var body: some View {
        let fmt = store.fmt
        let plan = store.planImport(contents, mode: mode)
        let preview = plan.preview
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Exported", value: Stamp.date(contents.exportedAt).map { Fmt.dayTime($0) } ?? contents.exportedAt)
                    LabeledContent("In the file", value: String(localized: "\(contents.data.cars.count) cars · \(contents.data.mods.count) mods"))
                }
                Section {
                    Picker("How", selection: $mode) {
                        Text("Merge").tag(ImportMode.merge)
                        Text("Replace Everything").tag(ImportMode.replace)
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                } footer: {
                    Text(mode == .merge ? "Joins the file with what is on this iPhone: of anything both have, the copy changed last stays."
                         : "Makes this iPhone exactly what the file says. What is here and not in the file is deleted.")
                }
                Section("What Changes") {
                    if preview.isEmpty { Text("Nothing needs to change.").foregroundStyle(.secondary) }
                    ForEach(RecordKind.allCases, id: \.self) { kind in
                        if let c = preview.changes[kind], !c.isEmpty {
                            LabeledContent(kind.label) {
                                Text([c.added > 0 ? "+\(c.added)" : nil, c.updated > 0 ? "~\(c.updated)" : nil, c.removed > 0 ? "−\(c.removed)" : nil]
                                    .compactMap { $0 }.joined(separator: "  "))
                                    .monospacedDigit()
                                    .foregroundStyle(c.removed > 0 ? .red : .secondary)
                            }
                        }
                    }
                    if preview.settings + preview.savedNames > 0 {
                        LabeledContent("Settings and saved names", value: "\(preview.settings + preview.savedNames)")
                    }
                    if preview.missingPhotos > 0 {
                        Label("\(preview.missingPhotos) photos are listed but their pictures aren’t in the file; they’re left out.", systemImage: "exclamationmark.triangle")
                            .font(.footnote).foregroundStyle(.orange)
                    }
                }
                if let failed { Section { ProblemText(text: failed) } }
                let _ = fmt
            }
            .navigationTitle("Import")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(role: .cancel) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(role: .confirm) {
                        do {
                            try store.applyImport(contents, target: plan.target)
                            done = true
                            dismiss()
                        } catch {
                            failed = String(localized: "The file couldn’t be imported. Nothing was changed. Try again.")
                        }
                    } label: {
                        Text("Import")
                    }
                    .disabled(preview.isEmpty)
                }
            }
            .sensoryFeedback(.success, trigger: done)
        }
    }
}

/// Every saved list, and a way to take a name off it.
struct SavedListsView: View {
    @Environment(Store.self) private var store

    var body: some View {
        List {
            ForEach(TermKind.allCases, id: \.self) { kind in
                let names = store.data.names(kind)
                Section(kind.label) {
                    if names.isEmpty { Text("Nothing saved yet.").foregroundStyle(.secondary) }
                    ForEach(names, id: \.self) { name in Text(name) }
                        .onDelete { offsets in
                            let gone = offsets.map { names[$0] }
                            store.update { d, now in for n in gone { d.forget(kind, name: n, now: now) } }
                        }
                }
            }
            Section {
            } footer: {
                Text("Removing a name only stops the app from suggesting it. The cars and modifications that use it keep it, and it comes back when you save one of them.")
            }
        }
        .navigationTitle("Saved Lists")
        .toolbar { EditButton() }
    }
}
