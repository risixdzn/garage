import Foundation

// Distances are kept in kilometres and fuel in litres; miles and US gallons
// are converted on the way in and out, unrounded, so a number typed in miles
// comes back the same.

public enum DistanceUnit: String, CaseIterable, Sendable {
    case km, mi
    public static let kmPerMile = 1.609344
    public func toKm(_ value: Double) -> Double { self == .mi ? value * Self.kmPerMile : value }
    public func fromKm(_ km: Double) -> Double { self == .mi ? km / Self.kmPerMile : km }

    /// Miles in the countries whose roads use them; kilometres everywhere else.
    public static func forRegion(_ region: String?) -> DistanceUnit {
        ["US", "GB", "LR", "MM"].contains(region ?? "") ? .mi : .km
    }
}

public enum VolumeUnit: String, CaseIterable, Sendable {
    case l, gal
    public static let litersPerGallon = 3.785411784
    public func toLiters(_ value: Double) -> Double { self == .gal ? value * Self.litersPerGallon : value }
    public func fromLiters(_ liters: Double) -> Double { self == .gal ? liters / Self.litersPerGallon : liters }
    public var symbol: String { self == .l ? "L" : "gal" }

    public static func forRegion(_ region: String?) -> VolumeUnit {
        ["US", "LR", "MM"].contains(region ?? "") ? .gal : .l
    }
}

/// Distance per volume (km/l, mpg), or volume per 100 of distance (L/100 km).
public enum EconomyStyle: String, CaseIterable, Sendable {
    case perVolume, per100

    public static func forRegion(_ region: String?) -> EconomyStyle {
        let per100: Set<String> = ["AT", "AU", "BE", "CA", "CH", "CN", "CZ", "DE", "DK", "ES", "FI", "FR", "GR", "HU", "IE", "IT", "NL", "NO",
                                   "NZ", "PL", "PT", "RO", "RU", "SE", "TR", "ZA"]
        return per100.contains(region ?? "") ? .per100 : .perVolume
    }

    /// A consumption in kilometres per litre as the number to show.
    public func value(kmPerLiter: Double, distance: DistanceUnit, volume: VolumeUnit) -> Double {
        let perVolume = distance.fromKm(kmPerLiter) / volume.fromLiters(1)
        return self == .per100 ? 100 / perVolume : perVolume
    }

    public func unit(distance: DistanceUnit, volume: VolumeUnit) -> String {
        switch (self, distance, volume) {
        case (.perVolume, .km, .l): "km/l"
        case (.perVolume, .km, .gal): "km/gal"
        case (.perVolume, .mi, .l): "mi/l"
        case (.perVolume, .mi, .gal): "mpg"
        case (.per100, .km, .l): "L/100 km"
        case (.per100, .km, .gal): "gal/100 km"
        case (.per100, .mi, .l): "L/100 mi"
        case (.per100, .mi, .gal): "gal/100 mi"
        }
    }

    /// Whether a higher number is better.
    public var higherIsBetter: Bool { self == .perVolume }
}

public enum Amount {
    /// Reads an amount however it was typed: "1250", "1250,50", "1.250,50", "1,250.50", "R$ 1 250".
    /// With one "." or ",", the language's own decimal mark is decimal; the other mark followed by
    /// exactly three digits is a thousands separator. Nil if it is not a plain, non-negative number.
    public static func parse(_ raw: String, decimalMark: Character) -> Double? {
        var s = raw
        if s.contains("-") || s.contains("\u{2212}") { return nil }
        s = String(s.filter { !$0.isWhitespace && $0 != "'" && $0 != "\u{2019}" }.map { ch -> Character in
            if let d = ch.wholeNumberValue, ch.isNumber, !ch.isASCII { return Character(String(d)) }
            return ch
        })
        // a symbol or code in front, and anything after the last digit, go
        guard let firstDigit = s.firstIndex(where: { $0.isASCII && $0.isNumber }) else { return nil }
        let lead = s[s.startIndex..<firstDigit]
        if lead.contains(where: { $0 != "." && $0 != "," }) { s = String(s[firstDigit...]) }
        while let last = s.last, !(last.isASCII && last.isNumber) { s.removeLast() }
        if s.isEmpty || s.contains(where: { !($0.isASCII && $0.isNumber) && $0 != "." && $0 != "," }) { return nil }
        if s.contains("..") || s.contains(",,") || s.contains(".,") || s.contains(",.") { return nil }
        let chars = Array(s)
        let lastComma = chars.lastIndex(of: ","), lastDot = chars.lastIndex(of: ".")
        var decimalAt: Int?
        if let c = lastComma, let d = lastDot {
            decimalAt = max(c, d)
        } else if let at = lastComma ?? lastDot {
            let mark = chars[at]
            if chars.filter({ $0 == mark }).count > 1 {
                decimalAt = nil
            } else {
                let whole = String(chars[..<at])
                let digitsAfter = chars.count - 1 - at
                let grouping = mark != decimalMark && digitsAfter == 3 && !whole.isEmpty && whole.contains(where: { $0 != "0" })
                decimalAt = grouping ? nil : at
            }
        }
        let wholePart = (decimalAt.map { String(chars[..<$0]) } ?? s).filter { $0 != "." && $0 != "," }
        let fraction = decimalAt.map { String(chars[($0 + 1)...]) } ?? ""
        return Double((wholePart.isEmpty ? "0" : wholePart) + (fraction.isEmpty ? "" : "." + fraction))
    }

    /// A typed volume: a lone "," or "." is the decimal mark whatever the language (pumps show "40,123").
    public static func parseVolume(_ typed: String, unit: VolumeUnit, decimalMark: Character) -> Double? {
        let text = typed.trimmingCharacters(in: .whitespaces)
        let value: Double?
        if text.range(of: #"^\d+[.,]\d+$"#, options: .regularExpression) != nil {
            value = Double(text.replacingOccurrences(of: ",", with: "."))
        } else {
            value = parse(text, decimalMark: decimalMark)
        }
        guard let value else { return nil }
        let liters = unit.toLiters(value)
        return liters <= 1000 ? liters : nil
    }
}

/// Which currency each country uses, to pick a sensible default from the phone's region.
public enum Currencies {
    static let byRegion: [String: String] = {
        var map: [String: String] = [:]
        func add(_ currency: String, _ regions: String) { for r in regions.split(separator: " ") { map[String(r)] = currency } }
        add("EUR", "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK")
        add("USD", "US EC SV PA PR GU VI AS MP TL")
        add("GBP", "GB IM JE GG")
        add("CHF", "CH LI")
        add("AUD", "AU")
        add("NZD", "NZ")
        let pairs = "BR:BRL CA:CAD JP:JPY CN:CNY IN:INR MX:MXN AR:ARS CL:CLP CO:COP PE:PEN UY:UYU PY:PYG BO:BOB VE:VES SE:SEK NO:NOK DK:DKK IS:ISK PL:PLN CZ:CZK HU:HUF RO:RON RS:RSD BA:BAM MK:MKD AL:ALL MD:MDL UA:UAH BY:BYN RU:RUB GE:GEL AM:AMD AZ:AZN KZ:KZT UZ:UZS TR:TRY IL:ILS SA:SAR AE:AED QA:QAR KW:KWD BH:BHD OM:OMR JO:JOD LB:LBP EG:EGP MA:MAD DZ:DZD TN:TND ZA:ZAR NG:NGN KE:KES GH:GHS TZ:TZS UG:UGX ET:ETB AO:AOA MZ:MZN CV:CVE KR:KRW TW:TWD HK:HKD MO:MOP SG:SGD MY:MYR TH:THB VN:VND ID:IDR PH:PHP PK:PKR BD:BDT LK:LKR NP:NPR CR:CRC GT:GTQ HN:HNL NI:NIO DO:DOP JM:JMD TT:TTD"
        for pair in pairs.split(separator: " ") {
            let p = pair.split(separator: ":")
            map[String(p[0])] = String(p[1])
        }
        return map
    }()

    public static let all: [String] = Array(Set(byRegion.values)).sorted()

    public static func forRegion(_ region: String?) -> String { region.flatMap { byRegion[$0] } ?? "USD" }
}
