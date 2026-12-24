import AppKit

/// 손으로 끌지 않고 볼 수 있는 것만 시험 (`--check`): 규칙과 화면 모양. 진짜 드래그는 사람이 해 봐야 합니다.
enum SelfCheck {
    static func run(panel: SoniaPanel, icon: NSRect) {
        var failed = 0
        func check(_ what: String, _ ok: Bool) { print(ok ? "  ok  \(what)" : "  실패 \(what)"); if !ok { failed += 1 } }

        let board = NSPasteboard.withUniqueName()
        let watch = DragWatch(countWhenPressed: board.changeCount)
        check("누르기만 하면 드래그가 아님", !watch.hasStarted(countNow: board.changeCount))
        board.clearContents()
        board.setString("https://example.com/a", forType: .URL)
        check("끌기가 시작되면 알아챔", watch.hasStarted(countNow: board.changeCount))
        check("링크로 봄", DragWatch.looksLikeLink(board.types ?? []))
        check("링크를 꺼냄", DragWatch.link(from: board) == "https://example.com/a")
        board.clearContents(); board.setString("그냥 글", forType: .string)
        check("글은 링크로 보지 않음", !DragWatch.looksLikeLink(board.types ?? []) && DragWatch.link(from: board) == nil)
        board.clearContents(); board.setString("file:///tmp/a.png", forType: .fileURL)
        check("파일은 링크로 보지 않음", !DragWatch.looksLikeLink(board.types ?? []))
        board.releaseGlobally()

        let bar = NSRect(x: 1000, y: 900, width: 30, height: 24)
        check("근처", DragWatch.isNear(NSPoint(x: 900, y: 850), icon: bar))
        check("멀리", !DragWatch.isNear(NSPoint(x: 400, y: 850), icon: bar) && !DragWatch.isNear(NSPoint(x: 1000, y: 500), icon: bar))
        check("아이콘이 화면 맨 위에 있음", icon.height > 0 && NSScreen.screens.contains { abs(icon.maxY - $0.frame.maxY) < 45 && $0.frame.minX <= icon.minX && icon.maxX <= $0.frame.maxX })

        let listener = NSApp.delegate as? NSObject
        check("macOS가 부르는 이름으로 호버 신호를 받음", listener?.responds(to: #selector(NSResponder.mouseEntered(with:))) == true && listener?.responds(to: #selector(NSResponder.mouseExited(with:))) == true)

        let folder = CommandLine.arguments.last!
        let faces: [(String, PanelFace)] = [("drop", .dropHere(isOver: false)), ("over", .dropHere(isOver: true)), ("hover", .says("정리할 게 있다면\n언제든 맡겨 주세요!")), ("thanks", .says("잘 받았어요!\nexample.com"))]
        for (name, face) in faces {
            panel.show(face, below: icon, on: NSScreen.main)
            let view = panel.faceView
            guard let picture = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { continue }
            view.cacheDisplay(in: view.bounds, to: picture)
            try? picture.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: "\(folder)/\(name).png"))
        }
        print(failed == 0 ? "모두 통과" : "\(failed)개 실패")
        exit(failed == 0 ? 0 : 1)
    }
}
