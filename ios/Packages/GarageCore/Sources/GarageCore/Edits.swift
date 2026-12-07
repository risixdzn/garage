import Foundation

// Every change the app makes to a garage. Each one stamps what it changes with
// the time (so another device can tell which copy is newer) and notes what it
// deletes (so the deletion reaches the other devices too). `now` is passed in
// so tests can pin it.

/// What a reading can be logged with.
public enum ReadingLink: Sendable {
    case modification(String), service(String), cost(String)
}

public enum Settlement: Sendable {
    case paid(amount: Double, date: String, note: String)
    case skipped
}

extension GarageData {
    // MARK: Helpers

    mutating func noteDeleted(_ ids: [String], at now: String) {
        let gone = Set(ids)
        deleted.removeAll { gone.contains($0.id) }
        deleted.append(contentsOf: ids.map { Deletion(id: $0, deletedAt: now) })
    }

    static func upsert<T: Record>(_ list: inout [T], _ record: T, now: String) {
        var r = record
        r.updatedAt = now
        if let i = list.firstIndex(where: { $0.id == r.id }) {
            r.createdAt = list[i].createdAt
            list[i] = r
        } else {
            list.append(r)
        }
    }

    /// Remembers the names, the most recently used first; a name typed again keeps the list's spelling.
    public mutating func remember(_ entries: [NameEntry], now: String) {
        for entry in entries {
            let name = Names.clean(entry.name)
            if name.isEmpty { continue }
            var list = savedLists[entry.kind]
            if let i = list.firstIndex(where: { Names.same($0.name, name) }) {
                list[i].usedAt = now
            } else {
                list.append(SavedName(name: name, usedAt: now))
            }
            savedLists[entry.kind] = list
            deleted.removeAll { $0.id == "term:\(entry.kind.rawValue):\(Names.key(name))" }
        }
    }

    /// The names of a list, the most recently used first.
    public func names(_ kind: TermKind) -> [String] {
        savedLists[kind].enumerated().sorted { a, b in
            a.element.usedAt == b.element.usedAt ? a.offset < b.offset : a.element.usedAt > b.element.usedAt
        }.map(\.element.name)
    }

    public mutating func forget(_ kind: TermKind, name: String, now: String) {
        savedLists[kind].removeAll { Names.same($0.name, name) }
        noteDeleted(["term:\(kind.rawValue):\(Names.key(name))"], at: now)
    }

    /// Sets the reading that goes with a modification, service or cost: a value adds or updates it, nil removes it.
    mutating func setLinkedReading(car: String, link: ReadingLink, point: Point?, now: String) {
        let matches: (Reading) -> Bool = { r in
            switch link {
            case .modification(let id): r.modification == id
            case .service(let id): r.service == id
            case .cost(let id): r.cost == id
            }
        }
        let existing = readings.first(where: matches)
        guard let point else {
            if let existing { deleteReading(existing.id, now: now) }
            return
        }
        var reading = existing ?? Reading(car: car, date: point.date, km: point.km, createdAt: now)
        reading.car = car
        reading.date = point.date
        reading.km = point.km
        switch link {
        case .modification(let id): reading.modification = id
        case .service(let id): reading.service = id
        case .cost(let id): reading.cost = id
        }
        Self.upsert(&readings, reading, now: now)
    }

    // MARK: Cars

    public mutating func save(car: Car, now: String) {
        var c = car
        for spec in TextSpec.allCases { c[spec] = car[spec] }
        Self.upsert(&cars, c, now: now)
        remember([NameEntry(.make, car.make)], now: now)
    }

    public mutating func setCover(car id: String, photo: String?, now: String) {
        guard let i = cars.firstIndex(where: { $0.id == id }) else { return }
        cars[i].coverPhoto = photo
        cars[i].updatedAt = now
    }

    public mutating func setInterval(car id: String, _ interval: ServiceInterval, now: String) {
        guard let i = cars.firstIndex(where: { $0.id == id }) else { return }
        cars[i].serviceInterval = interval
        cars[i].updatedAt = now
    }

    /// Deletes a car with everything of it. Returns the photos whose files can go.
    @discardableResult
    public mutating func deleteCar(_ id: String, now: String) -> [String] {
        let goneMods = mods.filter { $0.car == id }.map(\.id)
        let gonePhotos = photos.filter { $0.car == id }.map(\.id)
        let ids = [id] + goneMods + costs.filter { $0.car == id }.map(\.id) + recurring.filter { $0.car == id }.map(\.id)
            + readings.filter { $0.car == id }.map(\.id) + services.filter { $0.car == id }.map(\.id) + gonePhotos
        cars.removeAll { $0.id == id }
        mods.removeAll { $0.car == id }
        costs.removeAll { $0.car == id }
        recurring.removeAll { $0.car == id }
        readings.removeAll { $0.car == id }
        services.removeAll { $0.car == id }
        photos.removeAll { $0.car == id }
        noteDeleted(ids, at: now)
        return gonePhotos
    }

    // MARK: Modifications

    /// Saves a modification, with the odometer when it was installed (nil removes that reading).
    public mutating func save(mod: Mod, installKm: Double? = nil, now: String) {
        var m = mod
        m.dates = m.dates.pruned(to: m.status)
        if m.status == .planned { m.estimate = nil }
        m.needs = m.needs.filter { id in id != m.id && mods.contains { $0.id == id && $0.car == m.car } }
        Self.upsert(&mods, m, now: now)
        remember(m.nameEntries, now: now)
        let installed = m.status == .installed ? installKm.map { Point(date: m.dates.installed ?? Day.of(Date()), km: $0) } : nil
        setLinkedReading(car: m.car, link: .modification(m.id), point: installed, now: now)
    }

    /// Moves a modification one step on, stamping `day`; the odometer when it gets installed.
    public mutating func advance(mod id: String, on day: String, km: Double? = nil, now: String) {
        guard let i = mods.firstIndex(where: { $0.id == id }), let next = mods[i].status.next else { return }
        var m = mods[i]
        m.estimate = m.estimateOnLeavingPlan
        m.status = next
        m.dates = m.dates.moved(to: next, on: day)
        m.updatedAt = now
        mods[i] = m
        if next == .installed, let km { setLinkedReading(car: m.car, link: .modification(m.id), point: Point(date: day, km: km), now: now) }
    }

    /// Deletes a modification with its photos and install reading; the ones that needed it stop needing it. Returns the photos gone.
    @discardableResult
    public mutating func deleteMod(_ id: String, now: String) -> [String] {
        let gonePhotos = photos.filter { $0.modification == id }.map(\.id)
        let goneReadings = readings.filter { $0.modification == id }.map(\.id)
        photos.removeAll { $0.modification == id }
        readings.removeAll { $0.modification == id }
        for i in mods.indices where mods[i].needs.contains(id) {
            mods[i].needs.removeAll { $0 == id }
            mods[i].updatedAt = now
        }
        for i in cars.indices where cars[i].coverPhoto.map(gonePhotos.contains) ?? false {
            cars[i].coverPhoto = nil
            cars[i].updatedAt = now
        }
        mods.removeAll { $0.id == id }
        noteDeleted([id] + gonePhotos + goneReadings, at: now)
        return gonePhotos
    }

    // MARK: Mileage

    public mutating func save(reading: Reading, now: String) { Self.upsert(&readings, reading, now: now) }

    public mutating func deleteReading(_ id: String, now: String) {
        readings.removeAll { $0.id == id }
        noteDeleted([id], at: now)
    }

    public mutating func save(service: Service, now: String) {
        Self.upsert(&services, service, now: now)
        setLinkedReading(car: service.car, link: .service(service.id), point: service.km.map { Point(date: service.date, km: $0) }, now: now)
    }

    public mutating func deleteService(_ id: String, now: String) {
        let gone = readings.filter { $0.service == id }.map(\.id)
        readings.removeAll { $0.service == id }
        services.removeAll { $0.id == id }
        noteDeleted([id] + gone, at: now)
    }

    // MARK: Costs

    public mutating func save(cost: Cost, now: String) {
        Self.upsert(&costs, cost, now: now)
        setLinkedReading(car: cost.car, link: .cost(cost.id), point: cost.km.map { Point(date: cost.date, km: $0) }, now: now)
    }

    public mutating func deleteCost(_ id: String, now: String) {
        let gone = readings.filter { $0.cost == id }.map(\.id)
        readings.removeAll { $0.cost == id }
        costs.removeAll { $0.id == id }
        noteDeleted([id] + gone, at: now)
    }

    /// Saves a recurring cost. Editing "from today" stores the payments due so far as the old schedule said;
    /// "all" lets the new details count for the past too. Stored payments move to the new due day of their month.
    public mutating func save(recurring r: Recurring, today: String, scope: EditScope, now: String) {
        guard let old = recurring.first(where: { $0.id == r.id }) else {
            Self.upsert(&recurring, r, now: now)
            return
        }
        var updated = r
        updated.since = scope == .fromToday ? takesOverOn(old, today: today) : old.since
        if scope == .fromToday {
            let stored = costs.filter { $0.recurringCost == old.id }
            for payment in duePayments([old], stored: stored, from: old.start, to: today) {
                costs.append(Cost(car: old.car, type: old.type, amount: old.amount, date: payment.due, note: old.note,
                                  recurringCost: old.id, due: payment.due, createdAt: now, updatedAt: old.createdAt))
            }
            moveStoredDues(updated, after: today, now: now)
        } else {
            moveStoredDues(updated, after: "", now: now)
        }
        Self.upsert(&recurring, updated, now: now)
    }

    func takesOverOn(_ old: Recurring, today: String) -> String {
        let tomorrow = Day.adding(days: 1, to: today)
        guard let lastPaid = pastDueDays(old, today: today).last else { return tomorrow }
        let nextMonth = Month.adding(1, to: Month.of(lastPaid)) + "-01"
        return nextMonth > tomorrow ? nextMonth : tomorrow
    }

    mutating func moveStoredDues(_ schedule: Recurring, after: String, now: String) {
        for i in costs.indices where costs[i].recurringCost == schedule.id {
            guard let due = costs[i].due, due > after else { continue }
            let month = Month.of(due)
            guard let newDue = dueDays(schedule, from: month + "-01", to: month + "-31").first, newDue != due else { continue }
            costs[i].due = newDue
            if costs[i].isSkipped { costs[i].date = newDue }
            costs[i].updatedAt = now
        }
    }

    /// Stops a recurring cost: `today` is its last payment day.
    public mutating func end(recurring id: String, today: String, now: String) {
        guard let i = recurring.firstIndex(where: { $0.id == id }) else { return }
        if recurring[i].end == nil || recurring[i].end! > today {
            recurring[i].end = today
            recurring[i].updatedAt = now
        }
    }

    public mutating func deleteRecurring(_ id: String, now: String) {
        let gone = costs.filter { $0.recurringCost == id }.map(\.id)
        let goneReadings = readings.filter { r in r.cost.map(gone.contains) ?? false }.map(\.id)
        costs.removeAll { $0.recurringCost == id }
        readings.removeAll { goneReadings.contains($0.id) }
        recurring.removeAll { $0.id == id }
        noteDeleted([id] + gone + goneReadings, at: now)
    }

    /// Stores how a due payment went, in place of what the schedule says.
    public mutating func settle(_ r: Recurring, due: String, _ settlement: Settlement, now: String) {
        let existing = costs.first { $0.recurringCost == r.id && $0.due == due }
        var cost = existing ?? Cost(car: r.car, type: r.type, amount: r.amount, date: due, recurringCost: r.id, due: due, createdAt: now)
        cost.car = r.car
        cost.type = r.type
        switch settlement {
        case .paid(let amount, let date, let note):
            (cost.amount, cost.date, cost.note, cost.skipped) = (amount, date, note, nil)
        case .skipped:
            (cost.amount, cost.date, cost.note, cost.skipped) = (0, due, "", true)
        }
        Self.upsert(&costs, cost, now: now)
    }

    // MARK: Photos

    public mutating func add(photo: Photo, now: String) { Self.upsert(&photos, photo, now: now) }

    public mutating func deletePhoto(_ id: String, now: String) {
        photos.removeAll { $0.id == id }
        for i in cars.indices where cars[i].coverPhoto == id {
            cars[i].coverPhoto = nil
            cars[i].updatedAt = now
        }
        noteDeleted([id], at: now)
    }

    /// The photo that stands for a car: the one chosen as cover, or its first photo.
    public func cover(of car: Car) -> Photo? {
        if let id = car.coverPhoto, let chosen = photos.first(where: { $0.id == id }) { return chosen }
        return photos.filter { $0.car == car.id }.min(by: byAge)
    }

    // MARK: Settings that travel with the garage

    public func setting(_ name: String) -> String? { settings.first { $0.name == name }?.value }

    public mutating func set(setting name: String, to value: String?, now: String) {
        settings.removeAll { $0.name == name }
        if let value {
            settings.append(Setting(name: name, value: value, updatedAt: now))
            deleted.removeAll { $0.id == "setting:" + name }
        } else {
            noteDeleted(["setting:" + name], at: now)
        }
    }

    public var monthlyBudget: Double? {
        setting("monthlyBudget").flatMap(Double.init).flatMap { $0 > 0 ? $0 : nil }
    }
}
