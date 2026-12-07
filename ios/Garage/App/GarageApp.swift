import GarageCore
import PhotosUI
import SwiftUI

@main
struct GarageApp: App {
    @State private var store = Store()
    @State private var router = Router()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(router)
                .environment(Prefs.shared)
                .onAppear {
                    store.onChange = { [store] in Reminders.refresh(store) }
                    Reminders.refresh(store)
                }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active {
                        store.refreshToday()
                        Reminders.refresh(store)
                    }
                }
        }
    }
}

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    @State private var pickedItems: [PhotosPickerItem] = []

    var body: some View {
        @Bindable var router = router
        TabView(selection: $router.tab) {
            Tab("Garage", systemImage: "car.2.fill", value: AppTab.garage) {
                NavigationStack(path: $router.garagePath) {
                    GarageView().withRoutes()
                }
            }
            Tab("Expenses", systemImage: "creditcard.fill", value: AppTab.expenses) {
                NavigationStack(path: $router.expensesPath) {
                    ExpensesView().withRoutes()
                }
            }
            Tab("Settings", systemImage: "gearshape.fill", value: AppTab.settings) {
                NavigationStack(path: $router.settingsPath) {
                    SettingsView().withRoutes()
                }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .sheet(item: $router.sheet) { sheet in
            SheetView(sheet: sheet)
                .environment(store)
                .environment(router)
                .environment(Prefs.shared)
        }
        .photosPicker(isPresented: $router.showingPhotoPicker, selection: $pickedItems, maxSelectionCount: 20, matching: .images)
        .onChange(of: pickedItems) { _, items in
            guard !items.isEmpty, let target = router.photosFor else { return }
            pickedItems = []
            Task {
                var images: [UIImage] = []
                for item in items {
                    if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { images.append(image) }
                }
                store.addPhotos(images, car: target.car, mod: target.mod)
            }
        }
        .alert("Your data could not be read", isPresented: .constant(store.loadError != nil)) {
            Button("OK") { store.loadError = nil }
        } message: {
            Text("A copy of the file was kept aside. Import your latest export in Settings to get your garage back.")
        }
    }
}

extension View {
    /// Every screen a navigation stack can push.
    func withRoutes() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .car(let id, let tab): CarView(carID: id, initialTab: tab)
            case .mod(let id): ModDetailView(modID: id)
            case .savedLists: SavedListsView()
            case .recurring(let id): RecurringDetailView(recurringID: id)
            case .readings(let car): ReadingListView(carID: car)
            case .services(let car): ServiceListView(carID: car)
            }
        }
    }
}

/// The form for a sheet.
struct SheetView: View {
    let sheet: SheetKind

    var body: some View {
        switch sheet {
        case .car(let car): CarForm(car: car)
        case .mod(let car, let mod): ModForm(carID: car, mod: mod)
        case .cost(let car, let type, let cost): CostForm(carID: car, type: type, cost: cost)
        case .recurring(let car, let r): RecurringForm(carID: car, recurring: r)
        case .reading(let car, let r): ReadingForm(carID: car, reading: r)
        case .service(let car, let s): ServiceForm(carID: car, service: s)
        case .interval(let car): IntervalForm(carID: car)
        case .settle(let payment): SettleForm(payment: payment)
        case .install(let mod): InstallForm(mod: mod)
        case .budget: BudgetForm()
        case .camera(let car, let mod): CameraSheet(carID: car, modID: mod)
        }
    }
}
