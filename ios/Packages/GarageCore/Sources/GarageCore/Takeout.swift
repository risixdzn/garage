import Foundation

// The takeout: the whole garage as one file a person can read and the app can
// take back in, on this device or another (the web app included). The app
// also keeps its own data as this document. Joining two of them follows the
// web app's takeout-merge.ts: of a record both have, the copy changed last
// stays; what one deleted is deleted on the other too, unless it was changed
// there after that.

/// Raised when the file's layout changes in a way an older app could not read.
public let takeoutFormat = 1

/// The settings that travel with the garage. The others (language, units) are each device's own.
public let garageSettings: Set<String> = ["currency", "monthlyBudget"]

/// Everything a garage holds, each kind of record in one list.
public struct GarageData: Hashable, Sendable {
    public var cars: [Car] = []
    public var mods: [Mod] = []
    public var costs: [Cost] = []
    public var recurring: [Recurring] = []
    public var readings: [Reading] = []
    public var services: [Service] = []
    public var photos: [Photo] = []
    public var savedLists = SavedLists()
    public var settings: [Setting] = []
    public var deleted: [Deletion] = []
    public init() {}

    /// Every record id, by kind, for counting what changes.
    var recordIDs: Set<String> {
        Set(cars.map(\.id) + mods.map(\.id) + costs.map(\.id) + recurring.map(\.id) + readings.map(\.id) + services.map(\.id) + photos.map(\.id))
    }
}

// MARK: The document

struct TakeoutCar: Codable {
    var car: Car
    var modifications: [Mod]
    var costs: [Cost]
    var recurringCosts: [Recurring]
    var readings: [Reading]
    var services: [Service]
    var photos: [Photo]

    enum Keys: String, CodingKey { case modifications, costs, recurringCosts, readings, services, photos }

    init(car: Car, modifications: [Mod], costs: [Cost], recurringCosts: [Recurring], readings: [Reading], services: [Service], photos: [Photo]) {
        self.car = car
        self.modifications = modifications
        self.costs = costs
        self.recurringCosts = recurringCosts
        self.readings = readings
        self.services = services
        self.photos = photos
    }

    init(from decoder: Decoder) throws {
        car = try Car(from: decoder)
        let c = try decoder.container(keyedBy: Keys.self)
        let id = car.id
        func inCar<T: InCar>(_ list: [T]) -> [T] { list.map { var r = $0; r.car = id; return r } }
        modifications = inCar(try c.decode([Mod].self, forKey: .modifications))
        costs = inCar(try c.decode([Cost].self, forKey: .costs))
        recurringCosts = inCar(try c.decode([Recurring].self, forKey: .recurringCosts))
        readings = inCar(try c.decode([Reading].self, forKey: .readings))
        services = inCar(try c.decode([Service].self, forKey: .services))
        photos = inCar(try c.decode([Photo].self, forKey: .photos))
    }

    func encode(to encoder: Encoder) throws {
        try car.encode(to: encoder)
        var c = encoder.container(keyedBy: Keys.self)
        try c.encode(modifications, forKey: .modifications)
        try c.encode(costs, forKey: .costs)
        try c.encode(recurringCosts, forKey: .recurringCosts)
        try c.encode(readings, forKey: .readings)
        try c.encode(services, forKey: .services)
        try c.encode(photos, forKey: .photos)
    }
}

/// garage.json, exactly.
struct TakeoutDocument: Codable {
    var app: String
    var format: Int
    var exportedAt: String
    var cars: [TakeoutCar]
    var savedLists: SavedLists
    var settings: [Setting]
    var deleted: [Deletion]
}

/// Why a file can't be taken in.
public enum TakeoutProblem: Error, Equatable, Sendable {
    case notGarage
    case newerFormat
    case damaged(where: String?)
}

func byAge<T: Record>(_ a: T, _ b: T) -> Bool {
    let ta = Stamp.milliseconds(a.createdAt) ?? 0, tb = Stamp.milliseconds(b.createdAt) ?? 0
    return ta == tb ? a.id < b.id : ta < tb
}

extension GarageData {
    /// The garage as the document, everything in an order that depends on nothing but itself.
    func document(exportedAt: String) -> TakeoutDocument {
        func ofCar<T: InCar>(_ list: [T], _ id: String) -> [T] { list.filter { $0.car == id }.sorted(by: byAge) }
        var lists = savedLists
        for kind in TermKind.allCases {
            lists[kind] = lists[kind].sorted { a, b in
                let ta = Stamp.milliseconds(a.usedAt) ?? 0, tb = Stamp.milliseconds(b.usedAt) ?? 0
                return ta == tb ? Names.key(a.name) < Names.key(b.name) : ta > tb
            }
        }
        return TakeoutDocument(
            app: "Garage", format: takeoutFormat, exportedAt: exportedAt,
            cars: cars.sorted(by: byAge).map { car in
                TakeoutCar(car: car, modifications: ofCar(mods, car.id), costs: ofCar(costs, car.id), recurringCosts: ofCar(recurring, car.id),
                           readings: ofCar(readings, car.id), services: ofCar(services, car.id), photos: ofCar(photos, car.id))
            },
            savedLists: lists, settings: settings.sorted { $0.name < $1.name }, deleted: deleted.sorted { $0.id < $1.id }
        )
    }

    init(document d: TakeoutDocument) {
        self.init()
        cars = d.cars.map(\.car)
        mods = d.cars.flatMap(\.modifications)
        costs = d.cars.flatMap(\.costs)
        recurring = d.cars.flatMap(\.recurringCosts)
        readings = d.cars.flatMap(\.readings)
        services = d.cars.flatMap(\.services)
        photos = d.cars.flatMap(\.photos)
        savedLists = d.savedLists
        settings = d.settings
        deleted = d.deleted
    }

    /// The garage as the text of garage.json.
    public func takeoutJSON(exportedAt: String = Stamp.now()) throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .withoutEscapingSlashes]
        var data = try encoder.encode(document(exportedAt: exportedAt))
        data.append(0x0A)
        return data
    }

    /// Reads garage.json, checking everything the app relies on. Fields it doesn't know are ignored.
    public static func read(takeout data: Data) throws(TakeoutProblem) -> (data: GarageData, exportedAt: String) {
        guard let object = try? JSONSerialization.jsonObject(with: data) else { throw .damaged(where: nil) }
        guard let dict = object as? [String: Any], dict["app"] as? String == "Garage" else { throw .notGarage }
        guard let format = dict["format"] as? Int else { throw .damaged(where: "format") }
        if format > takeoutFormat { throw .newerFormat }
        if format < 1 { throw .damaged(where: "format") }
        let document: TakeoutDocument
        do {
            document = try JSONDecoder().decode(TakeoutDocument.self, from: data)
        } catch let DecodingError.keyNotFound(key, context) {
            throw .damaged(where: path(context.codingPath + [key]))
        } catch let DecodingError.typeMismatch(_, context) {
            throw .damaged(where: path(context.codingPath))
        } catch let DecodingError.valueNotFound(_, context) {
            throw .damaged(where: path(context.codingPath))
        } catch let DecodingError.dataCorrupted(context) {
            throw .damaged(where: path(context.codingPath))
        } catch {
            throw .damaged(where: nil)
        }
        try check(document)
        return (GarageData(document: document), document.exportedAt)
    }
}

func path(_ keys: [CodingKey]) -> String {
    var out = ""
    for key in keys {
        if let i = key.intValue { out += "[\(i)]" } else { out += (out.isEmpty ? "" : ".") + key.stringValue }
    }
    return out
}

/// What the decoder can't see: days on the calendar, times written the one way, each id once, and what is pointed at is there.
func check(_ d: TakeoutDocument) throws(TakeoutProblem) {
    func day(_ value: String?, _ at: @autoclosure () -> String) throws(TakeoutProblem) {
        if let value, !Day.isDay(value) { throw .damaged(where: at()) }
    }
    func time(_ value: String, _ at: @autoclosure () -> String) throws(TakeoutProblem) {
        if Stamp.milliseconds(value) == nil { throw .damaged(where: at()) }
    }
    try time(d.exportedAt, "exportedAt")
    let data = GarageData(document: d)
    let modIDs = Set(data.mods.map(\.id)), costIDs = Set(data.costs.map(\.id))
    let recurringIDs = Set(data.recurring.map(\.id)), serviceIDs = Set(data.services.map(\.id))
    var seen = Set<String>()
    func once(_ id: String, _ at: @autoclosure () -> String) throws(TakeoutProblem) {
        if id.isEmpty || !seen.insert(id).inserted { throw .damaged(where: at()) }
    }
    func among(_ ids: Set<String>, _ id: String?, _ at: @autoclosure () -> String) throws(TakeoutProblem) {
        if let id, !ids.contains(id) { throw .damaged(where: at()) }
    }
    for (c, tc) in d.cars.enumerated() {
        let at = "cars[\(c)]"
        let car = tc.car
        try once(car.id, at + ".id")
        try day(car.purchaseDate, at + ".purchaseDate")
        try time(car.createdAt, at + ".createdAt")
        try time(car.updatedAt, at + ".updatedAt")
        try among(Set(tc.photos.map(\.id)), car.coverPhoto, at + ".coverPhoto")
        for (i, m) in tc.modifications.enumerated() {
            let w = at + ".modifications[\(i)]"
            try once(m.id, w + ".id")
            try time(m.createdAt, w + ".createdAt")
            try time(m.updatedAt, w + ".updatedAt")
            for step in ModStatus.allCases { try day(m.dates[step], w + ".dates.\(step.rawValue)") }
            for (n, need) in m.needs.enumerated() { try among(modIDs, need, w + ".needs[\(n)]") }
        }
        for (i, r) in tc.costs.enumerated() {
            let w = at + ".costs[\(i)]"
            try once(r.id, w + ".id")
            try day(r.date, w + ".date")
            try day(r.due, w + ".due")
            try time(r.createdAt, w + ".createdAt")
            try time(r.updatedAt, w + ".updatedAt")
            try among(recurringIDs, r.recurringCost, w + ".recurringCost")
        }
        for (i, r) in tc.recurringCosts.enumerated() {
            let w = at + ".recurringCosts[\(i)]"
            try once(r.id, w + ".id")
            try day(r.start, w + ".start")
            try day(r.end, w + ".end")
            try day(r.since, w + ".since")
            try time(r.createdAt, w + ".createdAt")
            try time(r.updatedAt, w + ".updatedAt")
            for (n, month) in r.months.enumerated() where month < 1 || month > 12 { throw .damaged(where: w + ".months[\(n)]") }
        }
        for (i, r) in tc.readings.enumerated() {
            let w = at + ".readings[\(i)]"
            try once(r.id, w + ".id")
            try day(r.date, w + ".date")
            try time(r.createdAt, w + ".createdAt")
            try time(r.updatedAt, w + ".updatedAt")
            try among(modIDs, r.modification, w + ".modification")
            try among(serviceIDs, r.service, w + ".service")
            try among(costIDs, r.cost, w + ".cost")
        }
        for (i, r) in tc.services.enumerated() {
            let w = at + ".services[\(i)]"
            try once(r.id, w + ".id")
            try day(r.date, w + ".date")
            try time(r.createdAt, w + ".createdAt")
            try time(r.updatedAt, w + ".updatedAt")
        }
        for (i, r) in tc.photos.enumerated() {
            let w = at + ".photos[\(i)]"
            try once(r.id, w + ".id")
            try time(r.createdAt, w + ".createdAt")
            try time(r.updatedAt, w + ".updatedAt")
            try among(modIDs, r.modification, w + ".modification")
        }
    }
    for kind in TermKind.allCases {
        var names = Set<String>()
        for (i, saved) in d.savedLists[kind].enumerated() {
            if !names.insert(Names.key(saved.name)).inserted { throw .damaged(where: "savedLists.\(kind.rawValue)[\(i)].name") }
            try time(saved.usedAt, "savedLists.\(kind.rawValue)[\(i)].usedAt")
        }
    }
    var settingNames = Set<String>()
    for (i, s) in d.settings.enumerated() {
        if !settingNames.insert(s.name).inserted { throw .damaged(where: "settings[\(i)].name") }
        try time(s.updatedAt, "settings[\(i)].updatedAt")
    }
    var deletedIDs = Set<String>()
    for (i, x) in d.deleted.enumerated() {
        if !deletedIDs.insert(x.id).inserted { throw .damaged(where: "deleted[\(i)].id") }
        try time(x.deletedAt, "deleted[\(i)].deletedAt")
    }
}

// MARK: Where the photos go

func fileName(_ name: String, fallback: String) -> String {
    let key = Names.key(name)
    var out = ""
    var dash = false
    for ch in key {
        if ch.isASCII && (ch.isLetter || ch.isNumber) {
            out.append(ch)
            dash = false
        } else if !dash {
            out.append("-")
            dash = true
        }
    }
    while out.hasPrefix("-") { out.removeFirst() }
    while out.hasSuffix("-") { out.removeLast() }
    return out.isEmpty ? fallback : out
}

func untaken(_ name: String, _ taken: inout Set<String>) -> String {
    var free = name
    var n = 2
    while taken.contains(free) {
        free = "\(name)-\(n)"
        n += 1
    }
    taken.insert(free)
    return free
}

extension GarageData {
    /// The photos with the paths of their picture and small copy: a folder per car, the file named after the modification or the day.
    public func placedPhotos() -> [Photo] {
        var folders = Set<String>()
        var folderOf: [String: String] = [:]
        for car in cars.sorted(by: byAge) { folderOf[car.id] = untaken(fileName(car.title, fallback: "car"), &folders) }
        let modName = Dictionary(mods.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
        var files = Set<String>()
        return photos.sorted(by: byAge).map { photo in
            var placed = photo
            let shows = photo.modification.flatMap { modName[$0] }
            let name = shows.map { fileName($0, fallback: "modification") } ?? String(photo.createdAt.prefix(10))
            let path = untaken("\(folderOf[photo.car] ?? "car")/\(name)", &files) + ".jpg"
            placed.file = "photos/" + path
            placed.thumbnail = "thumbnails/" + path
            return placed
        }
    }
}

// MARK: Joining two garages

func sortedJSON<T: Encodable>(_ item: T) -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return (try? String(decoding: encoder.encode(item), as: UTF8.self)) ?? ""
}

/// Of two copies, the one changed last; at the same moment, the one that says more, then the one whose text comes last.
func later<T: Encodable>(_ a: T, _ b: T, _ changedAt: (T) -> String) -> T {
    let ta = Stamp.milliseconds(changedAt(a)) ?? 0, tb = Stamp.milliseconds(changedAt(b)) ?? 0
    if ta != tb { return ta > tb ? a : b }
    let (x, y) = (sortedJSON(a), sortedJSON(b))
    if x.count != y.count { return x.count > y.count ? a : b }
    return x > y ? a : b
}

struct Versioning<T>: Sendable {
    var id: @Sendable (T) -> String
    var changedAt: @Sendable (T) -> String
}

func recordVersioning<T: Record>() -> Versioning<T> { Versioning(id: { $0.id }, changedAt: { $0.updatedAt }) }
let settingVersioning = Versioning<Setting>(id: { "setting:" + $0.name }, changedAt: { $0.updatedAt })
let deletionVersioning = Versioning<Deletion>(id: { $0.id }, changedAt: { $0.deletedAt })
func nameVersioning(_ kind: TermKind) -> Versioning<SavedName> {
    Versioning(id: { "term:\(kind.rawValue):\(Names.key($0.name))" }, changedAt: { $0.usedAt })
}

/// Of each thing, the copy that stays, in the order first seen.
func newest<T: Encodable>(_ local: [T], _ incoming: [T], _ v: Versioning<T>) -> (order: [String], byID: [String: T]) {
    var byID: [String: T] = [:]
    var order: [String] = []
    for item in local + incoming {
        let id = v.id(item)
        if let mine = byID[id] { byID[id] = later(mine, item, v.changedAt) } else {
            byID[id] = item
            order.append(id)
        }
    }
    return (order, byID)
}

extension GarageData {
    /// The garage without what can't stay once something else is gone, and with one of each thing there can only be one of.
    func consistent() -> (data: GarageData, extra: [Deletion]) {
        var out = self
        let carIDs = Set(cars.map(\.id))
        out.mods = mods.filter { carIDs.contains($0.car) }
        let modIDs = Set(out.mods.map(\.id))
        out.recurring = recurring.filter { carIDs.contains($0.car) }
        let recurringIDs = Set(out.recurring.map(\.id))
        out.services = services.filter { carIDs.contains($0.car) }
        let serviceIDs = Set(out.services.map(\.id))
        var extra: [Deletion] = []
        out.costs = onePer(costs.filter { carIDs.contains($0.car) && ($0.recurringCost.map(recurringIDs.contains) ?? true) },
                           thing: { c in c.recurringCost.flatMap { r in c.due.map { r + " " + $0 } } }, extra: &extra)
        let costIDs = Set(out.costs.map(\.id))
        out.photos = photos.filter { carIDs.contains($0.car) && ($0.modification.map(modIDs.contains) ?? true) }
        out.readings = onePer(readings.filter { r in
            carIDs.contains(r.car) && (r.modification.map(modIDs.contains) ?? true) && (r.service.map(serviceIDs.contains) ?? true)
                && (r.cost.map(costIDs.contains) ?? true)
        }, thing: { r in
            r.modification.map { "modification " + $0 } ?? r.service.map { "service " + $0 } ?? r.cost.map { "cost " + $0 }
        }, extra: &extra)
        out.cars = cars.map { car in
            var c = car
            if let cover = c.coverPhoto, !out.photos.contains(where: { $0.id == cover && $0.car == c.id }) { c.coverPhoto = nil }
            return c
        }
        out.mods = out.mods.map { mod in
            var m = mod
            m.needs = m.needs.filter(modIDs.contains)
            return m
        }
        return (out, extra)
    }

    func onePer<T: Record>(_ records: [T], thing: (T) -> String?, extra: inout [Deletion]) -> [T] {
        var staying: [String: T] = [:]
        for record in records {
            guard let key = thing(record) else { continue }
            staying[key] = staying[key].map { later($0, record, \.updatedAt) } ?? record
        }
        var kept: [T] = []
        for record in records {
            guard let key = thing(record), let stays = staying[key], stays.id != record.id else {
                kept.append(record)
                continue
            }
            extra.append(Deletion(id: record.id, deletedAt: stays.updatedAt))
        }
        return kept
    }

    /// The garage that has what both have: the same one whichever of the two is this device's.
    public func merged(with incoming: GarageData) -> GarageData {
        let deletions = newest(deleted, incoming.deleted, deletionVersioning)
        var deletedAt = deletions.byID
        func join<T: Encodable>(_ mine: [T], _ theirs: [T], _ v: Versioning<T>) -> [T] {
            let n = newest(mine, theirs, v)
            return n.order.compactMap { n.byID[$0] }.filter { item in
                guard let gone = deletedAt[v.id(item)] else { return true }
                return (Stamp.milliseconds(v.changedAt(item)) ?? 0) > (Stamp.milliseconds(gone.deletedAt) ?? 0)
            }
        }
        var joined = GarageData()
        joined.cars = join(cars, incoming.cars, recordVersioning())
        joined.mods = join(mods, incoming.mods, recordVersioning())
        joined.costs = join(costs, incoming.costs, recordVersioning())
        joined.recurring = join(recurring, incoming.recurring, recordVersioning())
        joined.readings = join(readings, incoming.readings, recordVersioning())
        joined.services = join(services, incoming.services, recordVersioning())
        joined.photos = join(photos, incoming.photos, recordVersioning())
        let (result, extra) = joined.consistent()
        var out = result
        for kind in TermKind.allCases { out.savedLists[kind] = join(savedLists[kind], incoming.savedLists[kind], nameVersioning(kind)) }
        out.settings = join(settings, incoming.settings, settingVersioning)
        for copy in extra { deletedAt[copy.id] = copy }
        var kept = out.recordIDs
        for kind in TermKind.allCases { kept.formUnion(out.savedLists[kind].map(nameVersioning(kind).id)) }
        kept.formUnion(out.settings.map(settingVersioning.id))
        out.deleted = deletedAt.values.filter { !kept.contains($0.id) }.sorted { $0.id < $1.id }
        return out
    }

    /// The garage once `incoming` replaced this one: what it says, except that whatever was deleted here counts as changed `now`.
    public func restored(from incoming: GarageData, now: String) -> GarageData {
        let deletedHere = Set(deleted.map(\.id))
        func back<T: Record>(_ list: [T]) -> [T] { list.map { var r = $0; if deletedHere.contains(r.id) { r.updatedAt = now }; return r } }
        var out = incoming
        out.cars = back(incoming.cars)
        out.mods = back(incoming.mods)
        out.costs = back(incoming.costs)
        out.recurring = back(incoming.recurring)
        out.readings = back(incoming.readings)
        out.services = back(incoming.services)
        out.photos = back(incoming.photos)
        for kind in TermKind.allCases {
            out.savedLists[kind] = incoming.savedLists[kind].map { n in
                deletedHere.contains(nameVersioning(kind).id(n)) ? SavedName(name: n.name, usedAt: now) : n
            }
        }
        out.settings = incoming.settings.map { s in
            deletedHere.contains(settingVersioning.id(s)) ? Setting(name: s.name, value: s.value, updatedAt: now) : s
        }
        return out
    }

    /// The garage with its records made to fit together, and each saved name once.
    public func tidied() -> GarageData {
        var out = consistent().data
        for kind in TermKind.allCases {
            let n = newest([], savedLists[kind], nameVersioning(kind))
            out.savedLists[kind] = n.order.compactMap { n.byID[$0] }
        }
        return out
    }
}

// MARK: What an import changes

public enum ImportMode: Sendable { case merge, replace }

public struct ChangeCount: Hashable, Sendable {
    public var added = 0, updated = 0, removed = 0
    public var isEmpty: Bool { added + updated + removed == 0 }
}

public enum RecordKind: String, CaseIterable, Sendable { case cars, mods, costs, recurring, readings, services, photos }

public struct ImportPreview: Sendable {
    public var exportedAt: String
    public var changes: [RecordKind: ChangeCount]
    public var missingPhotos: Int
    public var settings: Int
    public var savedNames: Int
    public var isEmpty: Bool { changes.values.allSatisfy(\.isEmpty) && settings == 0 && savedNames == 0 }
}

func countChanges<T: Encodable>(_ from: [T], _ to: [T], id: (T) -> String, same: (T, T) -> Bool = { sortedJSON($0) == sortedJSON($1) }) -> ChangeCount {
    let before = Dictionary(from.map { (id($0), $0) }, uniquingKeysWith: { a, _ in a })
    let after = Set(to.map(id))
    var count = ChangeCount(removed: from.filter { !after.contains(id($0)) }.count)
    for item in to {
        if let old = before[id(item)] { if !same(old, item) { count.updated += 1 } } else { count.added += 1 }
    }
    return count
}

extension GarageData {
    func changes(to target: GarageData) -> [RecordKind: ChangeCount] {
        func photoSame(_ a: Photo, _ b: Photo) -> Bool {
            var x = a, y = b
            (x.file, x.thumbnail, y.file, y.thumbnail) = ("", "", "", "")
            return sortedJSON(x) == sortedJSON(y)
        }
        return [
            .cars: countChanges(cars, target.cars, id: \.id),
            .mods: countChanges(mods, target.mods, id: \.id),
            .costs: countChanges(costs, target.costs, id: \.id),
            .recurring: countChanges(recurring, target.recurring, id: \.id),
            .readings: countChanges(readings, target.readings, id: \.id),
            .services: countChanges(services, target.services, id: \.id),
            .photos: countChanges(photos, target.photos, id: \.id, same: photoSame),
        ]
    }

    /// What this garage becomes when `incoming` is brought in, and what that changes. `hasPictures` says whether a photo's files came along.
    public func planImport(_ incoming: GarageData, exportedAt: String, mode: ImportMode, now: String, shownCurrency: String,
                           hasPictures: (Photo) -> Bool) -> (target: GarageData, preview: ImportPreview) {
        let here = Set(photos.map(\.id))
        let missing = Set(incoming.photos.filter { !here.contains($0.id) && !hasPictures($0) }.map(\.id))
        var cleaned = incoming
        cleaned.photos = incoming.photos.filter { !missing.contains($0.id) }
        let keepsItsCurrency = mode == .merge && !cars.isEmpty
        cleaned.settings = incoming.settings.filter { s in
            garageSettings.contains(s.name) && !(keepsItsCurrency && s.name == "currency" && s.updatedAt == Stamp.iso(milliseconds: 0))
        }
        cleaned = cleaned.tidied()
        let target = mode == .merge ? merged(with: cleaned) : restored(from: cleaned, now: now)
        let from = withCurrency(shownCurrency), to = target.withCurrency(shownCurrency)
        let settingsChanged = countChanges(from.settings, to.settings, id: settingVersioning.id)
        let names = TermKind.allCases.reduce(0) { sum, kind in
            let c = countChanges(savedLists[kind], target.savedLists[kind], id: nameVersioning(kind).id)
            return sum + c.added + c.updated + c.removed
        }
        return (target, ImportPreview(exportedAt: exportedAt, changes: changes(to: target), missingPhotos: missing.count,
                                      settings: settingsChanged.added + settingsChanged.updated + settingsChanged.removed, savedNames: names))
    }

    /// The garage saying which currency its amounts are in, also when none was chosen.
    public func withCurrency(_ shown: String) -> GarageData {
        if settings.contains(where: { $0.name == "currency" }) { return self }
        var out = self
        let madeAutomatic = deleted.first { $0.id == "setting:currency" }
        out.settings.append(Setting(name: "currency", value: shown, updatedAt: madeAutomatic?.deletedAt ?? Stamp.iso(milliseconds: 0)))
        if madeAutomatic != nil { out.deleted.removeAll { $0.id == "setting:currency" } }
        return out
    }
}
