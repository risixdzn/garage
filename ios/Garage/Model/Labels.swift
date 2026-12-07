import GarageCore
import SwiftUI

// What each kind of thing is called on screen, and its SF Symbol.

extension ModStatus {
    var label: LocalizedStringKey {
        switch self {
        case .planned: "Planned"
        case .bought: "Bought"
        case .installed: "Installed"
        }
    }

    var symbol: String {
        switch self {
        case .planned: "lightbulb"
        case .bought: "shippingbox"
        case .installed: "checkmark.seal.fill"
        }
    }

    var tint: Color {
        switch self {
        case .planned: .secondary
        case .bought: .orange
        case .installed: .green
        }
    }

    var hint: LocalizedStringKey {
        switch self {
        case .planned: "An idea or a part you are still deciding on."
        case .bought: "Ordered or in hand, not on the car yet."
        case .installed: "Done and on the car."
        }
    }

    /// "Mark as bought today"
    var markAs: LocalizedStringKey {
        switch self {
        case .planned: "Mark as Planned"
        case .bought: "Mark as Bought"
        case .installed: "Mark as Installed"
        }
    }

    var dateLabel: LocalizedStringKey {
        switch self {
        case .planned: "Planned on"
        case .bought: "Bought on"
        case .installed: "Installed on"
        }
    }
}

extension ModPriority {
    var label: LocalizedStringKey {
        switch self {
        case .low: "Low"
        case .medium: "Medium"
        case .high: "High"
        }
    }

    var text: String {
        switch self {
        case .low: String(localized: "Low")
        case .medium: String(localized: "Medium")
        case .high: String(localized: "High")
        }
    }

    var symbol: String {
        switch self {
        case .low: "chevron.down"
        case .medium: "equal"
        case .high: "exclamationmark"
        }
    }
}

extension CostType {
    var label: LocalizedStringKey { LocalizedStringKey(key) }
    var text: String { String(localized: String.LocalizationValue(key)) }

    private var key: String {
        switch self {
        case .fuel: "Fuel"
        case .insurance: "Insurance"
        case .tax: "Vehicle tax"
        case .licensing: "Licensing"
        case .maintenance: "Maintenance"
        case .parking: "Parking & tolls"
        case .wash: "Washing"
        case .fines: "Fines"
        case .other: "Other"
        }
    }

    var symbol: String {
        switch self {
        case .fuel: "fuelpump.fill"
        case .insurance: "shield.lefthalf.filled"
        case .tax: "building.columns.fill"
        case .licensing: "doc.text.fill"
        case .maintenance: "wrench.and.screwdriver.fill"
        case .parking: "parkingsign"
        case .wash: "drop.fill"
        case .fines: "exclamationmark.octagon.fill"
        case .other: "ellipsis.circle.fill"
        }
    }

    var tint: Color {
        switch self {
        case .fuel: .orange
        case .insurance: .blue
        case .tax: .indigo
        case .licensing: .teal
        case .maintenance: .gray
        case .parking: .cyan
        case .wash: .mint
        case .fines: .red
        case .other: .brown
        }
    }
}

extension SpentOn {
    var text: String {
        switch self {
        case .category(let name): name.isEmpty ? String(localized: "No category") : name
        case .cost(let type): type.text
        }
    }

    var symbol: String {
        switch self {
        case .category: "wrench.adjustable.fill"
        case .cost(let type): type.symbol
        }
    }

    var tint: Color {
        switch self {
        case .category: .accentColor
        case .cost(let type): type.tint
        }
    }
}

extension TermKind {
    var label: LocalizedStringKey {
        switch self {
        case .brand: "Part brands"
        case .category: "Categories"
        case .expenseLabel: "Expense labels"
        case .linkLabel: "Link names"
        case .make: "Car makes"
        }
    }
}

extension TextSpec {
    var label: LocalizedStringKey {
        switch self {
        case .engine: "Engine"
        case .displacement: "Displacement"
        case .power: "Power"
        case .fuel: "Fuel"
        case .transmission: "Transmission"
        case .drivetrain: "Drivetrain"
        case .color: "Color"
        }
    }
}

extension ServiceState {
    var label: LocalizedStringKey {
        switch self {
        case .ok: "On track"
        case .soon: "Soon"
        case .overdue: "Overdue"
        case .unknown: "Unknown"
        }
    }

    var tint: Color {
        switch self {
        case .ok: .green
        case .soon: .orange
        case .overdue: .red
        case .unknown: .secondary
        }
    }
}

extension RecordKind {
    var label: LocalizedStringKey {
        switch self {
        case .cars: "Cars"
        case .mods: "Modifications"
        case .costs: "Expenses"
        case .recurring: "Recurring expenses"
        case .readings: "Mileage readings"
        case .services: "Services"
        case .photos: "Photos"
        }
    }
}

/// Ideas offered under a field before anything was typed there, in the phone's language.
enum Ideas {
    static var categories: [String] {
        String(localized: "Engine;Exhaust;Suspension;Brakes;Wheels & tires;Exterior;Interior;Electronics").split(separator: ";").map(String.init)
    }

    static var expenseLabels: [String] {
        String(localized: "Part;Shipping;Labor;Paint;Tune").split(separator: ";").map(String.init)
    }

    static var fuels: [String] { String(localized: "Gasoline;Ethanol;Flex;Diesel;Hybrid;Electric").split(separator: ";").map(String.init) }
    static var transmissions: [String] { String(localized: "Manual;Automatic;Dual-clutch;CVT").split(separator: ";").map(String.init) }
    static var drivetrains: [String] { String(localized: "FWD;RWD;AWD;4x4").split(separator: ";").map(String.init) }
}
