import AppKit

/// 메뉴바 아래로 내려오는 8bit 창. 색과 테두리는 app/src/ui/styles.css의 값과 같습니다.
enum PanelFace {
    case dropHere(isOver: Bool)
    case says(String)
}

private func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
}

final class SoniaFaceView: NSView {
    var face: PanelFace = .dropHere(isOver: false) { didSet { needsDisplay = true } }
    var onDrop: ((String?) -> Void)?
    private let portrait = Bundle.main.image(forResource: "sonia-portrait")
    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        registerForDraggedTypes([.URL, .string])
    }
    required init?(coder: NSCoder) { fatalError("쓰지 않음") }

    // ── 놓기 ──
    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        face = .dropHere(isOver: true)
        return .copy
    }
    override func draggingExited(_ sender: NSDraggingInfo?) { face = .dropHere(isOver: false) }
    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let link = DragWatch.link(from: sender.draggingPasteboard)
        onDrop?(link)
        return link != nil
    }

    // ── 그리기 ──
    override func draw(_ dirtyRect: NSRect) {
        NSGraphicsContext.current?.shouldAntialias = false
        NSGraphicsContext.current?.imageInterpolation = .none
        let card = NSRect(x: 0, y: 0, width: bounds.width - 4, height: bounds.height - 4)
        color(0x120C08).setFill(); card.offsetBy(dx: 4, dy: 4).fill()
        color(0x392E26).setFill(); card.fill()
        switch face {
        case .dropHere(let isOver):
            color(isOver ? 0x2D694D : 0xE6F7EE).setFill(); card.insetBy(dx: 3, dy: 3).fill()
            let ink = color(isOver ? 0xFFF8F5 : 0x2D694D)
            let dashes = NSBezierPath(rect: card.insetBy(dx: 13, dy: 13))
            dashes.lineWidth = 4
            dashes.setLineDash([8, 6], count: 2, phase: 0)
            ink.setStroke(); dashes.stroke()
            write(isOver ? "▼\n놓으면 소냐가 받아요" : "▼\n여기에 놓아 주세요", in: card.insetBy(dx: 24, dy: 24), ink: ink, centered: true)
        case .says(let text):
            color(0xFFF8F5).setFill(); card.insetBy(dx: 3, dy: 3).fill()
            let frame = NSRect(x: 15, y: 15, width: 48, height: 48)
            portrait?.draw(in: frame, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            color(0x392E26).setStroke()
            let border = NSBezierPath(rect: frame); border.lineWidth = 2; border.stroke()
            write(text, in: NSRect(x: 76, y: 15, width: card.width - 90, height: card.height - 28), ink: color(0x231A12), centered: false)
        }
    }

    /// 사서의 말 길이에 맞춘 말풍선 크기 (한 줄짜리도 초상화 높이만큼은 둠)
    static func size(saying text: String) -> NSSize {
        let words = NSAttributedString(string: text, attributes: textStyle(ink: .black, centered: false))
        let height = ceil(words.boundingRect(with: NSSize(width: 236, height: 400), options: .usesLineFragmentOrigin).height)
        return NSSize(width: 330, height: max(82, height + 36))
    }

    private static func textStyle(ink: NSColor, centered: Bool) -> [NSAttributedString.Key: Any] {
        let style = NSMutableParagraphStyle()
        style.alignment = centered ? .center : .left
        style.lineSpacing = 4
        style.lineBreakStrategy = .hangulWordPriority
        return [.font: NSFont(name: "Galmuri11", size: 15) ?? .systemFont(ofSize: 15), .foregroundColor: ink, .paragraphStyle: style]
    }

    private func write(_ text: String, in area: NSRect, ink: NSColor, centered: Bool) {
        NSGraphicsContext.current?.shouldAntialias = true
        let words = NSAttributedString(string: text, attributes: Self.textStyle(ink: ink, centered: centered))
        let height = min(area.height, ceil(words.boundingRect(with: area.size, options: .usesLineFragmentOrigin).height))
        words.draw(with: NSRect(x: area.minX, y: area.midY - height / 2, width: area.width, height: height), options: .usesLineFragmentOrigin)
    }
}

/// 다른 앱을 쓰는 중에도 앞에 뜨되, 쓰던 앱의 자리(포커스)는 빼앗지 않는 창
final class SoniaPanel: NSPanel {
    let faceView = SoniaFaceView(frame: .zero)

    init() {
        super.init(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        level = .popUpMenu
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        contentView = faceView
    }

    func show(_ face: PanelFace, below icon: NSRect, on screen: NSScreen?) {
        let size: NSSize
        if case .says(let text) = face { size = SoniaFaceView.size(saying: text) } else { size = NSSize(width: 264, height: 150) }
        faceView.face = face
        var x = icon.midX - size.width / 2
        if let edge = screen?.frame { x = min(max(x, edge.minX + 8), edge.maxX - size.width - 8) }
        setFrame(NSRect(x: x, y: icon.minY - size.height - 4, width: size.width, height: size.height), display: true)
        orderFrontRegardless()
    }
}
