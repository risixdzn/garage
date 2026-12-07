import Foundation
import GarageCore
import Observation

/// How this phone shows things: units, and whether reminders are on. Each is
/// "automatic" (nil) until chosen, and stays on this phone (a takeout leaves it out).
@MainActor @Observable
final class Prefs {
    static let shared = Prefs()
    @ObservationIgnored private let defaults = UserDefaults.standard

    var distanceUnit: DistanceUnit? { didSet { defaults.set(distanceUnit?.rawValue, forKey: "distanceUnit") } }
    var volumeUnit: VolumeUnit? { didSet { defaults.set(volumeUnit?.rawValue, forKey: "volumeUnit") } }
    var economyStyle: EconomyStyle? { didSet { defaults.set(economyStyle?.rawValue, forKey: "economyStyle") } }
    var reminders: Bool { didSet { defaults.set(reminders, forKey: "reminders") } }
    var badge: Bool { didSet { defaults.set(badge, forKey: "badge") } }

    private init() {
        distanceUnit = defaults.string(forKey: "distanceUnit").flatMap(DistanceUnit.init)
        volumeUnit = defaults.string(forKey: "volumeUnit").flatMap(VolumeUnit.init)
        economyStyle = defaults.string(forKey: "economyStyle").flatMap(EconomyStyle.init)
        reminders = defaults.bool(forKey: "reminders")
        badge = defaults.bool(forKey: "badge")
    }

    static var region: String? { Locale.current.region?.identifier }

    var distance: DistanceUnit { distanceUnit ?? .forRegion(Self.region) }
    var volume: VolumeUnit { volumeUnit ?? .forRegion(Self.region) }
    var economy: EconomyStyle { economyStyle ?? .forRegion(Self.region) }
}
