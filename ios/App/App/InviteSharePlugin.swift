import UIKit
import Capacitor

// The share sheet for an invite (src/net/platform.js shareText). AirDrop saves a plain text as a file on the other phone
// instead of opening its link, so AirDrop alone is handed the link; every other app gets the whole text, as before.
@objc(InviteSharePlugin)
final class InviteSharePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "InviteSharePlugin"
    let jsName = "InviteShare"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise)
    ]

    // { text, url } -> { shared }: false when the sheet was closed with nothing sent.
    @objc func share(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), let link = call.getString("url"), let url = URL(string: link) else {
            return call.reject("A text and a link are needed")
        }
        DispatchQueue.main.async { [weak self] in
            guard let host = self?.bridge?.viewController else { return call.reject("No screen to share from") }
            let sheet = UIActivityViewController(activityItems: [InviteItem(text: text, url: url)], applicationActivities: nil)
            sheet.completionWithItemsHandler = { _, completed, _, error in
                if let error = error { return call.reject(error.localizedDescription) }
                call.resolve(["shared": completed])
            }
            // An iPad shows the sheet as a popover, which must be told where it stands.
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = host.view
                popover.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 0, height: 0)
                popover.permittedArrowDirections = []
            }
            host.present(sheet, animated: true)
        }
    }
}

private final class InviteItem: NSObject, UIActivityItemSource {
    private let text: String
    private let url: URL

    init(text: String, url: URL) {
        self.text = text
        self.url = url
    }

    func activityViewControllerPlaceholderItem(_ controller: UIActivityViewController) -> Any {
        return text
    }

    func activityViewController(_ controller: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
        if activityType == .airDrop { return url }
        return text
    }
}
