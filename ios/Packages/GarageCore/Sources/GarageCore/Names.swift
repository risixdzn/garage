import Foundation

// Names typed before (brands, categories, labels) are remembered, so the next
// form can offer them for a tap instead of having them typed again. And the
// list of modifications: narrowing it down and ordering it.

public enum Names {
    /// How many names are offered under a field at once.
    public static let suggestionLimit = 8

    /// No spaces around it, single spaces inside.
    public static func clean(_ typed: String) -> String {
        typed.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }

    /// Two spellings are the same name when only capitals, accents or spacing differ.
    public static func key(_ name: String) -> String {
        clean(name).folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX")).lowercased()
    }

    public static func same(_ a: String, _ b: String) -> Bool { key(a) == key(b) }

    /// The one of `names` that `typed` is a spelling of, if any.
    public static func known(_ names: [String], _ typed: String) -> String? {
        let k = key(typed)
        return names.first { key($0) == k }
    }

    /// What is typed the way the list already spells it; a new name is only tidied.
    public static func spelled(_ names: [String], _ typed: String) -> String { known(names, typed) ?? clean(typed) }

    /// Each name once, in the order given (the first spelling stays), without empty ones.
    public static func unique(_ names: [String]) -> [String] {
        var seen = Set<String>()
        var out: [String] = []
        for name in names {
            let k = key(name)
            if !k.isEmpty && seen.insert(k).inserted { out.append(clean(name)) }
        }
        return out
    }

    /// Items grouped by a name they carry, one group per name however spelled, and last a group "" for those without one.
    public static func group<T>(_ items: [T], by nameOf: (T) -> String) -> [(name: String, items: [T])] {
        let named = unique(items.map(nameOf)).map { name in (name: name, items: items.filter { same(nameOf($0), name) }) }
        return named + [(name: "", items: items.filter { key(nameOf($0)).isEmpty })]
    }

    /// The names to offer under a field: those containing what is typed, the ones starting with it first.
    public static func suggest(_ names: [String], typed: String, limit: Int = suggestionLimit) -> [String] {
        let k = key(typed)
        let all = unique(names)
        if let chosen = known(all, typed) {
            let first = Array(all.prefix(limit))
            return first.contains(chosen) ? first : Array(first.prefix(limit - 1)) + [chosen]
        }
        let matches = all.filter { k.isEmpty || key($0).contains(k) }
        let starts = matches.filter { key($0).hasPrefix(k) }
        let others = matches.filter { !key($0).hasPrefix(k) }
        return Array((starts + others).prefix(limit))
    }
}

/// A name typed into a field of some kind.
public struct NameEntry: Sendable {
    public var kind: TermKind
    public var name: String
    public init(_ kind: TermKind, _ name: String) {
        self.kind = kind
        self.name = name
    }
}

extension Mod {
    /// The names in a modification that go on a list.
    public var nameEntries: [NameEntry] {
        [NameEntry(.brand, brand), NameEntry(.category, category)]
            + expenses.map { NameEntry(.expenseLabel, $0.label) }
            + links.map { NameEntry(.linkLabel, $0.label) }
    }
}

// MARK: The list of modifications

public enum ModSort: String, CaseIterable, Sendable { case newest, priority, cost, name }

/// How the list is shown. A filter left nil lets everything through.
public struct ModListView: Hashable, Sendable {
    public var status: ModStatus?
    public var category: String?
    public var priority: ModPriority?
    public var sort: ModSort = .newest
    public init() {}

    public func matches(_ mod: Mod) -> Bool {
        (status == nil || mod.status == status) && (priority == nil || mod.priority == priority)
            && (category == nil || Names.key(mod.category) == Names.key(category!))
    }

    public var hasFilters: Bool { status != nil || category != nil || priority != nil }

    public func apply(_ mods: [Mod]) -> [Mod] {
        let newest: (Mod, Mod) -> Bool = { $0.createdAt == $1.createdAt ? $0.id > $1.id : $0.createdAt > $1.createdAt }
        return mods.filter(matches).sorted { a, b in
            switch sort {
            case .newest: return newest(a, b)
            case .priority:
                let da = a.status == .installed ? 1 : 0, db = b.status == .installed ? 1 : 0
                if da != db { return da < db }
                if a.priority != b.priority { return a.priority > b.priority }
                return newest(a, b)
            case .cost:
                return a.total == b.total ? newest(a, b) : a.total > b.total
            case .name:
                let order = a.name.localizedStandardCompare(b.name)
                return order == .orderedSame ? newest(a, b) : order == .orderedAscending
            }
        }
    }
}

/// The categories in use on these modifications, each once, alphabetically.
public func categories(of mods: [Mod]) -> [String] {
    Names.unique(mods.map(\.category)).sorted { $0.localizedStandardCompare($1) == .orderedAscending }
}

// MARK: Links

/// Accepts "example.com/part" as well as full addresses; "" if it is not a web link.
public func normalizeURL(_ raw: String) -> String {
    let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.isEmpty { return "" }
    let hasScheme = s.range(of: "^[a-zA-Z][a-zA-Z0-9+.-]*://", options: .regularExpression) != nil
    guard let url = URL(string: hasScheme ? s : "https://" + s), let scheme = url.scheme?.lowercased(),
          scheme == "http" || scheme == "https", let host = url.host, host.contains(".") || host == "localhost" else { return "" }
    return url.absoluteString
}

/// "ebay.com" for "https://www.ebay.com/itm/1".
public func hostOf(_ url: String) -> String {
    guard let host = URL(string: url)?.host else { return url }
    return host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
}
