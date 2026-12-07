import Foundation

// Dates are plain calendar days, "YYYY-MM-DD", in the phone's own time zone:
// the day you bought a part should not shift when you travel. Months are
// "YYYY-MM". The arithmetic is done on whole numbers, so it is the same on
// every device and in every time zone.

public enum Day {
    /// Days since 1970-01-01 for a civil date (proleptic Gregorian).
    static func daysFromCivil(_ y0: Int, _ m: Int, _ d: Int) -> Int {
        let y = m <= 2 ? y0 - 1 : y0
        let era = (y >= 0 ? y : y - 399) / 400
        let yoe = y - era * 400
        let mp = (m + 9) % 12
        let doy = (153 * mp + 2) / 5 + d - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    static func civilFromDays(_ z0: Int) -> (Int, Int, Int) {
        let z = z0 + 719468
        let era = (z >= 0 ? z : z - 146096) / 146097
        let doe = z - era * 146097
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        let y = yoe + era * 400
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp < 10 ? mp + 3 : mp - 9
        return (m <= 2 ? y + 1 : y, m, d)
    }

    public static func pad(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }

    public static func make(_ y: Int, _ m: Int, _ d: Int) -> String {
        let year = String(y)
        return "\(String(repeating: "0", count: max(0, 4 - year.count)))\(year)-\(pad(m))-\(pad(d))"
    }

    /// The year, month and day of a "YYYY-MM-DD".
    public static func parts(_ day: String) -> (year: Int, month: Int, day: Int) {
        let p = day.split(separator: "-").map { Int($0) ?? 0 }
        return (p.count > 0 ? p[0] : 0, p.count > 1 ? p[1] : 1, p.count > 2 ? p[2] : 1)
    }

    public static func lastDay(ofYear y: Int, month m: Int) -> Int {
        let (ny, nm) = m == 12 ? (y + 1, 1) : (y, m + 1)
        return daysFromCivil(ny, nm, 1) - daysFromCivil(y, m, 1)
    }

    /// Days since 1970-01-01, for arithmetic.
    public static func number(_ day: String) -> Int {
        let (y, m, d) = parts(day)
        return daysFromCivil(y, m, d)
    }

    public static func from(number n: Int) -> String {
        let (y, m, d) = civilFromDays(n)
        return make(y, m, d)
    }

    /// The day `days` after `day` (before, when negative).
    public static func adding(days: Int, to day: String) -> String {
        from(number: number(day) + days)
    }

    /// The same day of the month `months` later, or that month's last day when it is shorter.
    public static func adding(months: Int, to day: String) -> String {
        let (y, m, d) = parts(day)
        let total = y * 12 + (m - 1) + months
        let ty = Int(floor(Double(total) / 12)), tm = total - ty * 12 + 1
        return make(ty, tm, min(d, lastDay(ofYear: ty, month: tm)))
    }

    /// A well-formed day that is on the calendar. Years before 1900 only appear half-way through typing.
    public static func isDay(_ s: String?) -> Bool {
        guard let s, s.count == 10 else { return false }
        let chars = Array(s)
        for (i, c) in chars.enumerated() {
            if i == 4 || i == 7 { if c != "-" { return false } } else if !c.isASCII || !c.isNumber { return false }
        }
        let (y, m, d) = parts(s)
        return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= lastDay(ofYear: y, month: m)
    }

    /// The calendar day of a moment, in the given time zone.
    public static func of(_ date: Date, in zone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return make(c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    public static func today() -> String { of(Date()) }

    /// Noon of the day in the phone's time zone, for date pickers and formatters.
    public static func date(_ day: String, in zone: TimeZone = .current) -> Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let (y, m, d) = parts(day)
        return calendar.date(from: DateComponents(year: y, month: m, day: d, hour: 12)) ?? Date()
    }
}

public enum Month {
    /// The month ("YYYY-MM") `by` months after `month` (before, when negative).
    public static func adding(_ by: Int, to month: String) -> String {
        let p = month.split(separator: "-").map { Int($0) ?? 0 }
        let total = p[0] * 12 + (p[1] - 1) + by
        let y = Int(floor(Double(total) / 12))
        return "\(y)-\(Day.pad(total - y * 12 + 1))"
    }

    /// Months from `from` to `to`, counting both.
    public static func between(_ from: String, _ to: String) -> Int {
        let f = from.split(separator: "-").map { Int($0) ?? 0 }
        let t = to.split(separator: "-").map { Int($0) ?? 0 }
        return (t[0] - f[0]) * 12 + (t[1] - f[1]) + 1
    }

    /// Day `day` of `month`, or the month's last day when it is shorter.
    public static func day(_ day: Int, of month: String) -> String {
        let p = month.split(separator: "-").map { Int($0) ?? 0 }
        return "\(month)-\(Day.pad(min(day, Day.lastDay(ofYear: p[0], month: p[1]))))"
    }

    public static func of(_ day: String) -> String { String(day.prefix(7)) }
    public static func number(_ month: String) -> Int { Int(month.suffix(2)) ?? 1 }
}

/// Times the way a takeout writes them: ISO 8601 in UTC with milliseconds, "2026-11-28T14:32:05.123Z".
public enum Stamp {
    public static func iso(_ date: Date) -> String {
        let ms = Int((date.timeIntervalSince1970 * 1000).rounded(.down))
        return iso(milliseconds: ms)
    }

    public static func iso(milliseconds ms: Int) -> String {
        let days = Int(floor(Double(ms) / 86_400_000))
        let rest = ms - days * 86_400_000
        let (y, m, d) = Day.civilFromDays(days)
        let h = rest / 3_600_000, mi = (rest / 60000) % 60, s = (rest / 1000) % 60, milli = rest % 1000
        let msText = milli < 10 ? "00\(milli)" : milli < 100 ? "0\(milli)" : "\(milli)"
        return "\(Day.make(y, m, d))T\(Day.pad(h)):\(Day.pad(mi)):\(Day.pad(s)).\(msText)Z"
    }

    public static func now() -> String { iso(Date()) }

    /// Milliseconds since 1970 of a time written as `iso` writes it; nil for anything else.
    public static func milliseconds(_ text: String) -> Int? {
        let c = Array(text)
        guard c.count == 24, c[4] == "-", c[7] == "-", c[10] == "T", c[13] == ":", c[16] == ":", c[19] == ".", c[23] == "Z" else { return nil }
        func num(_ a: Int, _ b: Int) -> Int? { Int(String(c[a..<b])) }
        guard let y = num(0, 4), let mo = num(5, 7), let d = num(8, 10), let h = num(11, 13), let mi = num(14, 16),
              let s = num(17, 19), let ms = num(20, 23) else { return nil }
        guard mo >= 1, mo <= 12, d >= 1, d <= Day.lastDay(ofYear: y, month: mo), h < 24, mi < 60, s < 60 else { return nil }
        return ((Day.daysFromCivil(y, mo, d) * 24 + h) * 60 + mi) * 60_000 + s * 1000 + ms
    }

    public static func date(_ text: String) -> Date? {
        milliseconds(text).map { Date(timeIntervalSince1970: Double($0) / 1000) }
    }
}
