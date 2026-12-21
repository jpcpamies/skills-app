// Builds the app icon as an .iconset:  swiftc icon.swift -o icon && ./icon AppIcon.iconset
// Style (same family as Cafeína): white tile; main shape filled with a vertical
// lilac → periwinkle → strong blue gradient, no shadow behind it; details in translucent white "glass".
// Archivador Skills: the shape is a 2×2 building brick seen from one corner, so its top and
// two sides show; the glass details are the edges where its faces meet. No lettering.
import AppKit

func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: a)
}

/// Draws the icon on a 1024×1024 canvas (y up).
func drawIcon(_ c: CGContext) {
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    func gradient(_ colors: [CGColor], _ locs: [CGFloat]) -> CGGradient {
        CGGradient(colorsSpace: space, colors: colors as CFArray, locations: locs)!
    }

    // 1. Tile: macOS grid (824 px square, 100 px margin), white → very light gray, hairline edge, faint shadow.
    let tile = CGRect(x: 100, y: 100, width: 824, height: 824)
    let tilePath = CGPath(roundedRect: tile, cornerWidth: 185, cornerHeight: 185, transform: nil)
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -6), blur: 18, color: rgb(0x000000, 0.18))
    c.addPath(tilePath); c.setFillColor(rgb(0xFFFFFF)); c.fillPath()
    c.restoreGState()
    c.saveGState(); c.addPath(tilePath); c.clip()
    c.drawLinearGradient(gradient([rgb(0xFFFEFF), rgb(0xF3F3F4)], [0, 1]),
                         start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
    c.restoreGState()
    c.addPath(CGPath(roundedRect: tile.insetBy(dx: 1, dy: 1), cornerWidth: 184, cornerHeight: 184, transform: nil))
    c.setStrokeColor(rgb(0x000000, 0.07)); c.setLineWidth(2); c.strokePath()

    // 2. Main shape: the brick. Its corner points at the viewer; x runs right, y runs up.
    let back = CGPoint(x: 512, y: 721), right = CGPoint(x: 752, y: 601), front = CGPoint(x: 512, y: 481), left = CGPoint(x: 272, y: 601)
    let drop: CGFloat = 190   // how tall the brick is
    let studs = [CGPoint(x: 512, y: 661), CGPoint(x: 632, y: 601), CGPoint(x: 392, y: 601), CGPoint(x: 512, y: 541)]
    let studW: CGFloat = 68, studH: CGFloat = 34, studUp: CGFloat = 38
    func oval(_ p: CGPoint) -> CGRect { CGRect(x: p.x - studW, y: p.y - studH, width: studW * 2, height: studH * 2) }
    func studSide(_ p: CGPoint) -> CGPath {
        let side = CGMutablePath()
        side.addEllipse(in: oval(p))
        side.addRect(CGRect(x: p.x - studW, y: p.y, width: studW * 2, height: studUp))
        return side
    }
    func studTop(_ p: CGPoint) -> CGPath { CGPath(ellipseIn: oval(CGPoint(x: p.x, y: p.y + studUp)), transform: nil) }

    let hull = CGMutablePath()
    hull.addLines(between: [back, right, CGPoint(x: right.x, y: right.y - drop), CGPoint(x: front.x, y: front.y - drop), CGPoint(x: left.x, y: left.y - drop), left])
    hull.closeSubpath()
    var outline: CGPath = hull
    for p in studs { outline = outline.union(studSide(p)).union(studTop(p)) }
    // Soft outer corners, as in the rest of the family: the outline is fattened with round joins.
    let bodyPath = outline.union(outline.copy(strokingWithWidth: 36, lineCap: .round, lineJoin: .round, miterLimit: 1))
    let body = bodyPath.boundingBoxOfPath
    c.saveGState(); c.addPath(bodyPath); c.clip(using: .winding)
    c.drawLinearGradient(gradient([rgb(0xC3A8FF), rgb(0xAE95FC), rgb(0x8C8CF9), rgb(0x6F86F9), rgb(0x4A4FF6), rgb(0x3328F4)],
                                  [0, 0.22, 0.45, 0.62, 0.82, 1]),
                         start: CGPoint(x: 512, y: body.maxY), end: CGPoint(x: 512, y: body.minY), options: [])
    func bloom(_ hex: UInt32, _ a: CGFloat, _ p: CGPoint, _ r: CGFloat) {
        c.drawRadialGradient(gradient([rgb(hex, a), rgb(hex, 0)], [0, 1]), startCenter: p, startRadius: 0, endCenter: p, endRadius: r, options: [])
    }
    bloom(0xC2A4FF, 0.9, CGPoint(x: body.midX + 60, y: body.maxY - body.height * 0.18), 300)
    bloom(0x7FA4FB, 0.8, CGPoint(x: body.minX + body.width * 0.16, y: body.minY + body.height * 0.52), 240)
    bloom(0x2C1FF2, 0.7, CGPoint(x: body.midX + 80, y: body.minY + 20), 280)

    // The three faces: the top catches the light, the right side falls into shade.
    func fill(_ pts: [CGPoint], _ color: CGColor) {
        c.beginPath(); c.addLines(between: pts); c.closePath(); c.setFillColor(color); c.fillPath()
    }
    fill([CGPoint(x: 152, y: 661), front, CGPoint(x: 872, y: 661), CGPoint(x: 872, y: 1000), CGPoint(x: 152, y: 1000)], rgb(0xFFFFFF, 0.2))
    fill([front, CGPoint(x: 872, y: 661), CGPoint(x: 872, y: 100), CGPoint(x: 512, y: 100)], rgb(0x1B14C9, 0.3))
    // The studs keep the colour of the brick: a shaded side and a lighter top.
    for p in studs {
        c.addPath(studSide(p)); c.setFillColor(rgb(0x3D34E8, 0.36)); c.fillPath()
        c.addPath(studTop(p)); c.setFillColor(rgb(0xE9E1FF, 0.5)); c.fillPath()
    }
    c.restoreGState()

    // 3. Details in frosted "glass": the edges where the three faces meet.
    func glass(_ path: CGPath, top: CGFloat = 0.92, bottom: CGFloat = 0.78, halo: CGFloat = 0.5) {
        let r = path.boundingBoxOfPath
        c.saveGState()
        c.setShadow(offset: .zero, blur: 16, color: rgb(0xF0F4FF, 0.55))
        c.addPath(path); c.setFillColor(rgb(0xEEF2FE, halo)); c.fillPath()
        c.restoreGState()
        c.saveGState(); c.addPath(path); c.clip()
        c.drawLinearGradient(gradient([rgb(0xF4F6FF, top), rgb(0xE6ECFE, bottom)], [0, 1]),
                             start: CGPoint(x: r.midX, y: r.maxY), end: CGPoint(x: r.midX, y: r.minY), options: [])
        c.restoreGState()
        c.addPath(path); c.setStrokeColor(rgb(0xFFFFFF, 0.6)); c.setLineWidth(2); c.strokePath()
    }
    let edges = CGMutablePath()
    edges.addLines(between: [left, front, right])
    edges.move(to: front); edges.addLine(to: CGPoint(x: front.x, y: front.y - drop))
    c.saveGState(); c.addPath(bodyPath); c.clip(using: .winding)
    glass(edges.copy(strokingWithWidth: 20, lineCap: .round, lineJoin: .round, miterLimit: 1).normalized(using: .winding))
    c.restoreGState()
}

let out = CommandLine.arguments[1]
for (px, name) in [(16,"16x16"),(32,"16x16@2x"),(32,"32x32"),(64,"32x32@2x"),(128,"128x128"),(256,"128x128@2x"),(256,"256x256"),(512,"256x256@2x"),(512,"512x512"),(1024,"512x512@2x")] {
    let c = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.interpolationQuality = .high
    c.scaleBy(x: CGFloat(px) / 1024, y: CGFloat(px) / 1024)
    drawIcon(c)
    let rep = NSBitmapImageRep(cgImage: c.makeImage()!)
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/icon_\(name).png"))
}
