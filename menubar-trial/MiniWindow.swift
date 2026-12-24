import AppKit
import WebKit

/// 아이콘을 누르면 그 아래에 열리는 작은 창. 다른 곳을 누르면 닫힘
final class MiniWindow: NSPanel, NSWindowDelegate {
    private(set) var closedAt = Date.distantPast
    /// 브라우저에서 로그인하는 동안은 닫지 않음
    var staysOpen = false

    init(showing webView: WKWebView) {
        super.init(contentRect: NSRect(x: 0, y: 0, width: 386, height: 436), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        level = .popUpMenu
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        backgroundColor = NSColor(srgbRed: 0x39 / 255, green: 0x2E / 255, blue: 0x26 / 255, alpha: 1) // 3px 틀
        hasShadow = true
        delegate = self
        let frame = NSView(frame: NSRect(x: 0, y: 0, width: 386, height: 436))
        webView.frame = frame.bounds.insetBy(dx: 3, dy: 3)
        frame.addSubview(webView)
        contentView = frame
    }

    // 틀 없는 창은 원래 글을 칠 수 없어서
    override var canBecomeKey: Bool { true }
    override func cancelOperation(_ sender: Any?) { close() }

    func open(below icon: NSRect, on screen: NSScreen?) {
        var x = icon.midX - frame.width / 2
        if let edge = screen?.frame { x = min(max(x, edge.minX + 8), edge.maxX - frame.width - 8) }
        setFrameOrigin(NSPoint(x: x, y: icon.minY - frame.height - 4))
        makeKeyAndOrderFront(nil)
    }

    override func close() {
        closedAt = Date()
        orderOut(nil)
    }

    func windowDidResignKey(_ notification: Notification) { if !staysOpen { close() } }
}
