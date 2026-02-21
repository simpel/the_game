import SpriteKit

class GameScene: SKScene {

    // MARK: - Configuration

    private let playerSize = CGSize(width: 22, height: 22)
    private let wallThickness: CGFloat = 28
    private let gapSize: CGFloat = 160
    private let wallSpeed: CGFloat = 200      // pts/sec — increases over time
    private let gravityStrength: CGFloat = 22

    // MARK: - State

    private var player: SKSpriteNode!
    private var scoreLabel: SKLabelNode!
    private var score = 0
    private var isGameOver = false
    private var gravityUp = false             // false = falling down, true = falling up
    private var scrollSpeed: CGFloat = 200
    private var lastUpdateTime: TimeInterval = 0
    private var timeSinceLastWall: TimeInterval = 0
    private var wallInterval: TimeInterval = 1.8
    private var elapsed: TimeInterval = 0

    var isDarkMode = false
    var onGameOver: ((Int) -> Void)?

    // Parallax layers (back to front)
    private var parallaxLayers: [[SKSpriteNode]] = []
    private let layerSpeeds: [CGFloat] = [0.15, 0.3, 0.55]

    // MARK: - Scene Lifecycle

    override func didMove(to view: SKView) {
        backgroundColor = Theme.sceneBg(dark: isDarkMode)
        physicsWorld.gravity = .zero
        physicsWorld.contactDelegate = self

        setupParallax()
        setupBounds()
        setupPlayer()
        setupScore()
    }

    // MARK: - Parallax Background

    private func setupParallax() {
        for (i, speed) in layerSpeeds.enumerated() {
            var dots: [SKSpriteNode] = []
            let count = Int(8 + speed * 20)
            let dotSize: CGFloat = CGFloat(1 + i)
            let alpha: CGFloat = 0.08 + CGFloat(i) * 0.08

            for _ in 0..<count {
                let dot = SKSpriteNode(color: Theme.sceneFg(dark: isDarkMode).withAlphaComponent(alpha),
                                       size: CGSize(width: dotSize, height: dotSize))
                dot.position = CGPoint(
                    x: CGFloat.random(in: 0...frame.width),
                    y: CGFloat.random(in: 0...frame.height)
                )
                dot.zPosition = -10 + CGFloat(i)
                addChild(dot)
                dots.append(dot)
            }
            parallaxLayers.append(dots)
        }
    }

    private func updateParallax(dt: TimeInterval) {
        for (i, layer) in parallaxLayers.enumerated() {
            let dx = scrollSpeed * layerSpeeds[i] * CGFloat(dt)
            for dot in layer {
                dot.position.x -= dx
                if dot.position.x < -4 {
                    dot.position.x = frame.width + 4
                    dot.position.y = CGFloat.random(in: 0...frame.height)
                }
            }
        }
    }

    // MARK: - Setup

    private func setupBounds() {
        // Ceiling
        let ceiling = SKNode()
        ceiling.position = CGPoint(x: frame.midX, y: frame.maxY)
        ceiling.physicsBody = SKPhysicsBody(rectangleOf: CGSize(width: frame.width, height: 1))
        ceiling.physicsBody?.isDynamic = false
        ceiling.physicsBody?.categoryBitMask = PhysicsCategory.boundary
        ceiling.physicsBody?.contactTestBitMask = PhysicsCategory.player
        addChild(ceiling)

        // Floor
        let floor = SKNode()
        floor.position = CGPoint(x: frame.midX, y: 0)
        floor.physicsBody = SKPhysicsBody(rectangleOf: CGSize(width: frame.width, height: 1))
        floor.physicsBody?.isDynamic = false
        floor.physicsBody?.categoryBitMask = PhysicsCategory.boundary
        floor.physicsBody?.contactTestBitMask = PhysicsCategory.player
        addChild(floor)

        // Thin border lines
        let topLine = SKSpriteNode(color: Theme.sceneTertiary(dark: isDarkMode),
                                   size: CGSize(width: frame.width, height: 0.5))
        topLine.position = CGPoint(x: frame.midX, y: frame.maxY - 0.25)
        topLine.zPosition = 5
        addChild(topLine)

        let bottomLine = SKSpriteNode(color: Theme.sceneTertiary(dark: isDarkMode),
                                      size: CGSize(width: frame.width, height: 0.5))
        bottomLine.position = CGPoint(x: frame.midX, y: 0.25)
        bottomLine.zPosition = 5
        addChild(bottomLine)
    }

    private func setupPlayer() {
        player = SKSpriteNode(color: Theme.sceneFg(dark: isDarkMode), size: playerSize)
        player.position = CGPoint(x: frame.width * 0.22, y: frame.midY)
        player.zPosition = 5
        player.physicsBody = SKPhysicsBody(rectangleOf: playerSize)
        player.physicsBody?.categoryBitMask = PhysicsCategory.player
        player.physicsBody?.contactTestBitMask = PhysicsCategory.wall | PhysicsCategory.boundary
        player.physicsBody?.collisionBitMask = 0
        player.physicsBody?.allowsRotation = false
        player.physicsBody?.affectedByGravity = false
        player.physicsBody?.linearDamping = 0
        addChild(player)

        applyGravity()
    }

    private func setupScore() {
        scoreLabel = SKLabelNode(fontNamed: "AvenirNext-Medium")
        scoreLabel.text = "0"
        scoreLabel.fontSize = 18
        scoreLabel.fontColor = Theme.sceneSecondary(dark: isDarkMode)
        scoreLabel.position = CGPoint(x: frame.midX, y: frame.maxY - 32)
        scoreLabel.zPosition = 10
        scoreLabel.horizontalAlignmentMode = .center
        addChild(scoreLabel)
    }

    // MARK: - Gravity

    private func applyGravity() {
        let vy: CGFloat = gravityUp ? gravityStrength : -gravityStrength
        player.physicsBody?.velocity = CGVector(dx: 0, dy: vy * 40)
    }

    private func flipGravity() {
        gravityUp.toggle()
        applyGravity()
    }

    // MARK: - Walls

    private func spawnWall() {
        let maxGapBottom = frame.height - gapSize - 10
        let gapBottom = CGFloat.random(in: 10...maxGapBottom)
        let gapTop = gapBottom + gapSize

        // Bottom wall
        if gapBottom > 1 {
            let bottom = SKSpriteNode(color: Theme.sceneTertiary(dark: isDarkMode),
                                      size: CGSize(width: wallThickness, height: gapBottom))
            bottom.anchorPoint = CGPoint(x: 0.5, y: 0)
            bottom.position = CGPoint(x: frame.width + wallThickness, y: 0)
            bottom.zPosition = 2
            bottom.name = "wall"
            bottom.physicsBody = SKPhysicsBody(rectangleOf: bottom.size,
                                               center: CGPoint(x: 0, y: bottom.size.height / 2))
            bottom.physicsBody?.isDynamic = false
            bottom.physicsBody?.categoryBitMask = PhysicsCategory.wall
            bottom.physicsBody?.contactTestBitMask = PhysicsCategory.player
            addChild(bottom)
        }

        // Top wall
        let topHeight = frame.height - gapTop
        if topHeight > 1 {
            let top = SKSpriteNode(color: Theme.sceneTertiary(dark: isDarkMode),
                                   size: CGSize(width: wallThickness, height: topHeight))
            top.anchorPoint = CGPoint(x: 0.5, y: 1)
            top.position = CGPoint(x: frame.width + wallThickness, y: frame.height)
            top.zPosition = 2
            top.name = "wall"
            top.physicsBody = SKPhysicsBody(rectangleOf: top.size,
                                            center: CGPoint(x: 0, y: -top.size.height / 2))
            top.physicsBody?.isDynamic = false
            top.physicsBody?.categoryBitMask = PhysicsCategory.wall
            top.physicsBody?.contactTestBitMask = PhysicsCategory.player
            addChild(top)
        }

        // Score trigger (invisible, between gap)
        let trigger = SKNode()
        trigger.position = CGPoint(x: frame.width + wallThickness, y: gapBottom + gapSize / 2)
        trigger.name = "trigger"
        trigger.physicsBody = SKPhysicsBody(rectangleOf: CGSize(width: 2, height: gapSize))
        trigger.physicsBody?.isDynamic = false
        trigger.physicsBody?.categoryBitMask = PhysicsCategory.trigger
        trigger.physicsBody?.contactTestBitMask = PhysicsCategory.player
        addChild(trigger)
    }

    // MARK: - Touch Handling

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard !isGameOver else { return }
        flipGravity()
    }

    // MARK: - Update Loop

    override func update(_ currentTime: TimeInterval) {
        guard !isGameOver else { return }

        let dt: TimeInterval
        if lastUpdateTime == 0 {
            dt = 1.0 / 60.0
        } else {
            dt = currentTime - lastUpdateTime
        }
        lastUpdateTime = currentTime
        elapsed += dt

        // Gradually increase speed
        scrollSpeed = 200 + CGFloat(elapsed) * 3

        // Decrease wall interval over time (min 0.9s)
        wallInterval = max(0.9, 1.8 - elapsed * 0.015)

        // Move walls
        enumerateChildNodes(withName: "wall") { node, _ in
            node.position.x -= self.scrollSpeed * CGFloat(dt)
            if node.position.x < -self.wallThickness {
                node.removeFromParent()
            }
        }

        // Move triggers
        enumerateChildNodes(withName: "trigger") { node, _ in
            node.position.x -= self.scrollSpeed * CGFloat(dt)
            if node.position.x < -self.wallThickness {
                node.removeFromParent()
            }
        }

        // Spawn walls
        timeSinceLastWall += dt
        if timeSinceLastWall >= wallInterval {
            spawnWall()
            timeSinceLastWall = 0
        }

        // Keep player x fixed
        player.position.x = frame.width * 0.22

        // Parallax
        updateParallax(dt: dt)

        // Re-apply gravity to maintain constant velocity
        applyGravity()
    }

    // MARK: - Game Over

    private func gameOver() {
        guard !isGameOver else { return }
        isGameOver = true
        player.physicsBody?.velocity = .zero

        // Flash player
        let fadeOut = SKAction.fadeAlpha(to: 0.2, duration: 0.1)
        let fadeIn = SKAction.fadeAlpha(to: 1.0, duration: 0.1)
        player.run(SKAction.sequence([fadeOut, fadeIn, fadeOut, fadeIn]))

        onGameOver?(score)
    }
}

// MARK: - Physics Contact

extension GameScene: SKPhysicsContactDelegate {
    func didBegin(_ contact: SKPhysicsContact) {
        guard !isGameOver else { return }

        let collision = contact.bodyA.categoryBitMask | contact.bodyB.categoryBitMask

        if collision & PhysicsCategory.wall != 0 && collision & PhysicsCategory.player != 0 {
            gameOver()
        }

        if collision & PhysicsCategory.boundary != 0 && collision & PhysicsCategory.player != 0 {
            gameOver()
        }

        if collision == PhysicsCategory.player | PhysicsCategory.trigger {
            // Remove trigger so it only scores once
            let triggerNode = contact.bodyA.categoryBitMask == PhysicsCategory.trigger
                ? contact.bodyA.node
                : contact.bodyB.node
            triggerNode?.removeFromParent()

            score += 1
            scoreLabel.text = "\(score)"
        }
    }
}

// MARK: - Physics Categories

enum PhysicsCategory {
    static let player:   UInt32 = 1 << 0
    static let wall:     UInt32 = 1 << 1
    static let boundary: UInt32 = 1 << 2
    static let trigger:  UInt32 = 1 << 3
}
