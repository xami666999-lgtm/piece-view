// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PieceviewAnilist",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "PieceviewAnilist",
            targets: ["AnilistAuthPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "7.0.0")
    ],
    targets: [
        .target(
            name: "AnilistAuthPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/AnilistAuthPlugin")
    ]
)
