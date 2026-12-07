import Foundation

// The records of a garage, shaped the way the takeout file (garage.json)
// writes them: ids that are the same on every device, times as ISO text and
// days as "YYYY-MM-DD". The app keeps its data in exactly this form, so a
// takeout from the web app comes in as it is and goes back out the same way.
// Every record says which car it belongs to (`car`); the file leaves that out
// because it nests each record inside its car.

public func newID() -> String { UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "") }

/// What every record carries.
public protocol Record: Identifiable, Codable, Hashable, Sendable {
    var id: String { get }
    var createdAt: String { get set }
    var updatedAt: String { get set }
}

public protocol InCar: Record {
    var car: String { get set }
}

// MARK: Car

public struct ServiceInterval: Codable, Hashable, Sendable {
    public var everyKm: Double?
    public var everyMonths: Int?
    public init(everyKm: Double? = nil, everyMonths: Int? = nil) {
        self.everyKm = everyKm
        self.everyMonths = everyMonths
    }

    /// A common interval when none has been set: 10,000 km or a year.
    public static let standard = ServiceInterval(everyKm: 10_000, everyMonths: 12)
}

/// Optional facts written as free text, so any market's wording fits. In the order they are shown.
public enum TextSpec: String, CaseIterable, Sendable {
    case engine, displacement, power, fuel, transmission, drivetrain, color
}

public struct Car: Record {
    public var id: String
    public var name: String
    public var make: String
    public var model: String
    public var year: Int?
    public var engine: String?
    public var displacement: String?
    public var power: String?
    public var fuel: String?
    public var transmission: String?
    public var drivetrain: String?
    public var color: String?
    public var purchaseDate: String?
    public var purchasePrice: Double?
    public var notes: String
    /// The photo shown on the garage card and as the banner; without it, the car's first photo is used.
    public var coverPhoto: String?
    /// How often it should be serviced; the app's default when not set.
    public var serviceInterval: ServiceInterval?
    public var createdAt: String
    public var updatedAt: String

    public init(id: String = newID(), name: String = "", make: String = "", model: String = "", year: Int? = nil, notes: String = "",
                createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.name = name
        self.make = make
        self.model = model
        self.year = year
        self.notes = notes
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }

    public subscript(spec: TextSpec) -> String? {
        get {
            switch spec {
            case .engine: engine
            case .displacement: displacement
            case .power: power
            case .fuel: fuel
            case .transmission: transmission
            case .drivetrain: drivetrain
            case .color: color
            }
        }
        set {
            let value = newValue.flatMap { $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : $0 }
            switch spec {
            case .engine: engine = value
            case .displacement: displacement = value
            case .power: power = value
            case .fuel: fuel = value
            case .transmission: transmission = value
            case .drivetrain: drivetrain = value
            case .color: color = value
            }
        }
    }

    /// "1994 Mazda MX-5"
    public var makeAndModel: String {
        [year.map(String.init), make, model].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
    }

    /// The nickname, or year, make and model when there is none.
    public var title: String { name.isEmpty ? makeAndModel : name }

    /// Year, make and model under a nickname; nothing when they are already the title.
    public var subtitle: String { name.isEmpty ? "" : makeAndModel }

    public var interval: ServiceInterval { serviceInterval ?? .standard }
}

// MARK: Modification

/// The steps a modification goes through, in order.
public enum ModStatus: String, Codable, CaseIterable, Sendable, Comparable {
    case planned, bought, installed
    var index: Int { Self.allCases.firstIndex(of: self)! }
    public static func < (a: Self, b: Self) -> Bool { a.index < b.index }
    /// The step after this one, or nil once installed.
    public var next: ModStatus? { index + 1 < Self.allCases.count ? Self.allCases[index + 1] : nil }
}

/// How much a modification matters right now. In rising order.
public enum ModPriority: String, Codable, CaseIterable, Sendable, Comparable {
    case low, medium, high
    var rank: Int { Self.allCases.firstIndex(of: self)! }
    public static func < (a: Self, b: Self) -> Bool { a.rank < b.rank }
}

public struct ModLink: Codable, Hashable, Sendable {
    public var url: String
    public var label: String
    public init(url: String, label: String = "") {
        self.url = url
        self.label = label
    }
}

public struct Expense: Codable, Hashable, Sendable {
    public var label: String
    public var amount: Double
    public init(label: String, amount: Double) {
        self.label = label
        self.amount = amount
    }
}

/// The day each step was reached. A step can be reached without a known date.
public struct StepDates: Codable, Hashable, Sendable {
    public var planned: String?
    public var bought: String?
    public var installed: String?
    public init(planned: String? = nil, bought: String? = nil, installed: String? = nil) {
        self.planned = planned
        self.bought = bought
        self.installed = installed
    }

    public subscript(step: ModStatus) -> String? {
        get {
            switch step {
            case .planned: planned
            case .bought: bought
            case .installed: installed
            }
        }
        set {
            switch step {
            case .planned: planned = newValue
            case .bought: bought = newValue
            case .installed: installed = newValue
            }
        }
    }
}

public struct Mod: InCar {
    public var id: String
    public var car: String = ""
    public var name: String
    /// Who makes the part; empty when not said.
    public var brand: String
    /// The part of the car it belongs to, in the person's words; empty when not said.
    public var category: String
    public var priority: ModPriority
    public var status: ModStatus
    public var dates: StepDates
    public var expenses: [Expense]
    /// What it was expected to cost while planned, kept when it leaves Planned. Never set while planned.
    public var estimate: Double?
    public var notes: String
    public var links: [ModLink]
    /// Ids of the car's other modifications this one needs (new wheels need new tires).
    public var needs: [String]
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, name, brand, category, priority, status, dates, expenses, estimate, notes, links, needs, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, name: String = "", brand: String = "", category: String = "",
                priority: ModPriority = .medium, status: ModStatus = .planned, dates: StepDates = .init(),
                expenses: [Expense] = [], estimate: Double? = nil, notes: String = "", links: [ModLink] = [],
                needs: [String] = [], createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.name = name
        self.brand = brand
        self.category = category
        self.priority = priority
        self.status = status
        self.dates = dates
        self.expenses = expenses
        self.estimate = estimate
        self.notes = notes
        self.links = links
        self.needs = needs
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }

    public var total: Double { expenses.reduce(0) { $0 + $1.amount } }

    /// The estimate to keep as it moves on: a planned one takes what its expenses add up to now; one past Planned keeps its own.
    public var estimateOnLeavingPlan: Double? {
        if status != .planned { return estimate }
        return total > 0 ? total : nil
    }
}

// MARK: Running costs

public enum CostType: String, Codable, CaseIterable, Sendable {
    case fuel, insurance, tax, licensing, maintenance, parking, wash, fines, other
}

/// A payment: one-off (a tank of fuel), or one of a recurring cost's payments that was changed or marked as not made.
public struct Cost: InCar {
    public var id: String
    public var car: String = ""
    public var type: CostType
    public var amount: Double
    /// The day it was paid.
    public var date: String
    public var note: String
    /// For fuel: how much went in, in litres.
    public var liters: Double?
    /// For fuel: what the odometer showed, in kilometres; also kept as one of the car's readings.
    public var km: Double?
    /// For a payment of a recurring cost: which one, and the day that payment was due.
    public var recurringCost: String?
    public var due: String?
    /// A due payment of a recurring cost that was not made; it counts for nothing.
    public var skipped: Bool?
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, type, amount, date, note, liters, km, recurringCost, due, skipped, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, type: CostType, amount: Double, date: String, note: String = "",
                liters: Double? = nil, km: Double? = nil, recurringCost: String? = nil, due: String? = nil,
                skipped: Bool? = nil, createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.type = type
        self.amount = amount
        self.date = date
        self.note = note
        self.liters = liters
        self.km = km
        self.recurringCost = recurringCost
        self.due = due
        self.skipped = skipped
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }

    public var isSkipped: Bool { skipped == true }
}

/// A cost paid on a schedule: in the chosen months of every year, on the day of the month of its first payment.
public struct Recurring: InCar {
    public var id: String
    public var car: String = ""
    public var type: CostType
    /// What each payment is expected to be.
    public var amount: Double
    /// The months of the year it is paid in, 1 to 12.
    public var months: [Int]
    /// The day of the first payment; the later ones fall on the same day of their month (or its last day).
    public var start: String
    /// No payments after this day; absent while it goes on.
    public var end: String?
    /// Payments due before this day don't count by themselves (an edit that left the past as it was).
    public var since: String?
    public var note: String
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, type, amount, months, start, end, since, note, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, type: CostType, amount: Double, months: [Int], start: String,
                end: String? = nil, since: String? = nil, note: String = "", createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.type = type
        self.amount = amount
        self.months = months
        self.start = start
        self.end = end
        self.since = since
        self.note = note
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }
}

// MARK: Mileage

public struct Reading: InCar {
    public var id: String
    public var car: String = ""
    public var date: String
    public var km: Double
    /// The modification, service or cost it was logged with.
    public var modification: String?
    public var service: String?
    public var cost: String?
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, date, km, modification, service, cost, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, date: String, km: Double, modification: String? = nil, service: String? = nil,
                cost: String? = nil, createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.date = date
        self.km = km
        self.modification = modification
        self.service = service
        self.cost = cost
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }
}

public struct Service: InCar {
    public var id: String
    public var car: String = ""
    public var date: String
    public var km: Double?
    public var notes: String
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, date, km, notes, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, date: String, km: Double? = nil, notes: String = "",
                createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.date = date
        self.km = km
        self.notes = notes
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }
}

// MARK: Photos

public struct Photo: InCar {
    public var id: String
    public var car: String = ""
    /// Where the picture and its small copy are in a takeout, next to garage.json.
    public var file: String
    public var thumbnail: String
    /// The modification it shows; absent for a photo of the car itself.
    public var modification: String?
    public var width: Double
    public var height: Double
    public var createdAt: String
    public var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case id, file, thumbnail, modification, width, height, createdAt, updatedAt
    }

    public init(id: String = newID(), car: String, modification: String? = nil, width: Double, height: Double,
                createdAt: String = Stamp.now(), updatedAt: String? = nil) {
        self.id = id
        self.car = car
        self.file = ""
        self.thumbnail = ""
        self.modification = modification
        self.width = width
        self.height = height
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
    }
}

// MARK: Saved names, settings, deletions

/// The lists of names that are remembered.
public enum TermKind: String, Codable, CaseIterable, Sendable {
    case brand, category, expenseLabel, linkLabel, make
}

/// A remembered name and when it was last used.
public struct SavedName: Codable, Hashable, Sendable {
    public var name: String
    public var usedAt: String
    public init(name: String, usedAt: String) {
        self.name = name
        self.usedAt = usedAt
    }
}

/// Something chosen in Settings that travels with the garage (the currency, the monthly budget).
public struct Setting: Codable, Hashable, Sendable {
    public var name: String
    public var value: String
    public var updatedAt: String
    public init(name: String, value: String, updatedAt: String) {
        self.name = name
        self.value = value
        self.updatedAt = updatedAt
    }
}

/// Something that was deleted, so that the deletion reaches the other devices too.
public struct Deletion: Codable, Hashable, Sendable {
    public var id: String
    public var deletedAt: String
    public init(id: String, deletedAt: String) {
        self.id = id
        self.deletedAt = deletedAt
    }
}

public struct SavedLists: Codable, Hashable, Sendable {
    public var brand: [SavedName] = []
    public var category: [SavedName] = []
    public var expenseLabel: [SavedName] = []
    public var linkLabel: [SavedName] = []
    public var make: [SavedName] = []
    public init() {}

    public subscript(kind: TermKind) -> [SavedName] {
        get {
            switch kind {
            case .brand: brand
            case .category: category
            case .expenseLabel: expenseLabel
            case .linkLabel: linkLabel
            case .make: make
            }
        }
        set {
            switch kind {
            case .brand: brand = newValue
            case .category: category = newValue
            case .expenseLabel: expenseLabel = newValue
            case .linkLabel: linkLabel = newValue
            case .make: make = newValue
            }
        }
    }
}
