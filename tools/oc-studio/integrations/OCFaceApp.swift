// App entry point for the standalone iPhone target. Leave out this file
// when embedding FaceSourceView in an existing SwiftUI app.
import SwiftUI

@main
struct OCFaceApp: App {
    var body: some Scene {
        WindowGroup {
            FaceSourceView()
        }
    }
}
