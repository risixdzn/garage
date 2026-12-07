import Foundation
import ZIPFoundation

// The takeout as one file: a zip with a read-me, garage.json and the photos
// it names. Readable by the web app too, and the other way round.

public enum ArchiveProblem: Error, Equatable, Sendable {
    case notZip
    case noDocument
    case takeout(TakeoutProblem)
}

/// A takeout that was read: the garage, when it was made, and the files beside garage.json, by the paths it uses.
public struct TakeoutContents: Sendable {
    public var data: GarageData
    public var exportedAt: String
    public var files: [String: Data]
}

public enum TakeoutArchive {
    static let documentName = "garage.json"

    /// "garagem-2026-11-28-1432.zip" for one made on that day at 14:32, by the device's clock.
    public static func fileName(word: String, made: Date = Date()) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let c = calendar.dateComponents([.hour, .minute], from: made)
        return "\(word)-\(Day.of(made))-\(Day.pad(c.hour ?? 0))\(Day.pad(c.minute ?? 0)).zip"
    }

    /// Writes the zip to `url`. `pictures` gives a photo's picture and small copy, nil when missing.
    public static func write(_ garage: GarageData, to url: URL, readMe: (name: String, text: String),
                             pictures: (String) -> (full: Data, thumb: Data)?) throws {
        var data = garage.tidied()
        data.photos = data.placedPhotos()
        try? FileManager.default.removeItem(at: url)
        let archive = try Archive(url: url, accessMode: .create, pathEncoding: nil)
        func add(_ path: String, _ bytes: Data, compress: Bool = true) throws {
            try archive.addEntry(with: path, type: .file, uncompressedSize: Int64(bytes.count),
                                 compressionMethod: compress ? .deflate : .none) { position, size in
                bytes.subdata(in: Int(position)..<Int(position) + size)
            }
        }
        try add(readMe.name, Data(readMe.text.utf8))
        // a document that can't be read back is worse than a failure now
        let json = try data.takeoutJSON()
        _ = try GarageData.read(takeout: json)
        try add(documentName, json)
        for photo in data.photos {
            guard let pics = pictures(photo.id) else { continue }
            try add(photo.file, pics.full, compress: false)
            try add(photo.thumbnail, pics.thumb, compress: false)
        }
    }

    /// Opens a zip and reads the takeout in it, or says why it can't be used.
    public static func read(_ url: URL) throws(ArchiveProblem) -> TakeoutContents {
        let archive: Archive
        do { archive = try Archive(url: url, accessMode: .read, pathEncoding: nil) } catch { throw .notZip }
        var files: [String: Data] = [:]
        for entry in archive where entry.type == .file {
            var bytes = Data()
            guard (try? archive.extract(entry, skipCRC32: false) { bytes.append($0) }) != nil else { throw .notZip }
            files[entry.path] = bytes
        }
        // unpacked and zipped again by hand, everything is usually one folder down
        guard let documentPath = files.keys.filter({ $0 == documentName || $0.hasSuffix("/" + documentName) })
            .filter({ !$0.hasPrefix("__MACOSX") }).min(by: { $0.count < $1.count }) else { throw .noDocument }
        let folder = String(documentPath.dropLast(documentName.count))
        var beside: [String: Data] = [:]
        for (path, bytes) in files where path.hasPrefix(folder) { beside[String(path.dropFirst(folder.count))] = bytes }
        do {
            let read = try GarageData.read(takeout: beside[documentName]!)
            return TakeoutContents(data: read.data, exportedAt: read.exportedAt, files: beside)
        } catch {
            throw .takeout(error)
        }
    }
}
