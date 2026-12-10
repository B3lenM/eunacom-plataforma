// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "EUNACOM",
    defaultLocalization: "es",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
        .visionOS(.v1)
    ],
    products: [
        .library(
            name: "EUNACOMCore",
            targets: ["EUNACOMCore"]
        ),
        .executable(
            name: "EUNACOMApp",
            targets: ["EUNACOMApp"]
        )
    ],
    dependencies: [],
    targets: [
        .target(
            name: "EUNACOMCore",
            dependencies: [],
            path: "Sources",
            exclude: ["App/EUNACOMApp.swift"]
        ),
        .executableTarget(
            name: "EUNACOMApp",
            dependencies: ["EUNACOMCore"],
            path: "Sources/App",
            sources: ["EUNACOMApp.swift"]
        ),
        .testTarget(
            name: "EUNACOMTests",
            dependencies: ["EUNACOMCore"],
            path: "Tests/EUNACOMTests"
        )
    ]
)
