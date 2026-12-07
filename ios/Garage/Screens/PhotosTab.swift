import GarageCore
import SwiftUI

/// Every photo of a car, its own and its modifications', as a grid.
struct PhotosTab: View {
    @Environment(Store.self) private var store
    @Environment(Router.self) private var router
    let car: Car
    @State private var viewing: Photo?

    var body: some View {
        let photos = store.photos(of: car.id)
        let cover = store.data.cover(of: car)?.id
        ScrollView {
            if photos.isEmpty {
                ContentUnavailableView {
                    Label("No Photos", systemImage: "photo.on.rectangle.angled")
                } description: {
                    Text("Photos of the car and of each modification live here. The first one becomes the cover.")
                } actions: {
                    addMenu.buttonStyle(.borderedProminent)
                }
                .padding(.top, 60)
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 2)], spacing: 2) {
                    ForEach(photos) { photo in
                        Color.clear
                            .aspectRatio(1, contentMode: .fit)
                            .overlay { Thumb(photoID: photo.id, corner: 0) }
                            .clipped()
                            .overlay(alignment: .topLeading) {
                                if photo.id == cover {
                                    Image(systemName: "star.fill").font(.caption).padding(6).foregroundStyle(.white).shadow(radius: 2)
                                }
                            }
                            .overlay(alignment: .bottomLeading) {
                                if let mod = photo.modification.flatMap(store.mod) {
                                    Text(mod.name).font(.caption2.weight(.semibold)).lineLimit(1).padding(.horizontal, 6).padding(.vertical, 3)
                                        .background(.ultraThinMaterial, in: Capsule()).padding(5)
                                }
                            }
                            .contentShape(Rectangle())
                            .onTapGesture { viewing = photo }
                            .contextMenu {
                                Button("Use as Cover", systemImage: "star") { store.update { d, now in d.setCover(car: car.id, photo: photo.id, now: now) } }
                                Button("Delete Photo", systemImage: "trash", role: .destructive) { withAnimation { store.deletePhoto(photo.id) } }
                            }
                    }
                }
                HStack {
                    Text("\(photos.count) photos").font(.footnote).foregroundStyle(.secondary)
                    Spacer()
                    addMenu.buttonStyle(.bordered).buttonBorderShape(.capsule)
                }
                .padding()
            }
        }
        .fullScreenCover(item: $viewing) { photo in
            PhotoViewer(photos: photos, start: photo.id, carID: car.id)
        }
    }

    private var addMenu: some View {
        Menu {
            Button("Photo Library", systemImage: "photo.on.rectangle") { router.pickPhotos(car: car.id) }
            if UIImagePickerController.isSourceTypeAvailable(.camera) {
                Button("Take Photo", systemImage: "camera") { router.present(.camera(car: car.id, mod: nil)) }
            }
        } label: {
            Label("Add Photos", systemImage: "photo.badge.plus")
        }
    }
}

/// Full screen, swiping from one photo to the next; pinch to zoom.
struct PhotoViewer: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let photos: [Photo]
    @State var current: String
    let carID: String
    @State private var confirmDelete = false

    init(photos: [Photo], start: String, carID: String) {
        self.photos = photos
        _current = State(initialValue: start)
        self.carID = carID
    }

    var body: some View {
        let live = photos.filter { p in store.data.photos.contains { $0.id == p.id } }
        NavigationStack {
            TabView(selection: $current) {
                ForEach(live) { photo in
                    ZoomableImage(image: store.fullImage(photo.id) ?? store.thumbnail(photo.id))
                        .tag(photo.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .background(.black)
            .ignoresSafeArea()
            .navigationTitle(title(live))
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(.hidden, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .close) { dismiss() }
                }
                ToolbarItem(placement: .bottomBar) {
                    if let image = store.fullImage(current) {
                        ShareLink(item: Image(uiImage: image), preview: SharePreview(Text("Photo"), image: Image(uiImage: image)))
                    }
                }
                ToolbarSpacer(.flexible, placement: .bottomBar)
                ToolbarItem(placement: .bottomBar) {
                    let isCover = store.car(carID).flatMap { store.data.cover(of: $0)?.id } == current
                    Button(isCover ? "Cover Photo" : "Use as Cover", systemImage: isCover ? "star.fill" : "star") {
                        store.update { d, now in d.setCover(car: carID, photo: current, now: now) }
                    }
                    .disabled(isCover)
                }
                ToolbarSpacer(.flexible, placement: .bottomBar)
                ToolbarItem(placement: .bottomBar) {
                    Button("Delete Photo", systemImage: "trash", role: .destructive) { confirmDelete = true }
                }
            }
            .confirmationDialog("Delete this photo?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete Photo", role: .destructive) {
                    let remaining = live.filter { $0.id != current }
                    store.deletePhoto(current)
                    if let next = remaining.first { current = next.id } else { dismiss() }
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func title(_ live: [Photo]) -> String {
        guard let i = live.firstIndex(where: { $0.id == current }) else { return "" }
        return String(localized: "\(i + 1) of \(live.count)")
    }
}

struct ZoomableImage: View {
    let image: UIImage?
    @State private var scale: CGFloat = 1
    @State private var steady: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var steadyOffset: CGSize = .zero

    var body: some View {
        if let image {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .scaleEffect(scale)
                .offset(offset)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .gesture(
                    MagnifyGesture()
                        .onChanged { scale = max(1, steady * $0.magnification) }
                        .onEnded { _ in
                            steady = scale
                            if scale <= 1 { withAnimation(.snappy) { offset = .zero; steadyOffset = .zero } }
                        }
                )
                .simultaneousGesture(scale > 1 ? DragGesture()
                    .onChanged { offset = CGSize(width: steadyOffset.width + $0.translation.width, height: steadyOffset.height + $0.translation.height) }
                    .onEnded { _ in steadyOffset = offset } : nil)
                .onTapGesture(count: 2) {
                    withAnimation(.snappy) {
                        if scale > 1 { scale = 1; steady = 1; offset = .zero; steadyOffset = .zero } else { scale = 2.5; steady = 2.5 }
                    }
                }
        } else {
            ProgressView()
        }
    }
}
