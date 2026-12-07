import GarageCore
import PhotosUI
import SwiftUI

/// The "+" in the toolbar: what can be added for the car in view, or for a car chosen in a submenu.
struct AddMenu: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    var carInView: String?

    var body: some View {
        Menu {
            if let car = carInView ?? (store.cars.count == 1 ? store.cars[0].id : nil) {
                actions(for: car)
            } else if !store.cars.isEmpty {
                ForEach(store.cars) { car in
                    Menu {
                        actions(for: car.id)
                    } label: {
                        Label(car.title, systemImage: "car.fill")
                    }
                }
            }
            Section {
                Button("New Car", systemImage: "car.badge.plus") { router.present(.car(nil)) }
            }
        } label: {
            Label("Add", systemImage: "plus")
        }
        .menuOrder(.fixed)
    }

    @ViewBuilder
    private func actions(for car: String) -> some View {
        Section {
            Button("Fill-up", systemImage: "fuelpump.fill") { router.present(.cost(car: car, .fuel, nil)) }
            Button("Mileage Reading", systemImage: "gauge.with.dots.needle.67percent") { router.present(.reading(car: car, nil)) }
            Button("Modification", systemImage: "wrench.adjustable.fill") { router.present(.mod(car: car, nil)) }
            Button("Other Expense", systemImage: "creditcard") { router.present(.cost(car: car, .other, nil)) }
            Menu {
                Button("Photo Library", systemImage: "photo.on.rectangle") { router.pickPhotos(car: car) }
                if UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Button("Take Photo", systemImage: "camera") { router.present(.camera(car: car, mod: nil)) }
                }
            } label: {
                Label("Photos", systemImage: "photo.badge.plus")
            }
        }
    }
}

/// A photo's small copy, square-cropped, loaded from disk.
struct Thumb: View {
    @Environment(Store.self) private var store
    let photoID: String?
    var size: CGFloat? = nil
    var corner: CGFloat = 10

    var body: some View {
        Group {
            if let id = photoID, let image = store.thumbnail(id) {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                ZStack {
                    Rectangle().fill(.fill.tertiary)
                    Image(systemName: "car.side.fill").font(.title2).foregroundStyle(.tertiary)
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
    }
}

/// A text field with the names typed before offered under it as chips; a tap fills one in.
struct NameField: View {
    let title: LocalizedStringKey
    @Binding var text: String
    var prompt: Text? = nil
    let names: [String]
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            TextField(title, text: $text, prompt: prompt)
                .focused($focused)
                .textInputAutocapitalization(.words)
            let offered = Names.suggest(names, typed: text)
            if !offered.isEmpty && (focused || text.isEmpty) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(offered, id: \.self) { name in
                            let chosen = Names.same(name, text)
                            Button {
                                text = chosen ? "" : name
                            } label: {
                                Text(name).font(.subheadline)
                            }
                            .buttonStyle(.bordered)
                            .buttonBorderShape(.capsule)
                            .tint(chosen ? .accentColor : .secondary)
                            .controlSize(.small)
                        }
                    }
                }
                .scrollClipDisabled()
            }
        }
    }
}

/// A labelled row whose value is typed on the number pad.
struct NumberRow: View {
    let title: LocalizedStringKey
    @Binding var text: String
    var unit: String? = nil
    var prompt: String = ""

    var body: some View {
        LabeledContent(title) {
            HStack(spacing: 4) {
                TextField(title, text: $text, prompt: Text(prompt))
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                if let unit { Text(unit).foregroundStyle(.secondary) }
            }
        }
    }
}

/// An optional day: off until switched on, then a date picker.
struct OptionalDateRow: View {
    let title: LocalizedStringKey
    @Binding var day: String?
    var range: ClosedRange<Date>? = nil

    var body: some View {
        Toggle(title, isOn: Binding(get: { day != nil }, set: { day = $0 ? (day ?? Day.today()) : nil }).animation())
        if day != nil {
            DayPicker(title: title, day: Binding(get: { day ?? Day.today() }, set: { day = $0 }), range: range)
                .labelsHidden()
        }
    }
}

/// A date picker for a "YYYY-MM-DD" day.
struct DayPicker: View {
    let title: LocalizedStringKey
    @Binding var day: String
    var range: ClosedRange<Date>? = nil

    var body: some View {
        let binding = Binding<Date>(get: { Day.date(day) }, set: { day = Day.of($0) })
        if let range {
            DatePicker(title, selection: binding, in: range, displayedComponents: .date)
        } else {
            DatePicker(title, selection: binding, displayedComponents: .date)
        }
    }
}

extension ClosedRange where Bound == Date {
    /// From long ago up to today: nothing logged can be in the future.
    static var upToToday: ClosedRange<Date> { Day.date("1900-01-01")...Date() }
}

/// A small coloured tag.
struct Tag: View {
    let text: LocalizedStringKey
    var systemImage: String? = nil
    var tint: Color = .secondary

    var body: some View {
        Label {
            Text(text)
        } icon: {
            if let systemImage { Image(systemName: systemImage) }
        }
        .labelStyle(.titleAndIcon)
        .font(.caption.weight(.semibold))
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .foregroundStyle(tint)
        .background(tint.opacity(0.15), in: Capsule())
    }
}

/// A row with a coloured rounded icon, like Settings.
struct IconLabel: View {
    let title: Text
    let systemImage: String
    var tint: Color = .accentColor
    var subtitle: Text? = nil

    var body: some View {
        Label {
            VStack(alignment: .leading, spacing: 2) {
                title
                if let subtitle { subtitle.font(.subheadline).foregroundStyle(.secondary) }
            }
        } icon: {
            Image(systemName: systemImage)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 28, height: 28)
                .background(tint.gradient, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
        }
    }
}

/// The figures of a summary tile row.
struct Figure: View {
    let title: LocalizedStringKey
    let value: String
    var detail: String? = nil
    var tint: Color = .primary

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(.secondary).textCase(.uppercase)
            Text(value).font(.title3.weight(.semibold)).foregroundStyle(tint).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.6)
            if let detail { Text(detail).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The camera, for a photo taken right now.
struct CameraSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let carID: String
    let modID: String?

    var body: some View {
        CameraPicker { image in
            if let image { store.addPhotos([image], car: carID, mod: modID) }
            dismiss()
        }
        .ignoresSafeArea()
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    let done: (UIImage?) -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(done: @escaping (UIImage?) -> Void) { self.done = done }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            done(info[.originalImage] as? UIImage)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { done(nil) }
    }
}

/// A form in a sheet: Cancel and a bold confirm in the toolbar, as in Apple's apps.
struct FormSheet<Content: View>: View {
    @Environment(\.dismiss) private var dismiss
    let title: LocalizedStringKey
    var confirm: LocalizedStringKey = "Save"
    var canConfirm = true
    let onConfirm: () -> Bool
    @ViewBuilder let content: Content

    var body: some View {
        NavigationStack {
            Form { content }
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button(role: .cancel) { dismiss() }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button(role: .confirm) {
                            if onConfirm() { dismiss() }
                        } label: {
                            Text(confirm)
                        }
                        .disabled(!canConfirm)
                    }
                }
        }
    }
}

/// Text for a problem under a form.
struct ProblemText: View {
    let text: String?
    var body: some View {
        if let text {
            Label(text, systemImage: "exclamationmark.triangle.fill")
                .font(.footnote)
                .foregroundStyle(.red)
        }
    }
}
