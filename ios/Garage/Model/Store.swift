import Foundation
import GarageCore
import Observation
import UIKit

/// The garage on this phone: kept as garage.json (the takeout's own format) in
/// Application Support, with each photo's picture and small copy as JPEG files
/// beside it. Every change goes through `update`, which stamps it, saves it and
/// refreshes the reminders.
@MainActor @Observable
final class Store {
    private(set) var data = GarageData()
    /// The calendar day, refreshed when the app comes back to the foreground.
    var today = Day.today()
    var loadError: String?

    @ObservationIgnored let folder: URL
    @ObservationIgnored private var saveTask: Task<Void, Never>?
    @ObservationIgnored private let thumbCache = NSCache<NSString, UIImage>()
    @ObservationIgnored var onChange: (() -> Void)?

    init(folder: URL? = nil) {
        let base = folder ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Garage", isDirectory: true)
        self.folder = base
        for sub in ["", "Photos", "Thumbnails"] {
            try? FileManager.default.createDirectory(at: base.appendingPathComponent(sub, isDirectory: true), withIntermediateDirectories: true)
        }
        load()
    }

    var documentURL: URL { folder.appendingPathComponent("garage.json") }

    private func load() {
        guard let bytes = try? Data(contentsOf: documentURL) else { return }
        do {
            data = try GarageData.read(takeout: bytes).data
        } catch {
            // never overwrite a file that could not be read: keep it aside for a later version to rescue
            let aside = folder.appendingPathComponent("garage-unreadable-\(Int(Date().timeIntervalSince1970)).json")
            try? FileManager.default.copyItem(at: documentURL, to: aside)
            loadError = "\(error)"
        }
    }

    /// Applies a change with the current time, then saves.
    func update(_ change: (inout GarageData, String) -> Void) {
        change(&data, Stamp.now())
        scheduleSave()
        onChange?()
    }

    func replace(with new: GarageData) {
        data = new
        scheduleSave()
        onChange?()
    }

    private func scheduleSave() {
        let snapshot = data
        let url = documentURL
        saveTask?.cancel()
        saveTask = Task.detached(priority: .utility) {
            guard let json = try? snapshot.takeoutJSON() else { return }
            try? json.write(to: url, options: [.atomic, .completeFileProtection])
        }
    }

    func refreshToday() { today = Day.today() }

    // MARK: Lookups

    func car(_ id: String) -> Car? { data.cars.first { $0.id == id } }
    func mod(_ id: String) -> Mod? { data.mods.first { $0.id == id } }
    func mods(of car: String) -> [Mod] { data.mods.filter { $0.car == car } }
    func costs(of car: String) -> [Cost] { data.costs.filter { $0.car == car } }
    func recurring(of car: String) -> [Recurring] { data.recurring.filter { $0.car == car } }
    func readings(of car: String) -> [Reading] { data.readings.filter { $0.car == car } }
    func services(of car: String) -> [Service] { data.services.filter { $0.car == car } }
    func photos(of car: String) -> [Photo] { data.photos.filter { $0.car == car }.sorted { $0.createdAt < $1.createdAt } }
    func photos(ofMod mod: String) -> [Photo] { data.photos.filter { $0.modification == mod }.sorted { $0.createdAt < $1.createdAt } }

    /// Cars, oldest first, as the web app lists them.
    var cars: [Car] { data.cars.sorted { $0.createdAt < $1.createdAt } }

    func signals(_ car: Car) -> CarSignals {
        CarSignals(overview: modsOverview(mods(of: car.id), today: today),
                   mileage: mileageSignals(car: car, readings: readings(of: car.id), services: services(of: car.id), today: today))
    }

    func odometer(_ car: String) -> Double? { sortReadings(readings(of: car)).last?.km }

    // MARK: Photos

    func photoURL(_ id: String, thumbnail: Bool) -> URL {
        folder.appendingPathComponent(thumbnail ? "Thumbnails" : "Photos").appendingPathComponent(id + ".jpg")
    }

    func thumbnail(_ id: String) -> UIImage? {
        if let cached = thumbCache.object(forKey: id as NSString) { return cached }
        guard let image = UIImage(contentsOfFile: photoURL(id, thumbnail: true).path) else { return nil }
        thumbCache.setObject(image, forKey: id as NSString)
        return image
    }

    func fullImage(_ id: String) -> UIImage? { UIImage(contentsOfFile: photoURL(id, thumbnail: false).path) }

    /// Shrinks the images to phone size and stores them as photos of the car (or of one of its modifications).
    func addPhotos(_ images: [UIImage], car: String, mod: String? = nil) {
        var added: [Photo] = []
        for image in images {
            guard let full = image.shrunk(to: 1600), let thumb = image.shrunk(to: 400),
                  let fullData = full.jpegData(compressionQuality: 0.85), let thumbData = thumb.jpegData(compressionQuality: 0.85) else { continue }
            let photo = Photo(car: car, modification: mod, width: full.size.width, height: full.size.height)
            do {
                try fullData.write(to: photoURL(photo.id, thumbnail: false), options: .atomic)
                try thumbData.write(to: photoURL(photo.id, thumbnail: true), options: .atomic)
                added.append(photo)
            } catch {
                continue
            }
        }
        guard !added.isEmpty else { return }
        update { data, now in for p in added { data.add(photo: p, now: now) } }
    }

    func removePhotoFiles(_ ids: [String]) {
        for id in ids {
            try? FileManager.default.removeItem(at: photoURL(id, thumbnail: false))
            try? FileManager.default.removeItem(at: photoURL(id, thumbnail: true))
            thumbCache.removeObject(forKey: id as NSString)
        }
    }

    func deletePhoto(_ id: String) {
        update { data, now in data.deletePhoto(id, now: now) }
        removePhotoFiles([id])
    }

    func deleteCar(_ id: String) {
        var gone: [String] = []
        update { data, now in gone = data.deleteCar(id, now: now) }
        removePhotoFiles(gone)
    }

    func deleteMod(_ id: String) {
        var gone: [String] = []
        update { data, now in gone = data.deleteMod(id, now: now) }
        removePhotoFiles(gone)
    }

    /// Bytes the photos take up.
    var photoBytes: Int64 {
        var total: Int64 = 0
        for sub in ["Photos", "Thumbnails"] {
            let dir = folder.appendingPathComponent(sub)
            for name in (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? [] {
                total += (try? FileManager.default.attributesOfItem(atPath: dir.appendingPathComponent(name).path)[.size] as? Int64) ?? 0
            }
        }
        return total
    }

    // MARK: Takeout

    /// Writes everything as a takeout zip in the temporary folder and gives its address.
    func exportTakeout() throws -> URL {
        let name = TakeoutArchive.fileName(word: String(localized: "garage", comment: "The start of an exported file's name"))
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        let shown = Fmt.automaticCurrency
        try TakeoutArchive.write(data.withCurrency(shown), to: url,
                                 readMe: (String(localized: "READ-ME.txt"), String(localized: "readme.text \(Fmt.dayTime(Date()))"))) { id in
            guard let full = try? Data(contentsOf: self.photoURL(id, thumbnail: false)),
                  let thumb = try? Data(contentsOf: self.photoURL(id, thumbnail: true)) else { return nil }
            return (full, thumb)
        }
        UserDefaults.standard.set(Date(), forKey: "lastTakeout")
        return url
    }

    /// What bringing a takeout in would change, without changing anything.
    func planImport(_ contents: TakeoutContents, mode: ImportMode) -> (target: GarageData, preview: ImportPreview) {
        data.planImport(contents.data, exportedAt: contents.exportedAt, mode: mode, now: Stamp.now(), shownCurrency: Fmt.automaticCurrency) { photo in
            contents.files[photo.file] != nil && contents.files[photo.thumbnail] != nil
        }
    }

    /// Brings the takeout in: the photos' files first, then the records, so that nothing points at a missing picture.
    func applyImport(_ contents: TakeoutContents, target: GarageData) throws {
        let here = Set(data.photos.map(\.id))
        let incoming = Dictionary(contents.data.photos.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        for photo in target.photos where !here.contains(photo.id) {
            guard let source = incoming[photo.id], let full = contents.files[source.file], let thumb = contents.files[source.thumbnail] else { continue }
            try full.write(to: photoURL(photo.id, thumbnail: false), options: .atomic)
            try thumb.write(to: photoURL(photo.id, thumbnail: true), options: .atomic)
        }
        let kept = Set(target.photos.map(\.id))
        removePhotoFiles(data.photos.map(\.id).filter { !kept.contains($0) })
        replace(with: target)
    }
}

extension UIImage {
    /// The image no wider or taller than `max` points at scale 1, the right way up.
    func shrunk(to max: CGFloat) -> UIImage? {
        let longest = Swift.max(size.width, size.height)
        guard longest > 0 else { return nil }
        let scale = Swift.min(1, max / longest)
        let target = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: target, format: format).image { _ in draw(in: CGRect(origin: .zero, size: target)) }
    }
}
