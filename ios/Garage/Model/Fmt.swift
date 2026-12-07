import Foundation
import GarageCore
import SwiftUI

/// How numbers, money, distances, fuel and days are written, the way the phone's language writes them.
@MainActor
struct Fmt {
    var currency: String
    var distance: DistanceUnit
    var volume: VolumeUnit
    var economy: EconomyStyle
    var locale: Locale = .current

    static var automaticCurrency: String { Currencies.forRegion(Prefs.region) }

    static var decimalMark: Character { Character(Locale.current.decimalSeparator ?? ".") }

    // MARK: Money

    func money(_ amount: Double, whole: Bool = false) -> String {
        var style = FloatingPointFormatStyle<Double>.Currency(code: currency, locale: locale)
        if whole { style = style.precision(.fractionLength(0)) }
        return amount.formatted(style)
    }

    /// For an input field: the language's decimal mark, no grouping.
    func amountInput(_ amount: Double?) -> String {
        guard let amount else { return "" }
        return amount.formatted(.number.grouping(.never).precision(.fractionLength(0...6)).locale(locale))
    }

    var currencySymbol: String {
        let f = NumberFormatter()
        f.numberStyle = .currency
        f.currencyCode = currency
        f.locale = locale
        return f.currencySymbol ?? currency
    }

    func percent(_ ratio: Double) -> String { ratio.formatted(.percent.precision(.fractionLength(0)).locale(locale)) }

    func number(_ value: Double, decimals: Int = 0) -> String {
        value.formatted(.number.precision(.fractionLength(0...decimals)).locale(locale))
    }

    // MARK: Distance and fuel

    /// "12.345 km": whole units.
    func distance(_ km: Double) -> String { number(distance.fromKm(km).rounded()) + " " + distance.rawValue }

    /// The odometer in the unit shown, as a number for a field.
    func distanceInput(_ km: Double?) -> String {
        guard let km else { return "" }
        return distance.fromKm(km).formatted(.number.grouping(.never).precision(.fractionLength(0...1)).locale(locale))
    }

    func volume(_ liters: Double) -> String { number(volume.fromLiters(liters), decimals: 2) + " " + volume.symbol }

    func volumeInput(_ liters: Double?) -> String {
        guard let liters else { return "" }
        return volume.fromLiters(liters).formatted(.number.grouping(.never).precision(.fractionLength(0...3)).locale(locale))
    }

    func economyValue(_ kmPerLiter: Double) -> Double { economy.value(kmPerLiter: kmPerLiter, distance: distance, volume: volume) }

    func economy(_ kmPerLiter: Double) -> String {
        number(economyValue(kmPerLiter), decimals: 1) + " " + economy.unit(distance: distance, volume: volume)
    }

    var economyUnit: String { economy.unit(distance: distance, volume: volume) }

    // MARK: Days

    /// "12 de nov." this year, "12 de nov. de 2024" otherwise.
    func day(_ day: String) -> String {
        guard Day.isDay(day) else { return day }
        let date = Day.date(day)
        let sameYear = day.prefix(4) == Day.today().prefix(4)
        return date.formatted(sameYear ? .dateTime.day().month(.abbreviated).locale(locale) : .dateTime.day().month(.abbreviated).year().locale(locale))
    }

    /// "novembro de 2026"
    func month(_ month: String) -> String {
        Day.date(month + "-15").formatted(.dateTime.month(.wide).year().locale(locale))
    }

    /// "nov." for chart axes
    func shortMonth(_ month: String) -> String {
        Day.date(month + "-15").formatted(.dateTime.month(.abbreviated).locale(locale))
    }

    func period(_ period: Period) -> String {
        switch period {
        case .month(let m): month(m)
        case .year(let y): y
        case .all: String(localized: "Since the start")
        }
    }

    static func dayTime(_ date: Date) -> String { date.formatted(date: .long, time: .shortened) }

    func bytes(_ count: Int64) -> String { ByteCountFormatter.string(fromByteCount: count, countStyle: .file) }

    // MARK: Reading typed numbers

    func parseAmount(_ text: String) -> Double? { Amount.parse(text, decimalMark: Fmt.decimalMark) }

    /// A typed odometer in the unit shown, as kilometres.
    func parseDistance(_ text: String) -> Double? {
        guard let value = Amount.parse(text, decimalMark: Fmt.decimalMark) else { return nil }
        return distance.toKm(value)
    }

    func parseVolume(_ text: String) -> Double? { Amount.parseVolume(text, unit: volume, decimalMark: Fmt.decimalMark) }
}

extension Store {
    var fmt: Fmt {
        let prefs = Prefs.shared
        return Fmt(currency: data.setting("currency") ?? Fmt.automaticCurrency, distance: prefs.distance, volume: prefs.volume, economy: prefs.economy)
    }
}
