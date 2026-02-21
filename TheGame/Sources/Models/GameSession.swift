import Foundation

struct GameSession: Codable, Identifiable {
    let id: UUID
    let userId: UUID
    var score: Int
    var duration: TimeInterval
    var level: Int
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id
        case userId = "user_id"
        case score
        case duration
        case level
        case createdAt = "created_at"
    }
}
