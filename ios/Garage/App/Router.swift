import GarageCore
import Observation
import SwiftUI

enum AppTab: Hashable { case garage, expenses, settings }

enum CarTab: String, CaseIterable, Hashable {
    case summary, mods, mileage, photos
    var label: LocalizedStringKey {
        switch self {
        case .summary: "Summary"
        case .mods: "Mods"
        case .mileage: "Mileage"
        case .photos: "Photos"
        }
    }
}

enum Route: Hashable {
    case car(String, CarTab)
    case mod(String)
    case savedLists
    case recurring(String)
    case readings(String)
    case services(String)
}

/// The forms and pickers that slide over everything.
enum SheetKind: Identifiable {
    case car(Car?)
    case mod(car: String, Mod?)
    case cost(car: String, CostType, Cost?)
    case recurring(car: String, Recurring?)
    case reading(car: String, Reading?)
    case service(car: String, Service?)
    case interval(car: String)
    case settle(DuePayment)
    case install(Mod)
    case budget
    case camera(car: String, mod: String?)

    var id: String {
        switch self {
        case .car(let c): "car:\(c?.id ?? "new")"
        case .mod(let car, let m): "mod:\(car):\(m?.id ?? "new")"
        case .cost(let car, let t, let c): "cost:\(car):\(t.rawValue):\(c?.id ?? "new")"
        case .recurring(let car, let r): "recurring:\(car):\(r?.id ?? "new")"
        case .reading(let car, let r): "reading:\(car):\(r?.id ?? "new")"
        case .service(let car, let s): "service:\(car):\(s?.id ?? "new")"
        case .interval(let car): "interval:\(car)"
        case .settle(let p): "settle:\(p.id)"
        case .install(let m): "install:\(m.id)"
        case .budget: "budget"
        case .camera(let car, let mod): "camera:\(car):\(mod ?? "")"
        }
    }
}

/// Where the app is: the tab, each tab's stack of screens, and what slides over them.
@MainActor @Observable
final class Router {
    var tab: AppTab = .garage
    var garagePath = NavigationPath()
    var expensesPath = NavigationPath()
    var settingsPath = NavigationPath()
    var sheet: SheetKind?
    /// The car (and modification) the photo library picker adds to.
    var photosFor: (car: String, mod: String?)?
    var showingPhotoPicker = false
    /// The car the expenses screen shows; nil for every car.
    var expensesCar: String?

    func present(_ sheet: SheetKind) { self.sheet = sheet }

    func pickPhotos(car: String, mod: String? = nil) {
        photosFor = (car, mod)
        showingPhotoPicker = true
    }

    func open(_ route: Route) {
        tab = .garage
        garagePath.append(route)
    }

    func openExpenses(car: String?) {
        expensesCar = car
        tab = .expenses
    }
}
