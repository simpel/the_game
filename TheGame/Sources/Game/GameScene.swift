import SpriteKit

class GameScene: SKScene {

    // MARK: - Properties

    private var scoreLabel: SKLabelNode!
    private var score = 0
    private var isGameOver = false

    var onGameOver: ((Int) -> Void)?

    // MARK: - Scene Lifecycle

    override func didMove(to view: SKView) {
        backgroundColor = .black
        physicsWorld.gravity = CGVector(dx: 0, dy: -9.8)
        physicsWorld.contactDelegate = self

        setupScene()
    }

    // MARK: - Setup

    private func setupScene() {
        // Score label
        scoreLabel = SKLabelNode(fontNamed: "AvenirNext-Bold")
        scoreLabel.text = "Score: 0"
        scoreLabel.fontSize = 24
        scoreLabel.fontColor = .white
        scoreLabel.position = CGPoint(x: frame.midX, y: frame.maxY - 60)
        scoreLabel.zPosition = 10
        addChild(scoreLabel)

        // Ground
        let ground = SKSpriteNode(color: .darkGray, size: CGSize(width: frame.width, height: 40))
        ground.position = CGPoint(x: frame.midX, y: 20)
        ground.physicsBody = SKPhysicsBody(rectangleOf: ground.size)
        ground.physicsBody?.isDynamic = false
        ground.physicsBody?.categoryBitMask = PhysicsCategory.ground
        addChild(ground)

        // Player
        let player = SKSpriteNode(color: .systemBlue, size: CGSize(width: 40, height: 40))
        player.position = CGPoint(x: frame.midX, y: 80)
        player.name = "player"
        player.physicsBody = SKPhysicsBody(rectangleOf: player.size)
        player.physicsBody?.categoryBitMask = PhysicsCategory.player
        player.physicsBody?.contactTestBitMask = PhysicsCategory.obstacle | PhysicsCategory.collectible
        player.physicsBody?.allowsRotation = false
        addChild(player)

        // Start spawning obstacles and collectibles
        startSpawning()
    }

    private func startSpawning() {
        let spawnObstacle = SKAction.sequence([
            SKAction.run { [weak self] in self?.spawnObstacle() },
            SKAction.wait(forDuration: 2.0, withRange: 1.0)
        ])
        run(SKAction.repeatForever(spawnObstacle), withKey: "spawnObstacles")

        let spawnCollectible = SKAction.sequence([
            SKAction.run { [weak self] in self?.spawnCollectible() },
            SKAction.wait(forDuration: 1.5, withRange: 0.5)
        ])
        run(SKAction.repeatForever(spawnCollectible), withKey: "spawnCollectibles")
    }

    // MARK: - Spawning

    private func spawnObstacle() {
        let obstacle = SKSpriteNode(color: .red, size: CGSize(width: 30, height: 30))
        let xPos = CGFloat.random(in: 40...(frame.width - 40))
        obstacle.position = CGPoint(x: xPos, y: frame.maxY + 20)
        obstacle.name = "obstacle"
        obstacle.physicsBody = SKPhysicsBody(rectangleOf: obstacle.size)
        obstacle.physicsBody?.categoryBitMask = PhysicsCategory.obstacle
        obstacle.physicsBody?.contactTestBitMask = PhysicsCategory.player
        addChild(obstacle)

        // Remove when off screen
        let move = SKAction.moveTo(y: -40, duration: 4.0)
        let remove = SKAction.removeFromParent()
        obstacle.run(SKAction.sequence([move, remove]))
    }

    private func spawnCollectible() {
        let collectible = SKSpriteNode(color: .yellow, size: CGSize(width: 20, height: 20))
        let xPos = CGFloat.random(in: 40...(frame.width - 40))
        collectible.position = CGPoint(x: xPos, y: frame.maxY + 20)
        collectible.name = "collectible"
        collectible.physicsBody = SKPhysicsBody(rectangleOf: collectible.size)
        collectible.physicsBody?.categoryBitMask = PhysicsCategory.collectible
        collectible.physicsBody?.contactTestBitMask = PhysicsCategory.player
        collectible.physicsBody?.isDynamic = false
        addChild(collectible)

        let move = SKAction.moveTo(y: -40, duration: 3.0)
        let remove = SKAction.removeFromParent()
        collectible.run(SKAction.sequence([move, remove]))
    }

    // MARK: - Touch Handling

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = touches.first, !isGameOver else { return }
        let location = touch.location(in: self)

        if let player = childNode(withName: "player") {
            player.position.x = location.x
        }
    }

    // MARK: - Game Over

    private func gameOver() {
        guard !isGameOver else { return }
        isGameOver = true

        removeAction(forKey: "spawnObstacles")
        removeAction(forKey: "spawnCollectibles")

        let gameOverLabel = SKLabelNode(fontNamed: "AvenirNext-Bold")
        gameOverLabel.text = "Game Over"
        gameOverLabel.fontSize = 48
        gameOverLabel.fontColor = .white
        gameOverLabel.position = CGPoint(x: frame.midX, y: frame.midY)
        gameOverLabel.zPosition = 10
        addChild(gameOverLabel)

        let tapLabel = SKLabelNode(fontNamed: "AvenirNext-Regular")
        tapLabel.text = "Tap to return"
        tapLabel.fontSize = 20
        tapLabel.fontColor = .gray
        tapLabel.position = CGPoint(x: frame.midX, y: frame.midY - 40)
        tapLabel.zPosition = 10
        tapLabel.name = "tapToReturn"
        addChild(tapLabel)

        onGameOver?(score)
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard isGameOver, let touch = touches.first else { return }
        let location = touch.location(in: self)
        let nodes = self.nodes(at: location)

        if nodes.contains(where: { $0.name == "tapToReturn" }) {
            // Handled by the SwiftUI hosting view
        }
    }

    // MARK: - Update

    private func updateScore(by points: Int) {
        score += points
        scoreLabel.text = "Score: \(score)"
    }
}

// MARK: - Physics Contact

extension GameScene: SKPhysicsContactDelegate {
    func didBegin(_ contact: SKPhysicsContact) {
        let collision = contact.bodyA.categoryBitMask | contact.bodyB.categoryBitMask

        if collision == PhysicsCategory.player | PhysicsCategory.obstacle {
            gameOver()
        }

        if collision == PhysicsCategory.player | PhysicsCategory.collectible {
            let collectibleBody = contact.bodyA.categoryBitMask == PhysicsCategory.collectible
                ? contact.bodyA
                : contact.bodyB
            collectibleBody.node?.removeFromParent()
            updateScore(by: 10)
        }
    }
}

// MARK: - Physics Categories

enum PhysicsCategory {
    static let player:      UInt32 = 0x1 << 0
    static let obstacle:    UInt32 = 0x1 << 1
    static let collectible: UInt32 = 0x1 << 2
    static let ground:      UInt32 = 0x1 << 3
}
