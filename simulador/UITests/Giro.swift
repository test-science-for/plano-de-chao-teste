import XCTest

// Instala o app pela Tela de Início, como no iPhone de verdade, e deita e levanta o aparelho.
@MainActor
final class Giro: XCTestCase {
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    let mola = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let pasta = ProcessInfo.processInfo.environment["PASTA"] ?? "/tmp/giro"

    func diz(_ t: String) {
        let s = "\(Date().timeIntervalSince1970) \(t)\n"
        let u = URL(fileURLWithPath: pasta + "/passos.log")
        if let h = try? FileHandle(forWritingTo: u) {
            h.seekToEndOfFile(); h.write(s.data(using: .utf8)!); try? h.close()
        } else { try? s.write(to: u, atomically: true, encoding: .utf8) }
    }
    func foto(_ nome: String) {
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(pasta)/\(nome).png"))
        diz("foto \(nome)")
    }
    func arvore(_ app: XCUIApplication, _ nome: String) {
        try? app.debugDescription.write(toFile: "\(pasta)/\(nome).txt", atomically: true, encoding: .utf8)
    }
    func espera(_ s: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }

    func acha(_ nomes: [String], _ app: XCUIApplication, _ t: TimeInterval = 8) -> XCUIElement? {
        let q = app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@ OR identifier IN %@", nomes, nomes))
        let fim = Date().addingTimeInterval(t)
        repeat {
            for i in 0..<min(q.count, 12) {
                let e = q.element(boundBy: i)
                if e.exists && e.isHittable { return e }
            }
            espera(0.4)
        } while Date() < fim
        return nil
    }
    func passo(_ nomes: [String], _ app: XCUIApplication, _ etapa: String, _ t: TimeInterval = 8) throws {
        guard let e = acha(nomes, app, t) else {
            foto("ERRO-\(etapa)"); arvore(app, "ERRO-\(etapa)")
            diz("nao achou \(nomes) em \(etapa)")
            throw NSError(domain: "giro", code: 1, userInfo: [NSLocalizedDescriptionKey: "não achou \(nomes) em \(etapa)"])
        }
        diz("toca \(e.elementType.rawValue) \(e.label) | \(e.identifier)")
        e.tap()
        espera(1.5)
    }

    func instala(_ nome: String) throws {
        XCUIDevice.shared.orientation = .portrait
        safari.launch()
        espera(2)
        safari.open(URL(string: "http://localhost:8080/\(nome)/")!)
        espera(6)
        foto("\(nome)-0-safari"); arvore(safari, "\(nome)-0-safari")
        if let b = acha(["ShareButton", "Share"], safari, 3) { b.tap(); espera(2) }
        else {
            try passo(["MoreMenuButton", "More", "MoreButton", "Page Menu", "PageMenuButton"], safari, "\(nome)-menu")
            arvore(safari, "\(nome)-1-menu")
            try passo(["Share", "ShareButton", "Share…"], safari, "\(nome)-share")
        }
        foto("\(nome)-2-share"); arvore(safari, "\(nome)-2-share")
        if acha(["Add to Home Screen"], safari, 2) == nil {
            if let m = acha(["View More", "Show More", "More", "Expand"], safari, 2) { m.tap(); espera(1.5) }
            else { safari.swipeUp(); espera(1) }
            foto("\(nome)-3-mais"); arvore(safari, "\(nome)-3-mais")
        }
        var tenta = 0
        while acha(["Add to Home Screen"], safari, 1) == nil && tenta < 3 { safari.swipeUp(); espera(1); tenta += 1 }
        try passo(["Add to Home Screen"], safari, "\(nome)-addhome")
        espera(1.5)
        foto("\(nome)-4-add"); arvore(safari, "\(nome)-4-add")
        try passo(["Add"], safari, "\(nome)-add")
        espera(2.5)
    }

    func abre(_ nome: String) throws {
        XCUIDevice.shared.press(.home)
        espera(1.5)
        var tenta = 0
        while !(mola.icons[nome].firstMatch.exists && mola.icons[nome].firstMatch.isHittable) && tenta < 4 { mola.swipeLeft(); espera(1); tenta += 1 }
        guard mola.icons[nome].firstMatch.exists else {
            foto("ERRO-\(nome)-icone"); arvore(mola, "ERRO-\(nome)-icone")
            throw NSError(domain: "giro", code: 2, userInfo: [NSLocalizedDescriptionKey: "sem ícone \(nome)"])
        }
        mola.icons[nome].firstMatch.tap()
        espera(5)
    }

    func vira(_ o: UIDeviceOrientation, _ nome: String, _ etapa: String) {
        diz("vira \(nome) \(etapa) inicio")
        XCUIDevice.shared.orientation = o
        diz("vira \(nome) \(etapa) fim")
        espera(3)
        foto("\(nome)-\(etapa)")
    }

    func gira(_ nome: String) throws {
        continueAfterFailure = true
        try instala(nome)
        try abre(nome)
        foto("\(nome)-5-aberto")
        vira(.landscapeLeft, nome, "6-deitado")
        vira(.portrait, nome, "7-voltou")
        vira(.landscapeRight, nome, "8-deitado")
        vira(.portrait, nome, "9-voltou")
        XCUIDevice.shared.press(.home)
        espera(1.5)
    }

    func test1() throws { try gira("A113") }
    func test2() throws { try gira("B114") }
    func test3() throws { try gira("C114M") }
    func test4() throws { try gira("A112") }
    // Tela cheia pedida no primeiro toque, com a trava junto.
    func test5() throws {
        try instala("D114F")
        try abre("D114F")
        mola.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.45)).tap()
        espera(3)
        foto("D114F-5-aberto")
        vira(.landscapeLeft, "D114F", "6-deitado")
        vira(.portrait, "D114F", "7-voltou")
    }
}
