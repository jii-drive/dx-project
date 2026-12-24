import AppKit

/// 드래그를 알아채는 규칙만 모은 곳. 화면도 마우스도 모르므로 손으로 끌지 않고도 시험할 수 있습니다.
struct DragWatch {
    /// 마우스를 누른 순간의 드래그 보관함 번호. 끌기가 시작되면 macOS가 이 번호를 올립니다.
    private(set) var countWhenPressed: Int

    init(countWhenPressed: Int) { self.countWhenPressed = countWhenPressed }

    /// 누른 뒤에 새로 끌기 시작했는가. 글자 고르기 · 창 옮기기는 보관함을 쓰지 않아 걸러집니다.
    func hasStarted(countNow: Int) -> Bool { countNow != countWhenPressed }

    /// 끌고 있는 것이 링크인가. 종류만 보고 내용은 읽지 않습니다 (내용은 소냐에게 놓았을 때만 읽음).
    static func looksLikeLink(_ types: [NSPasteboard.PasteboardType]) -> Bool {
        types.contains(.URL) || types.contains(NSPasteboard.PasteboardType("WebURLsWithTitlesPboardType"))
    }

    /// 아이콘 근처인가: 옆으로 sideways, 아래로 below 안쪽
    static func isNear(_ mouse: NSPoint, icon: NSRect, sideways: CGFloat = 160, below: CGFloat = 140) -> Bool {
        abs(mouse.x - icon.midX) <= icon.width / 2 + sideways && mouse.y >= icon.minY - below && mouse.y <= icon.maxY + 20
    }

    /// 놓은 것에서 http(s) 링크 하나를 꺼냄
    static func link(from board: NSPasteboard) -> String? {
        let candidates = [board.string(forType: .URL), board.string(forType: .string)]
        return candidates.compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
            .first { $0.hasPrefix("https://") || $0.hasPrefix("http://") }
    }
}
