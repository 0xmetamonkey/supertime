// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "supertime-audio",
  platforms: [
    .iOS("16.4")
  ],
  products: [
    .library(name: "SupertimeAudio", targets: ["SupertimeAudio"])
  ],
  dependencies: [
    .package(path: "../ExpoModulesCoreHeaders")
  ],
  targets: [
    .target(
      name: "SupertimeAudio",
      dependencies: [
        .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders")
      ],
      path: "ios",
      exclude: ["SupertimeAudio.podspec"]
    )
  ],
  swiftLanguageModes: [.v5]
)
