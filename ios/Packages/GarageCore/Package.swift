// swift-tools-version: 6.0
import PackageDescription

// Everything the app knows that is not about the screen: the records, the
// rules (mileage, service, fuel, money) and the takeout file. It builds and
// tests on Linux too, so the logic can be checked without a Mac.
let package = Package(
    name: "GarageCore",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [.library(name: "GarageCore", targets: ["GarageCore"])],
    dependencies: [
        .package(url: "https://github.com/weichsel/ZIPFoundation.git", from: "0.9.19"),
    ],
    targets: [
        .target(name: "GarageCore", dependencies: [.product(name: "ZIPFoundation", package: "ZIPFoundation")]),
        .testTarget(name: "GarageCoreTests", dependencies: ["GarageCore"], exclude: ["Fixtures"]),
    ]
)
